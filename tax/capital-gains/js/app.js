/* 모하딩 세금 계산기 — 셸(tab bar · panels · hash routing)
 * window.TAX_CALC_MODULES 에 등록된 모듈을 탭으로 그립니다. */
(function () {
  'use strict';
  var modules = window.TAX_CALC_MODULES || [];
  var tabbar = document.getElementById('tabbar');
  var panels = document.getElementById('panels');
  if (!panels || !modules.length) return;

  var buttons = {};
  var sections = {};

  tabbar.innerHTML = '';
  panels.innerHTML = '';

  modules.forEach(function (m) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab-btn';
    btn.id = 'tab-' + m.id;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', 'panel-' + m.id);
    btn.setAttribute('aria-selected', 'false');
    btn.innerHTML = '<span class="tab-ico" aria-hidden="true">' + (m.icon || '🧮') + '</span><span>' + (m.label || m.id) + '</span>';
    btn.addEventListener('click', function () { activate(m.id, true); });
    tabbar.appendChild(btn);
    buttons[m.id] = btn;

    var sec = document.createElement('section');
    sec.className = 'tab-panel';
    sec.id = 'panel-' + m.id;
    sec.setAttribute('role', 'tabpanel');
    sec.setAttribute('aria-labelledby', 'tab-' + m.id);
    sec.hidden = true;
    panels.appendChild(sec);
    sections[m.id] = sec;

    try { m.mount(sec); } catch (e) { sec.innerHTML = '<div class="card">계산기를 불러오지 못했습니다.</div>'; if (window.console) console.error(e); }
  });

  // 탭이 하나뿐이면 탭 바 숨김 (상단 제목은 모듈이 직접 그린다)
  if (modules.length <= 1) tabbar.hidden = true;

  // 좌우 키로 탭 이동
  tabbar.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    var ids = modules.map(function (m) { return m.id; });
    var cur = ids.indexOf(activeId);
    if (cur < 0) return;
    var next = (cur + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length;
    activate(ids[next], true);
    buttons[ids[next]].focus();
  });

  var activeId = null;
  function activate(id, updateHash) {
    if (!sections[id]) id = modules[0].id;
    activeId = id;
    modules.forEach(function (m) {
      var on = m.id === id;
      sections[m.id].hidden = !on;
      buttons[m.id].classList.toggle('on', on);
      buttons[m.id].setAttribute('aria-selected', on ? 'true' : 'false');
      buttons[m.id].tabIndex = on ? 0 : -1;
    });
    if (updateHash && history.replaceState) {
      try { history.replaceState(null, '', '#' + id); } catch (err) { /* file:// 등 */ }
    }
  }

  var fromHash = (location.hash || '').replace(/^#/, '');
  activate(sections[fromHash] ? fromHash : modules[0].id, false);
  window.addEventListener('hashchange', function () {
    var id = (location.hash || '').replace(/^#/, '');
    if (sections[id] && id !== activeId) activate(id, false);
  });
})();
