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

  /* ════════════════ ⚽ 피파(FC온라인) 스타일 랭크 카드 — 1080×1350 (DPR 2 → 2160×2700) ════════════════
   *  · 사람 사진 없음(벡터 방패 엠블럼·별·시즌 배지) · 개인정보 0 · URL 은 카드 안 푸터에만
   *  · 전체 OVR·등급은 국세청 총급여 백분위(percentile-data.js), 6칸(20·30·40·50·60대+·전체)은
   *    age-percentile-data.js(국가데이터처 2024년 임금근로일자리 소득) 로 계산한다. */
  var A = window.SalaryAgePercentile, P = window.SalaryPercentile;
  var RC = {
    W: 1080, H: 1350, CX: 30, CY: 30, CR: 56,
    ICON:        { acc: '#ffe08a', line: '#f5cf6b', bg1: '#3a2c0c', bg2: '#0b0905', glow: 'rgba(255,205,90,0.42)' },
    WORLD_CLASS: { acc: '#9ceaff', line: '#63d3f5', bg1: '#12305c', bg2: '#060d1c', glow: 'rgba(90,210,255,0.40)' },
    GOLD:        { acc: '#ffd45e', line: '#e9b532', bg1: '#3b2c0a', bg2: '#100c04', glow: 'rgba(255,200,70,0.36)' },
    SILVER:      { acc: '#eef4fa', line: '#b9c6d4', bg1: '#2b333d', bg2: '#0e1319', glow: 'rgba(200,215,230,0.30)' },
    BRONZE:      { acc: '#f0b183', line: '#c9793f', bg1: '#3d2617', bg2: '#120a05', glow: 'rgba(230,140,80,0.34)' },
    ROOKIE:      { acc: '#b9c5d3', line: '#4f5d6d', bg1: '#252d37', bg2: '#0c1016', glow: 'rgba(140,160,185,0.22)' }
  };
  var CREST_PATH = 'M32 2.5 59 10.5V36c0 17-11.5 28.5-27 36C16.5 64.5 5 53 5 36V10.5Z';
  var CREST_INNER = 'M32 8.5 53.5 15v21c0 13.5-9 22.5-21.5 29C19.5 58.5 10.5 49.5 10.5 36V15Z';
  var STAR_PATH = 'M32 18.5l4.3 8.8 9.7 1.3-7.1 6.8 1.7 9.7L32 40.5l-8.6 4.6 1.7-9.7-7.1-6.8 9.7-1.3z';

  function tracking(ctx, v) { try { ctx.letterSpacing = v; } catch (e) {} }

  /* 랭크 카드 수치 — { gross, monthly, pct, topText, ovr, tier, cells:[20,30,40,50,60대+,전체], annual, monthlyNet } */
  function rankModel(res) {
    var gross = 0;
    try { gross = Math.max(0, Math.round(res.y2027.monthlyGross * 12 - res.exempt.total * 12)); } catch (e) {}
    var pct = P ? P.topPercent(gross) : 100;
    var tier = A ? A.tier(pct) : { key: 'ROOKIE', name: 'ROOKIE' };
    var cells = (A ? A.ranks(gross / 12) : []).slice();
    cells.push({ key: 'all', label: '전체', pct: pct, topText: P ? P.pctText(pct) : '', ovr: A ? A.ovr(pct) : 55 });
    return {
      gross: gross, monthly: gross / 12, pct: pct, topText: P ? P.pctText(pct) : '',
      ovr: A ? A.ovr(pct) : 55, tier: tier, cells: cells,
      annual: res.input.annual2027, monthlyNet: res.y2027.monthlyNet
    };
  }

  function drawCrest(ctx, T, x, y, w) {
    var k = w / 64;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    var p = new Path2D(CREST_PATH);
    ctx.fillStyle = '#0a0c10'; ctx.fill(p);
    ctx.lineWidth = 2.6; ctx.strokeStyle = T.line; ctx.stroke(p);
    ctx.lineWidth = 1.3; ctx.strokeStyle = T.acc; ctx.globalAlpha = 0.85; ctx.stroke(new Path2D(CREST_INNER)); ctx.globalAlpha = 1;
    var sg = ctx.createLinearGradient(0, 18, 0, 46);
    sg.addColorStop(0, '#fff6d5'); sg.addColorStop(0.5, '#f5c84c'); sg.addColorStop(1, '#9a6f18');
    ctx.fillStyle = sg; ctx.fill(new Path2D(STAR_PATH));
    ctx.fillStyle = T.acc;
    ctx.beginPath(); ctx.arc(18, 17, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(46, 17, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawRankCard(ctx, T, m) {
    var W = RC.W, H = RC.H, CX = RC.CX, CY = RC.CY, CW = W - 60, CH = H - 60, CR = RC.CR;

    /* 배경 + 상단 글로우 */
    var bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#10141a'); bg.addColorStop(1, '#04060a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    var glow = ctx.createRadialGradient(1010, 30, 0, 1010, 30, 780);
    glow.addColorStop(0, T.glow); glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

    /* 카드 몸체 */
    var cg = ctx.createLinearGradient(CX, CY, CX + CW, CY + CH);
    cg.addColorStop(0, T.bg1); cg.addColorStop(0.55, T.bg2); cg.addColorStop(1, T.bg2);
    S.roundRect(ctx, CX, CY, CW, CH, CR);
    ctx.fillStyle = cg; ctx.fill();

    /* 사선 광택 줄무늬 + 상단 sheen (카드 안쪽으로 클립) */
    ctx.save();
    S.roundRect(ctx, CX, CY, CW, CH, CR); ctx.clip();
    ctx.strokeStyle = 'rgba(255,255,255,0.045)'; ctx.lineWidth = 3;
    for (var sx = -420; sx < W + 260; sx += 48) {
      ctx.beginPath(); ctx.moveTo(sx, CY); ctx.lineTo(sx + 430, CY + CH); ctx.stroke();
    }
    var sh = ctx.createLinearGradient(0, CY, 0, CY + 430);
    sh.addColorStop(0, 'rgba(255,255,255,0.10)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sh; ctx.fillRect(CX, CY, CW, 430);
    ctx.restore();

    /* 이중 테두리 */
    S.roundRect(ctx, CX, CY, CW, CH, CR); ctx.lineWidth = 5; ctx.strokeStyle = T.line; ctx.stroke();
    S.roundRect(ctx, CX + 14, CY + 14, CW - 28, CH - 28, CR - 12); ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.stroke();

    /* 좌상단: 큰 OVR 숫자 + OVR + 전체 종합 */
    ctx.save();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.shadowColor = T.glow; ctx.shadowBlur = 46;
    S.setFont(ctx, '900', 196); ctx.fillStyle = T.acc;
    ctx.fillText(String(m.ovr), 82, 206);
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    S.setFont(ctx, '900', 34); ctx.fillStyle = '#ffffff';
    tracking(ctx, '8px'); ctx.fillText('OVR', 90, 318); tracking(ctx, '0px');
    S.setFont(ctx, '700', 24); ctx.fillStyle = 'rgba(255,255,255,0.62)';
    ctx.fillText('전체 종합 점수', 90, 362);

    /* 우상단: 방패 엠블럼 + 2027 SEASON 배지 */
    drawCrest(ctx, T, 868, 62, 134);
    S.setFont(ctx, '900', 28);
    var season = '2027 SEASON';
    var sw = Math.ceil(ctx.measureText(season).width) + 40;
    var sxp = 1012 - sw, syp = 246, shh = 46;
    S.roundRect(ctx, sxp, syp, sw, shh, 23);
    ctx.fillStyle = 'rgba(8,10,14,0.62)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = T.line; ctx.stroke();
    ctx.fillStyle = T.acc; ctx.textAlign = 'center';
    ctx.fillText(season, sxp + sw / 2, syp + shh / 2 + 1);

    /* 구분선 */
    var lg = ctx.createLinearGradient(82, 0, 1000, 0);
    lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,0.26)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = lg; ctx.fillRect(82, 404, 918, 2);

    /* 중앙: 티어명 · 전체 기준 상위 % · 연봉/월 실수령 */
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var tierName = m.tier.name || 'ROOKIE';
    var ts = S.fitSize(ctx, tierName, 830, '900', 104, 44);
    S.setFont(ctx, '900', ts);
    tracking(ctx, '4px');
    ctx.save(); ctx.shadowColor = T.glow; ctx.shadowBlur = 34; ctx.fillStyle = T.acc;
    ctx.fillText(tierName, W / 2, 462); ctx.restore();
    tracking(ctx, '0px');

    var ovText = '전체 기준 ' + m.topText;
    S.setFont(ctx, '800', 34);
    var ow = Math.ceil(ctx.measureText(ovText).width) + 60;
    if (ow > 900) { S.setFont(ctx, '800', 30); ow = Math.ceil(ctx.measureText(ovText).width) + 60; }
    S.roundRect(ctx, W / 2 - ow / 2, 526, ow, 62, 31);
    ctx.fillStyle = T.acc; ctx.fill();
    ctx.fillStyle = '#0c1016';
    ctx.fillText(ovText, W / 2, 559);

    var payText = '연봉 ' + kor(m.annual) + ' · 월 실수령 ' + UI.won(m.monthlyNet);
    var ps = S.fitSize(ctx, payText, 900, '700', 31, 22);
    S.setFont(ctx, '700', ps); ctx.fillStyle = 'rgba(255,255,255,0.84)';
    ctx.fillText(payText, W / 2, 640);

    /* 하단 6칸 스탯 그리드 — 왼쪽 열 20·30·40대, 오른쪽 열 50대·60대+·전체 */
    var GX = 80, GY = 690, CWID = 460, CHH = 166, GAPX = 20, GAPY = 16;
    for (var i = 0; i < m.cells.length; i++) {
      var c = m.cells[i];
      var col = i < 3 ? 0 : 1, row = i % 3;
      var x = GX + col * (CWID + GAPX), y = GY + row * (CHH + GAPY);
      var isAll = c.key === 'all';
      S.roundRect(ctx, x, y, CWID, CHH, 20);
      ctx.fillStyle = isAll ? 'rgba(255,255,255,0.075)' : 'rgba(6,8,12,0.55)'; ctx.fill();
      ctx.lineWidth = isAll ? 3 : 2; ctx.strokeStyle = isAll ? T.line : 'rgba(255,255,255,0.14)'; ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      S.setFont(ctx, '900', 36); ctx.fillStyle = T.acc;
      ctx.fillText(c.label, x + 26, y + 44);
      S.setFont(ctx, '700', 25); ctx.fillStyle = 'rgba(255,255,255,0.70)'; ctx.textAlign = 'right';
      ctx.fillText(c.topText, x + CWID - 26, y + 45);
      ctx.textAlign = 'left';
      S.setFont(ctx, '900', 78); ctx.fillStyle = '#ffffff';
      ctx.fillText(String(c.ovr), x + 26, y + 110);
      S.setFont(ctx, '800', 22); ctx.fillStyle = 'rgba(255,255,255,0.46)'; ctx.textAlign = 'right';
      tracking(ctx, '3px'); ctx.fillText('OVR', x + CWID - 26, y + 128); tracking(ctx, '0px');
    }

    /* 푸터: 링크 + 기준 */
    ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(82, 1236, 916, 2);
    ctx.textBaseline = 'middle';
    S.setFont(ctx, '800', 27); ctx.fillStyle = T.acc; ctx.textAlign = 'left';
    ctx.fillText('mohading.com/tax/salary/', 82, 1276);
    S.setFont(ctx, '600', 21); ctx.fillStyle = 'rgba(255,255,255,0.52)'; ctx.textAlign = 'right';
    ctx.fillText('2024년 임금근로일자리 소득 · 국세청 총급여 기준', 1004, 1277);
    ctx.textAlign = 'left';
  }

  function buildRank(res) {
    var m = rankModel(res);
    var T = RC[m.tier.key] || RC.ROOKIE;
    return S.makeCard(2, function () { return RC.H; }, function (ctx) { drawRankCard(ctx, T, m); });
  }

  var SHARE_URL = 'https://mohading.com/tax/salary/';
  window.SalaryShareCard = { build: build, buildRank: buildRank, rankModel: rankModel, shareUrl: SHARE_URL };
})();
