/* 모하딩 세금 계산기 — ⚽ 연봉 나이대 랭크(피파 스타일 OVR·상위 %) 통계
 *
 *  출처 (1차 공식 통계 · 추정으로 지어낸 숫자 없음)
 *   · 국가데이터처 「2024년 임금근로일자리 소득(보수) 결과」 (2026. 2. 23. 발표)
 *       - 보도자료 본문 9쪽 「연령대별평균소득 및 소득분포」: 19세 이하·20대·30대·40대·50대·60대·70세 이상의
 *         평균소득(만원)과 10개 소득구간별 근로자 비율(%) (2024년 12월 한 달 세전 보수 기준)
 *       - 통계표 7 「연령별 소득」: 5세 단위(20~24 … 65~69, 70세 이상) 평균·중위소득과 소득구간별 비율
 *       - 전체(2024년 12월): 평균 375만원 · 중위 288만원
 *       - 원문: https://mods.go.kr/board.es?act=view&bid=11113&list_no=443648&mid=a10301010000
 *   · 국가데이터처 「2024년 일자리행정통계 결과」 (2025. 12. 11. 발표) 본문 18쪽
 *       - 종사상지위별·연령별 임금근로일자리 수(만 개): 19세 이하 12 · 20대 310 · 30대 468 · 40대 493 ·
 *         50대 501 · 60대 293 · 70세 이상 97 (합계 2,175만 개)
 *       - '60대+' 칸은 60대·70세 이상 두 분포를 이 임금근로일자리 수(293 : 97)로 가중 평균해 만들었다.
 *       - 원문: https://mods.go.kr/board.es?act=view&bid=11113&list_no=442345&mid=a10301010000
 *
 *  소득구간 (2024년 12월 세전 월 보수, 만원):
 *     85 미만 | 85~150 | 150~250 | 250~350 | 350~450 | 450~550 | 550~650 | 650~800 | 800~1,000 | 1,000 이상
 *
 *  계산 방법 (정직한 구분 — 공표 수치는 위 표 그대로, 구간 안은 통계적 가정으로 보간)
 *   1) 공표 값: 각 나이대의 소득구간별 비율(%)과 평균소득. 비율 합계는 반올림 때문에 99.9~100.1 이라 합으로 나눠 쓴다.
 *   2) 구간 안(닫힌 9개 구간): 소득이 구간 안에 균등하게 분포한다고 보고 선형 보간한다.
 *        예) 250~350만원 구간 비율이 31.4%이고 300만원이면, 구간 위쪽 절반(50%)만 이 사람보다 많다고 본다.
 *   3) 1,000만원 이상(열린 구간): 파레토 꼬리 P(X≥x) = p_top × (1,000/x)^α 로 본다.
 *        α는 그 나이대의 발표 평균소득과 구간별 비율이 서로 맞도록 역산한다
 *        (닫힌 구간은 위 2)의 중간값으로 평균을 계산하고, 남는 평균을 1,000만원 이상 구간의 평균으로 놓음).
 *   4) 전체 칸은 이 파일이 아니라 js/percentile-data.js(국세청 근로소득 백분위 109구간)를 쓴다.
 *
 *  한계 (UI 출처 아코디언에도 같은 내용을 적는다)
 *   · 2024년 12월 '한 달' 세전 보수라서 상여금이 몰린 달·연봉÷12 와 차이가 날 수 있고,
 *     사람이 아니라 일자리 단위(한 사람이 두 곳이면 두 일자리)이며, 출장비·유류비 같은 실비 비과세는 빠져 있다.
 *   · 구간이 10개뿐이라 같은 구간 안의 ± 수만원 차이는 순위가 비슷하게 나온다.
 *
 *  OVR 점수(50~99) — 상위 %를 로그 눈금에서 아래 표 사이 선형 보간 후 반올림:
 *      상위 0.1% → 99 · 1% → 96 · 5% → 92 · 10% → 89 · 20% → 85 · 30% → 81 ·
 *      50% → 75 · 70% → 69 · 90% → 62 · 100% → 55   (0.1% 미만은 99, 100% 이상은 55)
 *  등급(전체 기준 상위 %) — 상위 1% 이내 ICON · 5% 이내 WORLD CLASS · 15% 이내 GOLD ·
 *      35% 이내 SILVER · 65% 이내 BRONZE · 그 외 ROOKIE
 */
