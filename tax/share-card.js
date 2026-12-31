/* 모하딩 세금 계산기 — 결과 공유 공용 모듈 (연봉 실수령액 · 양도소득세 공용)
 *
 *  - 결과 카드 PNG(<canvas>)를 사용자가 공유를 누른 순간 브라우저 메모리에서만 그립니다.
 *    서버로 아무것도 보내지 않고, URL·og:image 에도 개인 금액을 넣지 않습니다.
 *  - image : navigator.canShare({files:[png], text:shareUrl}) 지원 시 네이티브 공유 시트로
 *            PNG 파일 + 기본 URL 1줄(text)을 함께 공유(title 는 넘기지 않음 — Android Chrome
 *            중복 제목 버그 방지). files+text 를 못 받는 환경이면 파일만 공유하고 링크는
 *            클립보드로 자동 복사(토스트 "이미지 공유 · 링크도 복사됨 ✓")
 *            파일 공유 자체가 안 되는 곳(PC 등)은 PNG 다운로드 + 링크 복사(토스트 "이미지 저장 · 링크 복사됨 ✓")
 *  - text  : 중복 없는 요약 텍스트(기본 URL 포함)를 클립보드로 복사 + 토스트 "복사됨 ✓"
 *  - '결과 공유' 버튼을 누르면 작은 팝오버 메뉴(2개 항목)가 열립니다.
 */
