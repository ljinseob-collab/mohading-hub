/* 모하딩 세금 계산기 — 💼 2027 연봉 실수령액 계산기 (입력·표시)
 * 계산은 js/calc-salary.js 의 SalaryCalc.calcSalary() 가 담당합니다. */
(function () {
  'use strict';
  var C = window.SalaryCalc, UI = window.TaxUI, SHARE = window.TaxShare;

  var EXEMPT_ITEMS = [
    { key: 'meal', cb: 'ex-meal', inp: 'ex-meal-amt', max: 200000 },
    { key: 'car', cb: 'ex-car', inp: 'ex-car-amt', max: 200000 },
    { key: 'research', cb: 'ex-research', inp: 'ex-research-amt', max: 200000 }
  ];
  var CARE_MAX_UNIT = 200000;
  var SHARE_URL = 'https://mohading.com/tax/salary/';
  var SHARE_ICON = '<svg class="sh-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="10.6" x2="15.4" y2="6.4"/><line x1="8.6" y1="13.4" x2="15.4" y2="17.6"/></svg>';
  /* 결과 공유 버튼 + 팝오버(피파 랭크 카드 · 실수령액 표 카드 · 텍스트 요약) */
  var SHARE_ACTIONS_HTML = '<div class="res-actions">' +
    '<button type="button" class="share-btn" data-share="salary" aria-haspopup="true" aria-expanded="false" aria-controls="shareMenu">' + SHARE_ICON + '<span class="sh-txt">결과 공유</span></button>' +
    '<div class="share-menu" id="shareMenu" role="menu" aria-label="결과 공유 방법" hidden>' +
      '<button type="button" class="share-item primary" role="menuitem" data-share-action="rank"><span class="si-ico" aria-hidden="true">⚽</span><span class="si-txt"><b>피파 랭크 카드로 공유</b><small>나이대 6칸 스탯 · 1080×1350 카드 PNG</small></span></button>' +
      '<button type="button" class="share-item" role="menuitem" data-share-action="image"><span class="si-ico" aria-hidden="true">🖼️</span><span class="si-txt"><b>월 실수령액 표 카드로 공유</b><small>2026 vs 2027 비교표 카드 PNG</small></span></button>' +
      '<button type="button" class="share-item" role="menuitem" data-share-action="text"><span class="si-ico" aria-hidden="true">📋</span><span class="si-txt"><b>텍스트 요약 복사</b><small>금액 요약 + 기본 링크</small></span></button>' +
    '</div>' +
  '</div>';

  /* ── 연봉 상위 % 위치 — 1층(국세청 전체 통계)은 피파 랭크 카드 안에, 2층(이 계산기 익명 참여자 집계)은 카드 아래 미니 바로 분리 ── */
  var P = window.SalaryPercentile, AGE = window.SalaryAgePercentile;
  var PCT_API_URL = 'https://salary-percentile.ljinseob.workers.dev/';
  var PCT_STORE_KEY = 'mohading_salary_pct_v1';
  var PCT_MIN_TOTAL = 30;
  var comm = { loaded: false, ok: false, total: 0, buckets: {}, busy: false, msg: '', msgKind: '' };

  function storeGet() { try { return window.localStorage.getItem(PCT_STORE_KEY) || ''; } catch (e) { return ''; } }
  function storeSet(v) { try { window.localStorage.setItem(PCT_STORE_KEY, v); } catch (e) {} }
  /* 국세청 통계와 비교할 금액 = 총급여(연간 급여 − 비과세). 퇴직금 포함 연봉이면 월 급여×12 기준 */
  function grossOf(res) {
    try { return Math.max(0, Math.round(res.y2027.monthlyGross * 12 - res.exempt.total * 12)); }
    catch (e) { return 0; }
  }
  function canFetch() {
    if (typeof window.fetch !== 'function' || !P) return false;
    if (location.protocol === 'https:') return true;
    return /^(localhost|127\.0\.0\.1)$/.test(location.hostname);   // 로컬 테스트용 (file:// 열람은 조용히 건너뜀)
  }

  function mount() {
    var q = function (sel) { return document.querySelector(sel); };
    var form = q('#salForm');
    var els = {
      form: form,
      annual: q('#sal-annual'), annualKo: q('#sal-annual-ko'),
      diff2026: q('#sal-diff2026'), y2026Wrap: q('#sal-2026-wrap'),
      annual2026: q('#sal-annual-2026'), annual2026Ko: q('#sal-2026-ko'),
      exTotal: q('#sal-exempt-total'), exCount: q('#sal-exempt-count'),
      exCare: q('#ex-care'), exCareKids: q('#ex-care-kids'), exCareAmt: q('#ex-care-amt'),
      exOther: q('#ex-other-amt'),
      dep: q('#sal-dep'), kids: q('#sal-kids'),
      result: q('#salResult'), head: q('#salHead'), main: q('#salMain'), posHost: q('#salPosHost'),
      actions: q('#salActions'), brk: q('#salBreak'), mid: q('#salMid'), foot: q('#salFoot')
    };
    var state = { severance: 'excluded', taxPct: 100 };

    /* ── 비과세 입력 ── */
    function careMax() {
      return CARE_MAX_UNIT * Math.max(1, Math.round(UI.parseNum(els.exCareKids.value) || 1));
    }
    function eachExempt(fn) {
      EXEMPT_ITEMS.forEach(function (it) {
        var cb = q('#' + it.cb), inp = q('#' + it.inp);
        fn(it.key, cb, inp, it.max);
      });
    }
    function readInput() {
      var exempt = {
        meal: 0, car: 0, research: 0,
        careKids: Math.max(1, Math.round(UI.parseNum(els.exCareKids.value) || 1)), care: 0,
        other: UI.parseNum(els.exOther.value)
      };
      eachExempt(function (key, cb, inp) {
        if (cb.checked) exempt[key] = UI.parseNum(inp.value);
      });
      if (els.exCare.checked) exempt.care = UI.parseNum(els.exCareAmt.value);
      return {
        annual: UI.parseNum(els.annual.value),
        annual2026: els.diff2026.checked ? UI.parseNum(els.annual2026.value) : null,
        severanceIncluded: state.severance === 'included',
        dependents: Math.round(UI.parseNum(els.dep.value)) || 1,
        children8to20: Math.round(UI.parseNum(els.kids.value)) || 0,
        taxPct: state.taxPct,
        exempt: exempt
      };
    }

    /* ── 금액 표시 ── */
    function signed(n) {
      var v = Math.round(Number(n) || 0);
      return (v > 0 ? '+' : '') + UI.comma(v);
    }
    function pctText(num, den) {
      // [475,10000] → "4.75%", [719,20000] → "3.595%"
      var v = num / den * 100;
      return (Math.round(v * 1000) / 1000).toString() + '%';
    }
    function syncKo() {
      els.annualKo.textContent = UI.korAmount(UI.parseNum(els.annual.value));
      if (els.diff2026.checked) els.annual2026Ko.textContent = UI.korAmount(UI.parseNum(els.annual2026.value));
    }
    function syncExemptUI(res) {
      els.exTotal.textContent = UI.won(res.exempt.total);
      var n = 0;
      if (res.exempt.meal > 0) n++;
      if (res.exempt.car > 0) n++;
      if (res.exempt.care > 0) n++;
      if (res.exempt.research > 0) n++;
      if (res.exempt.other > 0) n++;
      els.exCount.textContent = n ? n + '개 적용' : '적용 없음';
    }
    function clampExemptInputs(res) {
      // blur 시점에 한도를 넘은 입력을 한도액으로 되돌림
      eachExempt(function (key, cb, inp, max) {
        var v = Math.max(0, Math.round(UI.parseNum(inp.value)));
        if (v > max) { inp.value = UI.comma(max); }
      });
      if (els.exCare.checked) {
        var mx = careMax();
        if (UI.parseNum(els.exCareAmt.value) > mx) els.exCareAmt.value = UI.comma(mx);
      }
      if (UI.parseNum(els.exOther.value) < 0) els.exOther.value = '0';
      void res;
    }

    /* ── 결과 그리기 ── */
    function deltaCell(d, kind) {
      var cls = 'd-flat';
      if (d !== 0) {
        if (kind === 'net') cls = d > 0 ? 'd-good' : 'd-bad';
        else cls = d > 0 ? 'd-bad' : 'd-good';
      }
      return '<td class="d ' + cls + '">' + (d === 0 ? '0' : signed(d)) + '</td>';
    }
    /* ── 연봉 상위 % 위치 블록 ── */
    function wonShort(n) {
      var man = Math.round((Number(n) || 0) / 10000);
      if (man >= 10000) {
        var eok = Math.floor(man / 10000), rest = man % 10000;
        return eok + '억' + (rest ? ' ' + UI.comma(rest) + '만' : '') + ' 원';
      }
      return UI.comma(man) + '만 원';
    }
    function barHtml(pct, aria) {
      var left = Math.max(1, Math.min(99, Number(pct) || 0));
      return '<div class="pos-bar" role="img" aria-label="' + UI.esc(aria) + '"><span class="pos-marker" style="left:' + left.toFixed(1) + '%"></span></div>' +
        '<div class="pos-scale" aria-hidden="true"><span>상위 0%</span><span>상위 50%</span><span>상위 100%</span></div>';
    }
    /* ── ⚽ 피파(FC온라인) 랭크 카드 — 전체 OVR·등급 + 나이대 6칸 스탯 ── */
    var CREST_SVG = '<svg class="rk-crest-svg" viewBox="0 0 64 76" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="rkCrestGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6d5"/><stop offset=".5" stop-color="#f5c84c"/><stop offset="1" stop-color="#9a6f18"/></linearGradient></defs>' +
      '<path d="M32 2.5 59 10.5V36c0 17-11.5 28.5-27 36C16.5 64.5 5 53 5 36V10.5Z" fill="#0a0c10" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>' +
      '<path d="M32 8.5 53.5 15v21c0 13.5-9 22.5-21.5 29C19.5 58.5 10.5 49.5 10.5 36V15Z" fill="none" stroke="currentColor" stroke-width="1.3" opacity=".8"/>' +
      '<path d="M32 18.5l4.3 8.8 9.7 1.3-7.1 6.8 1.7 9.7L32 40.5l-8.6 4.6 1.7-9.7-7.1-6.8 9.7-1.3z" fill="url(#rkCrestGold)"/>' +
      '<circle cx="18" cy="17" r="1.7" fill="currentColor"/><circle cx="46" cy="17" r="1.7" fill="currentColor"/>' +
      '</svg>';
    function rankModel(res) {
      var gross = grossOf(res);
      var monthly = gross / 12;
      var pct = P ? P.topPercent(gross) : 100;
      var tier = AGE ? AGE.tier(pct) : { key: 'ROOKIE', name: 'ROOKIE' };
      var cells = AGE ? AGE.ranks(monthly) : [];
      cells.push({ key: 'all', label: '전체', pct: pct, topText: P ? P.pctText(pct) : '', ovr: AGE ? AGE.ovr(pct) : 55 });
      return {
        gross: gross, monthly: monthly, pct: pct,
        topText: P ? P.pctText(pct) : '', ovr: AGE ? AGE.ovr(pct) : 55,
        tier: tier, cells: cells
      };
    }
    function rankCellHtml(c) {
      return '<div class="rk-stat' + (c.key === 'all' ? ' is-all' : '') + '" data-age="' + c.key + '">' +
        '<span class="rk-s-top"><span class="rk-s-name">' + UI.esc(c.label) + '</span><span class="rk-s-pct">' + UI.esc(c.topText) + '</span></span>' +
        '<span class="rk-s-bottom"><span class="rk-s-ovr">' + c.ovr + '</span><span class="rk-s-ovrlbl">OVR</span></span>' +
        '</div>';
    }
    function rankCardHtml(res) {
      if (!P || !AGE) return '';
      var m = rankModel(res);
      var h = '<div class="rk-wrap">' +
        '<section class="rk-card" id="salRankCard" data-tier="' + m.tier.key + '" aria-label="연봉 랭크 카드 — 전체 기준 ' + UI.esc(m.topText) + ', ' + UI.esc(m.tier.name) + ' 등급">' +
          '<div class="rk-head">' +
            '<div class="rk-ovr-box"><span class="rk-ovr" id="salRankOvr">' + m.ovr + '</span><span class="rk-ovr-lbl">OVR</span><span class="rk-ovr-sub">전체 종합 점수</span></div>' +
            '<div class="rk-crest">' + CREST_SVG + '<span class="rk-season">2027<small>SEASON</small></span></div>' +
          '</div>' +
          '<div class="rk-mid">' +
            '<div class="rk-tier" id="salRankTier">' + UI.esc(m.tier.name) + '</div>' +
            '<div class="rk-overall" id="salRankOverall">전체 기준 <b>' + UI.esc(m.topText) + '</b></div>' +
            '<div class="rk-pay" id="salRankPay">연봉 ' + UI.esc(wonShort(res.input.annual2027)) + ' · 월 실수령 ' + UI.won(res.y2027.monthlyNet) + '</div>' +
          '</div>' +
          '<div class="rk-stats" id="salRankStats">' + m.cells.map(rankCellHtml).join('') + '</div>' +
          '<div class="rk-foot"><span>모하딩 SALARY RANK</span><span>2024년 12월 임금근로일자리 소득 · 국세청 총급여 기준</span></div>' +
        '</section>' +
      '</div>';
      return h;
    }
    /* 2층: 이 계산기 입력자(익명 참여자) 기준 — 랭크 카드와 섞지 않고 아래 미니 바로 분리 */
    function posHtml(res) {
      if (!P) return '';
      void res;
      var gross = grossOf(res);
      var idx = P.bucketIndex(gross);
      var h = '<div class="pos-box pos-mini" id="salPos">';
      h += '<div class="pos-row" data-pos="calc">' +
        '<div class="pos-head"><span class="pos-tag calc">이 계산기 입력자 기준</span>';
      if (comm.ok) {
        var hp = P.histPercent(comm.buckets, idx);
        var total = hp ? hp.total : (comm.total || 0);
        if (total >= PCT_MIN_TOTAL && hp && hp.pct != null) {
          var ht = P.histText(hp.pct);
          h += '<span class="pos-val" id="salPosCalcVal">' + UI.esc(ht) + '</span></div>' +
            '<div class="pos-sub">' + UI.comma(total) + '명 참여 · 500만 원 단위 익명 집계</div>' +
            barHtml(hp.pct, '이 계산기 입력자 기준 ' + ht);
        } else if (total > 0) {
          h += '<span class="pos-val" id="salPosCalcVal">현재 ' + UI.comma(total) + '명 참여</span></div>' +
            '<div class="pos-sub">(30명 이상부터 상위 % 표시) · 500만 원 단위 익명 집계</div>';
        } else {
          h += '<span class="pos-val" id="salPosCalcVal">아직 참여자 없음</span></div>' +
            '<div class="pos-sub">첫 번째로 참여해 보세요 · 500만 원 단위 익명 집계</div>';
        }
      } else {
        h += '<span class="pos-val wait" id="salPosCalcVal">집계 준비 중</span></div>' +
          '<div class="pos-sub">참여자가 모이면 이 계산기 입력자 기준 위치를 보여 줍니다</div>';
      }
      h += '</div>';
      // 참여 버튼 — 눌렀을 때만 1회 전송(입력 중 자동 전송 없음)
      h += '<div class="pos-act">' +
        '<button type="button" class="pos-join" id="salPosJoin"' + (comm.busy ? ' disabled' : '') + '>' + (comm.busy ? '참여 중…' : '내 위치 비교·참여하기') + '</button>' +
        (comm.msg ? '<span class="pos-msg ' + (comm.msgKind || '') + '" id="salPosMsg">' + UI.esc(comm.msg) + '</span>'
          : '<span class="pos-msg" id="salPosMsg">구간만 익명 집계 · IP·정확한 금액 저장 안 함</span>') +
        '</div>';
      h += '</div>';
      return h;
    }
    function posExtra(res) {
      if (!P) return null;
      var gross = grossOf(res);
      var lab = P.label(gross);
      var extra = { nts: { text: lab.text, pct: lab.pct } };
      if (comm.ok && comm.total >= PCT_MIN_TOTAL) {
        var hp = P.histPercent(comm.buckets, P.bucketIndex(gross));
        if (hp && hp.pct != null) extra.calc = { text: P.histText(hp.pct), total: hp.total };
      }
      return extra;
    }
    function pctLoad() {
      if (!canFetch()) return;
      window.fetch(PCT_API_URL, { method: 'GET', cache: 'no-store', credentials: 'omit' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          if (j && j.ok) { comm.ok = true; comm.total = j.total || 0; comm.buckets = j.buckets || {}; }
          else { comm.ok = false; }
          comm.loaded = true;
          update();
        })
        .catch(function () { comm.ok = false; comm.loaded = true; update(); });
    }
    function pctJoin() {
      if (comm.busy || !P) return;
      var res = lastRes || C.calcSalary(lastInp || readInput());
      var key = P.bucketOf(grossOf(res));
      if (storeGet() === key) {
        comm.msg = '이미 이 기기에서 참여한 구간이에요'; comm.msgKind = 'muted';
        update();
        return;
      }
      if (!canFetch()) {
        comm.msg = '지금은 집계 서버에 연결할 수 없어요'; comm.msgKind = 'err';
        update();
        return;
      }
      comm.busy = true; comm.msg = '참여 중…'; comm.msgKind = 'muted';
      update();
      window.fetch(PCT_API_URL, {
        method: 'POST', cache: 'no-store', credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bucket: key })
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (j) {
          comm.busy = false;
          if (j && j.ok) {
            comm.ok = true; comm.total = j.total || 0; comm.buckets = j.buckets || {};
            comm.msg = '참여 완료 — 익명으로 구간만 집계했어요'; comm.msgKind = 'ok';
            storeSet(key);
          } else {
            comm.msg = '지금은 집계 서버에 연결할 수 없어요'; comm.msgKind = 'err';
          }
          update();
        })
        .catch(function () {
          comm.busy = false;
          comm.msg = '지금은 집계 서버에 연결할 수 없어요'; comm.msgKind = 'err';
          update();
        });
    }

    function row(label, sub, a, b, d, kind, cls) {
      return '<tr' + (cls ? ' class="' + cls + '"' : '') + '><th>' + label +
        (sub ? '<small>' + sub + '</small>' : '') + '</th><td>' + UI.comma(a) + '</td><td>' + UI.comma(b) + '</td>' + deltaCell(d, kind) + '</tr>';
    }

    function render(res) {
      var a = res.y2026, b = res.y2027, d = res.diff, inp = res.input;
      var r26 = C.RATES[2026], r27 = C.RATES[2027];
      var netDown = d.monthlyNet < 0;
      /* 결과를 6개 조각으로 나눠 각 자리에 그린다(같은 조각은 내용이 같으면 다시 그리지 않음).
       *   #salHead   — 배지 + 2027년 월 예상 실수령액 헤더        (PC 왼쪽 결과 카드 첫 조각 / 모바일 두 번째)
       *   #salBreak  — 2026년·2027년 항목별 비교표               (PC 왼쪽 결과 카드 가운데 / 모바일 비교표 자리)
       *   #salMid    — 💡 한 줄 요약 + 참고사항                   (PC 왼쪽 결과 카드 마지막 / 모바일 요약·참고사항 자리)
       *   #salMain   — ⚽ 피파 랭크 카드                          (PC 오른쪽 열 단독 / 모바일 랭크 카드 자리)
       *   #salPosHost— 이 계산기 입력자 기준 참여자 바 + #salActions 결과 공유 버튼 (PC 오른쪽 카드 / 모바일 참여자·공유 자리)
       *   #salFoot   — 모의 계산 고지 한 줄                       (PC 오른쪽 맨 아래 / 모바일 맨 아래)
       * 자리 이동은 CSS grid-template-areas(PC)·order(모바일)가 맡고 DOM 은 그대로 둔다(중복 렌더 없음). */
      var headHtml = '';

      headHtml += '<div class="badges">';
      headHtml += '<span class="badge">2027년 확정 요율</span>';
      if (inp.salaryChanged) headHtml += '<span class="badge muted">연봉 변경 반영</span>';
      headHtml += '<span class="badge ' + (netDown ? 'heavy' : (d.monthlyNet > 0 ? 'ok' : 'muted')) + '">2026년 대비 월 ' + signed(d.monthlyNet) + '원</span>';
      headHtml += '</div>';

      headHtml += '<p class="res-label">2027년 월 예상 실수령액</p>';
      headHtml += '<p class="res-big">' + UI.comma(b.monthlyNet) + '<span>원</span></p>';
      headHtml += '<p class="res-sub">연 실수령액 <b>' + UI.won(b.annualNet) + '</b> · 2026년 대비 월 <b class="' + (netDown ? 'tx-bad' : (d.monthlyNet > 0 ? 'tx-good' : '')) + '">' + signed(d.monthlyNet) + '원</b></p>';

      var mainHtml = rankCardHtml(res);
      var posHostHtml = posHtml(res);

      /* 항목별 비교표 */
      var breakHtml = '<p class="break-title">2026년 · 2027년 항목별 비교</p>';
      breakHtml += '<div class="cmp-scroll"><table class="cmp-table">';
      breakHtml += '<caption class="sr-only">2026년과 2027년 실수령액 항목별 비교</caption>';
      breakHtml += '<thead><tr><th scope="col">항목</th><th scope="col">2026년</th><th scope="col">2027년</th><th scope="col">증감</th></tr></thead><tbody>';
      breakHtml += row('국민연금', pctText(r26.pension[0], r26.pension[1]) + ' → ' + pctText(r27.pension[0], r27.pension[1]), a.pension, b.pension, d.pension, 'ded');
      breakHtml += row('건강보험', pctText(r26.health[0], r26.health[1]) + ' → ' + pctText(r27.health[0], r27.health[1]), a.health, b.health, d.health, 'ded');
      breakHtml += row('장기요양', pctText(r26.ltc[0], r26.ltc[1]) + ' → ' + pctText(r27.ltc[0], r27.ltc[1]) + ' <i>(건보 대비)</i>', a.ltc, b.ltc, d.ltc, 'ded');
      breakHtml += row('고용보험', pctText(r26.emp[0], r26.emp[1]) + ' → ' + pctText(r27.emp[0], r27.emp[1]), a.emp, b.emp, d.emp, 'ded');
      breakHtml += row('소득세', '간이세액 ' + inp.taxPct + '%', a.incomeTax, b.incomeTax, d.incomeTax, 'ded');
      breakHtml += row('지방소득세', '소득세의 10%', a.localTax, b.localTax, d.localTax, 'ded');
      breakHtml += '<tr class="r-sub"><th>공제 합계</th><td>' + UI.comma(a.deductionTotal) + '</td><td>' + UI.comma(b.deductionTotal) + '</td>' + deltaCell(d.deductionTotal, 'ded') + '</tr>';
      breakHtml += '<tr class="r-net"><th>월 실수령액</th><td>' + UI.comma(a.monthlyNet) + '</td><td>' + UI.comma(b.monthlyNet) + '</td>' + deltaCell(d.monthlyNet, 'net') + '</tr>';
      breakHtml += '<tr class="r-annual"><th>연 실수령액<small>증감은 연간</small></th><td>' + UI.comma(a.annualNet) + '</td><td>' + UI.comma(b.annualNet) + '</td>' + deltaCell(d.annualNet, 'net') + '</tr>';
      breakHtml += '</tbody></table></div>';

      breakHtml += '<p class="cmp-note">월 급여(세전) ' + UI.won(b.monthlyGross) + ' · 월 비과세 ' + UI.won(b.monthlyExempt) +
        ' · 과세 월급 ' + UI.won(b.taxable) + ' · 부양가족 ' + inp.dependents + '명' +
        (inp.children8to20 ? ' · 8~20세 자녀 ' + inp.children8to20 + '명' : '') + '</p>';

      var midHtml = '';

      // 한 줄 요약
      var tip;
      if (inp.salaryChanged) {
        var salDiff = inp.annual2027 - inp.annual2026;
        tip = '2026년 연봉 ' + UI.won(inp.annual2026) + ' → 2027년 연봉 ' + UI.won(inp.annual2027) +
          ' (' + signed(salDiff) + '원)과 요율 변경을 함께 반영했습니다.';
      } else if (d.monthlyNet < 0) {
        tip = '연봉이 같으면 2027년에는 국민연금·고용보험·장기요양 요율이 올라 월 ' + UI.comma(-d.monthlyNet) +
          '원(연 ' + UI.comma(-d.annualNet) + '원) 덜 받습니다.';
      } else if (d.monthlyNet > 0) {
        tip = '연봉이 같을 때 2027년 실수령액이 월 ' + UI.comma(d.monthlyNet) + '원 늘어납니다.';
      } else {
        tip = '연봉이 같으면 2027년 실수령액은 2026년과 같습니다.';
      }
      midHtml += '<div class="tips"><p class="tips-lead"><span class="tips-tag">💡</span><span>' + UI.esc(tip) + '</span></p></div>';

      // 참고사항
      var notes = [];
      if (b.pensionBase >= C.PENSION_MAX) notes.push('국민연금은 기준소득월액 상한 ' + UI.won(C.PENSION_MAX) + ' 기준으로 계산했습니다(2026.7~2027.6 적용).');
      if (b.taxable > 0 && b.taxable < C.PENSION_MIN) notes.push('국민연금은 기준소득월액 하한 ' + UI.won(C.PENSION_MIN) + ' 기준으로 계산했습니다.');
      if (b.taxable > 10000000) notes.push('월 급여 1,000만 원 초과 구간의 소득세는 간이세액표 제6호 공식으로 계산했습니다.');
      if (res.exempt.total > 0) notes.push('비과세 ' + UI.won(res.exempt.total) + '을 뺀 과세 월급에 4대보험과 소득세를 적용했습니다.');
      if (inp.severanceIncluded) notes.push('퇴직금 포함 연봉이라 월 급여를 연봉 ÷ 13으로 계산했습니다. 퇴직금은 퇴직 시 별도로 받으므로 연 실수령액에는 넣지 않았습니다.');
      notes.push('2027년 개정 간이세액표는 아직 고시 전이라 2026. 2. 27. 개정 표를 그대로 적용했습니다.');
      notes.push('보험료·세액은 원 단위 미만을 버림(절사)했습니다.');
      midHtml += '<details class="res-notes"><summary>참고사항 <em>' + notes.length + '</em></summary><ul>' +
        notes.map(function (t) { return '<li>' + UI.esc(t) + '</li>'; }).join('') + '</ul></details>';

      var actionsHtml = SHARE_ACTIONS_HTML;

      var footHtml = '<p class="disclaimer">모의 계산 참고용 · 실제 금액은 회사 급여 규정과 연말정산에 따라 달라질 수 있습니다</p>';
      // 같은 내용이면 다시 그리지 않는다 — 입력칸 blur로 공유 버튼을 누른 순간 클릭이 사라지는 것을 막는다
      if (headHtml !== lastHeadHtml) { els.head.innerHTML = headHtml; lastHeadHtml = headHtml; }
      if (mainHtml !== lastMainHtml) { els.main.innerHTML = mainHtml; lastMainHtml = mainHtml; }
      if (posHostHtml !== lastPosHtml) { els.posHost.innerHTML = posHostHtml; lastPosHtml = posHostHtml; }
      if (actionsHtml !== lastActionsHtml) { els.actions.innerHTML = actionsHtml; lastActionsHtml = actionsHtml; }
      if (breakHtml !== lastBreakHtml) { els.brk.innerHTML = breakHtml; lastBreakHtml = breakHtml; }
      if (midHtml !== lastMidHtml) { els.mid.innerHTML = midHtml; lastMidHtml = midHtml; }
      if (footHtml !== lastFootHtml) { els.foot.innerHTML = footHtml; lastFootHtml = footHtml; }
    }

    var lastHeadHtml = '', lastMainHtml = '', lastPosHtml = '', lastActionsHtml = '';
    var lastBreakHtml = '', lastMidHtml = '', lastFootHtml = '';

    var lastRes = null;
    var lastInp = null;
    function update() {
      var inp = readInput();
      var res = C.calcSalary(inp);
      lastRes = res;
      lastInp = inp;
      syncKo();
      syncExemptUI(res);
      render(res);
    }

    /* ── 결과 공유 (요약 텍스트 — 금액은 URL에 넣지 않고 기본 주소만 붙인다) ── */
    function kor(v) {
      var n = Math.round(Number(v) || 0);
      if (!n) return '0원';
      return UI.korAmount(n).replace(/\s*원$/, ' 원');
    }
    function shareSummary() {
      var inp = lastInp || readInput();
      var res = lastRes || C.calcSalary(inp);
      var a = res.y2026, b = res.y2027, d = res.diff, ri = res.input;
      var L = [];
      L.push('[2027 연봉 실수령액 계산 결과]');
      var who = [ri.severanceIncluded ? '퇴직금 포함' : '퇴직금 별도'];
      if (res.exempt.total > 0) who.push('비과세 월 ' + kor(res.exempt.total));
      who.push('가족 ' + ri.dependents + '명');
      if (ri.children8to20 > 0) who.push('8~20세 자녀 ' + ri.children8to20 + '명');
      if (ri.taxPct !== 100) who.push('간이세액 ' + ri.taxPct + '%');
      if (ri.salaryChanged) {
        L.push('연봉 2026년 ' + kor(ri.annual2026) + ' → 2027년 ' + kor(ri.annual2027) + ' (' + who.join(' · ') + ')');
      } else {
        L.push('연봉 ' + kor(ri.annual2027) + ' (' + who.join(' · ') + ')');
      }
      L.push('2026년: 월 ' + UI.won(a.monthlyNet) + ' (연 ' + UI.won(a.annualNet) + ')');
      L.push('2027년: 월 ' + UI.won(b.monthlyNet) + ' (연 ' + UI.won(b.annualNet) + ')');
      if (d.monthlyNet === 0 && d.annualNet === 0) L.push('변화: 없음');
      else L.push('변화: 월 ' + signed(d.monthlyNet) + '원 (연 ' + signed(d.annualNet) + '원)');
      L.push(SHARE_URL);
      return L.join('\n');
    }
    // 결과 공유: 팝오버 메뉴 → 이미지 카드(PNG) 공유/저장 또는 텍스트 요약 복사
    SHARE.bindMenu(els.result, {
      buildRankCard: function () {
        var res = lastRes || C.calcSalary(lastInp || readInput());
        return window.SalaryShareCard.buildRank(res);
      },
      rankFilename: function () { return 'mohading-salary-rank-card.png'; },
      buildCard: function () {
        var res = lastRes || C.calcSalary(lastInp || readInput());
        return window.SalaryShareCard.build(res, posExtra(res));
      },
      summary: shareSummary,
      filename: function () { return 'mohading-salary-card.png'; },
      shareUrl: (window.SalaryShareCard && window.SalaryShareCard.shareUrl) || SHARE_URL
    });

    /* ── 이벤트: 연봉 입력 ── */
    function bindMoney(input, koFn) {
      input.addEventListener('input', function () { UI.formatMoneyInput(input); if (koFn) koFn(); update(); });
      input.addEventListener('blur', function () { UI.formatMoneyInput(input); if (koFn) koFn(); update(); });
    }
    bindMoney(els.annual, syncKo);
    bindMoney(els.annual2026, syncKo);

    form.addEventListener('click', function (e) {
      var addBtn = e.target.closest('.chip[data-add]');
      if (addBtn) {
        var t = document.getElementById(addBtn.getAttribute('data-target'));
        if (t) {
          var v = Math.max(0, UI.parseNum(t.value) + Number(addBtn.getAttribute('data-add')));
          t.value = v ? UI.comma(v) : '0';
          update();
        }
        return;
      }
      var clrBtn = e.target.closest('.chip[data-clear]');
      if (clrBtn) {
        var t2 = document.getElementById(clrBtn.getAttribute('data-clear'));
        if (t2) { t2.value = '0'; update(); }
        return;
      }
    });

    els.diff2026.addEventListener('change', function () {
      els.y2026Wrap.hidden = !els.diff2026.checked;
      if (els.diff2026.checked && !UI.parseNum(els.annual2026.value)) {
        els.annual2026.value = els.annual.value;
      }
      update();
    });

    /* ── 이벤트: 비과세 항목 ── */
    eachExempt(function (key, cb, inp, max) {
      cb.addEventListener('change', function () {
        inp.disabled = !cb.checked;
        if (cb.checked && !UI.parseNum(inp.value)) inp.value = UI.comma(max);
        update();
      });
      inp.addEventListener('input', function () { UI.formatMoneyInput(inp); update(); });
      inp.addEventListener('blur', function () { UI.formatMoneyInput(inp); clampExemptInputs(lastRes); update(); });
    });
    els.exCare.addEventListener('change', function () {
      els.exCareAmt.disabled = !els.exCare.checked;
      if (els.exCare.checked && !UI.parseNum(els.exCareAmt.value)) els.exCareAmt.value = UI.comma(careMax());
      update();
    });
    els.exCareKids.addEventListener('change', function () {
      if (els.exCare.checked) els.exCareAmt.value = UI.comma(careMax());
      update();
    });
    els.exCareAmt.addEventListener('input', function () { UI.formatMoneyInput(els.exCareAmt); update(); });
    els.exCareAmt.addEventListener('blur', function () { UI.formatMoneyInput(els.exCareAmt); clampExemptInputs(lastRes); update(); });
    els.exOther.addEventListener('input', function () { UI.formatMoneyInput(els.exOther); update(); });
    els.exOther.addEventListener('blur', function () { UI.formatMoneyInput(els.exOther); update(); });

    /* ── 이벤트: 세그먼트 ── */
    form.querySelectorAll('[data-seg]').forEach(function (seg) {
      seg.addEventListener('click', function (e) {
        var b = e.target.closest('.seg-btn');
        if (!b || !seg.contains(b)) return;
        Array.prototype.forEach.call(seg.querySelectorAll('.seg-btn'), function (x) {
          x.classList.toggle('on', x === b);
          x.setAttribute('aria-checked', x === b ? 'true' : 'false');
        });
        var name = seg.getAttribute('data-seg'), val = b.getAttribute('data-val');
        if (name === 'severance') state.severance = val;
        if (name === 'pct') state.taxPct = Number(val) || 100;
        update();
      });
    });

    [els.dep, els.kids].forEach(function (x) {
      x.addEventListener('change', update);
    });

    // 참여 버튼(결과 카드가 다시 그려져도 살아남도록 위임)
    els.result.addEventListener('click', function (e) {
      var t = e.target;
      if (t && t.closest && t.closest('#salPosJoin')) pctJoin();
    });

    // 초기 표시
    els.exOther.value = '0';
    update();
    pctLoad();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
