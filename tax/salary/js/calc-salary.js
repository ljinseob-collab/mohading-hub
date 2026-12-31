/* 모하딩 세금 계산기 — 연봉 실수령액 순수 계산 엔진 (DOM 없음)
 *
 * 2026년 vs 2027년 요율 (2026. 12. 31. 확인)
 *  - 국민연금(근로자)   2026 4.75%   → 2027 5.0%      (국민연금법 법률 제20903호 부칙 제4조)
 *  - 건강보험(근로자)   2026 3.595%  → 2027 3.595%    (7.19%의 1/2, 2027 동결)
 *  - 장기요양(건강보험료 대비) 2026 13.14% → 2027 13.90% (0.9448% → 0.9994%)
 *  - 고용보험 실업급여(근로자) 2026 0.9% → 2027 1.0%  (대통령령 제37053호)
 *  - 근로소득세: 소득세법 시행령 별표 2 간이세액표(개정 2026. 2. 27.) — 2027년 개정표 미고시
 *  - 지방소득세: 소득세의 10%
 *  - 국민연금 기준소득월액 상·하한: 2026.7.1.~2027.6.30. 적용분 659만 원 / 41만 원
 *  - 원 단위 미만 버림(절사). 월 급여 = 연봉 ÷ 12 (퇴직금 포함이면 ÷ 13).
 */
