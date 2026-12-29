/* 모하딩 세금 계산기 — 탭(모듈) 등록소
 *
 * 계산기 탭은 모두 같은 방식으로 붙습니다:
 *
 *   1) js/tabs/<id>.js 파일을 만든다 (js/tabs/realestate.js 가 본보기)
 *      registerTaxModule({
 *        id: 'acquisition',            // 고유 id (해시 라우팅 #acquisition)
 *        icon: '🏷️',
 *        label: '취득세',              // 탭 버튼 문구
 *        title: '부동산 취득세 계산기',
 *        desc: '한 줄 설명',
 *        mount(root) { ... }           // root(<section role="tabpanel">)에 화면 그리고 이벤트 연결
 *      });
 *   2) index.html <head> 아래 스크립트 목록에 <script src="js/tabs/acquisition.js"></script> 한 줄 추가
 *   3) (선택) js/calc.js 에 순수 계산 함수, tests/verify.js 에 손계산 검산 추가
 *
 * app.js 가 탭 버튼·패널·해시 라우팅(#id)·키보드 이동을 자동으로 만들어 줍니다.
 * 탭이 하나뿐이면 탭 바는 자동으로 숨겨집니다.
 */
(function () {
  'use strict';
  window.TAX_CALC_MODULES = window.TAX_CALC_MODULES || [];
  window.registerTaxModule = function (def) {
    if (!def || !def.id || typeof def.mount !== 'function') throw new Error('registerTaxModule: id 와 mount 가 필요합니다');
    window.TAX_CALC_MODULES.push(def);
    return def;
  };
})();