(function () {
  'use strict';

  var DATA_YEAR = 2024;
  var SOURCE_NAME = '국가데이터처 「2024년 임금근로일자리 소득(보수) 결과」';
  var SOURCE_DATE = '2026. 2. 23.';
  var SOURCE_URL = 'https://mods.go.kr/board.es?act=view&bid=11113&list_no=443648&mid=a10301010000';
  var JOBS_NAME = '국가데이터처 「2024년 일자리행정통계 결과」';
  var JOBS_URL = 'https://mods.go.kr/board.es?act=view&bid=11113&list_no=442345&mid=a10301010000';

  /* 소득구간 경계(만원) — 마지막 구간(1,000만원 이상)은 위쪽이 열려 있다 */
  var LO = [0, 85, 150, 250, 350, 450, 550, 650, 800, 1000];
  var HI = [85, 150, 250, 350, 450, 550, 650, 800, 1000];
  var MID = [42.5, 117.5, 200, 300, 400, 500, 600, 725, 900];   /* 닫힌 9개 구간의 중간값(만원) */

  /* [85미만, 85~150, 150~250, 250~350, 350~450, 450~550, 550~650, 650~800, 800~1,000, 1,000이상] (%) */
  var RAW = {
    '20': { pct: [13, 7.1, 25.8, 31.4, 13, 4.7, 2.3, 1.8, 0.6, 0.2], avg: 271 },
    '30': { pct: [5.5, 4.3, 15.6, 25.2, 19.5, 12.2, 6.4, 5.2, 3.4, 2.6], avg: 397 },
    '40': { pct: [6.9, 6.2, 16.8, 16.2, 12.1, 10.9, 9.5, 8.9, 5.5, 7], avg: 469 },
    '50': { pct: [9.6, 8.9, 21, 17.1, 9.1, 6.8, 5.4, 8.2, 6, 7.8], avg: 445 },
    '60': { pct: [16.2, 15.4, 29.5, 17.4, 6.9, 4.3, 2.6, 2.7, 2.2, 2.8], avg: 293 },
    '70': { pct: [48.6, 14.5, 22.7, 7.2, 2.1, 1.3, 0.7, 0.8, 0.6, 1.5], avg: 165 },
  };
  /* 60대+ = 60대·70세 이상을 임금근로일자리 수(만 개) 293 : 97 로 가중 평균 */
  var W60 = 293, W70 = 97;
  var P60 = RAW['60'].pct, P70 = RAW['70'].pct;
  var P60P = [];
  for (var wi = 0; wi < 10; wi++) P60P.push(Math.round((P60[wi] * W60 + P70[wi] * W70) / (W60 + W70) * 100) / 100);
  var AVG60P = Math.round((RAW['60'].avg * W60 + RAW['70'].avg * W70) / (W60 + W70) * 10) / 10;

  /* 6칸 표준: 20대 · 30대 · 40대 · 50대 · 60대+ (전체는 percentile-data.js) */
  var BANDS = [
    { key: '20', label: '20대', ages: '20~29세', avg: 271, pct: [13, 7.1, 25.8, 31.4, 13, 4.7, 2.3, 1.8, 0.6, 0.2], note: '' },
    { key: '30', label: '30대', ages: '30~39세', avg: 397, pct: [5.5, 4.3, 15.6, 25.2, 19.5, 12.2, 6.4, 5.2, 3.4, 2.6], note: '' },
    { key: '40', label: '40대', ages: '40~49세', avg: 469, pct: [6.9, 6.2, 16.8, 16.2, 12.1, 10.9, 9.5, 8.9, 5.5, 7], note: '' },
    { key: '50', label: '50대', ages: '50~59세', avg: 445, pct: [9.6, 8.9, 21, 17.1, 9.1, 6.8, 5.4, 8.2, 6, 7.8], note: '' },
    { key: '60', label: '60대+', ages: '60세 이상', avg: AVG60P, pct: P60P, note: '60대(가중 75.1%) + 70세 이상(24.9%)' },
  ];

  /* 나이대별 파레토 꼬리 지수 α — 발표 평균소득으로 역산 */
  function tailAlpha(avgMan, pct) {
    var sum = 0, i;
    for (i = 0; i < pct.length; i++) sum += pct[i];
    var part = 0;
    for (i = 0; i < 9; i++) part += pct[i] / sum * MID[i];
    var pTop = pct[9] / sum;
    var meanTop = (avgMan - part) / pTop;       // 1,000만원 이상 구간의 평균(만원)
    var r = meanTop / 1000;
    return r > 1.05 ? r / (r - 1) : 3;
  }
  var ALPHA = {};
  BANDS.forEach(function (b) { ALPHA[b.key] = tailAlpha(b.avg, b.pct); });

  function bandOf(key) {
    for (var i = 0; i < BANDS.length; i++) if (BANDS[i].key === key) return BANDS[i];
    return null;
  }

  /* 월 보수(원) → 그 나이대 안에서의 상위 % (0.05 ~ 100) */
  function topPercent(key, monthlyPay) {
    var b = bandOf(key);
    if (!b) return null;
    var s = Math.max(0, Number(monthlyPay) || 0) / 10000;      // 만원
    var sum = 0, i;
    for (i = 0; i < b.pct.length; i++) sum += b.pct[i];
    if (s >= 1000) return b.pct[9] / sum * 100 * Math.pow(1000 / Math.max(s, 1000), ALPHA[key]);
    var cum = 0;
    for (i = 0; i < 9; i++) {
      if (s < HI[i]) {
        var p = b.pct[i] / sum * 100;
        var above = 100 - cum - p;
        var within = (Math.max(s, LO[i]) - LO[i]) / (HI[i] - LO[i]);
        return Math.max(0.05, above + p * (1 - within));
      }
      cum += b.pct[i] / sum * 100;
    }
    return 0.05;
  }

  function trim2(v) { return String(Math.round(v * 100) / 100); }
  /* 상위 % → 표시 문구 (국세청 전체 기준 percentile-data.js 의 pctText 와 같은 규칙) */
  function pctText(p) {
    if (p <= 0.1) return '상위 0.1% 이내';
    if (p < 1) return '상위 약 ' + trim2(p) + '%';
    if (p < 10) return '상위 약 ' + (Math.round(p * 10) / 10) + '%';
    if (p < 99.5) return '상위 약 ' + Math.round(p) + '%';
    return '상위 99%+';
  }

  /* ── OVR 점수: 상위 % → 50~99 (로그 눈금 선형 보간) ── */
  var OVR_PCT = [0.1, 1, 5, 10, 20, 30, 50, 70, 90, 100];
  var OVR_VAL = [99, 96, 92, 89, 85, 81, 75, 69, 62, 55];
  function ovr(p) {
    var x = Number(p);
    if (!(x > 0)) return 99;
    if (x <= 0.1) return 99;
    if (x >= 100) return 55;
    var lx = Math.log(x) / Math.LN10, i;
    for (i = 0; i < OVR_PCT.length - 1; i++) {
      if (x <= OVR_PCT[i + 1]) {
        var l0 = Math.log(OVR_PCT[i]) / Math.LN10, l1 = Math.log(OVR_PCT[i + 1]) / Math.LN10;
        var v = OVR_VAL[i] + (OVR_VAL[i + 1] - OVR_VAL[i]) * (lx - l0) / (l1 - l0);
        return Math.max(50, Math.min(99, Math.round(v)));
      }
    }
    return 55;
  }

  /* ── 등급: 전체 기준 상위 % ── */
  var TIERS = [
    { key: 'ICON', name: 'ICON', ko: '아이콘', max: 1 },
    { key: 'WORLD_CLASS', name: 'WORLD CLASS', ko: '월드 클래스', max: 5 },
    { key: 'GOLD', name: 'GOLD', ko: '골드', max: 15 },
    { key: 'SILVER', name: 'SILVER', ko: '실버', max: 35 },
    { key: 'BRONZE', name: 'BRONZE', ko: '브론즈', max: 65 },
    { key: 'ROOKIE', name: 'ROOKIE', ko: '루키', max: 100 }
  ];
  function tier(p) {
    var x = Number(p);
    for (var i = 0; i < TIERS.length; i++) if (x <= TIERS[i].max) return TIERS[i];
    return TIERS[TIERS.length - 1];
  }

  /* 나이대 5칸 → [{key,label,ages,pct,topText,ovr}] (20·30·40·50·60대+ 순) */
  function ranks(monthlyPay) {
    return BANDS.map(function (b) {
      var p = topPercent(b.key, monthlyPay);
      return { key: b.key, label: b.label, ages: b.ages, pct: p, topText: pctText(p), ovr: ovr(p) };
    });
  }

  window.SalaryAgePercentile = {
    YEAR: DATA_YEAR, SOURCE_NAME: SOURCE_NAME, SOURCE_DATE: SOURCE_DATE, SOURCE_URL: SOURCE_URL,
    JOBS_NAME: JOBS_NAME, JOBS_URL: JOBS_URL,
    LO: LO, HI: HI, MID: MID, RAW: RAW, WEIGHTS: { w60: W60, w70: W70 },
    BANDS: BANDS, ALPHA: ALPHA, TIERS: TIERS, OVR_PCT: OVR_PCT, OVR_VAL: OVR_VAL,
    bandOf: bandOf, topPercent: topPercent, pctText: pctText, ovr: ovr, tier: tier, ranks: ranks
  };
})();