(function (root) {
  'use strict';

  var PENSION_MIN = 410000;
  var PENSION_MAX = 6590000;   // 2026.7.~2027.6. 기준소득월액 상한

  var RATES = {
    2026: { pension: [475, 10000], health: [719, 20000], ltc: [1314, 10000], emp: [9, 1000], label: '2026년' },
    2027: { pension: [500, 10000], health: [719, 20000], ltc: [1390, 10000], emp: [10, 1000], label: '2027년' }
  };

  var LIMITS = {
    meal: 200000,        // 식대: 월 20만 원 (소득세법 제12조 제3호 러목)
    car: 200000,         // 자가운전보조금: 월 20만 원 (소득세법 시행령 제12조 제3호)
    carePerChild: 200000,// 출산·보육수당: 6세 이하 자녀 1명당 월 20만 원 (소득세법 제12조 제3호 머목2)
    research: 200000,    // 연구보조비: 월 20만 원 (소득세법 시행령 제12조 제12호)
    maxDependents: 11
  };

  function num(v) {
    var n = Number(v);
    return isFinite(n) ? n : 0;
  }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  /** 비과세 항목별 법정 한도 적용 → 합산 월 비과세액 */
  function normalizeExempt(ex) {
    ex = ex || {};
    var meal = clamp(Math.round(num(ex.meal)), 0, LIMITS.meal);
    var car = clamp(Math.round(num(ex.car)), 0, LIMITS.car);
    var research = clamp(Math.round(num(ex.research)), 0, LIMITS.research);
    var careKids = clamp(Math.round(num(ex.careKids) || 1), 1, 4);
    var careMax = LIMITS.carePerChild * careKids;
    var care = clamp(Math.round(num(ex.care)), 0, careMax);
    var other = Math.max(0, Math.round(num(ex.other)));
    return {
      meal: meal, car: car, research: research,
      careKids: careKids, careMax: careMax, care: care,
      other: other,
      total: meal + car + research + care + other
    };
  }

  /** 간이세액표 세액 (자녀세액공제 반영 전, 원) */
  function tableAmount(taxable, dependents) {
    var T = root.WITHHOLDING_TABLE;
    if (!T || !T.rows || !T.rows.length) return 0;
    var dep = clamp(Math.round(num(dependents) || 1), 1, LIMITS.maxDependents);
    if (taxable < T.rows[0][0] * 1000) return 0;

    if (taxable >= 10000000) {
      var base = T.base10M[dep - 1];
      var excess = taxable - 10000000;
      if (excess <= 0) return base;
      if (excess <= 4000000) return base + Math.floor(excess * 0.98 * 0.35) + 25000;
      if (excess <= 18000000) return base + 1397000 + Math.floor(excess * 0.98 * 0.38);
      if (excess <= 20000000) return base + 6610600 + Math.floor(excess * 0.98 * 0.40);
      if (excess <= 35000000) return base + 7394600 + Math.floor(excess * 0.40);
      if (excess <= 77000000) return base + 13394600 + Math.floor(excess * 0.42);
      return base + 31034600 + Math.floor(excess * 0.45);
    }

    // 이진 탐색: from(천원)*1000 <= taxable < 다음 행 from*1000
    var rows = T.rows, lo = 0, hi = rows.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (rows[mid][0] * 1000 <= taxable) lo = mid; else hi = mid - 1;
    }
    return rows[lo][dep];
  }

  /** 8세 이상 20세 이하 자녀수별 세액공제 (별표 2 제3호) */
  function childCredit(children) {
    var T = root.WITHHOLDING_TABLE;
    var n = clamp(Math.round(num(children) || 0), 0, 8);
    if (!T || n <= 0) return 0;
    if (n === 1) return T.child1;
    if (n === 2) return T.child2;
    return T.child2 + T.child3plus * (n - 2);
  }

  /** 월 근로소득세 (간이세액표 − 자녀 공제, 원천징수 비율 반영) */
  function monthlyIncomeTax(taxable, dependents, children8to20, taxPct) {
    var amt = tableAmount(taxable, dependents) - childCredit(children8to20);
    if (amt < 0) amt = 0;
    var pct = clamp(num(taxPct) || 100, 80, 120);
    return Math.floor(amt * pct / 100);
  }

  /** 한 연도(2026 또는 2027) 계산 */
  function calcYear(annualSalary, exemptTotal, opts, year) {
    var r = RATES[year];
    var annual = Math.max(0, num(annualSalary));
    var divisor = opts.severanceIncluded ? 13 : 12;
    var monthlyGross = Math.round(annual / divisor);
    var taxable = Math.max(0, monthlyGross - exemptTotal);

    var pensionBase = taxable > 0 ? clamp(taxable, PENSION_MIN, PENSION_MAX) : 0;
    var pension = Math.floor(pensionBase * r.pension[0] / r.pension[1]);
    var health = Math.floor(taxable * r.health[0] / r.health[1]);
    var ltc = Math.floor(health * r.ltc[0] / r.ltc[1]);
    var emp = Math.floor(taxable * r.emp[0] / r.emp[1]);
    var incomeTax = monthlyIncomeTax(taxable, opts.dependents, opts.children8to20, opts.taxPct);
    var localTax = Math.floor(incomeTax / 10);

    var deductionTotal = pension + health + ltc + emp + incomeTax + localTax;
    var monthlyNet = monthlyGross - deductionTotal;

    return {
      year: year,
      annualSalary: annual,
      monthlyGross: monthlyGross,
      monthlyExempt: Math.min(exemptTotal, monthlyGross),
      taxable: taxable,
      pensionBase: pensionBase,
      pension: pension, health: health, ltc: ltc, emp: emp,
      incomeTax: incomeTax, localTax: localTax,
      deductionTotal: deductionTotal,
      monthlyNet: monthlyNet,
      annualNet: monthlyNet * 12
    };
  }

  /**
   * 전체 계산.
   * input = {
   *   annual: 2027년 연봉(세전), annual2026: 2026년 연봉(없으면 annual과 동일),
   *   severanceIncluded: bool, dependents: 1~11, children8to20: 0~, taxPct: 80|100|120,
   *   exempt: { meal, car, care, careKids, research, other }
   * }
   */
  function calcSalary(input) {
    input = input || {};
    var ex = normalizeExempt(input.exempt);
    var opts = {
      severanceIncluded: !!input.severanceIncluded,
      dependents: clamp(Math.round(num(input.dependents) || 1), 1, LIMITS.maxDependents),
      children8to20: clamp(Math.round(num(input.children8to20) || 0), 0, 8),
      taxPct: clamp(num(input.taxPct) || 100, 80, 120)
    };
    var annual2027 = Math.max(0, num(input.annual));
    var annual2026 = (input.annual2026 == null || input.annual2026 === '' || !(num(input.annual2026) > 0))
      ? annual2027 : num(input.annual2026);

    var y2026 = calcYear(annual2026, ex.total, opts, 2026);
    var y2027 = calcYear(annual2027, ex.total, opts, 2027);

    var diff = {
      pension: y2027.pension - y2026.pension,
      health: y2027.health - y2026.health,
      ltc: y2027.ltc - y2026.ltc,
      emp: y2027.emp - y2026.emp,
      incomeTax: y2027.incomeTax - y2026.incomeTax,
      localTax: y2027.localTax - y2026.localTax,
      deductionTotal: y2027.deductionTotal - y2026.deductionTotal,
      monthlyNet: y2027.monthlyNet - y2026.monthlyNet,
      annualNet: y2027.annualNet - y2026.annualNet
    };

    var salaryChanged = annual2027 !== annual2026;
    return {
      input: {
        annual2027: annual2027, annual2026: annual2026,
        salaryChanged: salaryChanged,
        severanceIncluded: opts.severanceIncluded,
        dependents: opts.dependents, children8to20: opts.children8to20, taxPct: opts.taxPct
      },
      exempt: ex,
      y2026: y2026, y2027: y2027, diff: diff
    };
  }

  root.SalaryCalc = {
    RATES: RATES, LIMITS: LIMITS,
    PENSION_MIN: PENSION_MIN, PENSION_MAX: PENSION_MAX,
    normalizeExempt: normalizeExempt,
    tableAmount: tableAmount,
    childCredit: childCredit,
    monthlyIncomeTax: monthlyIncomeTax,
    calcYear: calcYear,
    calcSalary: calcSalary
  };
})(typeof window !== 'undefined' ? window : globalThis);
