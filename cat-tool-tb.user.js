// ==UserScript==
// @name         CAT Tool - TB 도구
// @namespace    https://github.com/huymorady/TMS_Script
// @version      6.0
// @description  Alt+B → TB 목록/검수/정규식 QA 팝업 (14개 정규식 QA, 다중 후보 TB 검수, IME 단축키 지원)
// @match        https://tms.skyunion.net/*
// @updateURL    https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-tb.user.js
// @downloadURL  https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-tb.user.js
// @run-at       document-idle
// @grant        none
// ==/UserScript==
(function () {
  'use strict';
  function escapeHtml(value) {
    if (value == null) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
  const TMS_ROW_SELECTOR = ".string-item";
  const TMS_ORIGIN_SELECTORS = ['[data-type="origin_string"].origin_string', ".origin_string"];
  const TMS_TEXTAREA_SELECTORS = [
    ".info-row .editContainer textarea.n-input__textarea-el",
    ".editContainer textarea.n-input__textarea-el",
    '.editContainer textarea[placeholder="请输入译文"]',
    "textarea.n-input__textarea-el",
  ];
  const TMS_MEMO_SELECTOR = ".translation-note";

  function isTmsMemoTextarea(element) {
    return Boolean(element && typeof element.closest === "function" && element.closest(TMS_MEMO_SELECTOR));
  }

  function isOwnedByTmsRow(element, row) {
    if (!element || !row) return false;
    if (typeof element.closest !== "function") return true;
    const owner = element.closest(TMS_ROW_SELECTOR);
    return !owner || owner === row;
  }

  function findTmsRow(element) {
    if (!element || typeof element.closest !== "function") return null;
    return element.closest(TMS_ROW_SELECTOR) || null;
  }

  function queryTmsRowMatches(row, selector, filterFn) {
    if (!row) return [];
    if (typeof row.querySelectorAll === "function") {
      return Array.from(row.querySelectorAll(selector)).filter(
        (el) => isOwnedByTmsRow(el, row) && (!filterFn || filterFn(el)),
      );
    }
    if (typeof row.querySelector === "function") {
      const match = row.querySelector(selector);
      return match && isOwnedByTmsRow(match, row) && (!filterFn || filterFn(match)) ? [match] : [];
    }
    return [];
  }

  function findTmsOriginInRow(row) {
    if (!row) return null;
    for (const selector of TMS_ORIGIN_SELECTORS) {
      const matches = queryTmsRowMatches(row, selector);
      if (matches.length > 0) return matches[0];
    }
    return null;
  }

  function findTmsTextareaInRow(row) {
    if (!row) return null;
    for (const selector of TMS_TEXTAREA_SELECTORS) {
      const matches = queryTmsRowMatches(row, selector, (el) => !isTmsMemoTextarea(el));
      if (matches.length > 0) return matches[0];
    }
    return null;
  }

  function collectTmsSegmentRows(root = document) {
    if (!root || typeof root.querySelectorAll !== "function") return [];
    const pairs = [];
    for (const row of root.querySelectorAll(TMS_ROW_SELECTOR)) {
      const origin = findTmsOriginInRow(row);
      const textarea = findTmsTextareaInRow(row);
      if (origin && textarea) {
        pairs.push({ row, origin, textarea });
      }
    }
    return pairs;
  }
  function makeDraggable(handleEl, panelEl, options = {}) {
    if (!handleEl || !panelEl) return () => {};
    const ignoreSelector = options.ignoreSelector || "button, input, textarea, select, a, [data-no-drag]";
    const dragThreshold = typeof options.dragThreshold === "number" ? options.dragThreshold : 3;
    let dragging = false;
    let moved = false;
    let suppressNextClick = false;
    let startX = 0;
    let startY = 0;
    let panelX = 0;
    let panelY = 0;
    let panelWidth = 0;
    let panelHeight = 0;

    function clampPosition(left, top) {
      const vw = typeof window !== "undefined" && typeof window.innerWidth === "number" ? window.innerWidth : Infinity;
      const vh = typeof window !== "undefined" && typeof window.innerHeight === "number" ? window.innerHeight : Infinity;
      const maxLeft = Number.isFinite(vw) ? Math.max(0, vw - panelWidth) : left;
      const maxTop = Number.isFinite(vh) ? Math.max(0, vh - Math.min(panelHeight, 40)) : top;
      return {
        left: Math.min(Math.max(0, left), maxLeft),
        top: Math.min(Math.max(0, top), maxTop),
      };
    }

    function onMouseMove(event) {
      if (!dragging) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (!moved) {
        if (Math.hypot(dx, dy) <= dragThreshold) return;
        moved = true;
        if (options.resetTransform !== false) panelEl.style.transform = "none";
      }
      const next = clampPosition(panelX + dx, panelY + dy);
      panelEl.style.left = `${next.left}px`;
      panelEl.style.top = `${next.top}px`;
      panelEl.style.right = "auto";
    }

    function onMouseUp() {
      if (!dragging) return;
      dragging = false;
      document.removeEventListener("mousemove", onMouseMove);
      if (moved) {
        suppressNextClick = true;
        setTimeout(() => { suppressNextClick = false; }, 0);
        if (typeof options.onDragEnd === "function") options.onDragEnd(panelEl);
      }
    }

    function onClickCapture(event) {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      event.preventDefault();
      event.stopPropagation();
    }

    function onMouseDown(event) {
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target && event.target.closest && event.target.closest(ignoreSelector)) return;
      const rect = panelEl.getBoundingClientRect();
      dragging = true;
      moved = false;
      suppressNextClick = false;
      startX = event.clientX;
      startY = event.clientY;
      panelX = rect.left;
      panelY = rect.top;
      panelWidth = rect.width || 0;
      panelHeight = rect.height || 0;
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp, { once: true });
      event.preventDefault();
    }

    handleEl.addEventListener("mousedown", onMouseDown);
    handleEl.addEventListener("click", onClickCapture, true);
    return () => {
      dragging = false;
      moved = false;
      suppressNextClick = false;
      handleEl.removeEventListener("mousedown", onMouseDown);
      handleEl.removeEventListener("click", onClickCapture, true);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }
  function normalizeShortcutKey(key) {
    return String(key || "").toLowerCase();
  }

  function matchesShortcutKey(event, key) {
    const normalized = normalizeShortcutKey(key);
    if (!normalized) return false;
    if (normalizeShortcutKey(event.key) === normalized) return true;
    if (/^[a-z]$/.test(normalized) && event.code === `Key${normalized.toUpperCase()}`) return true;
    return false;
  }

  function isPlainAltKey(event, key) {
    return !!event
      && !event.repeat
      && event.altKey
      && !event.ctrlKey
      && !event.shiftKey
      && !event.metaKey
      && matchesShortcutKey(event, key);
  }

  function isAltShiftKey(event, key) {
    return !!event
      && !event.repeat
      && event.altKey
      && event.shiftKey
      && !event.ctrlKey
      && !event.metaKey
      && matchesShortcutKey(event, key);
  }

  function consumeShortcut(event) {
    if (!event) return;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
  }
  function copyTextWithTextareaFallback(text) {
    if (!document || !document.body) return false;
    const textarea = document.createElement("textarea");
    textarea.value = String(text == null ? "" : text);
    textarea.setAttribute("readonly", "readonly");
    textarea.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    let ok = false;
    try {
      ok = Boolean(document.execCommand("copy"));
    } catch (_) {
      ok = false;
    } finally {
      textarea.remove();
    }
    return ok;
  }

  async function copyTextToClipboard(text) {
    const value = String(text == null ? "" : text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch (_) {
        // Fallback to textarea execCommand when Clipboard API rejects
      }
    }
    return copyTextWithTextareaFallback(value);
  }

  async function readClipboardText() {
    if (!navigator.clipboard || !navigator.clipboard.readText) {
      throw new Error("Clipboard read is not available.");
    }
    return navigator.clipboard.readText();
  }
  function logLoaded(logPrefix, scriptVersion, message = "") {
    const suffix = message ? ` ${message}` : "";
    console.log(`${logPrefix} v${scriptVersion} 로드 완료${suffix}`);
  }

  function logInfo(logPrefix, ...args) {
    console.log(logPrefix, ...args);
  }
  const TMS_UI_THEME = Object.freeze({
    colors: Object.freeze({
      accent: "#4ade80",
      accentHover: "#22c55e",
      accentSoft: "rgba(74, 222, 128, 0.18)",
      edit: "#fbbf24",
      editSoft: "rgba(251, 191, 36, 0.16)",
      warn: "#facc15",
      danger: "#e74c3c",
      info: "#3498db",
      success: "#27ae60",
      bg1: "#1e1e1e",
      bg2: "#252525",
      bg3: "#2a2a2a",
      inputBg: "#1a1a1a",
      fg: "#e0e0e0",
      muted: "#888",
      border: "#3a3a3a",
    }),
    radius: Object.freeze({
      control: "4px",
      input: "6px",
      panel: "8px",
      modal: "10px",
      pill: "999px",
    }),
    shadow: Object.freeze({
      panel: "0 4px 20px rgba(0,0,0,0.5)",
      modal: "0 20px 60px rgba(0,0,0,0.5)",
      toast: "0 4px 12px rgba(0,0,0,0.4)",
    }),
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  });

  function buildTmsUiThemeVars(rootSelector = ".tms-ui-root") {
    return `
${rootSelector} {
  --tms-ui-accent: ${TMS_UI_THEME.colors.accent};
  --tms-ui-accent-hover: ${TMS_UI_THEME.colors.accentHover};
  --tms-ui-accent-soft: ${TMS_UI_THEME.colors.accentSoft};
  --tms-ui-edit: ${TMS_UI_THEME.colors.edit};
  --tms-ui-edit-soft: ${TMS_UI_THEME.colors.editSoft};
  --tms-ui-warn: ${TMS_UI_THEME.colors.warn};
  --tms-ui-danger: ${TMS_UI_THEME.colors.danger};
  --tms-ui-info: ${TMS_UI_THEME.colors.info};
  --tms-ui-success: ${TMS_UI_THEME.colors.success};
  --tms-ui-bg-1: ${TMS_UI_THEME.colors.bg1};
  --tms-ui-bg-2: ${TMS_UI_THEME.colors.bg2};
  --tms-ui-bg-3: ${TMS_UI_THEME.colors.bg3};
  --tms-ui-input-bg: ${TMS_UI_THEME.colors.inputBg};
  --tms-ui-fg: ${TMS_UI_THEME.colors.fg};
  --tms-ui-muted: ${TMS_UI_THEME.colors.muted};
  --tms-ui-border: ${TMS_UI_THEME.colors.border};
  --tms-ui-radius-control: ${TMS_UI_THEME.radius.control};
  --tms-ui-radius-input: ${TMS_UI_THEME.radius.input};
  --tms-ui-radius-panel: ${TMS_UI_THEME.radius.panel};
  --tms-ui-radius-modal: ${TMS_UI_THEME.radius.modal};
  --tms-ui-radius-pill: ${TMS_UI_THEME.radius.pill};
  --tms-ui-shadow-panel: ${TMS_UI_THEME.shadow.panel};
  --tms-ui-shadow-modal: ${TMS_UI_THEME.shadow.modal};
  --tms-ui-shadow-toast: ${TMS_UI_THEME.shadow.toast};
  --tms-ui-font-family: ${TMS_UI_THEME.fontFamily};
}
`.trim();
  }

  function buildTmsUiBaseStyles(options = {}) {
    const rootSelector = options.rootSelector || ".tms-ui-root";
    return `
${buildTmsUiThemeVars(rootSelector)}
.tms-ui-panel {
  background: var(--tms-ui-bg-1);
  color: var(--tms-ui-fg);
  border: 1px solid var(--tms-ui-border);
  border-radius: var(--tms-ui-radius-panel);
  box-shadow: var(--tms-ui-shadow-panel);
  font-family: var(--tms-ui-font-family);
  font-size: 13px;
  box-sizing: border-box;
}
.tms-ui-panel * {
  box-sizing: border-box;
}
.tms-ui-panel.is-visible {
  display: flex;
}
.tms-ui-panel.is-collapsed .tms-ui-panel-body {
  display: none;
}
.tms-ui-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  background: var(--tms-ui-bg-3);
  border-bottom: 1px solid var(--tms-ui-border);
  border-radius: var(--tms-ui-radius-panel) var(--tms-ui-radius-panel) 0 0;
  cursor: grab;
  user-select: none;
}
.tms-ui-panel.is-collapsed .tms-ui-panel-header {
  border-radius: var(--tms-ui-radius-panel);
  border-bottom: none;
}
.tms-ui-panel-title {
  min-width: 0;
  color: var(--tms-ui-accent);
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tms-ui-panel-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}
.tms-ui-panel-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.tms-ui-button,
.tms-ui-icon-button {
  border: none;
  border-radius: var(--tms-ui-radius-control);
  cursor: pointer;
  font-family: inherit;
  transition: background 0.15s, border-color 0.15s, color 0.15s, opacity 0.15s;
}
.tms-ui-button {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 500;
}
.tms-ui-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  background: transparent;
  color: var(--tms-ui-fg);
}
.tms-ui-icon-button:hover {
  background: var(--tms-ui-border);
  color: #fff;
}
.tms-ui-button-primary {
  background: var(--tms-ui-accent);
  color: #000;
}
.tms-ui-button-primary:hover:not(:disabled) {
  background: var(--tms-ui-accent-hover);
}
.tms-ui-button-ghost {
  background: transparent;
  color: #aaa;
  border: 1px solid var(--tms-ui-border);
}
.tms-ui-button-ghost:hover:not(:disabled) {
  background: var(--tms-ui-bg-3);
  color: var(--tms-ui-fg);
}
.tms-ui-button-danger {
  background: var(--tms-ui-danger);
  color: #fff;
}
.tms-ui-button:disabled,
.tms-ui-icon-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.tms-ui-input,
.tms-ui-select,
.tms-ui-textarea {
  background: var(--tms-ui-input-bg);
  color: var(--tms-ui-fg);
  border: 1px solid var(--tms-ui-border);
  border-radius: var(--tms-ui-radius-input);
  font-family: inherit;
  font-size: 12px;
}
.tms-ui-input,
.tms-ui-select {
  min-height: 28px;
  padding: 4px 8px;
}
.tms-ui-textarea {
  padding: 8px 10px;
  line-height: 1.5;
  resize: vertical;
}
.tms-ui-input:focus,
.tms-ui-select:focus,
.tms-ui-textarea:focus {
  outline: none;
  border-color: var(--tms-ui-accent);
}
.tms-ui-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.tms-ui-table th,
.tms-ui-table td {
  padding: 5px 8px;
  border: 1px solid var(--tms-ui-border);
  text-align: left;
}
.tms-ui-table th {
  background: var(--tms-ui-bg-3);
  color: var(--tms-ui-fg);
  font-weight: 600;
}
.tms-ui-table tr:hover td {
  background: var(--tms-ui-bg-3);
}
.tms-ui-muted {
  color: var(--tms-ui-muted);
}
.tms-ui-status-success {
  color: var(--tms-ui-success);
}
.tms-ui-status-warn {
  color: var(--tms-ui-warn);
}
.tms-ui-status-danger {
  color: var(--tms-ui-danger);
}
.tms-ui-toast {
  background: var(--tms-ui-bg-3);
  color: var(--tms-ui-fg);
  padding: 8px 18px;
  border-left: 3px solid var(--tms-ui-accent);
  border-radius: var(--tms-ui-radius-input);
  box-shadow: var(--tms-ui-shadow-toast);
  font-family: var(--tms-ui-font-family);
  font-size: 13px;
}
`.trim();
  }

  function injectTmsUiThemeStyles(styleId = "tms-ui-theme-styles", options = {}) {
    if (typeof document === "undefined") return null;
    const id = String(styleId || "tms-ui-theme-styles");
    const existing = document.getElementById(id);
    if (existing) return existing;
    const style = document.createElement("style");
    style.id = id;
    style.textContent = buildTmsUiBaseStyles(options);
    document.head.appendChild(style);
    return style;
  }
  // ═══════════════════════════════════════
  //  상수 정의
  // ═══════════════════════════════════════

  const SCRIPT_VERSION = '6.0';
  const LOG_PREFIX = '[TB 도구]';

  // DOM 셀렉터
  const SEL = {
    TB_SPAN: 'span.vb[data-tooltip]',
  };

  // === SHARED TOKEN PATTERN ===
  // cat-tool-chat.user.js / cat-tool-shortcuts.user.js와 동일한 union. 세 곳 함께 유지.
  const TAG_PATTERN = new RegExp(
    '\\{[^{}]+\\}'                  // {value1}, {0}, {한글}, {user.name}
    + '|%\\d+\\$[sd@]'              // %1$s, %2$d, %1$@
    + '|%[@sd]'                       // %s, %d, %@
    + '|\\\\[nrt]'                  // \n \r \t 리터럴
    + '|</?[a-zA-Z][^>]*>'            // <br>, <color>, <b>, <size>, <sprite> 등
    + '|\\[/?[a-zA-Z][^\\]]*\\]'   // [color], [b], [url] 등
  , 'g');

  // 숫자 추출 정규식 (천단위 쉼표 포함, 태그 내부 제외를 위해 태그를 먼저 제거 후 사용)
  const NUMBER_PATTERN = /(?:\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.\d+)?/g;

  // 괄호 짝 정의 (「」/『』는 QUOTE_PAIRS에서만 검사해 중복 보고 방지)
  const BRACKET_PAIRS = [
    ['(', ')'],
    ['[', ']'],
    ['（', '）'],
    ['【', '】'],
  ];

  // 따옴표 짝 정의
  const QUOTE_PAIRS = [
    ['\u201C', '\u201D'],  // " "
    ['\u2018', '\u2019'],  // ' '
    ['「', '」'],
    ['『', '』'],
  ];

  // QA 오류 유형 라벨
  const QA_LABELS = {
    UNTRANSLATED: '미번역',
    IDENTICAL: '원문동일',
    LEADING_SPACE: '앞 공백',
    TRAILING_SPACE: '뒤 공백',
    CONSECUTIVE_SPACE: '연속 공백',
    NUMBER_MISMATCH: '숫자 불일치',
    BRACKET_MISMATCH: '괄호 불일치',
    QUOTE_MISMATCH: '따옴표 불일치',
    TAG_MISMATCH: '태그 불일치',
    TAG_ORDER: '태그 순서',
    NEWLINE_MISMATCH: '줄바꿈 불일치',
    PERIOD_MISMATCH: '마침표 불일치',
    REPEAT_CHAR: '반복 문자',
    PLACEHOLDER_SPACE: '플레이스홀더 공백',
  };
  // ═══════════════════════════════════════
  //  공통 유틸리티 함수
  // ═══════════════════════════════════════

  function navigateToSegment(originEl, textarea, selectStart, selectEnd) {
    originEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      textarea.focus();
      textarea.click();
      // 문제 위치 하이라이트 — click 후 웹앱이 포커스를 잡은 뒤 다시 선택
      if (selectStart !== undefined && selectEnd !== undefined) {
        setTimeout(() => {
          textarea.focus();
          textarea.setSelectionRange(selectStart, selectEnd);
        }, 150);
      }
    }, 300);
  }
  function getSegmentPairs() {
    return collectTmsSegmentRows(document).map(({ row, origin, textarea }, i) => ({
      index: i,
      segNum: i + 1,
      row,
      originEl: origin,
      textarea,
      sourceText: origin.textContent.trim(),
      targetText: textarea.value,
    }));
  }

  /** 텍스트에서 태그를 공백으로 치환한 순수 텍스트 반환 (태그 경계 분리 유지) */
  function stripTags(text) {
    return text.replace(TAG_PATTERN, ' ');
  }

  /** 텍스트에서 숫자 배열 추출 (태그 내부 제외, 천단위 쉼표 정규화) */
  function extractNumbers(text) {
    const stripped = stripTags(text);
    return (stripped.match(NUMBER_PATTERN) || [])
      .map(num => num.replace(/,/g, ''))
      .sort();
  }

  /** 텍스트에서 태그 배열 추출 (등장 순서 유지) */
  function extractTags(text) {
    return text.match(TAG_PATTERN) || [];
  }

  /** 줄바꿈 개수 세기 */
  function countNewlines(text) {
    return (text.match(/\n/g) || []).length;
  }
  // ═══════════════════════════════════════
  //  팝업 UI
  // ═══════════════════════════════════════

  const panel = document.createElement('div');
  panel.id = 'cat-tb-panel';
  panel.className = 'tms-ui-panel tms-ui-root';
  injectTmsUiThemeStyles('cat-tb-ui-theme', { rootSelector: '#cat-tb-panel' });
  panel.innerHTML = `
    <div id="cat-tb-header" class="tms-ui-panel-header">
      <span id="cat-tb-title" class="tms-ui-panel-title">📖 TB/QA 도구 (<span id="cat-tb-count">0</span>건)</span>
      <div class="tms-ui-panel-actions">
        <button type="button" id="cat-tb-refresh" class="tms-ui-icon-button" title="새로고침">🔄</button>
        <button type="button" id="cat-tb-copy" class="tms-ui-icon-button" title="클립보드 복사">📋</button>
        <button type="button" id="cat-tb-close" class="tms-ui-icon-button" title="닫기">✕</button>
      </div>
    </div>
    <div id="cat-tb-body" class="tms-ui-panel-body">
      <div id="cat-tb-tabs">
        <button type="button" class="cat-tb-tab active" data-tab="list">목록</button>
        <button type="button" class="cat-tb-tab" data-tab="validate">TB검수 (<span id="cat-tb-issue-count">0</span>)</button>
        <button type="button" class="cat-tb-tab" data-tab="qa">QA (<span id="cat-tb-qa-count">0</span>)</button>
      </div>
      <div id="cat-tb-tab-list" class="cat-tb-tab-content active"></div>
      <div id="cat-tb-tab-validate" class="cat-tb-tab-content"></div>
      <div id="cat-tb-tab-qa" class="cat-tb-tab-content">
        <div id="cat-tb-qa-results"></div>
      </div>
      <div id="cat-tb-status" class="tms-ui-muted"></div>
    </div>
  `;

  // ─── 스타일 ───
  const style = document.createElement('style');
  style.textContent = `
    #cat-tb-panel {
      display: none;
      position: fixed;
      top: 60px;
      left: 20px;
      width: 480px;
      max-height: 75vh;
      z-index: 99999;
      flex-direction: column;
    }
    #cat-tb-panel.visible { display: flex; }
    #cat-tb-panel.collapsed #cat-tb-body { display: none; }
    #cat-tb-panel.collapsed { max-height: none; }
    #cat-tb-header:active { cursor: grabbing; }
    #cat-tb-title { cursor: pointer; }
    #cat-tb-tabs {
      display: flex;
      border-bottom: 1px solid var(--tms-ui-border);
      padding: 0 14px;
      background: var(--tms-ui-bg-2);
    }
    .cat-tb-tab {
      background: none;
      border: none;
      color: var(--tms-ui-muted);
      padding: 8px 12px;
      cursor: pointer;
      font-size: 13px;
      border-bottom: 2px solid transparent;
      transition: all 0.2s;
    }
    .cat-tb-tab:hover { color: var(--tms-ui-fg); }
    .cat-tb-tab.active {
      color: var(--tms-ui-accent);
      border-bottom-color: var(--tms-ui-accent);
      font-weight: bold;
    }
    .cat-tb-tab-content {
      display: none;
      overflow-y: auto;
      max-height: calc(75vh - 120px);
      padding: 8px 14px;
    }
    .cat-tb-tab-content.active { display: block; }
    .cat-tb-tab-content .tms-ui-table th {
      position: sticky;
      top: 0;
    }
    .cat-tb-tab-content .tms-ui-table td {
      word-break: break-all;
    }
    .cat-tb-issue-row { cursor: pointer; }
    .cat-tb-issue-row:hover td { background: #2d4a3e !important; }
    .cat-tb-seg-num { color: #4a90d9; font-weight: bold; white-space: nowrap; }
    .cat-tb-missing { color: #e06060; }
    .cat-tb-warn { color: #d9a94e; }
    .cat-tb-copied-flash { animation: cat-tb-flash 0.6s ease; }
    @keyframes cat-tb-flash {
      0% { background: #2d4a3e; } 50% { background: #3d6a5e; } 100% { background: transparent; }
    }
    #cat-tb-status { padding: 6px 14px 10px; font-size: 11px; }
    .cat-tb-no-data { padding: 20px; text-align: center; color: var(--tms-ui-muted); }
    .cat-tb-all-good { padding: 20px; text-align: center; color: var(--tms-ui-accent); font-size: 14px; }
  `;
  document.head.appendChild(style);
  document.body.appendChild(panel);

  // ═══════════════════════════════════════
  //  UI 이벤트
  // ═══════════════════════════════════════

  // 드래그
  makeDraggable(document.getElementById('cat-tb-header'), panel);

  // 접기/펼치기
  document.getElementById('cat-tb-title').addEventListener('click', () => {
    panel.classList.toggle('collapsed');
  });

  // 탭 전환
  document.querySelectorAll('.cat-tb-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.cat-tb-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.cat-tb-tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('cat-tb-tab-' + tab.dataset.tab).classList.add('active');
    });
  });

  // 버튼 이벤트
  document.getElementById('cat-tb-close').addEventListener('click', () => {
    panel.classList.remove('visible');
  });
  document.getElementById('cat-tb-refresh').addEventListener('click', runAll);
  document.getElementById('cat-tb-copy').addEventListener('click', copyToClipboard);

  // 단축키: Alt+B
  document.addEventListener('keydown', function (e) {
    if (!isPlainAltKey(e, 'b')) return;
    consumeShortcut(e);
    if (panel.classList.contains('visible')) {
      panel.classList.remove('visible');
    } else {
      runAll();
      panel.classList.add('visible');
    }
  }, true);

  function runAll() {
    displayList();
    displayValidation();
    displayQA();
  }
  // ═══════════════════════════════════════
  //  목록 탭
  // ═══════════════════════════════════════

  function parseTbCandidates(expectedTarget) {
    const raw = String(expectedTarget || '').trim();
    if (!raw) return [];
    const parts = raw
      .split('/')
      .map(part => part.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : [raw];
  }

  function isTbTermApplied(targetText, expectedTarget) {
    const text = String(targetText || '');
    const raw = String(expectedTarget || '').trim();
    if (!raw) return true;
    if (text.includes(raw)) return true;
    return parseTbCandidates(raw).some(candidate => text.includes(candidate));
  }

  function extractTbTerms() {
    const terms = {};
    for (const seg of getSegmentPairs()) {
      const spans = seg.originEl.querySelectorAll(SEL.TB_SPAN);
      for (const span of spans) {
        const source = (span.textContent || '').trim();
        const target = (span.getAttribute('data-tooltip') || '').trim();
        if (source && target) terms[source] = target;
      }
    }
    return terms;
  }

  function displayList() {
    const terms = extractTbTerms();
    const entries = Object.entries(terms);
    const count = entries.length;

    document.getElementById('cat-tb-count').textContent = count;
    const contentEl = document.getElementById('cat-tb-tab-list');
    const statusEl = document.getElementById('cat-tb-status');

    if (count === 0) {
      contentEl.innerHTML = '<div class="cat-tb-no-data">현재 파일에서 TB 용어를 찾을 수 없습니다.</div>';
      statusEl.textContent = '';
      return;
    }

    entries.sort((a, b) => a[0].localeCompare(b[0], 'zh'));

    let html = '<table class="tms-ui-table"><tr><th>원문</th><th>TB 번역어</th></tr>';
    for (const [src, tgt] of entries) {
      html += `<tr><td>${escapeHtml(src)}</td><td>${escapeHtml(tgt)}</td></tr>`;
    }
    html += '</table>';
    contentEl.innerHTML = html;
    statusEl.textContent = `${count}개 TB 용어 추출됨`;
  }

  // ═══════════════════════════════════════
  //  검수 탭
  // ═══════════════════════════════════════

  function collectValidationIssues() {
    const pairs = getSegmentPairs();
    const issues = [];
    for (const seg of pairs) {
      const tbSpans = seg.originEl.querySelectorAll(SEL.TB_SPAN);
      if (tbSpans.length === 0) continue;
      const seen = new Set();
      for (const span of tbSpans) {
        const source = (span.textContent || '').trim();
        const expectedTarget = (span.getAttribute('data-tooltip') || '').trim();
        if (!expectedTarget) continue;
        const dedupKey = `${source}\u0000${expectedTarget}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        if (!isTbTermApplied(seg.targetText, expectedTarget)) {
          issues.push({ ...seg, source, expectedTarget });
        }
      }
    }
    return issues;
  }

  function renderValidationIssues(issues) {
    if (issues.length === 0) {
      return '<div class="cat-tb-all-good">✅ 모든 TB 용어가 올바르게 반영되었습니다!</div>';
    }

    let html = '<table class="tms-ui-table"><tr><th>#</th><th>원문 용어</th><th>TB 번역어</th><th>상태</th></tr>';
    for (let i = 0; i < issues.length; i++) {
      const issue = issues[i];
      const candidates = parseTbCandidates(issue.expectedTarget);
      const copyValue = candidates[0] || issue.expectedTarget;
      const rowTitle = candidates.length > 1
        ? `클릭 시 첫 후보 "${copyValue}" 복사 (전체 후보: ${candidates.join(' / ')})`
        : `클릭 시 "${copyValue}" 복사`;
      html += `<tr class="cat-tb-issue-row" data-issue-idx="${i}" title="${escapeHtml(rowTitle)}">`;
      html += `<td class="cat-tb-seg-num">${issue.segNum}</td>`;
      html += `<td>${escapeHtml(issue.source)}</td>`;
      html += `<td>${escapeHtml(issue.expectedTarget)}</td>`;
      html += `<td class="cat-tb-missing">미반영</td></tr>`;
    }
    html += '</table>';
    return html;
  }

  function handleValidationIssueClick(row, issue) {
    navigateToSegment(issue.originEl, issue.textarea);
    const candidates = parseTbCandidates(issue.expectedTarget);
    const copyValue = candidates[0] || issue.expectedTarget;
    return copyTextToClipboard(copyValue).then((copied) => {
      const statusEl = document.getElementById('cat-tb-status');
      if (!copied) {
        statusEl.textContent = `❌ "${copyValue}" 클립보드 복사 실패`;
        if (window.catToast) window.catToast(`❌ 복사 실패: "${copyValue}"`);
        return false;
      }
      const suffix = candidates.length > 1 ? ` (후보: ${candidates.join(' / ')})` : '';
      statusEl.textContent =
        `✅ "${copyValue}" 클립보드에 복사됨${suffix} → Ctrl+V로 붙여넣기`;
      if (window.catToast) window.catToast(`📋 "${copyValue}" 복사됨${suffix} → Ctrl+V`);
      row.classList.add('cat-tb-copied-flash');
      setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
      return true;
    });
  }

  function wireValidationIssueRows(contentEl, issues) {
    contentEl.querySelectorAll('.cat-tb-issue-row').forEach(row => {
      row.addEventListener('click', () => {
        const issue = issues[parseInt(row.dataset.issueIdx, 10)];
        handleValidationIssueClick(row, issue);
      });
    });
  }

  function displayValidation() {
    const issues = collectValidationIssues();
    const contentEl = document.getElementById('cat-tb-tab-validate');
    document.getElementById('cat-tb-issue-count').textContent = issues.length;
    contentEl.innerHTML = renderValidationIssues(issues);
    if (issues.length > 0) wireValidationIssueRows(contentEl, issues);
    console.log(`${LOG_PREFIX} TB 검수: ${issues.length}건 미반영`);
  }
  // ═══════════════════════════════════════
  //  QA 탭
  // ═══════════════════════════════════════

  function makeQaIssue(seg, type, detail, extra = {}) {
    return { ...seg, type, detail, ...extra };
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function countMatches(text, token) {
    return (text.match(new RegExp(escapeRegExp(token), 'g')) || []).length;
  }

  function buildFrequencyMap(values) {
    const freq = {};
    for (const value of values) freq[value] = (freq[value] || 0) + 1;
    return freq;
  }

  function runQAChecks() {
    const issues = [];
    for (const seg of getSegmentPairs()) {
      issues.push(...collectRegexQaIssuesForSegment(seg));
    }
    return issues;
  }

  function collectRegexQaIssuesForSegment(seg) {
    const required = checkRequiredTranslation(seg);
    if (required.skipRest) return required.issues;
    return [
      ...required.issues,
      ...checkWhitespaceIssues(seg),
      ...checkNumberMismatch(seg),
      ...checkPairMismatches(seg, BRACKET_PAIRS, QA_LABELS.BRACKET_MISMATCH),
      ...checkPairMismatches(seg, QUOTE_PAIRS, QA_LABELS.QUOTE_MISMATCH, { skipSame: true }),
      ...checkTagMismatches(seg),
      ...checkNewlineMismatch(seg),
      ...checkPeriodMismatch(seg),
      ...checkRepeatCharacters(seg),
      ...checkPlaceholderSpacing(seg),
    ];
  }

  function checkRequiredTranslation(seg) {
    const src = seg.sourceText;
    const tgt = seg.targetText;
    if (src && !tgt.trim()) {
      return {
        skipRest: true,
        issues: [makeQaIssue(seg, QA_LABELS.UNTRANSLATED, '번역문이 비어있습니다.')],
      };
    }
    if (!tgt.trim()) return { skipRest: true, issues: [] };
    const issues = src === tgt
      ? [makeQaIssue(seg, QA_LABELS.IDENTICAL, '원문과 번역문이 동일합니다.')]
      : [];
    return { skipRest: false, issues };
  }

  function checkWhitespaceIssues(seg) {
    const tgt = seg.targetText;
    const issues = [];
    if (tgt !== tgt.trimStart()) {
      const spaceLen = tgt.length - tgt.trimStart().length;
      issues.push(makeQaIssue(seg, QA_LABELS.LEADING_SPACE, '번역문 앞에 불필요한 공백이 있습니다.', {
        selectStart: 0,
        selectEnd: spaceLen,
      }));
    }
    if (tgt !== tgt.trimEnd()) {
      const trimmed = tgt.trimEnd();
      issues.push(makeQaIssue(seg, QA_LABELS.TRAILING_SPACE, '번역문 뒤에 불필요한 공백이 있습니다.', {
        selectStart: trimmed.length,
        selectEnd: tgt.length,
      }));
    }
    const consMatch = /[^\S\n]{2,}/.exec(tgt);
    if (consMatch) {
      issues.push(makeQaIssue(seg, QA_LABELS.CONSECUTIVE_SPACE, '연속 공백이 포함되어 있습니다.', {
        selectStart: consMatch.index,
        selectEnd: consMatch.index + consMatch[0].length,
      }));
    }
    return issues;
  }

  function checkNumberMismatch(seg) {
    const srcFreq = buildFrequencyMap(extractNumbers(seg.sourceText));
    const tgtFreq = buildFrequencyMap(extractNumbers(seg.targetText));
    const diffs = [];
    for (const key of new Set([...Object.keys(srcFreq), ...Object.keys(tgtFreq)])) {
      const sCount = srcFreq[key] || 0;
      const tCount = tgtFreq[key] || 0;
      if (sCount === tCount) continue;
      if (tCount === 0) diffs.push(`"${key}" 누락`);
      else if (sCount === 0) diffs.push(`"${key}" 추가됨`);
      else diffs.push(`"${key}" 원문${sCount}개→번역문${tCount}개`);
    }
    return diffs.length > 0
      ? [makeQaIssue(seg, QA_LABELS.NUMBER_MISMATCH, diffs.join(', '))]
      : [];
  }

  function checkPairMismatches(seg, pairs, type, options = {}) {
    const issues = [];
    for (const [open, close] of pairs) {
      if (options.skipSame && open === close) continue;
      const openCount = countMatches(seg.targetText, open);
      const closeCount = countMatches(seg.targetText, close);
      if (openCount !== closeCount) {
        issues.push(makeQaIssue(
          seg,
          type,
          `${open}${close} 짝 불일치: ${open}=${openCount}개, ${close}=${closeCount}개`,
        ));
      }
    }
    return issues;
  }

  function checkTagMismatches(seg) {
    const srcTags = extractTags(seg.sourceText);
    const tgtTags = extractTags(seg.targetText);
    const srcTagsSorted = [...srcTags].sort();
    const tgtTagsSorted = [...tgtTags].sort();
    const issues = [];
    const sameTagSet = srcTagsSorted.join('\u0000') === tgtTagsSorted.join('\u0000');

    if (!sameTagSet) {
      const missingTags = [...srcTagsSorted];
      const extraTags = [...tgtTagsSorted];
      for (const tag of srcTagsSorted) {
        const idx = extraTags.indexOf(tag);
        if (idx >= 0) {
          extraTags.splice(idx, 1);
          missingTags.splice(missingTags.indexOf(tag), 1);
        }
      }
      let detail = '';
      if (missingTags.length) detail += `누락: ${missingTags.join(', ')}`;
      if (extraTags.length) detail += `${detail ? ' / ' : ''}추가: ${extraTags.join(', ')}`;
      issues.push(makeQaIssue(seg, QA_LABELS.TAG_MISMATCH, detail || '태그 개수가 다릅니다.'));
    }

    if (sameTagSet && srcTags.join('\u0000') !== tgtTags.join('\u0000')) {
      issues.push(makeQaIssue(seg, QA_LABELS.TAG_ORDER, `원문: ${srcTags.join(' ')} → 번역문: ${tgtTags.join(' ')}`));
    }
    return issues;
  }

  function checkNewlineMismatch(seg) {
    const srcNewlines = countNewlines(seg.sourceText);
    const tgtNewlines = countNewlines(seg.targetText);
    return srcNewlines !== tgtNewlines
      ? [makeQaIssue(seg, QA_LABELS.NEWLINE_MISMATCH, `원문: ${srcNewlines}개 → 번역문: ${tgtNewlines}개`)]
      : [];
  }

  function endsWithSinglePeriod(text) {
    const trimmed = String(text || '').trimEnd();
    if (/(?:\.{2,}|…+)$/.test(trimmed)) return false;
    return /[。.]$/.test(trimmed);
  }

  function checkPeriodMismatch(seg) {
    const srcEndsWithPeriod = endsWithSinglePeriod(seg.sourceText);
    const tgtEndsWithPeriod = endsWithSinglePeriod(seg.targetText);
    if (srcEndsWithPeriod === tgtEndsWithPeriod) return [];
    const detail = srcEndsWithPeriod
      ? '원문은 마침표로 끝나지만 번역문은 아닙니다.'
      : '번역문만 마침표로 끝납니다.';
    return [makeQaIssue(seg, QA_LABELS.PERIOD_MISMATCH, detail)];
  }

  function checkRepeatCharacters(seg) {
    const issues = [];
    const tgt = seg.targetText;
    const tripleSyllableRegex = /([가-힣])\1{2,}/g;
    let match;
    while ((match = tripleSyllableRegex.exec(tgt)) !== null) {
      issues.push(makeQaIssue(seg, QA_LABELS.REPEAT_CHAR, `"${match[1]}" 연속 반복 → "${match[0]}"`, {
        selectStart: match.index,
        selectEnd: match.index + match[0].length,
      }));
    }

    const repeatedWordRegex = /(^|\s)([가-힣]{2,})\s+\2(?=\s|$|[.,!?])/g;
    while ((match = repeatedWordRegex.exec(tgt)) !== null) {
      const start = match.index + match[1].length;
      const phrase = match[0].slice(match[1].length);
      issues.push(makeQaIssue(seg, QA_LABELS.REPEAT_CHAR, `"${match[2]}" 단어 반복 → "${phrase}"`, {
        selectStart: start,
        selectEnd: start + phrase.length,
      }));
    }
    return issues;
  }

  function checkPlaceholderSpacing(seg) {
    const issues = [];
    const tgt = seg.targetText;
    const brokenPlaceholderRegex = /\{\s+[^{}]*\}|\{[^{}]*\s+\}|%\s+(?:\d+\$)?[@sd]|%\d+\$\s+[@sd]/g;
    let match;
    while ((match = brokenPlaceholderRegex.exec(tgt)) !== null) {
      const token = match[0];
      if (seg.sourceText.includes(token)) continue;
      issues.push(makeQaIssue(seg, QA_LABELS.PLACEHOLDER_SPACE, `플레이스홀더 내부 공백: "${token}"`, {
        selectStart: match.index,
        selectEnd: match.index + token.length,
      }));
    }

    const fullWidthAdjRegex = /\u3000(?=\{[^{}]+\}|%\d+\$[@sd]|%[@sd])|(?:\{[^{}]+\}|%\d+\$[@sd]|%[@sd])\u3000/g;
    while ((match = fullWidthAdjRegex.exec(tgt)) !== null) {
      issues.push(makeQaIssue(seg, QA_LABELS.PLACEHOLDER_SPACE, `플레이스홀더 인접 전각 공백: "${match[0]}"`, {
        selectStart: match.index,
        selectEnd: match.index + match[0].length,
      }));
    }
    return issues;
  }

  function renderQaIssuesTable(issues) {
    let html = '<table class="tms-ui-table"><tr><th>#</th><th>유형</th><th>상세</th></tr>';
    for (let i = 0; i < issues.length; i++) {
      const issue = issues[i];
      html += `<tr class="cat-tb-issue-row" data-qa-idx="${i}">`;
      html += `<td class="cat-tb-seg-num">${issue.segNum}</td>`;
      html += `<td class="cat-tb-warn">${escapeHtml(issue.type)}</td>`;
      html += `<td>${escapeHtml(issue.detail)}</td>`;
      html += `</tr>`;
    }
    html += '</table>';
    return html;
  }

  function handleQaIssueClick(row, issue) {
    navigateToSegment(issue.originEl, issue.textarea, issue.selectStart, issue.selectEnd);
    row.classList.add('cat-tb-copied-flash');
    setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
  }

  function wireQaIssueRows(contentEl, issues) {
    contentEl.querySelectorAll('.cat-tb-issue-row').forEach(row => {
      row.addEventListener('click', () => {
        const issue = issues[parseInt(row.dataset.qaIdx, 10)];
        handleQaIssueClick(row, issue);
      });
    });
  }

  function displayQA() {
    const issues = runQAChecks();
    const contentEl = document.getElementById('cat-tb-qa-results');
    document.getElementById('cat-tb-qa-count').textContent = issues.length;

    if (issues.length === 0) {
      contentEl.innerHTML = '<div class="cat-tb-all-good">✅ QA 체크 완료: 문제가 발견되지 않았습니다!</div>';
      console.log(`${LOG_PREFIX} QA 체크 완료: 문제 없음`);
      return;
    }

    contentEl.innerHTML = renderQaIssuesTable(issues);
    wireQaIssueRows(contentEl, issues);
    console.log(`${LOG_PREFIX} 정규식 QA 체크: ${issues.length}건 발견`);
    if (window.catToast) window.catToast(`⚠ QA: ${issues.length}건 발견`);
  }
  // ═══════════════════════════════════════
  //  클립보드 복사
  // ═══════════════════════════════════════

  function sanitizeTsvCell(value) {
    return String(value == null ? '' : value).replace(/[\r\n\t]+/g, ' ').trim();
  }

  function formatTsvRow(cells) {
    return cells.map(sanitizeTsvCell).join('\t');
  }

  function copyToClipboard() {
    const activeTab = document.querySelector('.cat-tb-tab.active')?.dataset.tab;
    if (activeTab === 'validate') return copyValidation();
    if (activeTab === 'qa') return copyQA();
    return copyList();
  }

  function reportClipboardResult(copied, successMessage) {
    const statusEl = document.getElementById('cat-tb-status');
    if (!copied) {
      statusEl.textContent = '❌ 클립보드 복사 실패';
      if (window.catToast) window.catToast('❌ 복사 실패');
      return false;
    }
    statusEl.textContent = successMessage;
    return true;
  }

  function copyList() {
    const terms = extractTbTerms();
    const entries = Object.entries(terms);
    if (entries.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 TB 용어가 없습니다.';
      return Promise.resolve(false);
    }
    entries.sort((a, b) => a[0].localeCompare(b[0], 'zh'));
    let text = '원문\tTB 번역어\n';
    for (const [src, tgt] of entries) text += `${formatTsvRow([src, tgt])}\n`;
    return copyTextToClipboard(text).then((copied) =>
      reportClipboardResult(copied, `✅ ${entries.length}건 클립보드에 복사되었습니다. (탭 구분 형식)`),
    );
  }

  function copyValidation() {
    const rows = document.querySelectorAll('#cat-tb-tab-validate .cat-tb-issue-row');
    if (rows.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 검수 결과가 없습니다.';
      return Promise.resolve(false);
    }
    let text = '세그먼트\t원문 용어\tTB 번역어\t상태\n';
    rows.forEach(row => {
      const cells = row.querySelectorAll('td');
      text += `${formatTsvRow([
        cells[0].textContent,
        cells[1].textContent,
        cells[2].textContent,
        cells[3].textContent,
      ])}\n`;
    });
    return copyTextToClipboard(text).then((copied) =>
      reportClipboardResult(copied, `✅ ${rows.length}건 검수 결과가 클립보드에 복사되었습니다.`),
    );
  }

  function copyQA() {
    const rows = document.querySelectorAll('#cat-tb-qa-results .cat-tb-issue-row');
    if (rows.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 QA 결과가 없습니다.';
      return Promise.resolve(false);
    }
    let text = '세그먼트\t유형\t상세\n';
    rows.forEach(row => {
      const cells = row.querySelectorAll('td');
      text += `${formatTsvRow([
        cells[0].textContent,
        cells[1].textContent,
        cells[2].textContent,
      ])}\n`;
    });
    return copyTextToClipboard(text).then((copied) =>
      reportClipboardResult(copied, `✅ ${rows.length}건 QA 결과가 클립보드에 복사되었습니다.`),
    );
  }
  // ═══════════════════════════════════════
  //  로드 완료
  // ═══════════════════════════════════════

  logLoaded(LOG_PREFIX, SCRIPT_VERSION, '(TB 목록/검수 + 정규식 QA)');
  console.log('  Alt+B → TB/QA 도구 팝업 열기/닫기');
})();
