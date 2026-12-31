/* 모하딩 세금 계산기 — 💼 2027 연봉 실수령액 결과 카드(PNG) 그리기
 *  사용자가 '이미지 카드로 공유'를 누른 순간에만 브라우저 메모리에서 <canvas>로 그립니다.
 *  서버 전송 없음 · 금액은 이미지 안에만 들어가고 URL·og:image에는 넣지 않습니다. */
(function () {
  'use strict';
  var S = window.TaxShare, UI = window.TaxUI, C = S.C;

  var W = 1080, PAD = 54, CARD_TOP = 54;
  var IN_X = 110, IN_R = 970, IN_W = 860;
  var MIN_H = 1200;
  var COL26 = 480, COL27 = 740;

  function kor(v) {
    var n = Math.round(Number(v) || 0);
    if (!n) return '0원';
    return UI.korAmount(n).replace(/\s*원$/, ' 원');
  }
  function signed(n) {
    var v = Math.round(Number(n) || 0);
    return (v > 0 ? '+' : '') + UI.comma(v);
  }
  function diffColor(kind, d) {
    if (!d) return C.muted;
    if (kind === 'net') return d > 0 ? C.green : C.red;
    return d > 0 ? C.red : C.green;
  }

  /* 연봉 상위 % 칩 (extra: { nts:{text,pct}, calc:{text,total} }) — 없으면 그리지 않는다 */
  function pctItems(extra) {
    var items = [];
    if (extra && extra.nts && extra.nts.text) {
      items.push({ text: '국세청 통계(2024년 귀속) · ' + extra.nts.text, fg: C.accent, bg: C.accentSoft, bd: C.accentLine });
    }
    if (extra && extra.calc && extra.calc.text && extra.calc.total >= 30) {
      items.push({ text: '입력자 기준 ' + extra.calc.text + ' (' + UI.comma(extra.calc.total) + '명)', fg: C.blue, bg: C.blueSoft, bd: '#c9d1ff' });
    }
    return items;
  }
  var PCT_PILL_H = 44, PCT_PILL_GAP = 12, PCT_ROW_GAP = 10, PCT_PADX = 48, PCT_FONT = 22;
  function layoutPills(ctx, extra) {
    var items = pctItems(extra);
    if (!items.length) return { rows: [], height: 0, h: PCT_PILL_H, gap: PCT_PILL_GAP };
    S.setFont(ctx, '800', PCT_FONT);
    var rows = [], cur = [], curW = 0;
    items.forEach(function (it) {
      var w = Math.ceil(ctx.measureText(it.text).width) + PCT_PADX;
      if (cur.length && curW + PCT_PILL_GAP + w > IN_W) { rows.push({ cells: cur }); cur = []; curW = 0; }
      curW += (cur.length > 1 ? PCT_PILL_GAP : 0) + w;
      cur.push({ it: it, w: w });
    });
    if (cur.length) rows.push({ cells: cur });
    return { rows: rows, h: PCT_PILL_H, gap: PCT_PILL_GAP, height: rows.length * PCT_PILL_H + (rows.length - 1) * PCT_ROW_GAP };
  }

  function build(res, extra) {
    var inp = res.input, a = res.y2026, b = res.y2027, d = res.diff, ex = res.exempt;

    /* 입력 요약 한 줄 */
    var parts = [];
    if (inp.salaryChanged) parts.push('2026년 ' + kor(inp.annual2026) + ' → 2027년 ' + kor(inp.annual2027));
    else parts.push('연봉 ' + kor(inp.annual2027));
    parts.push(ex.total > 0 ? '비과세 월 ' + kor(ex.total) : '비과세 없음');
    parts.push('가족 ' + inp.dependents + '명');
    if (inp.children8to20 > 0) parts.push('8~20세 자녀 ' + inp.children8to20 + '명');
    parts.push(inp.severanceIncluded ? '퇴직금 포함' : '퇴직금 별도');
    if (inp.taxPct !== 100) parts.push('간이세액 ' + inp.taxPct + '%');
    var summary = parts.join(' · ');

    var bigText = UI.comma(b.monthlyNet);
    var rows = [
      { label: '국민연금', a: a.pension, b: b.pension, d: d.pension, kind: 'ded' },
      { label: '건강보험', a: a.health, b: b.health, d: d.health, kind: 'ded' },
      { label: '장기요양', a: a.ltc, b: b.ltc, d: d.ltc, kind: 'ded' },
      { label: '고용보험', a: a.emp, b: b.emp, d: d.emp, kind: 'ded' },
      { label: '소득세+지방세', a: a.incomeTax + a.localTax, b: b.incomeTax + b.localTax, d: d.incomeTax + d.localTax, kind: 'ded' }
    ];

    var dm = d.monthlyNet;
    var chipText, chipFg, chipBg, chipBd;
    if (dm < 0) { chipText = '▼ 2026년 대비 월 ' + signed(dm) + '원'; chipFg = C.red; chipBg = C.redSoft; chipBd = C.redLine; }
    else if (dm > 0) { chipText = '▲ 2026년 대비 월 ' + signed(dm) + '원'; chipFg = C.green; chipBg = C.greenSoft; chipBd = C.greenLine; }
    else { chipText = '2026년과 동일'; chipFg = C.muted; chipBg = '#f1f3f6'; chipBd = '#e3e7ec'; }

    function layout(ctx) {
      S.setFont(ctx, '600', 28);
      var sumLines = S.wrapLines(ctx, summary, IN_W);
      var headerTop = CARD_TOP + 12 + 46;
      var labelTop = headerTop + 72 + 46;
      var bigTop = labelTop + 40 + 4;
      var bigSize = S.fitSize(ctx, bigText, IN_W - 70, '900', 116, 56);
      var bigH = Math.round(bigSize * 1.1);
      var chipTop = bigTop + bigH + 14;
      var chipH = 62;
      var pct = layoutPills(ctx, extra);
      var pctTop = chipTop + chipH + 16;
      var summaryTop = pctTop + (pct.height ? pct.height + 20 : 0);
      var sumLineH = 40;
      var tableTop = summaryTop + sumLines.length * sumLineH + 30;
      var theadH = 46, rowH = 60, netH = 72;
      var netTop = tableTop + theadH + rows.length * rowH;
      var tableBottom = netTop + netH;
      var naturalCardBottom = tableBottom + 60 + 32 + 44;
      var H = Math.max(MIN_H, naturalCardBottom + PAD);
      var cardBottom = H - PAD;
      var footerTop = Math.max(tableBottom + 58, cardBottom - 44 - 32);
      return {
        H: H, cardBottom: cardBottom, headerTop: headerTop, labelTop: labelTop,
        bigTop: bigTop, bigSize: bigSize, bigH: bigH, bigY: bigTop + bigH / 2,
        chipTop: chipTop, chipH: chipH, pct: pct, pctTop: pctTop,
        summaryTop: summaryTop, sumLineH: sumLineH, sumLines: sumLines,
        tableTop: tableTop, theadH: theadH, rowH: rowH, netTop: netTop, netH: netH,
        footerTop: footerTop
      };
    }

    return S.makeCard(2, function (ctx) { return layout(ctx).H; }, function (ctx, H) {
      var L = layout(ctx);
      S.drawCardBase(ctx, H, CARD_TOP, L.cardBottom);
      S.drawHeader(ctx, L.headerTop, '모하딩 · 2027 연봉 실수령액', '2026 vs 2027');

      /* 라벨 */
      S.setFont(ctx, '700', 30);
      ctx.fillStyle = C.ink2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('2027년 월 예상 실수령액', IN_X, L.labelTop + 20);

      /* 메인 금액 */
      S.drawBigAmount(ctx, bigText, L.bigY, IN_W);

      /* 변화 칩 */
      S.drawPill(ctx, IN_X, L.chipTop, chipText, chipFg, chipBg, chipBd, 28, L.chipH);

      /* 연봉 상위 % 칩 (국세청 통계 기준 · 입력자 30명 이상이면 입력자 기준도) */
      if (L.pct.height) {
        L.pct.rows.forEach(function (row, ri) {
          var px = IN_X, py = L.pctTop + ri * (L.pct.h + PCT_ROW_GAP);
          row.cells.forEach(function (cell) {
            S.drawPill(ctx, px, py, cell.it.text, cell.it.fg, cell.it.bg, cell.it.bd, PCT_FONT, L.pct.h);
            px += cell.w + PCT_PILL_GAP;
          });
        });
      }

      /* 입력 요약 */
      S.setFont(ctx, '600', 28);
      ctx.fillStyle = C.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      L.sumLines.forEach(function (ln, i) {
        ctx.fillText(ln, IN_X, L.summaryTop + i * L.sumLineH + L.sumLineH / 2);
      });

      /* 항목 비교표 */
      var tTop = L.tableTop;
      ctx.textBaseline = 'middle';
      S.setFont(ctx, '700', 24);
      ctx.fillStyle = C.muted;
      ctx.textAlign = 'left';
      ctx.fillText('항목', IN_X, tTop + 24);
      ctx.textAlign = 'right';
      ctx.fillText('2026년', COL26, tTop + 24);
      ctx.fillText('2027년', COL27, tTop + 24);
      ctx.fillText('증감', IN_R, tTop + 24);
      ctx.fillStyle = C.line;
      ctx.fillRect(IN_X, tTop + L.theadH - 4, IN_W, 2);

      rows.forEach(function (r, i) {
        var cy = tTop + L.theadH + i * L.rowH + L.rowH / 2;
        S.setFont(ctx, '700', 30);
        ctx.fillStyle = C.ink;
        ctx.textAlign = 'left';
        ctx.fillText(r.label, IN_X, cy);
        S.setFont(ctx, '600', 30);
        ctx.fillStyle = C.ink2;
        ctx.textAlign = 'right';
        ctx.fillText(UI.comma(r.a), COL26, cy);
        S.setFont(ctx, '800', 30);
        ctx.fillStyle = C.ink;
        ctx.fillText(UI.comma(r.b), COL27, cy);
        S.setFont(ctx, '800', 30);
        ctx.fillStyle = diffColor(r.kind, r.d);
        ctx.fillText(r.d === 0 ? '0' : signed(r.d), IN_R, cy);
        ctx.fillStyle = C.line;
        ctx.fillRect(IN_X, tTop + L.theadH + (i + 1) * L.rowH - 1, IN_W, 2);
      });

      /* 월 실수령액 강조 행 */
      S.roundRect(ctx, IN_X - 16, L.netTop - 2, IN_W + 32, L.netH, 20);
      ctx.fillStyle = C.accentSoft;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = C.accentLine;
      S.roundRect(ctx, IN_X - 16, L.netTop - 2, IN_W + 32, L.netH, 20);
      ctx.stroke();
      var ncy = L.netTop - 2 + L.netH / 2;
      S.setFont(ctx, '900', 32);
      ctx.fillStyle = C.ink;
      ctx.textAlign = 'left';
      ctx.fillText('월 실수령액', IN_X, ncy);
      S.setFont(ctx, '700', 32);
      ctx.fillStyle = C.ink2;
      ctx.textAlign = 'right';
      ctx.fillText(UI.comma(a.monthlyNet), COL26, ncy);
      S.setFont(ctx, '900', 34);
      ctx.fillStyle = C.ink;
      ctx.fillText(UI.comma(b.monthlyNet), COL27, ncy);
      S.setFont(ctx, '900', 32);
      ctx.fillStyle = diffColor('net', dm);
      ctx.fillText(dm === 0 ? '0' : signed(dm), IN_R, ncy);

      /* 푸터 */
      S.drawFooter(ctx, L.footerTop, 'mohading.com/tax/salary/');
    });
  }

  var SHARE_URL = 'https://mohading.com/tax/salary/';
  window.SalaryShareCard = { build: build, shareUrl: SHARE_URL };
})();
