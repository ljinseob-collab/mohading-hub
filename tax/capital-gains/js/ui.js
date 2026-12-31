/* 모하딩 세금 계산기 — 공용 UI 헬퍼 (금액 표기·한글 금액·파싱) */
(function () {
  'use strict';

  function comma(x) {
    var v = Math.round(Number(x) || 0);
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function won(x) { return comma(x) + '원'; }

  /** 1250000000 -> "12억 5,000만 원" */
  function korAmount(v) {
    var x = Math.round(Number(v) || 0);
    if (x === 0) return '0원';
    var sign = x < 0 ? '-' : '';
    x = Math.abs(x);
    var jo = Math.floor(x / 1e12);
    var eok = Math.floor((x % 1e12) / 1e8);
    var man = Math.floor((x % 1e8) / 1e4);
    var wonPart = x % 1e4;
    var parts = [];
    if (jo) parts.push(comma(jo) + '조');
    if (eok) parts.push(comma(eok) + '억');
    if (man) parts.push(comma(man) + '만');
    if (wonPart) parts.push(comma(wonPart));
    return sign + parts.join(' ') + '원';
  }

  /** "1,500,000,000원" / "15억" 같은 입력에서 숫자만 뽑아 Number로 */
  function parseNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v).replace(/[^0-9.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /** 숫자 입력칸에 콤마를 입혀 정리 */
  function formatMoneyInput(input) {
    var digits = String(input.value || '').replace(/[^\d]/g, '');
    digits = digits.replace(/^0+(?=\d)/, '');
    input.value = digits ? comma(Number(digits)) : '';
  }

  /** 결과 공유: 모바일 공유 시트(navigator.share) → 없거나 실패하면 클립보드 복사
   *  결과: 'shared' | 'copied' | 'cancel' | 'fail' */
  function shareText(text, title) {
    return new Promise(function (resolve) {
      var nav = window.navigator || {};
      function copyFallback() {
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
          resolve(ok ? 'copied' : 'fail');
        } catch (e) { resolve('fail'); }
      }
      function copy() {
        if (nav.clipboard && nav.clipboard.writeText) {
          nav.clipboard.writeText(text).then(function () { resolve('copied'); }, copyFallback);
        } else {
          copyFallback();
        }
      }
      if (typeof nav.share === 'function') {
        try {
          nav.share({ title: title || document.title, text: text }).then(function () { resolve('shared'); }, function (err) {
            if (err && err.name === 'AbortError') resolve('cancel');
            else copy();
          });
        } catch (e) { copy(); }
      } else {
        copy();
      }
    });
  }

  window.TaxUI = { comma: comma, won: won, korAmount: korAmount, parseNum: parseNum, esc: esc, formatMoneyInput: formatMoneyInput, shareText: shareText };
})();
