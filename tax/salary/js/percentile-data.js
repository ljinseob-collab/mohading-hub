/* 모하딩 세금 계산기 — 📊 연봉 상위 % 통계 (국세청 공식 근로소득 백분위 + 이 계산기 익명 참여자 집계)
 *
 *  1층 — 국세청 공식 통계 (2024년 귀속 · 2025년 신고)
 *    출처: 국세청 「근로소득 백분위(천분위) 자료」 (공공데이터포털 파일데이터 15082063)
 *          - 등록 2026-02-24 · 수정 2026-05-08 · 파일명 "국세청_근로소득 백분위(천분위) 자료_20251231.csv"
 *          - 2024년 근로소득에 대한 2025년 신고(연말정산) 자료, 전체 109행
 *          - 합계 21,078,535명 = 국세통계포털(TASIS) 4-2-4 근로소득 연말정산 신고 현황Ⅳ(2024년 귀속) 인원과 일치
 *    기준: 총급여액 (근로소득에서 비과세소득을 뺀 금액, 세금·4대보험 빼기 전). 퇴직금·사업소득·금융소득 제외.
 *          신규입사자·중도퇴사자·이중근로자 급여가 포함된 신고 기준이라 1년 내내 일한 사람의 순위는 실제보다 높게 나온다.
 *    원표 모양: 상위 0.1%~1.0%는 0.1%p 간격 10개 구간, 상위 2%~100%는 1%p 간격 99개 구간.
 *          각 행은 [구분(상위 %), 인원(명), 총급여 합계(억 원)] — 원표의 인원·총급여를 그대로 옮겼다.
 *    계산 방법: 구간별 1인당 평균 총급여(= 총급여 합계 ÷ 인원)를 그 구간의 가운데 순위에 놓고
 *          이웃한 두 구간(가운데 순위) 사이를 직선(선형 보간)으로 잇는다.
 *          예) 상위 30% 행(상위 29~30% 구간)의 평균 총급여는 순위 29.5% 지점의 값.
 *          국세청은 구간의 경계 금액을 공개하지 않으므로 이 값은 추정치(±1%p 안팎 오차 가능)다.
 *          5,000만 원 → 상위 약 30%, 1억 원 → 상위 약 7.4%, 2억 원 → 상위 약 0.9% 수준.
 *
 *  2층 — 이 계산기 입력자(익명 참여자) 집계
 *    이 페이지에서 '내 위치 비교·참여하기'를 누른 사람들이 공개한 구간 카운트만 Cloudflare Worker(KV)에 쌓는다.
 *    저장: 500만 원 단위 버킷 41개(0~2억 미만 40개 + 2억 이상 1개)의 정수 카운트와 합계뿐.
 *          IP·User-Agent·쿠키·정확한 금액·타임스탬프별 개별 기록·기기 식별자는 저장하지 않는다.
 *    표본 30명 미만이면 %를 표시하지 않고 참여 인원만 보여 준다.
 */
