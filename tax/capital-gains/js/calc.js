/* 모하딩 세금 계산기 — 계산 엔진 (순수 함수, DOM 의존 없음)
 * 기준일: 2026-12-29 (대한민국 현행 세법)
 * 브라우저에서는 window.TaxCalc, Node에서는 module.exports 로 같은 함수를 씁니다.
 *
 * 반영 법령 (상세 출처는 README.md / index.html #sources)
 *  - 소득세법 §55 기본세율 8단계(6~45%), §104 양도소득세율(단기 70/60 · 50/40, 분양권 60%,
 *    대주주 22/27.5%·33%), §95 장기보유특별공제(표1·표2), §103 기본공제 250만원,
 *    §104⑦ 조정대상지역 다주택 중과(+20/+30%p) 및 2026.12.22 개정(법률 제22151호) §104⑧⑨
 *    2027~2028 한시 완화(+5/+10%p · +10/+15%p), 부칙 §14② (2026.5.10~12.31 양도분 2027년 신고 특례)
 *  - 소득세법 시행령 §154(1세대 1주택 2년 보유·거주), §160(고가주택 12억 초과 안분)
 *  - 조세특례제한법 §91의26 (2026년 한정 국내시장복귀계좌 — 계산기 미반영, 안내만)
 *  - 증권거래세법 시행령 §5 (2026.1.1.~ 코스피 0.05%+농특세 0.15%, 코스닥 0.20%, 코넥스 0.10%)
 *  - 소득세법 시행규칙 §79② (주식 양도비: 위탁매매수수료·농어촌특별세·증권거래세)
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TaxCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ───────────── 상수 ───────────── */
  var BASIC_DEDUCTION = 2500000;            // 양도소득 기본공제 (연 250만원)
  var LONG_RESIDENT_DEDUCTION = 25000000;   // 2027.1.1.~ 장기거주 1세대 1주택 기본공제 (10년 거주·30억↓)
  var HIGH_PRICE = 1200000000;              // 1세대 1주택 비과세 한도 12억원
  var LOCAL_RATE = 0.10;                    // 개인지방소득세 = 양도소득세의 10%

  // 소득세법 §55① 기본세율 (2026-12-29 현행, 8단계 초과누진)
  var BASE_BRACKETS = [
    { upTo: 14000000,    rate: 6,  deduction: 0 },
    { upTo: 50000000,    rate: 15, deduction: 1260000 },
    { upTo: 88000000,    rate: 24, deduction: 5760000 },
    { upTo: 150000000,   rate: 35, deduction: 15440000 },
    { upTo: 300000000,   rate: 38, deduction: 19940000 },
    { upTo: 500000000,   rate: 40, deduction: 25940000 },
    { upTo: 1000000000,  rate: 42, deduction: 35940000 },
    { upTo: Infinity,    rate: 45, deduction: 65940000 }
  ];

  // 증권거래세 (2026.1.1.~, 증권거래세법 시행령 §5)
  var MARKETS = {
    kospi:  { name: '코스피', taxRate: 0.0005, agTaxRate: 0.0015 },  // 거래세 0.05% + 농어촌특별세 0.15%
    kosdaq: { name: '코스닥', taxRate: 0.0020, agTaxRate: 0 },       // 0.20%
    konex:  { name: '코넥스', taxRate: 0.0010, agTaxRate: 0 }        // 0.10%
  };

  /* ───────────── 유틸 ───────────── */
  function n(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (v === null || v === undefined) return 0;
    var s = String(v).replace(/[^0-9.\-]/g, '');
    var x = parseFloat(s);
    return isFinite(x) ? x : 0;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function floor10(x) { return Math.floor((x + 1e-6) / 10) * 10; }           // 10원 미만 절사 (부동소수 오차 보정)
  function comma(x) { return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  function won(x) { return comma(x) + '원'; }
  function pct(x) { // 0.15 -> "15", 0.155 -> "15.5"
    var v = Math.round(x * 1000) / 10;
    return (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(v));
  }

  function parseDate(s) {
    if (s instanceof Date) return isNaN(s.getTime()) ? null : s;
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s == null ? '' : s).trim());
    if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  }
  function addYears(d, k) { return new Date(Date.UTC(d.getUTCFullYear() + k, d.getUTCMonth(), d.getUTCDate())); }
  function addMonths(d, k) { return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, d.getUTCDate())); }

  /** 취득일→양도일 보유기간 (만 연/월, 1년·2년 미만 여부) */
  function holdingInfo(acqS, trS) {
    var a = parseDate(acqS), t = parseDate(trS);
    if (!a || !t) return { valid: false, years: 0, months: 0, label: '날짜를 입력해 주세요', under1y: true, under2y: true };
    if (t.getTime() < a.getTime()) return { valid: false, years: 0, months: 0, label: '양도일이 취득일보다 빠릅니다', under1y: true, under2y: true };
    var years = t.getUTCFullYear() - a.getUTCFullYear();
    if (addYears(a, years).getTime() > t.getTime()) years--;
    var base = addYears(a, years);
    var months = (t.getUTCFullYear() - base.getUTCFullYear()) * 12 + (t.getUTCMonth() - base.getUTCMonth());
    if (addMonths(base, months).getTime() > t.getTime()) months--;
    if (months < 0) months = 0;
    var under1y = t.getTime() < addYears(a, 1).getTime();
    var under2y = t.getTime() < addYears(a, 2).getTime();
    var label = (years ? years + '년 ' : '') + (months ? months + '개월' : '');
    if (!label) label = '1개월 미만';
    return { valid: true, years: years, months: months, label: label.trim(), under1y: under1y, under2y: under2y, days: Math.floor((t - a) / 86400000) };
  }

  /* ───────────── 세율 ───────────── */
  function baseBracket(taxable) {
    for (var i = 0; i < BASE_BRACKETS.length; i++) if (taxable <= BASE_BRACKETS[i].upTo) return BASE_BRACKETS[i];
    return BASE_BRACKETS[BASE_BRACKETS.length - 1];
  }
  /** 기본세율(+가산 %p). 과세표준으로 구간·누진공제를 정하고 세율에 addPp 를 더한다. */
  function baseRateTax(taxable, addPp) {
    if (!(taxable > 0)) return 0;
    var b = baseBracket(taxable);
    var rate = b.rate + (addPp || 0);
    return Math.max(0, taxable * (rate / 100) - b.deduction);
  }

  /** 장기보유특별공제 표1 (일반: 3년 6% ~ 15년 30%, 연 2%) */
  function table1Rate(holdYears) {
    if (holdYears < 3) return 0;
    return Math.min(30, 6 + (Math.min(holdYears, 15) - 3) * 2);
  }
  /** 장기보유특별공제 표2 (1세대 1주택: 보유 연 4% 최대 40% + 거주 연 4% 최대 40%) */
  function table2Rate(holdYears, resYears) {
    if (holdYears < 3) return 0; // 보유 3년 미만: 표2 공제율 없음(보유 "-", 거주 8%는 보유 3년 이상 한정)
    var hold = Math.min(holdYears, 10) * 4;
    var res = resYears >= 2 ? Math.min(resYears, 10) * 4 : 0;
    return Math.min(80, hold + res);
  }

  /* ───────────── ① 부동산 양도소득세 ───────────── */
  /**
   * inp = {
   *   type: 'single' | 'multi' | 'general' | 'presale',
   *   salePrice, acqPrice, expenses,           // 원
   *   acqDate, trDate,                          // 'YYYY-MM-DD'
   *   residenceYears, residenceMonths,          // single 전용
   *   houseCount: 2 | 3,                        // multi 전용
   *   isAdjArea: bool,                          // multi: 양도 주택이 조정대상지역
   *   acqAdjArea: bool,                         // single: 취득 당시 조정대상지역
   *   nonBusinessLand: bool,                    // general: 비사업용 토지
   *   basicDeduction: bool,                     // 기본공제 250만원 적용
   *   sharePct: 1~100                           // 본인 지분율(%)
   * }
   */
  function calcRealEstate(inp) {
    inp = inp || {};
    var type = inp.type || 'single';
    var sale = Math.max(0, n(inp.salePrice));
    var acq = Math.max(0, n(inp.acqPrice));
    var exp = Math.max(0, n(inp.expenses));
    var sharePct = clamp(n(inp.sharePct) || 100, 1, 100);
    var share = sharePct / 100;
    var basicOn = inp.basicDeduction !== false;
    var h = holdingInfo(inp.acqDate, inp.trDate);
    var trDate = parseDate(inp.trDate);
    var trYear = trDate ? trDate.getUTCFullYear() : null;
    var D_2026_05_09 = Date.UTC(2026, 4, 9);
    var D_2026_12_31 = Date.UTC(2026, 11, 31);
    var gainTotal = Math.max(0, sale - acq - exp);
    var resMonths = Math.max(0, n(inp.residenceYears)) * 12 + clamp(n(inp.residenceMonths), 0, 11);
    var resYears = Math.floor(resMonths / 12);

    function compute(shareFrac) {
      var r = {
        shareFrac: shareFrac, gainTotal: gainTotal, ratio: null, taxableGain: 0,
        ltRate: 0, ltDed: 0, ltLabel: '', income: 0, deduction: 0, taxable: 0,
        incomeTax: 0, localTax: 0, totalTax: 0, status: 'taxable', badge: '', badges: [],
        rateText: '', addPp: 0, flatRate: null, exempt: false, ltExcluded: false,
        bracketRate: null, bracketDeduction: null, usedShortCompare: false, longResident: false
      };
      var gainShare = gainTotal * shareFrac;

      if (!h.valid || !trDate) { r.status = 'invalid'; return r; }

      if (type === 'single') {
        var eligible = h.years >= 2 && (!inp.acqAdjArea || resYears >= 2);
        if (eligible && sale <= HIGH_PRICE) {
          r.exempt = true; r.status = 'exempt'; r.badge = '비과세'; r.badges = ['비과세'];
          return r;
        }
        if (eligible) {
          // 고가주택: 12억 초과분 안분 (소득세법 §95③, 시행령 §160)
          r.ratio = (sale - HIGH_PRICE) / sale;
          r.taxableGain = Math.round(gainShare * r.ratio);
          r.ltRate = table2Rate(h.years, resYears);
          r.ltLabel = '표2 1세대 1주택';
          r.ltDed = Math.round(gainShare * (r.ltRate / 100) * r.ratio);
          r.badge = '고가주택 12억 초과 안분';
          r.badges = ['1세대 1주택', '고가주택 안분'];
        } else {
          r.taxableGain = Math.round(gainShare);
          r.ltRate = h.years >= 3 ? table1Rate(h.years) : 0;
          r.ltLabel = '표1 일반';
          r.ltDed = Math.round(gainShare * (r.ltRate / 100));
          if (h.under1y) r.flatRate = 70;
          else if (h.under2y) r.flatRate = 60;
          r.badge = '비과세 요건 미충족';
          r.badges = ['비과세 요건 미충족'];
        }
        r.income = Math.max(0, r.taxableGain - r.ltDed);
        if (basicOn) {
          var ded = BASIC_DEDUCTION;
          if (shareFrac >= 1 && trYear >= 2027 && resYears >= 10 && sale <= 3000000000) {
            ded = LONG_RESIDENT_DEDUCTION; r.longResident = true; // 2027.1.1.~ 개정 §103① 단서
          }
          r.deduction = Math.min(ded, r.income + BASIC_DEDUCTION);
        }
        r.taxable = Math.max(0, r.income - r.deduction);
        if (r.flatRate) {
          r.incomeTax = floor10(r.taxable * r.flatRate / 100);
          r.rateText = '단기보유 ' + r.flatRate + '% (보유 2년 미만)';
        } else {
          var b0 = baseBracket(r.taxable);
          r.bracketRate = b0.rate; r.bracketDeduction = b0.deduction;
          r.incomeTax = floor10(baseRateTax(r.taxable, 0));
          r.rateText = b0.rate + '%' + (b0.deduction ? ' · 누진공제 ' + comma(b0.deduction) + '원' : '');
          if (r.taxable <= 0) r.rateText = '과세표준 0원 — 세액 없음';
        }
      } else if (type === 'multi') {
        var count = n(inp.houseCount) >= 3 ? 3 : 2;
        var isAdj = !!inp.isAdjArea;
        r.taxableGain = Math.round(gainShare);
        if (isAdj) {
          var tms = trDate.getTime();
          var addPp;
          if (tms <= D_2026_05_09) {
            addPp = 0; r.badge = '중과 유예 적용 (2026.5.9.까지)'; r.badges = ['조정대상지역 다주택', '중과 배제'];
          } else if (tms <= D_2026_12_31) {
            addPp = count === 2 ? 5 : 10; r.badge = '중과 (2027년 신고 특례 +' + addPp + '%p)'; r.badges = ['조정대상지역 다주택', '중과'];
          } else if (trYear === 2027) {
            addPp = count === 2 ? 5 : 10; r.badge = '중과 한시 완화 2027 (+' + addPp + '%p)'; r.badges = ['조정대상지역 다주택', '중과'];
          } else if (trYear === 2028) {
            addPp = count === 2 ? 10 : 15; r.badge = '중과 한시 완화 2028 (+' + addPp + '%p)'; r.badges = ['조정대상지역 다주택', '중과'];
          } else {
            addPp = count === 2 ? 20 : 30; r.badge = '중과 (+' + addPp + '%p)'; r.badges = ['조정대상지역 다주택', '중과'];
          }
          r.addPp = addPp;
          if (addPp > 0) { r.ltRate = 0; r.ltExcluded = true; r.ltLabel = '중과 대상 — 적용 배제'; }
          else { r.ltRate = table1Rate(h.years); r.ltLabel = '표1 일반'; }
        } else {
          r.ltRate = table1Rate(h.years); r.ltLabel = '표1 일반 (비조정지역)';
          r.badge = '일반세율 (비조정지역)'; r.badges = ['비조정지역 다주택'];
        }
        r.ltDed = Math.round(gainShare * (r.ltRate / 100));
        r.income = Math.max(0, r.taxableGain - r.ltDed);
        if (basicOn) r.deduction = Math.min(BASIC_DEDUCTION, r.income);
        r.taxable = Math.max(0, r.income - r.deduction);

        if (r.addPp > 0) {
          var bm = baseBracket(r.taxable);
          r.bracketRate = bm.rate + r.addPp; r.bracketDeduction = bm.deduction;
          var heavyTax = floor10(baseRateTax(r.taxable, r.addPp));
          var shortTax = 0, shortLabel = '';
          if (h.under1y) { shortTax = floor10(r.taxable * 0.70); shortLabel = '70%'; }
          else if (h.under2y) { shortTax = floor10(r.taxable * 0.60); shortLabel = '60%'; }
          if (shortTax > heavyTax) {
            r.incomeTax = shortTax; r.usedShortCompare = true;
            r.rateText = '단기보유 ' + shortLabel + ' (중과 ' + (bm.rate + r.addPp) + '%보다 큼) · §104⑨';
          } else {
            r.incomeTax = heavyTax;
            r.rateText = '기본세율 ' + bm.rate + '% + 중과 ' + r.addPp + '%p = ' + (bm.rate + r.addPp) + '%' +
              (bm.deduction ? ' · 누진공제 ' + comma(bm.deduction) + '원' : '');
          }
          if (r.taxable <= 0) r.rateText = '과세표준 0원 — 세액 없음';
        } else if (h.under1y || h.under2y) {
          r.flatRate = h.under1y ? 70 : 60;
          r.incomeTax = floor10(r.taxable * r.flatRate / 100);
          r.rateText = '단기보유 ' + r.flatRate + '% (보유 2년 미만)';
        } else {
          var b1 = baseBracket(r.taxable);
          r.bracketRate = b1.rate; r.bracketDeduction = b1.deduction;
          r.incomeTax = floor10(baseRateTax(r.taxable, 0));
          r.rateText = b1.rate + '%' + (b1.deduction ? ' · 누진공제 ' + comma(b1.deduction) + '원' : '');
          if (r.taxable <= 0) r.rateText = '과세표준 0원 — 세액 없음';
        }
      } else if (type === 'general') {
        var nb = !!inp.nonBusinessLand;
        r.taxableGain = Math.round(gainShare);
        if (nb) {
          r.addPp = (trYear && trYear >= 2028) ? 20 : 10;
          r.ltRate = 0; r.ltExcluded = true; r.ltLabel = '비사업용 토지 — 적용 배제';
          r.badge = '비사업용 토지 (+' + r.addPp + '%p)'; r.badges = ['일반 부동산', '비사업용 토지'];
        } else {
          r.ltRate = table1Rate(h.years); r.ltLabel = '표1 일반';
          r.badge = '일반 부동산'; r.badges = ['일반 부동산'];
        }
        r.ltDed = Math.round(gainShare * (r.ltRate / 100));
        r.income = Math.max(0, r.taxableGain - r.ltDed);
        if (basicOn) r.deduction = Math.min(BASIC_DEDUCTION, r.income);
        r.taxable = Math.max(0, r.income - r.deduction);

        if (r.addPp > 0) {
          var bg = baseBracket(r.taxable);
          r.bracketRate = bg.rate + r.addPp; r.bracketDeduction = bg.deduction;
          var gHeavy = floor10(baseRateTax(r.taxable, r.addPp));
          var gShort = 0, gLabel = '';
          if (h.under1y) { gShort = floor10(r.taxable * 0.50); gLabel = '50%'; }
          else if (h.under2y) { gShort = floor10(r.taxable * 0.40); gLabel = '40%'; }
          if (gShort > gHeavy) {
            r.incomeTax = gShort; r.usedShortCompare = true;
            r.rateText = '단기보유 ' + gLabel + ' (비사업용 토지 세율보다 큼) · §104④';
          } else {
            r.incomeTax = gHeavy;
            r.rateText = '기본세율 ' + bg.rate + '% + 비사업용 토지 ' + r.addPp + '%p = ' + (bg.rate + r.addPp) + '%' +
              (bg.deduction ? ' · 누진공제 ' + comma(bg.deduction) + '원' : '');
          }
          if (r.taxable <= 0) r.rateText = '과세표준 0원 — 세액 없음';
        } else if (h.under1y || h.under2y) {
          r.flatRate = h.under1y ? 50 : 40;
          r.incomeTax = floor10(r.taxable * r.flatRate / 100);
          r.rateText = '단기보유 ' + r.flatRate + '% (보유 2년 미만)';
        } else {
          var b2 = baseBracket(r.taxable);
          r.bracketRate = b2.rate; r.bracketDeduction = b2.deduction;
          r.incomeTax = floor10(baseRateTax(r.taxable, 0));
          r.rateText = b2.rate + '%' + (b2.deduction ? ' · 누진공제 ' + comma(b2.deduction) + '원' : '');
          if (r.taxable <= 0) r.rateText = '과세표준 0원 — 세액 없음';
        }
      } else { // presale (분양권): 60% 단일세율, 1년 미만 70% (104①1·3)
        r.taxableGain = Math.round(gainShare);
        r.ltRate = 0; r.ltLabel = '분양권 — 장기보유특별공제 없음';
        r.income = r.taxableGain;
        if (basicOn) r.deduction = Math.min(BASIC_DEDUCTION, r.income);
        r.taxable = Math.max(0, r.income - r.deduction);
        r.flatRate = h.under1y ? 70 : 60;
        r.incomeTax = floor10(r.taxable * r.flatRate / 100);
        r.rateText = '분양권 ' + r.flatRate + '%' + (h.under1y ? ' (보유 1년 미만)' : ' 단일세율');
        r.badge = '분양권'; r.badges = ['분양권'];
      }

      if (r.incomeTax <= 0) { r.incomeTax = 0; r.localTax = 0; r.totalTax = 0; r.status = r.exempt ? 'exempt' : 'no_gain'; }
      else {
        r.localTax = floor10(r.incomeTax * LOCAL_RATE);
        r.totalTax = r.incomeTax + r.localTax;
        r.status = 'taxable';
      }
      return r;
    }

    var main = compute(share);
    main.badges = main.badges || [];

    /* ── 단계별 계산 과정 ── */
    var steps = [];
    var sShare = share;
    steps.push({ k: 'row', label: '양도가액' + (sShare < 1 ? ' (지분 ' + sharePct + '%)' : ''), amount: Math.round(sale * sShare) });
    steps.push({ k: 'minus', label: '취득가액' + (sShare < 1 ? ' (지분 ' + sharePct + '%)' : ''), amount: Math.round(acq * sShare) });
    steps.push({ k: 'minus', label: '필요경비', amount: Math.round(exp * sShare) });
    steps.push({ k: 'sub', label: '양도차익', amount: Math.round(gainTotal * sShare), note: sShare < 1 ? '전체 양도차익 ' + won(gainTotal) : null });

    if (main.exempt) {
      steps.push({ k: 'note', label: '1세대 1주택 비과세', text: '양도가액 12억 원 이하 · 2년 이상 보유(조정대상지역 취득 시 2년 거주)' });
      steps.push({ k: 'total', label: '최종 납부세액', amount: 0 });
    } else if (main.status === 'invalid') {
      steps = [];
    } else {
      if (main.ratio !== null && main.ratio !== undefined) {
        steps.push({
          k: 'eq', label: '과세대상 양도차익 (12억 초과분 안분)', amount: main.taxableGain,
          note: '양도차익 × (양도가액 − 12억) ÷ 양도가액 = ' + pct(main.ratio) + '%'
        });
      } else {
        steps.push({ k: 'eq', label: '과세대상 양도차익', amount: main.taxableGain });
      }
      if (main.ltExcluded) {
        steps.push({ k: 'minus', label: '장기보유특별공제', text: '0원 (' + main.ltLabel + ')' });
      } else {
        steps.push({
          k: 'minus', label: '장기보유특별공제 (' + main.ltRate + '%)', amount: main.ltDed,
          note: main.ltRate ? main.ltLabel + ' · 보유 ' + h.years + '년' + (type === 'single' ? ' · 거주 ' + resYears + '년' : '') : main.ltLabel
        });
      }
      steps.push({ k: 'sub', label: '양도소득금액', amount: main.income });
      steps.push({
        k: 'minus', label: main.longResident ? '양도소득 기본공제 (장기거주 2,500만원)' : '양도소득 기본공제',
        amount: main.deduction, note: main.longResident ? '2027년 이후 양도 · 10년 이상 거주 · 양도가액 30억 이하' : (basicOn ? null : '기본공제 미적용')
      });
      steps.push({ k: 'sub', label: '과세표준', amount: main.taxable });
      steps.push({ k: 'rate', label: '적용 세율', text: main.rateText });
      steps.push({ k: 'sub', label: '양도소득세', amount: main.incomeTax });
      steps.push({ k: 'plus', label: '지방소득세 (양도소득세의 10%)', amount: main.localTax });
      steps.push({ k: 'total', label: '최종 납부세액 (양도소득세 + 지방소득세)', amount: main.totalTax });
    }

    /* ── 공동명의 비교 ── */
    var comparison = null;
    if (sharePct < 100) {
      var sole = compute(1);
      var owners = Math.round(100 / sharePct);
      var jointTotal = main.totalTax * owners;
      comparison = {
        sharePct: sharePct, owners: owners,
        soleTotal: sole.totalTax, soleIncomeTax: sole.incomeTax, soleLocalTax: sole.localTax,
        jointTotal: jointTotal, jointEach: main.totalTax,
        saving: sole.totalTax - jointTotal
      };
    }

    /* ── 안내·주의 문구 ── */
    var notes = [];
    if (!h.valid) notes.push(h.label + ' — 날짜를 다시 확인해 주세요.');
    if (trYear >= 2028 && (type === 'single' || type === 'multi' || type === 'presale')) {
      notes.push('2028년 1월 1일 이후 양도분부터 주택의 장기보유특별공제가 거주기간 중심의 "장기거주 소득공제"로 개편됩니다(법률 제22151호, 2026.12.22. 공포). 이 계산기는 2027년 12월 31일까지 양도분 기준입니다.');
    }
    if (type === 'single' && !main.exempt && main.status !== 'invalid' && !(h.years >= 2 && (!inp.acqAdjArea || resYears >= 2))) {
      notes.push('1세대 1주택 비과세 요건(2년 이상 보유, 취득 당시 조정대상지역이면 2년 이상 거주)을 채우지 못해 과세됩니다.');
    }
    if (type === 'multi' && main.addPp > 0) {
      notes.push('조정대상지역 다주택 중과는 2026.5.10.부터 다시 적용되었습니다. 2027·2028년 양도분은 한시 완화(2주택 +5%p→+10%p, 3주택 이상 +10%p→+15%p)가 있으나 완화 대상 "대통령령으로 정하는 주택"(보유기간 요건) 시행령은 2026.12.29. 기준 미공포이며, 중과 대상인 주택은 장기보유특별공제가 배제됩니다.');
      if (trDate.getTime() >= Date.UTC(2026, 4, 10) && trDate.getTime() <= D_2026_12_31) {
        notes.push('2026.5.10.~12.31. 양도분은 2027.1.1. 이후 예정·확정신고 시 +5%p(3주택 이상 +10%p)가 적용되는 부칙 특례(§14②)를 반영했습니다. 2026년 중에 예정신고하면 종전 중과세율(+20%p·+30%p)이 적용됩니다.');
      }
      if (h.under2y) notes.push('보유 2년 미만 중과 대상 주택은 중과세율 세액과 단기보유 세율(1년 미만 70%, 1~2년 60%) 세액 중 큰 금액을 적용합니다(§104⑨).');
    }
    if (type === 'multi' && main.addPp === 0 && main.status !== 'invalid' && trDate.getTime() <= D_2026_05_09 && inp.isAdjArea) {
      notes.push('2026.5.9.까지 양도(또는 토지거래허가 신청·매매계약 체결 후 기한 내 양도)한 조정대상지역 다주택 주택은 중과가 유예되어 기본세율과 표1 장기보유특별공제가 적용됩니다.');
    }
    if (type === 'general' && inp.nonBusinessLand) {
      notes.push('비사업용 토지는 기본세율에 +10%p(2028년 양도분부터 +20%p)를 더하고 장기보유특별공제를 배제합니다(소득세법 §104①8, 2026.12.22. 개정).');
    }
    if (type === 'presale') notes.push('분양권은 보유기간과 관계없이 60% 단일세율(1년 미만 보유 시 70%)이며 장기보유특별공제가 없습니다.');
    if (main.longResident) notes.push('2027년 1월 1일 이후 양도분부터 거주기간 10년 이상·양도가액 30억 이하 1세대 1주택은 양도소득 기본공제가 연 2,500만 원으로 확대됩니다(§103① 단서 신설).');
    if (sharePct < 100) notes.push('공동명의는 지분율만큼 양도가액·취득가액·필요경비를 나누고 사람마다 기본공제 250만 원을 각각 적용한 값입니다(배우자 외 공동소유의 2027년 장기거주 기본공제는 지분 안분).');

    return {
      valid: h.valid,
      holding: h,
      residenceYears: resYears,
      sharePct: sharePct,
      type: type,
      main: main,
      steps: steps,
      comparison: comparison,
      notes: notes
    };
  }

  /* ───────────── ② 해외주식 양도소득세 ───────────── */
  /**
   * inp = {
   *   mode: 'fx' | 'krw',
   *   rows: [ fx:  { name, qty, buyPrice, sellPrice, buyFx, sellFx, fee }
   *           krw: { name, sellWon, buyWon, feeWon } ],
   *   useBasic: bool
   * }
   * 세율 20% + 지방 2% = 22%, 기본공제 연 250만원, 손익통산 (소득세법 §104①12, 지방세법 §103의3)
   * 환율: 양도가액은 대금 입금일(결제일), 취득가액·필요경비는 출금일 기준환율 (시행령 §178의5)
   */
  function calcOverseas(inp) {
    inp = inp || {};
    var rowsIn = Array.isArray(inp.rows) ? inp.rows : [];
    var mode = inp.mode === 'krw' ? 'krw' : 'fx';
    var rows = rowsIn.map(function (r, i) {
      r = r || {};
      var qty = n(r.qty), buyPrice = n(r.buyPrice), sellPrice = n(r.sellPrice);
      var buyFx = n(r.buyFx), sellFx = n(r.sellFx);
      var sellWon, buyWon, fee;
      if (mode === 'fx') {
        sellWon = Math.round(qty * sellPrice * sellFx);
        buyWon = Math.round(qty * buyPrice * buyFx);
        fee = Math.round(n(r.fee));
      } else {
        sellWon = Math.round(n(r.sellWon));
        buyWon = Math.round(n(r.buyWon));
        fee = Math.round(n(r.feeWon));
      }
      var gain = sellWon - buyWon - fee;
      return { idx: i, name: (r.name || '').trim() || ('종목 ' + (i + 1)), sellWon: sellWon, buyWon: buyWon, fee: fee, gain: gain };
    });
    var totalGain = rows.reduce(function (s, r) { return s + r.gain; }, 0);
    var useBasic = inp.useBasic !== false;
    var deduction = 0, taxable = 0, incomeTax = 0, localTax = 0, totalTax = 0;
    if (totalGain > 0) {
      deduction = useBasic ? Math.min(BASIC_DEDUCTION, totalGain) : 0;
      taxable = Math.max(0, totalGain - deduction);
      incomeTax = floor10(taxable * 0.20);
      localTax = floor10(incomeTax * LOCAL_RATE);
      totalTax = incomeTax + localTax;
    }
    var status = totalGain > 0 && taxable > 0 ? 'taxable' : (totalGain > 0 ? 'deducted' : 'loss');
    return {
      mode: mode, rows: rows, totalGain: totalGain, deduction: deduction, taxable: taxable,
      incomeTax: incomeTax, localTax: localTax, totalTax: totalTax,
      effectiveRate: totalGain > 0 ? totalTax / totalGain : 0,
      status: status
    };
  }

  /* ───────────── ③ 국내주식 세금 ───────────── */
  /**
   * inp = {
   *   market: 'kospi' | 'kosdaq' | 'konex',
   *   inputMode: 'unit' | 'amount',
   *   buyPrice, qty, sellPrice,                 // unit 모드
   *   buyAmount, sellAmount,                    // amount 모드
   *   feeRatePct: 0.015,                        // 편도 수수료율(%)
   *   investor: 'minor' | 'major',
   *   holdingUnder1y: bool,                     // 대주주: 1년 미만 보유(중소기업 외 법인) → 30%
   *   useBasic: bool
   * }
   */
  function calcDomestic(inp) {
    inp = inp || {};
    var market = MARKETS[inp.market] ? inp.market : 'kospi';
    var m = MARKETS[market];
    var inputMode = inp.inputMode === 'amount' ? 'amount' : 'unit';
    var qty = Math.max(0, n(inp.qty)), buyPrice = Math.max(0, n(inp.buyPrice)), sellPrice = Math.max(0, n(inp.sellPrice));
    var buyAmount, sellAmount;
    if (inputMode === 'unit') {
      buyAmount = Math.round(buyPrice * qty);
      sellAmount = Math.round(sellPrice * qty);
    } else {
      buyAmount = Math.round(Math.max(0, n(inp.buyAmount)));
      sellAmount = Math.round(Math.max(0, n(inp.sellAmount)));
    }
    var feeRatePct = Math.max(0, n(inp.feeRatePct));
    var feeBuy = Math.round(buyAmount * feeRatePct / 100);
    var feeSell = Math.round(sellAmount * feeRatePct / 100);
    var fee = feeBuy + feeSell;
    var transferTax = Math.round(sellAmount * m.taxRate);
    var agTax = Math.round(sellAmount * m.agTaxRate);
    var tradeCost = fee + transferTax + agTax;
    var investor = inp.investor === 'major' ? 'major' : 'minor';
    var holdingUnder1y = !!inp.holdingUnder1y;
    var useBasic = inp.useBasic !== false;
    var gain = sellAmount - buyAmount - fee - transferTax - agTax;
    var deduction = 0, taxable = 0, incomeTax = 0, localTax = 0, rateText = '', bracketRate = null, flatRate = null;

    if (investor === 'major') {
      if (gain > 0) {
        deduction = useBasic ? Math.min(BASIC_DEDUCTION, gain) : 0;
        taxable = Math.max(0, gain - deduction);
        if (holdingUnder1y) {
          flatRate = 30;
          incomeTax = floor10(taxable * 0.30);
          rateText = '1년 미만 보유(중소기업 외 법인) 30%';
        } else if (taxable <= 300000000) {
          bracketRate = 20;
          incomeTax = floor10(taxable * 0.20);
          rateText = '20% (과세표준 3억 이하)';
        } else {
          bracketRate = 25;
          incomeTax = floor10(60000000 + (taxable - 300000000) * 0.25);
          rateText = '6,000만원 + 3억 초과분 × 25%';
        }
        localTax = floor10(incomeTax * LOCAL_RATE);
      }
    }
    var totalTax = fee + transferTax + agTax + incomeTax + localTax; // 매도 후 부담 총액(수수료 포함)
    var netProfit = sellAmount - buyAmount - totalTax;               // 매도 후 순수익
    return {
      market: market, marketName: m.name, inputMode: inputMode, qty: qty, buyPrice: buyPrice, sellPrice: sellPrice,
      buyAmount: buyAmount, sellAmount: sellAmount, fee: fee, feeBuy: feeBuy, feeSell: feeSell, feeRatePct: feeRatePct,
      transferTaxRate: m.taxRate, agTaxRate: m.agTaxRate, transferTax: transferTax, agTax: agTax,
      investor: investor, holdingUnder1y: holdingUnder1y, gain: gain, deduction: deduction, taxable: taxable,
      incomeTax: incomeTax, localTax: localTax, rateText: rateText, bracketRate: bracketRate, flatRate: flatRate,
      taxTotal: incomeTax + localTax, tradeCost: tradeCost, totalCost: totalTax, netProfit: netProfit,
      profitRate: buyAmount > 0 ? netProfit / buyAmount : 0
    };
  }

  /** 배당소득세 간단 계산: 14% + 지방 1.4% = 15.4% 원천징수 (2,000만원 초과 시 종합과세) */
  function calcDividend(amount) {
    var a = Math.max(0, Math.round(n(amount)));
    var incomeTax = floor10(a * 0.14);
    var localTax = floor10(incomeTax * LOCAL_RATE);
    return { amount: a, incomeTax: incomeTax, localTax: localTax, tax: incomeTax + localTax, net: a - incomeTax - localTax };
  }

  return {
    CONST: { BASIC_DEDUCTION: BASIC_DEDUCTION, LONG_RESIDENT_DEDUCTION: LONG_RESIDENT_DEDUCTION, HIGH_PRICE: HIGH_PRICE, LOCAL_RATE: LOCAL_RATE },
    BASE_BRACKETS: BASE_BRACKETS, MARKETS: MARKETS,
    helpers: { n: n, comma: comma, won: won, pct: pct, floor10: floor10, parseDate: parseDate, holdingInfo: holdingInfo, table1Rate: table1Rate, table2Rate: table2Rate, baseBracket: baseBracket, baseRateTax: baseRateTax },
    calcRealEstate: calcRealEstate,
    calcOverseas: calcOverseas,
    calcDomestic: calcDomestic,
    calcDividend: calcDividend
  };
});
