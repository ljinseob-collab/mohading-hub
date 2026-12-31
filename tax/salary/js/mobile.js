/* 모하딩 세금 계산기 — 모바일 키보드 대응 (2027 연봉 실수령액 계산기)
 *  - 키보드가 올라와 보이는 영역이 줄면 포커스된 금액 칸(라벨·빠른 버튼 포함)이
 *    보이는 영역 안에 들어오도록 필요한 만큼만 부드럽게 스크롤합니다.
 *    (Android: viewport meta interactive-widget=resizes-content로 레이아웃도 함께 줄어듦,
 *     iOS: visualViewport만 줄어드는 차이를 visualViewport 기준으로 함께 처리)
 *  - 숫자 입력칸에서 Enter/'완료'를 누르면 키보드를 닫습니다(계산은 입력 즉시 갱신).
 */
(function () {
  'use strict';
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var timer = 0;
  var NUMERIC = 'input[inputmode="numeric"], input[type="number"]';

  function headerHeight() {
    var h = document.querySelector('.site-head');
    if (!h) return 0;
    var r = h.getBoundingClientRect();
    // sticky 헤더가 화면 위쪽에 붙어 있을 때만 그 높이를 비워 둔다
    return (r.height > 0 && r.bottom > 0 && r.bottom <= 90) ? Math.min(r.height, 80) : 0;
  }
  function viewportBounds() {
    var vv = window.visualViewport;
    if (vv) return { top: vv.offsetTop, bottom: vv.offsetTop + vv.height };
    return { top: 0, bottom: window.innerHeight };
  }
  function fieldBlock(el) {
    if (!el || !el.closest) return el;
    return el.closest('.field, .ex-row, .subblock, .inline-inputs, .check') || el;
  }
  function scrollByY(dy) {
    if (Math.abs(dy) < 6) return;
    try { window.scrollBy({ top: dy, left: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }
    catch (e) { window.scrollBy(0, dy); }
  }
  function ensureVisible(el) {
    if (!el || document.activeElement !== el) return;
    var r = el.getBoundingClientRect();
    if (!r || !r.height) return;
    var b = viewportBounds();
    var topSafe = b.top + headerHeight() + 10;
    var bottomSafe = b.bottom - 14;
    var room = bottomSafe - topSafe;
    if (room < 60) return; // 보이는 영역이 너무 좁으면 건드리지 않는다
    var dy = 0;
    var block = fieldBlock(el);
    var br = (block && block !== el) ? block.getBoundingClientRect() : null;
    if (br && br.height <= room) {
      // 라벨·입력칸·빠른 버튼 한 블록이 다 들어가면 블록 기준으로 위쪽에 여유를 조금 두고 정리
      if (br.top < topSafe || br.bottom > bottomSafe) {
        dy = br.top - (topSafe + Math.min(10, (room - br.height) / 3));
      }
    } else if (r.bottom > bottomSafe) {
      dy = r.bottom - bottomSafe;
    } else if (r.top < topSafe) {
      dy = r.top - topSafe;
    }
    scrollByY(dy);
  }
  function schedule(el, delay) {
    window.clearTimeout(timer);
    timer = window.setTimeout(function () { ensureVisible(el); }, delay);
  }

  document.addEventListener('focusin', function (e) {
    var el = e.target;
    if (!el || !el.matches || !el.matches(NUMERIC)) return;
    schedule(el, 300); // 키보드가 올라와 표시 영역이 줄어든 뒤 한 번 더 맞춘다
  });
  document.addEventListener('focusout', function () { window.clearTimeout(timer); });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () {
      var el = document.activeElement;
      if (el && el.matches && el.matches(NUMERIC)) schedule(el, 120);
    });
  }

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;
    var el = e.target;
    if (!el || !el.matches || !el.matches(NUMERIC)) return;
    e.preventDefault();
    el.blur();
  });
})();
