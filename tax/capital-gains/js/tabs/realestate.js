/* 모하딩 세금 계산기 — 🏠 부동산 양도소득세 탭 (v1 단독 노출 모듈)
 * 계산은 js/calc.js 의 calcRealEstate() 순수 함수가 담당하고, 여기서는 입력·표시만 다룹니다.
 * 2026-12-29 기준 세법: 1세대 1주택 12억 비과세·고가주택 안분, 장특공 표1/표2,
 * 조정대상지역 다주택 중과(2026.5.10 재적용 · 2027~2028 한시 완화 · 부칙 특례), 단기세율, 공동명의 분산. */
(function () {
  'use strict';
  var C = window.TaxCalc, UI = window.TaxUI, SHARE = window.TaxShare;

  var SHARE_URL = 'https://mohading.com/tax/capital-gains/';
  var SHARE_ICON = '<svg class="sh-ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.6" y1="10.6" x2="15.4" y2="6.4"/><line x1="8.6" y1="13.4" x2="15.4" y2="17.6"/></svg>';
  /* 결과 공유 버튼 + 팝오버(이미지 카드 공유 · 텍스트 요약 복사) */
  var SHARE_ACTIONS_HTML = '<div class="res-actions">' +
    '<button type="button" class="share-btn" data-share="capital-gains" aria-haspopup="true" aria-expanded="false" aria-controls="shareMenu">' + SHARE_ICON + '<span class="sh-txt">결과 공유</span></button>' +
    '<div class="share-menu" id="shareMenu" role="menu" aria-label="결과 공유 방법" hidden>' +
      '<button type="button" class="share-item primary" role="menuitem" data-share-action="image"><span class="si-ico" aria-hidden="true">🖼️</span><span class="si-txt"><b>이미지 카드로 공유</b><small>결과를 카드 PNG로 깔끔하게</small></span></button>' +
      '<button type="button" class="share-item" role="menuitem" data-share-action="text"><span class="si-ico" aria-hidden="true">📋</span><span class="si-txt"><b>텍스트 요약 복사</b><small>금액 요약 + 기본 링크</small></span></button>' +
    '</div>' +
  '</div>';
  var TYPE_LABEL = { single: '1세대 1주택', multi: '주택 (다주택)', general: '일반 (상가·토지)', presale: '분양권' };
  var AUTOFILL_OFF = 'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" data-form-type="other"';

  var TEMPLATE = [
    '<div class="layout">',
    '  <form class="card form-card" id="reForm" autocomplete="off" novalidate>',
    '    <div class="field">',
    '      <span class="lbl" id="re-type-lbl">부동산 유형</span>',
    '      <div class="seg seg-wrap" role="radiogroup" aria-labelledby="re-type-lbl" data-seg="type">',
    '        <button type="button" class="seg-btn on" role="radio" aria-checked="true" data-val="single">1세대 1주택</button>',
    '        <button type="button" class="seg-btn" role="radio" aria-checked="false" data-val="multi">주택 (다주택)</button>',
    '        <button type="button" class="seg-btn" role="radio" aria-checked="false" data-val="general">일반 (상가·토지)</button>',
    '        <button type="button" class="seg-btn" role="radio" aria-checked="false" data-val="presale">분양권</button>',
    '      </div>',
    '    </div>',
    '',
    '    <div class="subblock" data-for="single">',
    '      <label class="check"><input type="checkbox" id="re-acqAdj"><span>취득 당시 조정대상지역 <small>— 2년 이상 거주해야 비과세</small></span></label>',
    '      <div class="field">',
    '        <span class="lbl" id="re-res-lbl">거주기간 <small>(장특공 거주분·비과세 거주 요건)</small></span>',
    '        <div class="inline-inputs" role="group" aria-labelledby="re-res-lbl">',
    '          <span class="with-unit"><input class="inp" type="number" id="re-resY" name="resYears" min="0" max="60" step="1" value="10" inputmode="numeric" aria-label="거주 년" enterkeyhint="done"><em>년</em></span>',
    '          <span class="with-unit"><input class="inp" type="number" id="re-resM" name="resMonths" min="0" max="11" step="1" value="0" inputmode="numeric" aria-label="거주 개월" enterkeyhint="done"><em>개월</em></span>',
    '        </div>',
    '      </div>',
    '    </div>',
    '',
    '    <div class="subblock" data-for="multi" hidden>',
    '      <div class="field">',
    '        <span class="lbl" id="re-hc-lbl">양도일 현재 주택 수 <small>(입주권·분양권 포함)</small></span>',
    '        <div class="seg" role="radiogroup" aria-labelledby="re-hc-lbl" data-seg="houseCount">',
    '          <button type="button" class="seg-btn on" role="radio" aria-checked="true" data-val="2">2주택</button>',
    '          <button type="button" class="seg-btn" role="radio" aria-checked="false" data-val="3">3주택 이상</button>',
    '        </div>',
    '      </div>',
    '      <label class="check"><input type="checkbox" id="re-isAdj"><span>양도 주택이 조정대상지역 <small>— 서울 25개 구 전역 · 경기 12곳</small></span></label>',
    '    </div>',
    '',
    '    <div class="subblock" data-for="general" hidden>',
    '      <label class="check"><input type="checkbox" id="re-nonBiz"><span>비사업용 토지 <small>— 기본세율 +10%p, 장특공 배제</small></span></label>',
    '    </div>',
    '',
    '    <div class="field">',
    '      <label class="lbl" for="re-sale">양도가액</label>',
    '      <div class="money-row">',
    '        <input class="inp money" id="re-sale" name="salePrice" type="text" inputmode="numeric" value="1,500,000,000" ' + AUTOFILL_OFF + ' enterkeyhint="done">',
    '        <span class="unit">원</span>',
    '      </div>',
    '      <div class="quick">',
    '        <button type="button" class="chip" data-add="10000000" data-target="re-sale">+1천만</button>',
    '        <button type="button" class="chip" data-add="100000000" data-target="re-sale">+1억</button>',
    '        <button type="button" class="chip chip-x" data-clear="re-sale">지우기</button>',
    '      </div>',
    '      <p class="ko" id="re-sale-ko">15억 원</p>',
    '    </div>',
    '',
    '    <div class="field">',
    '      <label class="lbl" for="re-acq">취득가액</label>',
    '      <div class="money-row">',
    '        <input class="inp money" id="re-acq" name="acqPrice" type="text" inputmode="numeric" value="800,000,000" ' + AUTOFILL_OFF + ' enterkeyhint="done">',
    '        <span class="unit">원</span>',
    '      </div>',
    '      <div class="quick">',
    '        <button type="button" class="chip" data-add="10000000" data-target="re-acq">+1천만</button>',
    '        <button type="button" class="chip" data-add="100000000" data-target="re-acq">+1억</button>',
    '        <button type="button" class="chip chip-x" data-clear="re-acq">지우기</button>',
    '      </div>',
    '      <p class="ko" id="re-acq-ko">8억 원</p>',
    '    </div>',
    '',
    '    <div class="field">',
    '      <label class="lbl" for="re-exp">필요경비 <small>(취득세·중개보수·자본적 지출)</small></label>',
    '      <div class="money-row">',
    '        <input class="inp money" id="re-exp" name="expenses" type="text" inputmode="numeric" value="30,000,000" ' + AUTOFILL_OFF + ' enterkeyhint="done">',
    '        <span class="unit">원</span>',
    '      </div>',
    '      <div class="quick">',
    '        <button type="button" class="chip" data-add="10000000" data-target="re-exp">+1천만</button>',
    '        <button type="button" class="chip" data-add="100000000" data-target="re-exp">+1억</button>',
    '        <button type="button" class="chip chip-x" data-clear="re-exp">지우기</button>',
    '      </div>',
    '      <p class="ko" id="re-exp-ko">3,000만 원</p>',
    '    </div>',
    '',
    '    <div class="field two-col">',
    '      <div><label class="lbl" for="re-acqDate">취득일</label><input class="inp date-inp" type="date" id="re-acqDate" value="2016-01-15"></div>',
    '      <div><label class="lbl" for="re-trDate">양도일</label><input class="inp date-inp" type="date" id="re-trDate" value="2026-12-29"></div>',
    '    </div>',
    '    <p class="period">보유기간 <b id="re-hold">10년 11개월</b> <span class="pn" id="re-holdNote">· 2년 이상</span></p>',
    '',
    '    <div class="field">',
    '      <span class="lbl" id="re-share-lbl">공동명의 지분율 <small>(본인 지분)</small></span>',
    '      <div class="seg" role="radiogroup" aria-labelledby="re-share-lbl" data-seg="share">',
    '        <button type="button" class="seg-btn on" role="radio" aria-checked="true" data-val="100">단독 100%</button>',
    '        <button type="button" class="seg-btn" role="radio" aria-checked="false" data-val="50">부부 50:50</button>',
    '        <button type="button" class="seg-btn" role="radio" aria-checked="false" data-val="custom">직접 입력</button>',
    '      </div>',
    '      <div class="share-custom" id="re-shareCustom" hidden>',
    '        <span class="with-unit"><input class="inp" type="number" id="re-share" name="sharePct" min="1" max="100" step="1" value="100" inputmode="numeric" aria-label="지분율 %" enterkeyhint="done"><em>%</em></span>',
    '      </div>',
    '    </div>',
    '',
    '    <label class="check"><input type="checkbox" id="re-basic" checked><span>양도소득 기본공제 250만 원 적용 <small>— 연 1회</small></span></label>',
    '',
    '    <details class="help-note">',
    '      <summary><span class="help-q" aria-hidden="true">?</span> 필요경비·고가주택 안분 기준</summary>',
    '      <p>필요경비에는 취득세·법무사 비용·중개보수·자본적 지출(확장·리모델링 등)을 넣습니다. 양도가액 12억 원을 넘는 1세대 1주택은 초과분 비율만큼 양도차익과 장특공을 안분합니다.</p>',
    '    </details>',
    '  </form>',
    '',
    '  <aside class="card result-card" id="reResult" aria-live="polite"></aside>',
    '</div>'
  ].join('\n');

  function mount(root) {
    root.innerHTML = TEMPLATE;
    var q = function (sel) { return root.querySelector(sel); };
    var form = q('#reForm');
    var els = {
      form: form,
      sale: q('#re-sale'), acq: q('#re-acq'), exp: q('#re-exp'),
      acqDate: q('#re-acqDate'), trDate: q('#re-trDate'), hold: q('#re-hold'), holdNote: q('#re-holdNote'),
      acqAdj: q('#re-acqAdj'), resY: q('#re-resY'), resM: q('#re-resM'),
      isAdj: q('#re-isAdj'), nonBiz: q('#re-nonBiz'), basic: q('#re-basic'),
      shareInput: q('#re-share'), shareCustom: q('#re-shareCustom'),
      result: q('#reResult')
    };
    var state = { type: 'single', houseCount: 2, shareMode: '100' };
    var koEls = { sale: q('#re-sale-ko'), acq: q('#re-acq-ko'), exp: q('#re-exp-ko') };
    var moneyInputs = { sale: els.sale, acq: els.acq, exp: els.exp };

    /* ── 입력 읽기 ── */
    function getSharePct() {
      if (state.shareMode === 'custom') {
        var v = Math.round(UI.parseNum(els.shareInput.value));
        return Math.min(100, Math.max(1, v || 100));
      }
      return Number(state.shareMode) || 100;
    }
    function readInput() {
      return {
        type: state.type,
        salePrice: UI.parseNum(els.sale.value),
        acqPrice: UI.parseNum(els.acq.value),
        expenses: UI.parseNum(els.exp.value),
        acqDate: els.acqDate.value,
        trDate: els.trDate.value,
        residenceYears: Math.max(0, Math.round(UI.parseNum(els.resY.value))),
        residenceMonths: Math.min(11, Math.max(0, Math.round(UI.parseNum(els.resM.value)))),
        houseCount: state.houseCount,
        isAdjArea: els.isAdj.checked,
        acqAdjArea: els.acqAdj.checked,
        nonBusinessLand: els.nonBiz.checked,
        basicDeduction: els.basic.checked,
        sharePct: getSharePct()
      };
    }

    /* ── 금액 표시 ── */
    function syncKo(key) {
      koEls[key].textContent = UI.korAmount(UI.parseNum(moneyInputs[key].value));
    }
    function syncHolding(h) {
      if (!h.valid) { els.hold.textContent = '—'; els.holdNote.textContent = '· ' + h.label; return; }
      els.hold.textContent = h.label;
      els.holdNote.textContent = h.under1y ? '· 1년 미만' : (h.under2y ? '· 1~2년 미만' : '· 2년 이상');
    }

    /* ── 절세 포인트 문구 (짧은 한 줄 요약) ── */
    function buildTips(res, inp) {
      var tips = [];
      var m = res.main;
      if (m.exempt) {
        tips.push('12억 원 초과분 비율만 과세됩니다. 필요경비를 빠짐없이 챙기세요.');
        tips.push('취득 당시 조정대상지역이면 2년 이상 거주해야 비과세가 유지됩니다.');
        return tips;
      }
      if (inp.type === 'single') {
        if (m.ratio != null) {
          tips.push('1세대 1주택 장특공은 보유 연 4% + 거주 연 4%, 최대 80%입니다.');
          if (res.residenceYears < 10) tips.push('거주 ' + res.residenceYears + '년 — 10년을 채우면 장특공이 ' + ((10 - Math.min(res.residenceYears, 10)) * 4) + '%p 더 커집니다.');
        } else if (m.flatRate) {
          tips.push('2년 미만 보유는 단기세율 70%·60%가 적용됩니다. 2년 이상이면 기본세율로 내려갑니다.');
        } else {
          tips.push('거주 요건을 못 채워 일반 장특공(표1)이 적용됐습니다.');
        }
      } else if (inp.type === 'multi') {
        if (m.addPp > 0) {
          tips.push('조정대상지역 다주택 중과 적용 — 장특공 배제, 2027~2028년 한시 완화(시행령 미공포).');
          tips.push('비조정지역 주택을 먼저 팔면 다주택자 중과를 피할 수 있습니다.');
        } else if (!inp.isAdjArea) {
          tips.push('비조정지역 주택은 다주택자도 중과 없이 기본세율과 표1 장특공이 적용됩니다.');
        } else {
          tips.push('2026.5.9.까지 양도분은 중과 배제(기본세율 + 표1 장특공)가 적용됐습니다.');
        }
      } else if (inp.type === 'general') {
        if (inp.nonBusinessLand) tips.push('비사업용 토지는 장특공 배제, 기본세율 +10%p(2028년부터 +20%p)입니다.');
        else tips.push('일반 부동산은 3년 이상 보유 시 매년 2%, 최대 30% 장특공이 적용됩니다.');
      } else if (inp.type === 'presale') {
        tips.push('분양권은 60% 단일세율(1년 미만 70%)이고 장특공이 없습니다.');
      }
      if (res.comparison && res.comparison.saving > 0) {
        tips.unshift('공동명의 ' + res.comparison.sharePct + '%로 ' + UI.won(res.comparison.saving) + ' 절감 — 기본공제·누진구간을 각각 적용받습니다.');
      }
      if (!inp.basicDeduction) tips.push('기본공제 250만 원은 연 1회만 적용됩니다.');
      return tips.slice(0, 3);
    }

    /* ── 결과 그리기 ── */
    function renderResult(res, inp) {
      if (!res.valid) {
        var empty = '<div class="res-empty"><p class="res-empty-title">날짜를 확인해 주세요</p><p>' + UI.esc(res.holding.label) + '</p></div>';
        if (empty !== lastResultHtml) { els.result.innerHTML = empty; lastResultHtml = empty; }
        return;
      }
      var m = res.main;
      var badgeCls = m.exempt ? 'ok' : (m.addPp > 0 ? 'heavy' : '');
      var html = '<div class="badges">' + (m.badges || []).map(function (b) {
        return '<span class="badge ' + badgeCls + '">' + UI.esc(b) + '</span>';
      }).join('') + '</div>';

      if (m.exempt) {
        html += '<p class="res-label">최종 예상 납부세액</p>';
        html += '<p class="res-big">0<span>원</span></p>';
        html += '<p class="res-sub">1세대 1주택 비과세 — 양도소득세와 지방소득세가 모두 0원입니다.</p>';
        html += '<div class="exempt-box"><b>비과세 요건 충족</b><ul>';
        html += '<li>양도가액 12억 원 이하 (' + UI.korAmount(inp.salePrice) + ')</li>';
        html += '<li>2년 이상 보유 (' + UI.esc(res.holding.label) + ')' + (inp.acqAdjArea ? ' · 취득 당시 조정대상지역이라 2년 이상 거주' : '') + '</li>';
        html += '</ul><p class="muted">양도가액이 12억 원을 넘으면 전체 양도차익에서 (양도가액−12억)÷양도가액 비율만큼 과세됩니다.</p></div>';
      } else {
        var shareNote = res.sharePct < 100 ? ' · 본인 지분 ' + res.sharePct + '% 기준' : '';
        html += '<p class="res-label">최종 예상 납부세액' + UI.esc(shareNote) + '</p>';
        html += '<p class="res-big">' + UI.comma(m.totalTax) + '<span>원</span></p>';
        html += '<p class="res-sub">양도소득세 ' + UI.comma(m.incomeTax) + '원 + 지방소득세 ' + UI.comma(m.localTax) + '원</p>';

        if (res.steps && res.steps.length) {
          html += '<table class="steps"><caption class="sr-only">단계별 계산 과정</caption><tbody>';
          res.steps.forEach(function (s) {
            if (s.k === 'rate' || s.k === 'note') {
              html += '<tr class="r-' + s.k + '"><th>' + UI.esc(s.label) + '</th><td>' + UI.esc(s.text || '') + '</td></tr>';
            } else {
              html += '<tr class="r-' + s.k + '"><th>' + UI.esc(s.label) + (s.note ? '<small>' + UI.esc(s.note) + '</small>' : '') + '</th><td>' + UI.won(s.amount) + '</td></tr>';
            }
          });
          html += '</tbody></table>';
        }
      }

      if (res.comparison) {
        var c = res.comparison;
        var word = c.saving > 0 ? '절감액' : (c.saving < 0 ? '증감액' : '차이');
        html += '<div class="compare"><h4>공동명의 ' + c.sharePct + '% 분산 비교</h4>';
        html += '<div class="cmp-row"><span>단독명의 세액</span><b>' + UI.won(c.soleTotal) + '</b></div>';
        html += '<div class="cmp-row"><span>공동명의 총 세액 (' + c.owners + '명)</span><b>' + UI.won(c.jointTotal) + '</b></div>';
        html += '<div class="cmp-row save"><span>' + word + '</span><b>' + UI.won(c.saving) + '</b></div></div>';
      }

      var tips = buildTips(res, inp);
      if (tips.length) {
        html += '<div class="tips"><p class="tips-lead"><span class="tips-tag">💡 절세 포인트</span><span>' + UI.esc(tips[0]) + '</span></p>';
        if (tips.length > 1) {
          html += '<details class="tips-more"><summary>더 보기 +' + (tips.length - 1) + '</summary><ul>' + tips.slice(1).map(function (t) { return '<li>' + UI.esc(t) + '</li>'; }).join('') + '</ul></details>';
        }
        html += '</div>';
      }
      if (res.notes && res.notes.length) {
        html += '<details class="res-notes"><summary>참고사항 <em>' + res.notes.length + '</em></summary><ul>' + res.notes.map(function (t) { return '<li>' + UI.esc(t) + '</li>'; }).join('') + '</ul></details>';
      }
      html += SHARE_ACTIONS_HTML;
      html += '<p class="disclaimer">모의 계산 참고용 · 실제 신고는 국세청 홈택스</p>';
      // 같은 내용이면 다시 그리지 않는다 — 입력칸 blur로 공유 버튼을 누른 순간 클릭이 사라지는 것을 막는다
      if (html !== lastResultHtml) { els.result.innerHTML = html; lastResultHtml = html; }
    }
    var lastResultHtml = '';

    /* ── 결과 공유 (요약 텍스트 — 금액은 URL에 넣지 않고 기본 주소만 붙인다) ── */
    function kor(v) {
      var n = Math.round(Number(v) || 0);
      if (!n) return '0원';
      return UI.korAmount(n).replace(/\s*원$/, ' 원');
    }
    function shareSummary(res, inp) {
      var m = res.main;
      var L = [];
      L.push('[부동산 양도소득세 계산 결과]');
      var typeTxt = TYPE_LABEL[inp.type] || inp.type;
      if (inp.type === 'multi') typeTxt += (inp.houseCount >= 3 ? ' · 3주택 이상' : ' · 2주택') + (inp.isAdjArea ? ' · 조정대상지역' : ' · 비조정지역');
      L.push('유형: ' + typeTxt + ' (양도 ' + kor(inp.salePrice) + ' · 취득 ' + kor(inp.acqPrice) + ' · 경비 ' + kor(inp.expenses) + ')');
      if (res.sharePct < 100) L.push('지분: 본인 ' + res.sharePct + '% 기준 (공동명의)');
      L.push('보유 ' + res.holding.label + ' · 양도차익 ' + kor(m.gainTotal));
      if (m.exempt) {
        L.push('예상 납부세액: 0원 (1세대 1주택 비과세)');
      } else if (m.totalTax > 0) {
        L.push('예상 납부세액: ' + UI.won(m.totalTax) + ' (양도세 ' + UI.comma(m.incomeTax) + ' + 지방세 ' + UI.comma(m.localTax) + ')');
      } else {
        L.push('예상 납부세액: 0원 (양도차익 없음)');
      }
      L.push(SHARE_URL);
      return L.join('\n');
    }
    // 결과 공유: 팝오버 메뉴 → 이미지 카드(PNG) 공유/저장 또는 텍스트 요약 복사
    SHARE.bindMenu(els.result, {
      buildCard: function () {
        return window.GainsShareCard.build(lastRes, lastInp);
      },
      summary: function () { return shareSummary(lastRes, lastInp); },
      filename: function () { return 'mohading-capital-gains-card.png'; },
      shareUrl: (window.GainsShareCard && window.GainsShareCard.shareUrl) || SHARE_URL
    });

    var lastRes = null;
    var lastInp = null;
    function update() {
      var inp = readInput();
      var res = C.calcRealEstate(inp);
      lastRes = res;
      lastInp = inp;
      syncHolding(res.holding);
      renderResult(res, inp);
    }

    /* ── 이벤트 ── */
    ['sale', 'acq', 'exp'].forEach(function (key) {
      var input = moneyInputs[key];
      input.addEventListener('input', function () { UI.formatMoneyInput(input); syncKo(key); update(); });
      input.addEventListener('blur', function () { UI.formatMoneyInput(input); syncKo(key); });
    });

    form.addEventListener('click', function (e) {
      var addBtn = e.target.closest('.chip[data-add]');
      if (addBtn) {
        var t = document.getElementById(addBtn.getAttribute('data-target'));
        if (t) {
          var v = Math.max(0, UI.parseNum(t.value) + Number(addBtn.getAttribute('data-add')));
          t.value = v ? UI.comma(v) : '0';
          var key = t.id.replace('re-', '');
          syncKo(key); update();
        }
        return;
      }
      var clrBtn = e.target.closest('.chip[data-clear]');
      if (clrBtn) {
        var t2 = document.getElementById(clrBtn.getAttribute('data-clear'));
        if (t2) { t2.value = '0'; syncKo(t2.id.replace('re-', '')); update(); }
        return;
      }
    });

    form.querySelectorAll('[data-seg]').forEach(function (seg) {
      seg.addEventListener('click', function (e) {
        var b = e.target.closest('.seg-btn');
        if (!b || !seg.contains(b)) return;
        Array.prototype.forEach.call(seg.querySelectorAll('.seg-btn'), function (x) {
          x.classList.toggle('on', x === b);
          x.setAttribute('aria-checked', x === b ? 'true' : 'false');
        });
        var name = seg.getAttribute('data-seg'), val = b.getAttribute('data-val');
        if (name === 'type') {
          state.type = val;
          form.querySelectorAll('[data-for]').forEach(function (blk) { blk.hidden = blk.getAttribute('data-for') !== val; });
        } else if (name === 'houseCount') {
          state.houseCount = Number(val);
        } else if (name === 'share') {
          state.shareMode = val;
          if (val === 'custom') {
            els.shareCustom.hidden = false;
            els.shareInput.value = String(getSharePct());
            try { els.shareInput.focus(); } catch (err) {}
          } else {
            els.shareCustom.hidden = true;
            els.shareInput.value = val;
          }
        }
        update();
      });
    });

    [els.acqDate, els.trDate, els.resY, els.resM, els.acqAdj, els.isAdj, els.nonBiz, els.basic, els.shareInput].forEach(function (x) {
      x.addEventListener('input', update);
      x.addEventListener('change', update);
    });

    // 초기 표시
    ['sale', 'acq', 'exp'].forEach(syncKo);
    update();
  }

  window.registerTaxModule({
    id: 'realestate',
    icon: '🏠',
    label: '부동산 양도세',
    title: '부동산 양도소득세 계산기',
    desc: '1세대 1주택 12억 비과세·고가주택 안분, 장기보유특별공제, 다주택 중과, 공동명의 분산 모의계산',
    mount: mount
  });
})();
