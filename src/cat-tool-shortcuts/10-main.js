  // ═══════════════════════════════════════
  //  상수 정의
  // ═══════════════════════════════════════

  const SCRIPT_VERSION = '7.2';
  const LOG_PREFIX = '[CAT 단축키]';

  // DOM 셀렉터
  const SEL = {
    ORIGIN: '.origin_string',
    TEXTAREA: 'textarea.n-input__textarea-el',
    ROW: '[data-v-9a359d1f]',
    DROPDOWN_LABEL: '.n-dropdown-option-body_label, [class*="dropdown-option"] [class*="label"]',
    DROPDOWN_OPTION: '[data-dropdown-option]',
    BUTTON_ICON: 'span.n-button__icon',
    CAT_CONTAINER: '#resultList',
    CAT_CHECK_BTN: 'tbody td.\\!px-\\[2px\\] button.n-button--default-type',
    MODAL_INPUT: '.n-modal-container input.n-input__input-el, .n-modal input.n-input__input-el',
    SEARCH_INPUT: '.n-input-group input.n-input__input-el',
    RADIO_INPUT: '.n-radio-group input.n-radio-input',
    TABS: '.n-tabs-tab',
  };

  // 메뉴 텍스트
  const MENU = {
    ADD_TB: '添加术语表',
    SEARCH_TM: '搜索记忆库',
    GLOBAL_SEARCH: 'globalSearch',
    GLOBAL_SEARCH_TEXT: '全局搜索',
    SEARCH_BTN: '搜索',
  };

  // TB 기본값
  const TB_DEFAULT_NOTE = '용어';

  // 사전 URL
  const DICT_URLS = {
    2: 'https://zh.dict.naver.com/#/search?query=',
    3: 'https://en.dict.naver.com/#/search?query=',
    4: 'https://ko.dict.naver.com/#/search?query=',
  };
  const DICT_NAMES = { 2: '중국어', 3: '영어', 4: '한국어' };

  // 맞춤법 검사기 URL
  const SPELLER_URL = 'https://nara-speller.co.kr/speller/?auto=true';

  // === SHARED TOKEN PATTERN ===
  // cat-tool-chat.user.js / cat-tool-tb.user.js와 동일한 union. 세 곳 함께 유지.
  const TAG_PATTERN = new RegExp(
    '\\{[^{}]+\\}'                  // {value1}, {0}, {한글}, {user.name}
    + '|%\\d+\\$[sd@]'              // %1$s, %2$d, %1$@
    + '|%[@sd]'                       // %s, %d, %@
    + '|\\\\[nrt]'                  // \n \r \t 리터럴
    + '|</?[a-zA-Z][^>]*>'            // <br>, <color>, <b>, <size>, <sprite> 등
    + '|\\[/?[a-zA-Z][^\\]]*\\]'   // [color], [b], [url] 등
  , 'g');

  // ═══════════════════════════════════════
  //  상태 관리
  // ═══════════════════════════════════════

  let tagQueue = [];
  let tagIndex = 0;
  let tagSourceEl = null;
  let imeFixInProgress = false;
  let helpPanel = null;

  // ═══════════════════════════════════════
  //  공통 유틸리티 함수
  // ═══════════════════════════════════════

  /**
   * textarea에서 같은 행의 원문 요소 찾기
   */
  function findOriginForTextarea(textarea) {
    // 방법 1: DOM 구조 기반
    const row = textarea.closest(SEL.ROW)
      || textarea.closest('.n-input')?.parentElement?.parentElement;
    if (row) {
      const origin = row.querySelector(SEL.ORIGIN)
        || row.parentElement?.querySelector(SEL.ORIGIN);
      if (origin) return origin;
    }

    // 방법 2: 인덱스 기반
    const allTextareas = document.querySelectorAll(SEL.TEXTAREA);
    const allOrigins = document.querySelectorAll(SEL.ORIGIN);
    const idx = Array.from(allTextareas).indexOf(textarea);
    if (idx >= 0 && idx < allOrigins.length) {
      return allOrigins[idx];
    }

    return null;
  }

  /**
   * textarea에서 같은 행의 번역문 텍스트 가져오기
   */
  function getTranslationForOrigin(originEl) {
    const row = originEl.closest(SEL.ROW) || originEl.parentElement;
    if (row) {
      const textarea = row.querySelector(SEL.TEXTAREA);
      if (textarea && textarea.value.trim()) return textarea.value.trim();
    }

    // 인덱스 기반 fallback
    const allOrigins = document.querySelectorAll(SEL.ORIGIN);
    const allTextareas = document.querySelectorAll(SEL.TEXTAREA);
    const originToFind = originEl.classList.contains('origin_string')
      ? originEl : originEl.closest(SEL.ORIGIN);
    const idx = Array.from(allOrigins).indexOf(originToFind);
    if (idx >= 0 && idx < allTextareas.length && allTextareas[idx].value.trim()) {
      return allTextareas[idx].value.trim();
    }

    return '';
  }

  /**
   * 현재 선택된 텍스트 가져오기 (일반 선택 + textarea 내부 선택)
   */
  function getSelectedText() {
    let text = window.getSelection().toString().trim();
    if (!text) {
      const active = document.activeElement;
      if (active && active.tagName === 'TEXTAREA' && active.selectionStart !== active.selectionEnd) {
        text = active.value.substring(active.selectionStart, active.selectionEnd).trim();
      }
    }
    return text;
  }

  /**
   * 텍스트 선택 여부 확인 (일반 + textarea 내부)
   */
  function hasTextSelection() {
    if (!window.getSelection().isCollapsed) return true;
    const active = document.activeElement;
    return active && active.tagName === 'TEXTAREA' && active.selectionStart !== active.selectionEnd;
  }

  /**
   * 커서 위치에 텍스트 삽입
   */
  function insertTextAtCursor(text) {
    const active = document.activeElement;

    if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) {
      const start = active.selectionStart;
      const end = active.selectionEnd;
      active.value = active.value.substring(0, start) + text + active.value.substring(end);
      active.selectionStart = active.selectionEnd = start + text.length;
      active.dispatchEvent(new Event('input', { bubbles: true }));
      console.log(`${LOG_PREFIX} "${text}" 입력 완료 (textarea)`);
      return;
    }

    if (active && active.isContentEditable) {
      document.execCommand('insertText', false, text);
      console.log(`${LOG_PREFIX} "${text}" 입력 완료 (contentEditable)`);
      return;
    }

    console.log(`${LOG_PREFIX} 포커스된 입력 필드가 없습니다.`);
  }

  /**
   * 문자열 내 부분 문자열 등장 횟수
   */
  function countOccurrences(str, substr) {
    let count = 0, pos = 0;
    while ((pos = str.indexOf(substr, pos)) !== -1) { count++; pos += substr.length; }
    return count;
  }

  /**
   * 드롭다운 메뉴에서 특정 텍스트를 가진 요소가 나타날 때까지 대기
   */
  function waitForElement(text, timeout = 2000) {
    return new Promise((resolve) => {
      const found = findMenuButton(text);
      if (found) { resolve(found); return; }

      const observer = new MutationObserver(() => {
        const el = findMenuButton(text);
        if (el) { observer.disconnect(); resolve(el); }
      });

      observer.observe(document.body, { childList: true, subtree: true });
      setTimeout(() => { observer.disconnect(); resolve(findMenuButton(text)); }, timeout);
    });
  }

  /**
   * 드롭다운 옵션 중 해당 텍스트 요소 찾기
   */
  function findMenuButton(text) {
    const labels = document.querySelectorAll(SEL.DROPDOWN_LABEL);
    for (const label of labels) {
      if (label.textContent.trim() === text) {
        return label.closest(SEL.DROPDOWN_OPTION) || label.closest('[class*="dropdown-option"]') || label;
      }
    }

    const allElements = document.querySelectorAll('div, span, li, a');
    for (const el of allElements) {
      if (el.textContent.trim() === text && el.children.length === 0 && el.offsetParent !== null) {
        return el.closest(SEL.DROPDOWN_OPTION) || el;
      }
    }
    return null;
  }
