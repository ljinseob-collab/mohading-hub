/* 모하딩 세금 계산기 — 🏠 부동산 양도소득세 결과 카드(PNG) 그리기
 *  사용자가 '이미지 카드로 공유'를 누른 순간에만 브라우저 메모리에서 <canvas>로 그립니다.
 *  서버 전송 없음 · 금액은 이미지 안에만 들어가고 URL·og:image에는 넣지 않습니다. */
(function () {
  'use strict';
  var S = window.TaxShare, UI = window.TaxUI, C = S.C;

  var W = 1080, PAD = 54, CARD_TOP = 54;
  var IN_X = 110, IN_R = 970, IN_W = 860;
  var MIN_H = 1120;
  var VAL_W = IN_R - (IN_X + 300);
  var TYPE_LABEL = { single: '1세대 1주택', multi: '주택 (다주택)', general: '일반 (상가·토지)', presale: '분양권' };

  function layoutRows(ctx, rows) {
    var out = [], total = 0;
    rows.forEach(function (r) {
      var size = 30, lines, block = false;
      S.setFont(ctx, '700', 30);
      if (ctx.measureText(r.value).width <= VAL_W) lines = [r.value];
      else {
        size = 26;
        S.setFont(ctx, '700', 26);
        if (ctx.measureText(r.value).width <= VAL_W) lines = [r.value];
        else {
          // 한 줄에 안 들어가면 라벨을 위에 두고 값을 전체 너비로 줄바꿈
          block = true;
          size = 28;
          S.setFont(ctx, '700', 28);
          if (ctx.measureText(r.value).width <= IN_W) lines = [r.value];
          else lines = S.wrapLines(ctx, r.value, IN_W);
        }
      }
      var lh = Math.round(size * 1.3);
      var h = block ? (20 + 30 + 6 + lines.length * lh + 18) : Math.max(60, lines.length * lh + 22);
      out.push({ label: r.label, lines: lines, size: size, lh: lh, h: h, block: block, color: r.color || null });
      total += h;
    });
    return { items: out, total: total };
  }

  function build(res, inp) {
    var m = res.main;
    var frac = res.sharePct / 100;
    var shareTag = res.sharePct < 100 ? ' (지분 ' + res.sharePct + '%)' : '';

    var rows = [
      { label: '양도가액' + shareTag, value: UI.won(Math.round(inp.salePrice * frac)) },
      { label: '취득가액' + shareTag, value: UI.won(Math.round(inp.acqPrice * frac)) },
      { label: '필요경비', value: UI.won(Math.round(inp.expenses * frac)) },
      { label: '양도차익', value: UI.won(Math.round(m.gainTotal * frac)) },
      { label: '보유기간', value: res.holding.label }
    ];
    if (m.exempt) {
      rows.push({ label: '장기보유특별공제', value: '—', color: C.muted });
      rows.push({ label: '적용 세율', value: '1세대 1주택 비과세' });
    } else {
      rows.push({
        label: '장기보유특별공제',
        value: inp.type === 'presale' ? '없음 (분양권)' : (m.ltExcluded ? '배제 (0원)' : (m.ltRate + '% · ' + UI.won(m.ltDed))),
        color: (m.ltExcluded || inp.type === 'presale') ? C.muted : null
      });
      rows.push({ label: '적용 세율', value: m.rateText || '—' });
    }
    if (res.sharePct < 100) rows.push({ label: '지분율', value: '본인 ' + res.sharePct + '% 기준' });

    var sub;
    if (m.exempt) sub = '1세대 1주택 비과세 — 양도소득세·지방소득세 0원';
    else if (m.totalTax > 0) sub = '양도소득세 ' + UI.comma(m.incomeTax) + '원 + 지방소득세 ' + UI.comma(m.localTax) + '원';
    else sub = '양도차익 없음 — 낼 세금이 없습니다';

    var label = '최종 예상 납부세액' + (res.sharePct < 100 ? ' · 본인 지분 ' + res.sharePct + '% 기준' : '');
    var bigText = UI.comma(m.totalTax);
    var chip = TYPE_LABEL[inp.type] || TYPE_LABEL.single;

    function layout(ctx) {
      var headerTop = CARD_TOP + 12 + 46;
      var labelTop = headerTop + 72 + 46;
      var bigTop = labelTop + 40 + 4;
      var bigSize = S.fitSize(ctx, bigText, IN_W - 70, '900', 116, 56);
      var bigH = Math.round(bigSize * 1.1);
      var subTop = bigTop + bigH + 10;
      var subH = 40;
      var rowsTop = subTop + subH + 26;
      var RL = layoutRows(ctx, rows);
      var rowsBottom = rowsTop + RL.total;
      var naturalCardBottom = rowsBottom + 60 + 32 + 44;
      var H = Math.max(MIN_H, naturalCardBottom + PAD);
      var cardBottom = H - PAD;
      var footerTop = Math.max(rowsBottom + 58, cardBottom - 44 - 32);
      return {
        H: H, cardBottom: cardBottom, headerTop: headerTop, labelTop: labelTop,
        bigTop: bigTop, bigSize: bigSize, bigH: bigH, bigY: bigTop + bigH / 2,
        subTop: subTop, subH: subH, rowsTop: rowsTop, RL: RL, footerTop: footerTop
      };
    }

    return S.makeCard(2, function (ctx) { return layout(ctx).H; }, function (ctx, H) {
      var L = layout(ctx);
      S.drawCardBase(ctx, H, CARD_TOP, L.cardBottom);
      S.drawHeader(ctx, L.headerTop, '모하딩 · 부동산 양도소득세', chip);

      /* 라벨 */
      S.setFont(ctx, '700', 30);
      ctx.fillStyle = C.ink2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, IN_X, L.labelTop + 20);

      /* 메인 금액 */
      S.drawBigAmount(ctx, bigText, L.bigY, IN_W);

      /* 양도세 + 지방세 */
      S.setFont(ctx, '600', 30);
      ctx.fillStyle = C.ink2;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(sub, IN_X, L.subTop + L.subH / 2);

      /* 요약 행 */
      var y = L.rowsTop;
      L.RL.items.forEach(function (r, i) {
        // 구분선
        if (i > 0) {
          ctx.fillStyle = C.line;
          ctx.fillRect(IN_X, y - 1, IN_W, 2);
        }
        // 라벨
        if (r.block) {
          S.setFont(ctx, '600', 26);
          ctx.fillStyle = C.muted;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(r.label, IN_X, y + 20 + 15);
          S.setFont(ctx, '700', r.size);
          ctx.fillStyle = r.color || C.ink;
          ctx.textAlign = 'right';
          var fy = y + 20 + 30 + 6 + r.lh / 2;
          r.lines.forEach(function (ln, k) { ctx.fillText(ln, IN_R, fy + k * r.lh); });
          ctx.textAlign = 'left';
          y += r.h;
          return;
        }
        var ls = S.fitSize(ctx, r.label, 300, '700', 30, 22);
        S.setFont(ctx, '700', ls);
        ctx.fillStyle = C.ink2;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(r.label, IN_X, y + r.h / 2);

        // 값 (오른쪽 정렬, 길면 줄바꿈)
        S.setFont(ctx, '700', r.size);
        ctx.fillStyle = r.color || C.ink;
        ctx.textAlign = 'right';
        var blockH = r.lines.length * r.lh;
        var firstY = y + r.h / 2 - blockH / 2 + r.lh / 2;
        r.lines.forEach(function (ln, k) {
          ctx.fillText(ln, IN_R, firstY + k * r.lh);
        });
        ctx.textAlign = 'left';
        y += r.h;
      });

      /* 푸터 */
      S.drawFooter(ctx, L.footerTop, 'mohading.com/tax/capital-gains/');
    });
  }

  var SHARE_URL = 'https://mohading.com/tax/capital-gains/';
  window.GainsShareCard = { build: build, shareUrl: SHARE_URL };
})();