(function () {
  'use strict';

  var DATA_YEAR = 2024;
  var TOTAL_WORKERS = 21078535;
  var SOURCE_NAME = '국세청 근로소득 백분위(천분위) 자료';
  var SOURCE_URL = 'https://www.data.go.kr/data/15082063/fileData.do';

  /* [구분(상위 %), 인원(명), 총급여 합계(억 원)] — 국세청 원표 109행 그대로 (2024년 귀속) */
  var RAW = [
    [0.1, 21078, 210647],
    [0.2, 21079, 92533],
    [0.3, 21078, 73669],
    [0.4, 21079, 63579],
    [0.5, 21078, 57025],
    [0.6, 21079, 52164],
    [0.7, 21078, 48661],
    [0.8, 21079, 45875],
    [0.9, 21078, 43742],
    [1, 21079, 42059],
    [2, 210785, 365333],
    [3, 210786, 310222],
    [4, 210785, 276491],
    [5, 210785, 252607],
    [6, 210786, 234741],
    [7, 210785, 220389],
    [8, 210785, 209213],
    [9, 210786, 200197],
    [10, 210785, 192172],
    [11, 210785, 184848],
    [12, 210786, 178188],
    [13, 210785, 172033],
    [14, 210785, 166247],
    [15, 210786, 160753],
    [16, 210785, 155494],
    [17, 210785, 150669],
    [18, 210786, 146126],
    [19, 210785, 141794],
    [20, 210786, 137731],
    [21, 210785, 133886],
    [22, 210785, 130268],
    [23, 210786, 126929],
    [24, 210785, 123811],
    [25, 210785, 120711],
    [26, 210786, 117673],
    [27, 210785, 114793],
    [28, 210785, 112010],
    [29, 210786, 109304],
    [30, 210785, 106713],
    [31, 210785, 104281],
    [32, 210786, 101950],
    [33, 210785, 99856],
    [34, 210785, 97683],
    [35, 210786, 95642],
    [36, 210785, 93643],
    [37, 210785, 91700],
    [38, 210786, 89861],
    [39, 210785, 88155],
    [40, 210786, 86436],
    [41, 210785, 84751],
    [42, 210785, 83163],
    [43, 210786, 81577],
    [44, 210785, 80070],
    [45, 210785, 78586],
    [46, 210786, 77152],
    [47, 210785, 75900],
    [48, 210785, 74676],
    [49, 210786, 73343],
    [50, 210785, 72021],
    [51, 210785, 70785],
    [52, 210786, 69529],
    [53, 210785, 68265],
    [54, 210785, 67008],
    [55, 210786, 65782],
    [56, 210785, 64575],
    [57, 210785, 63426],
    [58, 210786, 62467],
    [59, 210785, 61230],
    [60, 210786, 60140],
    [61, 210785, 58958],
    [62, 210785, 57951],
    [63, 210786, 56836],
    [64, 210785, 55752],
    [65, 210785, 54740],
    [66, 210786, 53596],
    [67, 210785, 52864],
    [68, 210785, 52159],
    [69, 210786, 51212],
    [70, 210785, 50259],
    [71, 210785, 48716],
    [72, 210786, 47284],
    [73, 210785, 45689],
    [74, 210785, 44044],
    [75, 210786, 42336],
    [76, 210785, 40523],
    [77, 210785, 38743],
    [78, 210786, 37171],
    [79, 210785, 35230],
    [80, 210786, 33380],
    [81, 210785, 31593],
    [82, 210785, 29762],
    [83, 210786, 27814],
    [84, 210785, 26056],
    [85, 210785, 24654],
    [86, 210786, 22734],
    [87, 210785, 20942],
    [88, 210785, 19255],
    [89, 210786, 17446],
    [90, 210785, 16165],
    [91, 210785, 14618],
    [92, 210786, 12983],
    [93, 210785, 11291],
    [94, 210785, 9613],
    [95, 210786, 8088],
    [96, 210785, 6429],
    [97, 210785, 4876],
    [98, 210786, 3480],
    [99, 210785, 1932],
    [100, 210786, 450]
  ];

  function buildPoints() {
    var pts = [], prev = 0;
    for (var i = 0; i < RAW.length; i++) {
      var p = RAW[i][0], n = RAW[i][1], eok = RAW[i][2];
      var width = p - prev;
      var avg = eok * 1e8 / n;            // 구간 1인당 평균 총급여(원)
      pts.push({ p: p, mid: p - width / 2, avg: avg, n: n });
      prev = p;
    }
    return pts;
  }
  var PTS = buildPoints();

  /* 총급여(원) → 상위 % (0.05 ~ 100). 구간 평균을 구간 가운데 순위에 놓고 선형 보간. */
  function topPercent(gross) {
    var s = Math.max(0, Number(gross) || 0);
    if (s >= PTS[0].avg) return PTS[0].mid;             // 상위 0.1% 구간 안
    var last = PTS[PTS.length - 1];
    if (s <= last.avg) return 100;                      // 최하위 구간 평균 이하
    var lo = 0, hi = PTS.length - 1;
    while (hi - lo > 1) {
      var m = (lo + hi) >> 1;
      if (PTS[m].avg >= s) lo = m; else hi = m;
    }
    var a = PTS[lo], b = PTS[hi];
    var t = (a.avg - s) / (a.avg - b.avg);
    return a.mid + (b.mid - a.mid) * t;
  }

  function trim2(v) { return String(Math.round(v * 100) / 100); }

  /* 상위 % 숫자 → 표시 문구 */
  function pctText(p) {
    if (p <= 0.1) return '상위 0.1% 이내';
    if (p < 1) return '상위 약 ' + trim2(p) + '%';
    if (p < 10) return '상위 약 ' + (Math.round(p * 10) / 10) + '%';
    if (p < 99.5) return '상위 약 ' + Math.round(p) + '%';
    return '상위 99%+';
  }

  /* 국세청 통계 기준 라벨 */
  function label(gross) {
    var p = topPercent(gross);
    return { pct: p, text: pctText(p) };
  }

  /* ── 500만 원 단위 익명 버킷 (0 ~ 2억+, 41개) ── */
  var STEP = 5000000, MAX_I = 40;   // index 40 = 2억 원 이상
  function bucketKey(i) { return 'b_' + (i * 500); }   // 만원 단위 이름: b_0, b_500, …, b_19500, b_20000
  function bucketIndex(gross) {
    var s = Math.max(0, Number(gross) || 0);
    var i = Math.floor(s / STEP);
    return i > MAX_I ? MAX_I : i;
  }
  function bucketOf(gross) { return bucketKey(bucketIndex(gross)); }
  function bucketLabel(i) {
    if (i >= MAX_I) return '2억 원 이상';
    return (i * 500) + '만~' + ((i + 1) * 500 - 1) + '만 원';
  }
  function bucketRangeLabel(key) {
    for (var i = 0; i <= MAX_I; i++) if (bucketKey(i) === key) return bucketLabel(i);
    return null;
  }
  function isValidBucket(key) {
    if (typeof key !== 'string') return false;
    for (var i = 0; i <= MAX_I; i++) if (bucketKey(i) === key) return true;
    return false;
  }

  /* 참여자 분포(버킷별 카운트) → 내 버킷 기준 상위 % (같은 버킷은 절반으로 계산).
     30명 미만이면 null (표본이 작아 %를 표시하지 않는다). */
  function histPercent(counts, idx) {
    if (!counts || idx == null || idx < 0 || idx > MAX_I) return null;
    var total = 0, i, k;
    for (i = 0; i <= MAX_I; i++) { k = bucketKey(i); total += Math.max(0, Number(counts[k]) || 0); }
    if (total < 30) return { total: total, pct: null };
    var higher = 0;
    for (i = idx + 1; i <= MAX_I; i++) higher += Math.max(0, Number(counts[bucketKey(i)]) || 0);
    var own = Math.max(0, Number(counts[bucketKey(idx)]) || 0);
    var pct = (higher + own / 2) / total * 100;
    return { total: total, pct: pct };
  }
  function histText(pct) {
    if (pct == null) return null;
    if (pct < 1) return '상위 약 ' + (Math.round(pct * 10) / 10) + '%';
    if (pct < 10) return '상위 약 ' + (Math.round(pct * 10) / 10) + '%';
    return '상위 약 ' + Math.round(pct) + '%';
  }

  window.SalaryPercentile = {
    YEAR: DATA_YEAR, TOTAL: TOTAL_WORKERS,
    SOURCE_NAME: SOURCE_NAME, SOURCE_URL: SOURCE_URL,
    RAW: RAW, POINTS: PTS,
    topPercent: topPercent, pctText: pctText, label: label,
    STEP: STEP, MAX_I: MAX_I,
    bucketKey: bucketKey, bucketIndex: bucketIndex, bucketOf: bucketOf,
    bucketLabel: bucketLabel, bucketRangeLabel: bucketRangeLabel, isValidBucket: isValidBucket,
    histPercent: histPercent, histText: histText
  };
})();