(function () {
  'use strict';

  var FONT = '"Pretendard","Noto Sans KR","Noto Sans CJK KR","Apple SD Gothic Neo","Malgun Gothic","맑은 고딕",sans-serif';
  var C = {
    bg1: '#fffaf0', bg2: '#f2f5f9',
    card: '#ffffff', ink: '#121820', ink2: '#2f3a48', muted: '#66707d', line: '#eef1f5',
    accent: '#8a6400', accent2: '#e0a800', accentSoft: '#fff8e3', accentLine: '#f0dfab',
    green: '#0b7a53', greenSoft: '#e8f6ef', greenLine: '#bfe6d3',
    red: '#a3271e', redSoft: '#fdecea', redLine: '#f5c2bd',
    blue: '#2f45d0', blueSoft: '#eef1ff',
    cardBorder: '#f0e7cf'
  };

  /* ── canvas 그리기 헬퍼 ── */
  function setFont(ctx, weight, size) {
    ctx.font = weight + ' ' + size + 'px ' + FONT;
  }
  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  /** 공백 기준 줄바꿈, 한 단어가 너무 길면 글자 단위로 나눔 */
  function wrapLines(ctx, text, maxWidth) {
    var s = String(text == null ? '' : text);
    var words = s.split(' ');
    var lines = [], cur = '';
    function push() { if (cur) { lines.push(cur); cur = ''; } }
    words.forEach(function (w) {
      if (!w) return;
      var test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width <= maxWidth) { cur = test; return; }
      push();
      if (ctx.measureText(w).width <= maxWidth) { cur = w; return; }
      var chunk = '';
      for (var i = 0; i < w.length; i++) {
        var t2 = chunk + w[i];
        if (chunk && ctx.measureText(t2).width > maxWidth) { lines.push(chunk); chunk = w[i]; }
        else chunk = t2;
      }
      cur = chunk;
    });
    push();
    return lines.length ? lines : [s];
  }
  /** maxWidth 안에 들어오는 가장 큰 글자 크기 */
  function fitSize(ctx, text, maxWidth, weight, startSize, minSize) {
    var sz = startSize;
    while (sz > minSize) {
      setFont(ctx, weight, sz);
      if (ctx.measureText(text).width <= maxWidth) break;
      sz -= 2;
    }
    return sz;
  }
  /** 1080 논리 px 기준 카드 캔버스 생성 — measure(ctx)로 높이를 재고 draw(ctx,H)로 그림 */
  function makeCard(scale, measure, draw) {
    var probe = document.createElement('canvas').getContext('2d');
    var h = Math.ceil(measure(probe));
    var canvas = document.createElement('canvas');
    canvas.width = Math.round(1080 * scale);
    canvas.height = Math.round(h * scale);
    var ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    draw(ctx, h);
    return canvas;
  }
  /** 카드 공통 배경 + 흰색 둥근 카드 + 상단 골드 스트립을 그리고 안쪽 시작 y 를 돌려줌 */
  function drawCardBase(ctx, H, cardTop, cardBottom) {
    // 배경 (따뜻한 크림 → 연회색) + 우상단 골드 글로우
    var g = ctx.createLinearGradient(0, 0, 1080, H);
    g.addColorStop(0, C.bg1);
    g.addColorStop(1, C.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 1080, H);
    var rg = ctx.createRadialGradient(1010, 30, 0, 1010, 30, 560);
    rg.addColorStop(0, 'rgba(224,168,0,0.16)');
    rg.addColorStop(1, 'rgba(224,168,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, 1080, H);

    var x = 54, w = 1080 - 108, h = cardBottom - cardTop, r = 44;
    ctx.save();
    ctx.shadowColor = 'rgba(16,24,40,0.13)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 16;
    ctx.fillStyle = C.card;
    roundRect(ctx, x, cardTop, w, h, r);
    ctx.fill();
    ctx.restore();

    // 상단 골드 스트립 (카드 라운드 안쪽으로 클립)
    ctx.save();
    roundRect(ctx, x, cardTop, w, h, r);
    ctx.clip();
    var sg = ctx.createLinearGradient(x, 0, x + w, 0);
    sg.addColorStop(0, '#e0a800');
    sg.addColorStop(0.55, '#f2c53d');
    sg.addColorStop(1, '#e0a800');
    ctx.fillStyle = sg;
    ctx.fillRect(x, cardTop, w, 12);
    ctx.restore();

    // 테두리
    ctx.lineWidth = 2;
    ctx.strokeStyle = C.cardBorder;
    roundRect(ctx, x, cardTop, w, h, r);
    ctx.stroke();
  }
  /** 모하딩 로고 마크(골드 둥근 사각형 + '모') */
  function drawLogo(ctx, x, y, size) {
    var r = Math.round(size * 0.28);
    var lg = ctx.createLinearGradient(x, y, x, y + size);
    lg.addColorStop(0, '#eab000');
    lg.addColorStop(1, '#c98f00');
    ctx.fillStyle = lg;
    roundRect(ctx, x, y, size, size, r);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    setFont(ctx, '900', Math.round(size * 0.56));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('모', x + size / 2, y + size / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
  }
  /** 헤더: 로고 + 제목 + 오른쪽 칩. headerTop 기준 72 높이 */
  function drawHeader(ctx, headerTop, title, chip) {
    var IH = 72;
    drawLogo(ctx, 110, headerTop, IH);
    ctx.fillStyle = C.ink;
    setFont(ctx, '800', 34);
    ctx.textBaseline = 'middle';
    var titleMax = 566;
    var ts = fitSize(ctx, title, titleMax, '800', 34, 24);
    setFont(ctx, '800', ts);
    ctx.fillText(title, 110 + IH + 20, headerTop + IH / 2 + 1);

    setFont(ctx, '800', 26);
    var cw = Math.max(120, Math.ceil(ctx.measureText(chip).width) + 52);
    var ch = 54;
    var cx = 970 - cw, cy = headerTop + (IH - ch) / 2;
    ctx.fillStyle = C.accentSoft;
    roundRect(ctx, cx, cy, cw, ch, 27);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = C.accentLine;
    roundRect(ctx, cx, cy, cw, ch, 27);
    ctx.stroke();
    ctx.fillStyle = C.accent;
    ctx.textAlign = 'center';
    setFont(ctx, '800', 26);
    ctx.fillText(chip, cx + cw / 2, cy + ch / 2 + 1);
    ctx.textAlign = 'left';
  }
  /** 큰 금액 숫자 + '원' — (숫자 시작 x, 기준 middle y) 반환 없음 */
  function drawBigAmount(ctx, text, y, maxWidth) {
    var unit = '원';
    var unitSize = 46;
    var sz = fitSize(ctx, text, maxWidth - 64, '900', 116, 56);
    setFont(ctx, '900', sz);
    ctx.fillStyle = C.ink;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, 110, y);
    var tw = ctx.measureText(text).width;
    setFont(ctx, '800', unitSize);
    ctx.fillStyle = C.ink2;
    ctx.fillText(unit, 110 + tw + 12, y + Math.round(sz * 0.16) + 2);
    return sz;
  }
  /** 하단 푸터: 왼쪽 URL(골드), 오른쪽 "모의 계산 참고용" */
  function drawFooter(ctx, footerTop, url) {
    ctx.fillStyle = C.line;
    ctx.fillRect(110, footerTop - 22, 860, 2);
    ctx.textBaseline = 'middle';
    setFont(ctx, '800', 26);
    ctx.fillStyle = C.accent;
    ctx.textAlign = 'left';
    ctx.fillText(url, 110, footerTop + 16);
    setFont(ctx, '600', 24);
    ctx.fillStyle = C.muted;
    ctx.textAlign = 'right';
    ctx.fillText('모의 계산 참고용', 970, footerTop + 16);
    ctx.textAlign = 'left';
  }
  /** 변색 칩(증감 등) — x,y 왼쪽 위, 높이 h, 문자열 반환 너비 */
  function drawPill(ctx, x, y, text, color, bg, border, size, h) {
    setFont(ctx, '800', size || 28);
    var w = Math.ceil(ctx.measureText(text).width) + 48;
    ctx.fillStyle = bg;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    if (border) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = border;
      roundRect(ctx, x, y, w, h, h / 2);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(text, x + 24, y + h / 2 + 1);
    return w;
  }

  /* ── PNG 변환 · 공유/다운로드/복사 · 토스트 ── */
  function toBlob(canvas) {
    return new Promise(function (resolve) {
      if (!canvas || !canvas.toBlob) { resolve(null); return; }
      canvas.toBlob(function (b) { resolve(b); }, 'image/png');
    });
  }
  function downloadBlob(blob, filename) {
    try {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} }, 1500);
      return true;
    } catch (e) { return false; }
  }
  /**
   * PNG 파일 공유(+ 클릭 가능한 기본 URL 동봉):
   *  1) canShare({files:[png], text:shareUrl}) → share({files:[png], text:shareUrl})  (title 없음)
   *  2) 미지원/실패(Abort 제외) → 파일만 공유 + 링크를 클립보드에 복사
   *  3) 파일 공유 자체가 불가(PC 등) → PNG 다운로드 + 링크 클립보드 복사
   *  4) 취소(AbortError) → 아무 것도 하지 않음
   * 결과: 'shared' | 'shared-copied' | 'shared-nocopy' | 'cancel'
   *      | 'downloaded-copied' | 'downloaded' | 'fail'
   * shareUrl 은 페이지 기본 URL 한 줄만(개인 금액·쿼리 없음).
   */
  function shareOrDownload(blob, filename, shareUrl) {
    var nav = window.navigator || {};
    var file = null;
    try { file = new File([blob], filename, { type: 'image/png' }); } catch (e) {}
    var url = shareUrl ? String(shareUrl) : '';
    function canShareData(data) {
      if (typeof nav.canShare !== 'function') return false;
      try { return !!nav.canShare(data); } catch (e) { return false; }
    }
    function isAbort(err) { return !!(err && err.name === 'AbortError'); }
    function downloadWithCopy() {
      if (!downloadBlob(blob, filename)) return Promise.resolve('fail');
      if (!url) return Promise.resolve('downloaded');
      return copyText(url).then(function (ok) { return ok ? 'downloaded-copied' : 'downloaded'; });
    }
    // 파일만 공유하고(링크는 text 로 못 넘어감) 공유가 끝나면 링크를 클립보드에도 복사
    function shareFilesOnly() {
      return nav.share({ files: [file] }).then(function () {
        if (!url) return 'shared';
        return copyText(url).then(function (ok) { return ok ? 'shared-copied' : 'shared-nocopy'; });
      }, function (err) {
        if (isAbort(err)) return 'cancel';
        return downloadWithCopy();
      });
    }
    if (file && typeof nav.share === 'function') {
      // title 은 넘기지 않는다(Android Chrome 이 "제목 - 본문"으로 이어 붙이는 중복 제목 버그 방지).
      // text 는 개인 금액이 없는 기본 URL 한 줄만.
      var withText = url ? { files: [file], text: url } : { files: [file] };
      if (canShareData(withText)) {
        return nav.share(withText).then(function () { return 'shared'; }, function (err) {
          if (isAbort(err)) return 'cancel';
          // files+text 조합을 거부하는 브라우저 → 파일만 공유 + 링크 클립보드 복사로 폴백
          if (canShareData({ files: [file] })) return shareFilesOnly();
          return downloadWithCopy();
        });
      }
      if (canShareData({ files: [file] })) return shareFilesOnly();
    }
    return downloadWithCopy();
  }
  /** 클립보드 복사 → Promise<boolean> */
  function copyText(text) {
    var nav = window.navigator || {};
    return new Promise(function (resolve) {
      function fallback() {
        try {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-1000px';
          ta.style.left = '-1000px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try { ta.setSelectionRange(0, ta.value.length); } catch (e) {}
          var ok = document.execCommand('copy');
          document.body.removeChild(ta);
          resolve(!!ok);
        } catch (e) { resolve(false); }
      }
      if (nav.clipboard && nav.clipboard.writeText) {
        nav.clipboard.writeText(text).then(function () { resolve(true); }, fallback);
      } else {
        fallback();
      }
    });
  }
  var toastTimer = 0;
  function toast(msg) {
    var el = document.getElementById('shToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'shToast';
      el.className = 'sh-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { el.classList.remove('show'); }, 1900);
  }

  /**
   * 결과 카드의 '결과 공유' 버튼 + 팝오버 메뉴 동작 연결.
   * resultEl 은 결과가 다시 그려질 때마다 innerHTML 만 바뀌는 고정 컨테이너여야 합니다.
   * opts = { buildCard: () => HTMLCanvasElement, summary: () => string, filename: () => string, shareUrl: string,
   *          buildRankCard?: () => HTMLCanvasElement, rankFilename?: () => string }   (buildRankCard 가 있으면 'rank' 메뉴 항목 지원)
   * shareUrl 은 이미지와 함께 보낼 페이지 기본 URL 한 줄(예: https://mohading.com/tax/salary/)
   */
  function bindMenu(resultEl, opts) {
    function menuEl() { return resultEl.querySelector('.share-menu'); }
    function btnEl() { return resultEl.querySelector('.share-btn'); }
    function close() {
      var m = menuEl(), b = btnEl();
      if (m) m.hidden = true;
      if (b) b.setAttribute('aria-expanded', 'false');
    }
    function closeAll() {
      Array.prototype.forEach.call(document.querySelectorAll('.share-menu'), function (x) { x.hidden = true; });
      Array.prototype.forEach.call(document.querySelectorAll('.share-btn'), function (x) { x.setAttribute('aria-expanded', 'false'); });
    }

    document.addEventListener('click', function (e) {
      if (e.target && e.target.closest && e.target.closest('.res-actions')) return;
      closeAll();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAll();
    });

    var busy = false;
    function setBtnLabel(text, done) {
      var b = btnEl();
      if (!b) return;
      b.classList.toggle('done', !!done);
      var l = b.querySelector('.sh-txt');
      if (l) l.textContent = text;
    }
    function resetBtn() {
      var b = btnEl();
      if (!b) return;
      b.classList.remove('done', 'busy');
      b.removeAttribute('aria-busy');
      var l = b.querySelector('.sh-txt');
      if (l) l.textContent = '결과 공유';
    }

    function runImage(kind) {
      if (busy) return;
      // kind='rank' → 피파 랭크 카드(opts.buildRankCard), 그 밖에는 기본 결과 카드(opts.buildCard)
      var builder = (kind === 'rank' && typeof opts.buildRankCard === 'function') ? opts.buildRankCard : opts.buildCard;
      var filename = (kind === 'rank' && typeof opts.rankFilename === 'function') ? opts.rankFilename() : opts.filename();
      if (typeof builder !== 'function') return;
      busy = true;
      close();
      var b = btnEl();
      if (b) { b.classList.add('busy'); b.setAttribute('aria-busy', 'true'); }
      setBtnLabel('카드 만드는 중…', false);
      var fontsReady = (document.fonts && document.fonts.ready)
        ? document.fonts.ready.catch(function () {}) : Promise.resolve();
      fontsReady.then(function () {
        var canvas = builder();
        return toBlob(canvas);
      }).then(function (blob) {
        if (!blob) throw new Error('PNG blob is empty');
        return shareOrDownload(blob, filename, opts.shareUrl || '');
      }).then(function (how) {
        if (how === 'shared-copied') toast('이미지 공유 · 링크도 복사됨 ✓');
        else if (how === 'shared-nocopy') toast('이미지 공유됨 ✓');
        else if (how === 'downloaded-copied') toast('이미지 저장 · 링크 복사됨 ✓');
        else if (how === 'downloaded') toast('이미지 저장됨 ✓');
        else if (how === 'fail') toast('이미지 저장에 실패했습니다');
        // 'shared' → 공유 시트로 이미지+링크가 함께 나감 · 'cancel' → 사용자가 닫음 (조용히)
      }).catch(function (err) {
        if (window.console) console.error(err);
        toast('이미지 카드를 만들지 못했습니다');
      }).then(function () {
        busy = false;
        resetBtn();
      });
    }

    function runText() {
      close();
      copyText(opts.summary()).then(function (ok) {
        toast(ok ? '복사됨 ✓' : '복사에 실패했습니다');
        if (!ok) return;
        setBtnLabel('복사됨 ✓', true);
        var b = btnEl();
        window.setTimeout(function () { if (b && b.isConnected) resetBtn(); }, 2000);
      });
    }

    resultEl.addEventListener('click', function (e) {
      var t = e.target;
      if (!t || !t.closest) return;
      var btn = t.closest('.share-btn');
      if (btn) {
        var m = menuEl();
        if (!m) return;
        var willOpen = m.hidden;
        closeAll();
        if (willOpen) {
          m.hidden = false;
          btn.setAttribute('aria-expanded', 'true');
          var first = m.querySelector('.share-item');
          if (first) { try { first.focus({ preventScroll: true }); } catch (err) {} }
        }
        return;
      }
      var item = t.closest('.share-item');
      if (!item) return;
      var action = item.getAttribute('data-share-action');
      if (action === 'rank') runImage('rank');
      else if (action === 'image') runImage('image');
      else if (action === 'text') runText();
    });
  }

  window.TaxShare = {
    FONT: FONT, C: C,
    setFont: setFont, roundRect: roundRect, wrapLines: wrapLines, fitSize: fitSize,
    makeCard: makeCard, drawCardBase: drawCardBase, drawLogo: drawLogo, drawHeader: drawHeader,
    drawBigAmount: drawBigAmount, drawFooter: drawFooter, drawPill: drawPill,
    toBlob: toBlob, downloadBlob: downloadBlob, shareOrDownload: shareOrDownload,
    copyText: copyText, toast: toast, bindMenu: bindMenu
  };
})();
