/* 모하딩 세금 계산기 — 🏠 부동산 양도소득세 탭 (v1 단독 노출 모듈)
 * 계산은 js/calc.js 의 calcRealEstate() 순수 함수가 담당하고, 여기서는 입력·표시만 다룹니다.
 * 2026-12-29 기준 세법: 1세대 1주택 12억 비과세·고가주택 안분, 장특공 표1/표2,
 * 조정대상지역 다주택 중과(2026.5.10 재적용 · 2027~2028 한시 완화 · 부칙 특례), 단기세율, 공동명의 분산. */
(function () {
  'use strict';
  var C = window.TaxCalc, UI = window.TaxUI;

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
    '          <span class="with-unit"><input class="inp" type="number" id="re-resY" min="0" max="60" step="1" value="10" inputmode="numeric" aria-label="거주 년"><em>년</em></span>',
    '          <span class="with-unit"><input class="inp" type="number" id="re-resM" min="0" max="11" step="1" value="0" inputmode="numeric" aria-label="거주 개월"><em>개월</em></span>',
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
    '        <input class="inp money" id="re-sale" type="text" inputmode="numeric" value="1,500,000,000">',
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
    '        <input class="inp money" id="re-acq" type="text" inputmode="numeric" value="800,000,000">',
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
    '        <input class="inp money" id="re-exp" type="text" inputmode="numeric" value="30,000,000">',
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
    '        <span class="with-unit"><input class="inp" type="number" id="re-share" min="1" max="100" step="1" value="100" inputmode="numeric" aria-label="지분율 %"><em>%</em></span>',
    '      </div>',
    '    </div>',
    '',
    '    <label class="check"><input type="checkbox" id="re-basic" checked><span>양도소득 기본공제 250만 원 적용 <small>— 연 1회</small></span></label>',
    '',
    '    <p class="form-note">필요경비에는 취득세·법무사 비용·중개보수·자본적 지출(확장·리모델링 등)을 넣습니다. 12억 원을 넘는 1세대 1주택(고가주택)은 양도차익과 장특공을 같은 비율로 안분합니다.</p>',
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

    /* ── 절세 포인트 문구 ── */
    function buildTips(res, inp) {
      var tips = [];
      var m = res.main, h = res.holding;
      if (m.exempt) {
        tips.push('12억 원을 넘겨 팔면 (양도가액−12억)÷양도가액 비율만큼만 과세됩니다. 필요경비(취득세·중개보수·자본적 지출)를 빠짐없이 챙기세요.');
        tips.push('취득 당시 조정대상지역이었다면 실제로 2년 이상 거주해야 비과세가 유지됩니다(주민등록 전입·전출 기록 기준).');
        return tips;
      }
      if (inp.type === 'single') {
        if (m.ratio != null) {
          tips.push('1세대 1주택 장특공은 보유 연 4%(최대 40%) + 거주 연 4%(최대 40%) = 최대 80%입니다. 거주 1년마다 4%p씩 올라갑니다.');
          if (res.residenceYears < 10) tips.push('지금 거주 ' + res.residenceYears + '년 — 10년을 채우면 장특공이 ' + ((10 - Math.min(res.residenceYears, 10)) * 4) + '%p 더 커집니다.');
        } else if (m.flatRate) {
          tips.push('보유 2년 미만 주택은 1년 미만 70% · 1~2년 미만 60% 단기세율이 적용됩니다. 2년 이상 보유하면 기본세율(6~45%)로 내려갑니다.');
        } else {
          tips.push('거주 요건(취득 당시 조정대상지역 → 2년 거주)을 채우지 못해 1세대 1주택 장특공(표2) 대신 일반 장특공(표1)이 적용됐습니다.');
        }
      } else if (inp.type === 'multi') {
        if (m.addPp > 0) {
          tips.push('조정대상지역 다주택 중과는 2026.5.10.부터 재적용 중입니다. 2027년(+5%p/+10%p)·2028년(+10%p/+15%p) 한시 완화가 있으나 장특공 배제는 그대로이고, 완화 대상 시행령은 아직 공포 전입니다.');
          tips.push('조정대상지역 1채 + 비조정지역 1채인 2주택자라면 비조정지역 주택을 먼저 팔아 다주택자 지위를 해소해 중과를 피할 수 있습니다.');
        } else if (!inp.isAdjArea) {
          tips.push('비조정지역 주택은 다주택자도 중과 없이 기본세율과 표1 장특공(3년 6% ~ 15년 30%)이 적용됩니다.');
        } else {
          tips.push('2026.5.9.까지 양도(또는 토지거래허가 신청·매매계약 체결 후 기한 내 양도)한 주택은 중과 배제(기본세율 + 표1 장특공)가 적용됐습니다.');
        }
      } else if (inp.type === 'general') {
        if (inp.nonBusinessLand) tips.push('비사업용 토지는 장특공이 배제되고 기본세율에 +10%p(2028년 양도분부터 +20%p)가 붙습니다. 사업용 토지 요건을 확인해 보세요.');
        else tips.push('일반 부동산은 3년 이상 보유하면 매년 2%, 최대 30%(15년) 장특공이 적용됩니다. 취득세·중개보수·자본적 지출을 필요경비에 꼭 넣으세요.');
      } else if (inp.type === 'presale') {
        tips.push('분양권은 보유기간과 관계없이 60% 단일세율(1년 미만 70%)이고 장특공이 없습니다. 1년만 넘겨도 세율이 10%p 내려갑니다.');
      }
      if (res.comparison && res.comparison.saving > 0) {
        tips.unshift('공동명의(' + res.comparison.sharePct + '%)면 사람마다 기본공제 250만 원과 누진구간을 각각 적용받아 총 세액이 ' + UI.won(res.comparison.saving) + ' 줄어듭니다(단독명의 대비). 증여취득세·이월과세도 함께 확인하세요.');
      }
      if (!inp.basicDeduction) tips.push('기본공제 250만 원은 연 1회 적용됩니다. 한 해에 여러 건을 양도하면 먼저 양도한 자산부터 차감됩니다.');
      return tips.slice(0, 3);
    }

    /* ── 결과 그리기 ── */
    function renderResult(res, inp) {
      if (!res.valid) {
        els.result.innerHTML = '<div class="res-empty"><p class="res-empty-title">날짜를 확인해 주세요</p><p>' + UI.esc(res.holding.label) + '</p></div>';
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
        html += '<div class="tips"><h4>💡 절세 포인트</h4><ul>' + tips.map(function (t) { return '<li>' + UI.esc(t) + '</li>'; }).join('') + '</ul></div>';
      }
      if (res.notes && res.notes.length) {
        html += '<div class="res-notes"><ul>' + res.notes.map(function (t) { return '<li>' + UI.esc(t) + '</li>'; }).join('') + '</ul></div>';
      }
      html += '<p class="disclaimer">모의 계산 참고용입니다. 실제 신고·납부는 국세청 홈택스 또는 세무사 상담으로 확인해 주세요. · 기준일 2026. 12. 29. 현행 세법</p>';
      els.result.innerHTML = html;
    }

    function update() {
      var inp = readInput();
      var res = C.calcRealEstate(inp);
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
