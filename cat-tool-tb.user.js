// ==UserScript==
// @name         CAT Tool - TB 도구
// @namespace    https://github.com/huymorady/TMS_Script
// @version      5.6
// @description  Alt+B → TB 목록/검수/QA 팝업 (14개 정규식 QA + 🤖 AI 맞춤법 검수, 서버 컨텍스트 가드)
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
    let dragging = false;
    let startX = 0;
    let startY = 0;
    let panelX = 0;
    let panelY = 0;

    function onMouseMove(event) {
      if (!dragging) return;
      panelEl.style.left = `${panelX + event.clientX - startX}px`;
      panelEl.style.top = `${panelY + event.clientY - startY}px`;
      panelEl.style.right = "auto";
    }

    function onMouseUp() {
      if (!dragging) return;
      dragging = false;
      document.removeEventListener("mousemove", onMouseMove);
      if (typeof options.onDragEnd === "function") options.onDragEnd(panelEl);
    }

    function onMouseDown(event) {
      if (event.target && event.target.closest && event.target.closest(ignoreSelector)) return;
      const rect = panelEl.getBoundingClientRect();
      dragging = true;
      startX = event.clientX;
      startY = event.clientY;
      panelX = rect.left;
      panelY = rect.top;
      if (options.resetTransform !== false) panelEl.style.transform = "none";
      panelEl.style.left = `${panelX}px`;
      panelEl.style.top = `${panelY}px`;
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp, { once: true });
      event.preventDefault();
    }

    handleEl.addEventListener("mousedown", onMouseDown);
    return () => {
      dragging = false;
      handleEl.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }
  function normalizeShortcutKey(key) {
    return String(key || "").toLowerCase();
  }

  function isPlainAltKey(event, key) {
    return !!event
      && event.altKey
      && !event.ctrlKey
      && !event.shiftKey
      && !event.metaKey
      && normalizeShortcutKey(event.key) === normalizeShortcutKey(key);
  }

  function isAltShiftKey(event, key) {
    return !!event
      && event.altKey
      && event.shiftKey
      && !event.ctrlKey
      && !event.metaKey
      && normalizeShortcutKey(event.key) === normalizeShortcutKey(key);
  }

  function consumeShortcut(event) {
    if (!event) return;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === "function") event.stopImmediatePropagation();
  }
  function copyTextWithTextareaFallback(text) {
    const textarea = document.createElement("textarea");
    textarea.value = String(text == null ? "" : text);
    textarea.setAttribute("readonly", "readonly");
    textarea.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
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
      await navigator.clipboard.writeText(value);
      return true;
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

  const SCRIPT_VERSION = '5.6';
  const LOG_PREFIX = '[TB 도구]';

  // DOM 셀렉터
  const SEL = {
    ORIGIN: 'div.origin_string[data-type="origin_string"]',
    TEXTAREA: 'textarea.n-input__textarea-el',
    TB_SPAN: 'div.origin_string[data-type="origin_string"] span.vb[data-tooltip]',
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

  // 숫자 추출 정규식 (태그 내부 제외를 위해 태그를 먼저 제거 후 사용)
  const NUMBER_PATTERN = /\d+(?:\.\d+)?/g;

  // 괄호 짝 정의
  const BRACKET_PAIRS = [
    ['(', ')'],
    ['[', ']'],
    ['（', '）'],
    ['【', '】'],
    ['「', '」'],
    ['『', '』'],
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

  // ─── AI 맞춤법 검수 (v5.0) ───
  const QA_REPORT_MARKER = '<<<QA_REPORT>>>';
  const POLL_INTERVAL_MS = 5000;
  const POLL_MAX_ATTEMPTS = 24;            // 약 2분
  const SESSION_BACKUP_KEY = 'TMS_QA_BACKUP';
  const MODEL_CACHE_KEY = 'TMS_QA_MODELS';
  const MODEL_CACHE_TTL_MS = 24 * 60 * 60 * 1000;  // 24시간
  const DEFAULT_MODEL = 'claude-sonnet-4-6';
  const VALID_AI_QA_TYPES = ['typo', 'particle', 'tb'];
  const AI_QA_LABELS = {
    typo: '🤖 오타',
    particle: '🤖 조사',
    tb: '🤖 TB',
  };
  // 검사 대상 상한 (안전장치)
  const MAX_PAIRS_WARNING = 100;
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

  /** 텍스트에서 태그를 제거한 순수 텍스트 반환 */
  function stripTags(text) {
    return text.replace(TAG_PATTERN, '');
  }

  /** 텍스트에서 숫자 배열 추출 (태그 내부 제외) */
  function extractNumbers(text) {
    const stripped = stripTags(text);
    return (stripped.match(NUMBER_PATTERN) || []).sort();
  }

  /** 텍스트에서 태그 배열 추출 */
  function extractTags(text) {
    return (text.match(TAG_PATTERN) || []).sort();
  }

  /** 줄바꿈 개수 세기 */
  function countNewlines(text) {
    return (text.match(/\n/g) || []).length;
  }
  // ═══════════════════════════════════════
  //  AI 맞춤법 검수 — 유틸 (v5.0)
  // ═══════════════════════════════════════

  /** CSRF 토큰 추출 */
  function getCsrfToken() {
    const m = document.cookie.match(/csrftoken=([^;]+)/);
    if (!m) throw new Error('csrftoken 쿠키 없음 (로그인 필요)');
    return m[1];
  }
  /** URL hash 의 query 파라미터 추출 */
  function getUrlParams() {
    const hash = location.hash || '';
    const queryStart = hash.indexOf('?');
    const queryStr = queryStart >= 0 ? hash.slice(queryStart + 1) : '';
    const p = new URLSearchParams(queryStr);
    return {
      projectId: p.get('projectId'),
      languageId: p.get('languageId'),
      fileId: p.get('fileId'),
    };
  }

  /** CSRF 자동 부착 fetch wrapper */
  async function apiJson(url, options = {}) {
    const opts = {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-CSRFToken': getCsrfToken(),
        ...(options.headers || {}),
      },
      ...options,
    };
    const r = await fetch(url, opts);
    const text = await r.text();
    let json;
    try { json = JSON.parse(text); } catch { json = { raw: text }; }
    if (!r.ok) {
      console.error(`${LOG_PREFIX} HTTP ${r.status}`, url, json);
      throw new Error(`API 실패: ${r.status} ${url}`);
    }
    return json;
  }

  /** 모델 목록 조회 (24시간 캐싱) */
  async function fetchModelList() {
    try {
      const cached = sessionStorage.getItem(MODEL_CACHE_KEY);
      if (cached) {
        const { models, timestamp } = JSON.parse(cached);
        if (Date.now() - timestamp < MODEL_CACHE_TTL_MS) {
          return models;
        }
      }
    } catch (_) {/* 캐시 손상 시 재조회 */}

    const data = await apiJson('/api/translate/model_list/');
    const models = data.data || [];
    sessionStorage.setItem(MODEL_CACHE_KEY, JSON.stringify({
      models,
      timestamp: Date.now(),
    }));
    return models;
  }

  /** 세그먼트 상세 조회 */
  async function fetchSegmentDetail(segId) {
    const { projectId, languageId, fileId } = getUrlParams();
    const url = `/api/translate/strings/?id=${segId}&project=${projectId}&target_language=${languageId}&file=${fileId}`;
    const data = await apiJson(url);
    return data.data?.[0] || null;
  }

  /** prefix_prompt_tran/ 호출 */
  async function callPrefixPromptTran({ projectId, languageId, stringId, prompt, model }) {
    const data = await apiJson(`/api/translate/projects/${projectId}/prefix_prompt_tran/`, {
      method: 'POST',
      body: JSON.stringify({
        language_id_list: [languageId],
        string_id_list: [stringId],
        prefix_prompt: prompt,
        is_associated: false,
        model,
      }),
    });
    return data.data?.task_id;
  }

  /** task_results/ 폴링 */
  async function pollTask(taskId, onProgress) {
    for (let i = 0; i < POLL_MAX_ATTEMPTS; i++) {
      await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
      const r = await apiJson(`/api/translate/task_results/${taskId}/`);
      const status = r.data?.status;
      let counter = {};
      try { counter = JSON.parse(r.data?.result || '{}'); } catch {}
      if (onProgress) onProgress({ attempt: i + 1, status, counter });
      if (status === 'SUCCESS') return r.data;
      if (status === 'FAILURE') {
        throw new Error(`작업 실패: ${r.data?.traceback || '알 수 없음'}`);
      }
    }
    throw new Error('폴링 타임아웃 (2분 초과)');
  }

  /** 백업본을 results_active/ 로 POST 하여 복원 */
  async function restoreSegment(backup) {
    await apiJson('/api/translate/results_active/', {
      method: 'POST',
      body: JSON.stringify({
        language: backup.languageId,
        result: backup.result,
        translator_type: backup.translator_type,
        belong_to: backup.segId,
      }),
    });
  }

  /** DOM 마지막 세그먼트의 string_id 추출 (data-key 기반) */
  function getLastSegmentId() {
    const items = document.querySelectorAll('.string-item');
    if (items.length === 0) {
      throw new Error('세그먼트가 화면에 없습니다.');
    }
    const lastEl = items[items.length - 1];
    const dataKey = lastEl.getAttribute('data-key') || '';
    const m = dataKey.match(/stringItem(\d+)/);
    if (!m) {
      throw new Error(`data-key 패턴 미일치: "${dataKey}"`);
    }
    return parseInt(m[1], 10);
  }
  /** TB 객체를 배열로 변환 (buildQAPrompt 입력 형식) */
  function tbObjectToList(tbObject) {
    return Object.entries(tbObject).map(([src, tgt]) => ({ src, tgt }));
  }

  function buildTbPromptBlock(tbList = []) {
    const singleTb = tbList.filter(t => !t.tgt.includes('/'));
    const slashTb = tbList.filter(t => t.tgt.includes('/'));

    if (tbList.length === 0) return '(TB 없음)';

    const singleBlock = singleTb.length > 0
      ? '【단일 정답 TB】\n| 원문 | 번역어 |\n|---|---|\n' +
        singleTb.map(t => `| ${t.src} | ${t.tgt} |`).join('\n')
      : '';
    const slashBlock = slashTb.length > 0
      ? '\n\n【복수 후보 TB (검토 필요)】\n| 원문 | 후보 |\n|---|---|\n' +
        slashTb.map(t => `| ${t.src} | ${t.tgt} |`).join('\n')
      : '';
    return (singleBlock + slashBlock).trim() || '(TB 없음)';
  }

  function buildSegmentPromptBlock(pairs = []) {
    return pairs.length > 0
      ? pairs.map((p, i) => `[${i + 1}] 원문: ${p.src}\n    번역문: ${p.tgt}`).join('\n')
      : '(검사 대상 없음)';
  }

  function getQaPromptTemplate({ tbBlock, segBlock }) {
    return `=== 시스템 지침 ===
당신은 한국어 게임 번역 검수 전문가입니다.
아래 [검사 대상] 세그먼트들의 한국어 번역문에서 다음 3종의 오류만 찾아주세요.

=== 검수 항목 ===

[1. 오타 (typo)]
- 한글 자모 오타, 명백한 타이핑 오류
- 자모가 한 글자만 다른 경우 (공겨력 → 공격력, 안년 → 안녕)
- 받침 자모 누락/오타 (테스트 중입니디 → 테스트 중입니다)

[2. 조사 오류 (particle)]
- 받침 유무에 따른 조사 잘못 선택
- 검사 대상 조사: 을/를, 이/가, 은/는, 으로/로, 와/과, 아/야, 라/이라

받침 판정 규칙:
- 받침 있음 (종성 존재): 을, 이, 은, 으로, 과, 아, 이라
- 받침 없음 (모음 종결): 를, 가, 는, 로, 와, 야, 라
- 따옴표·괄호 안 단어도 동일 규칙 적용 (예: "포효"을 → "포효"를)

특히 자주 놓치는 패턴:
- 받침無 단어 + 잘못된 "을": 영웅을, 용를, 검를 (모두 오류)
- 받침有 단어 + 잘못된 "를": 손를, 칼를, 책가 (모두 오류)

[3. TB 미준수 (tb)]
- 단일 정답 TB: 번역문이 [번역어]와 다르면 지적
  · 어미 활용은 허용 (예: TB "영웅님" → "영웅님이", "영웅님을" 모두 OK)
  · TB의 [원문]이 검사 대상 원문에 정확히 포함될 때만 적용 (부분 일치는 무시)
- 복수 후보 TB: TB의 [원문]이 검사 대상에 등장하면 검토 신호로 **무조건 지적**
  · 사용자가 후보 중 어느 것을 사용했는지에 관계없이 지적
  · 사유: "복수 후보 TB - 검토 필요"
  · suggestion: 모든 후보를 슬래시로 표기 (예: "무작위/랜덤")

=== 검수 제외 항목 (절대 보고 금지) ===
- 띄어쓰기 (별도 검사기 담당)
- 외래어 표기법
- 문체·자연스러움·매끄러움
- 의미 정확성·번역 적절성
- 번역체 의심
- 원문 자체의 검수 (원문은 무시. 절대 번역하지 마세요)

=== 환각 방지 ===
- 확신이 없으면 보고하지 마세요.
- 의심스러우면 검출하지 마세요.
- 위 3종 외의 모든 영역은 보고 금지.

=== 출력 규칙 (절대 준수) ===
- 출력은 반드시 다음 마커로 시작: ${QA_REPORT_MARKER}
- 마커 뒤에 JSON만 출력. 다른 텍스트, 마크다운 코드블록, 설명, 주석 모두 금지.
- 검출 없으면 {"errors":[]} 출력.
- JSON 스키마:
  {
    "errors": [
      {
        "seg_id": 정수 (위 [검사 대상] 의 [번호]),
        "type": "typo" | "particle" | "tb",
        "original": "번역문에서 오류 부분 발췌",
        "suggestion": "수정 제안 (복수 후보 TB는 슬래시 표기)",
        "reason": "정해진 형식에 따른 한 줄 사유 (60자 이내)"
      }
    ]
  }

=== 사유(reason) 작성 형식 (자기모순 방지) ===
- typo:    "{원본} → {수정}: 자모 오타"
- particle: "{단어}는 받침 {있음|없음} → {조사}"
  · 받침 판정은 한글 자모 기준 (모음 종결=없음, 자음 종결=있음)
- tb (단일): "TB '{TB원문}' → '{TB번역어}'"
- tb (복수): "복수 후보 TB '{TB원문}' → 검토 필요"

=== 용어집 (TB) ===
${tbBlock}

=== 검사 대상 ===
${segBlock}

=== 출력 시작 ===

⚠️ 시스템 안내:
이 메시지 뒤에 원문 텍스트가 자동으로 추가될 수 있습니다.
이는 시스템이 자동 부착하는 부산물이며, 검수 대상이 아닙니다.
- 그 자동 추가 텍스트를 번역하지 마세요.
- 그 자동 추가 텍스트를 검수 대상으로 인식하지 마세요.
- 위 [검사 대상] 만이 검수 대상입니다.
- 즉시 위 출력 규칙에 따라 검수 결과 JSON 만 출력하세요.`;
  }

  /** 검수 프롬프트 조립 (qa_core.buildQAPrompt 인라인) */
  function buildQAPrompt({ pairs, tbList = [] }) {
    const tbBlock = buildTbPromptBlock(tbList);
    const segBlock = buildSegmentPromptBlock(pairs);
    return getQaPromptTemplate({ tbBlock, segBlock });
  }

  /** LLM 응답 → JSON 파싱 (마커 + 마크다운 제거) */
  function parseQAReport(llmOutput) {
    if (typeof llmOutput !== 'string') {
      throw new Error(`llmOutput이 문자열이 아닙니다: ${typeof llmOutput}`);
    }
    const idx = llmOutput.indexOf(QA_REPORT_MARKER);
    if (idx < 0) {
      throw new Error(`마커 "${QA_REPORT_MARKER}" 미발견. 응답: ${llmOutput.slice(0, 200)}`);
    }
    let jsonStr = llmOutput.slice(idx + QA_REPORT_MARKER.length).trim();
    jsonStr = jsonStr.replace(/^```(?:json)?\s*/, '').replace(/\s*```\s*$/, '').trim();
    try {
      return JSON.parse(jsonStr);
    } catch (e) {
      throw new Error(`JSON 파싱 실패: ${e.message} / 본문: ${jsonStr.slice(0, 300)}`);
    }
  }

  /** 파싱된 JSON 검증 + 정규화 */
  function validateQAReport(report, maxSegId) {
    const result = { errors: [], dropped: [] };
    if (!report || typeof report !== 'object' || !Array.isArray(report.errors)) {
      result.dropped.push({ reason: 'errors 배열 없음', raw: report });
      return result;
    }
    for (const item of report.errors) {
      const issues = [];
      if (!item || typeof item !== 'object') {
        result.dropped.push({ reason: '항목이 객체가 아님', raw: item });
        continue;
      }
      const segId = Number(item.seg_id);
      if (!Number.isInteger(segId) || segId < 1 || (maxSegId && segId > maxSegId)) {
        issues.push(`seg_id 무효: ${item.seg_id}`);
      }
      if (!VALID_AI_QA_TYPES.includes(item.type)) {
        issues.push(`type 무효: "${item.type}"`);
      }
      if (typeof item.original !== 'string' || item.original.length === 0) {
        issues.push('original 누락');
      }
      if (typeof item.suggestion !== 'string') {
        issues.push('suggestion 누락');
      }
      if (issues.length > 0) {
        result.dropped.push({ reason: issues.join(', '), raw: item });
      } else {
        result.errors.push({
          seg_id: segId,
          type: item.type,
          original: item.original,
          suggestion: item.suggestion,
          reason: typeof item.reason === 'string' ? item.reason : '',
        });
      }
    }
    return result;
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
        <div id="cat-tb-ai-controls">
          <div id="cat-tb-ai-row">
            <span id="cat-tb-ai-label">🤖 AI 검수</span>
            <select id="cat-tb-ai-model" class="tms-ui-select" title="모델 선택"></select>
            <button type="button" id="cat-tb-ai-run" class="tms-ui-button" title="AI 맞춤법 검수 실행">검사 실행</button>
          </div>
          <div id="cat-tb-ai-status" class="tms-ui-muted">대기 중</div>
        </div>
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

    /* ─── AI 검수 컨트롤 (v5.0) ─── */
    #cat-tb-ai-controls {
      padding: 8px 0 10px; margin-bottom: 8px;
      border-bottom: 1px solid var(--tms-ui-border);
    }
    #cat-tb-ai-row {
      display: flex; align-items: center; gap: 8px;
    }
    #cat-tb-ai-label {
      font-size: 12px; font-weight: bold; color: #a855f7;
    }
    #cat-tb-ai-model {
      flex: 1;
      cursor: pointer;
    }
    #cat-tb-ai-model:focus { outline: none; border-color: #a855f7; }
    #cat-tb-ai-run {
      background: #a855f7;
      color: #fff;
      font-weight: bold;
    }
    #cat-tb-ai-run:hover { background: #9333ea; }
    #cat-tb-ai-run:disabled {
      background: var(--tms-ui-border);
      color: var(--tms-ui-muted);
      cursor: not-allowed;
    }
    #cat-tb-ai-status {
      margin-top: 6px; font-size: 11px;
      min-height: 14px;
    }
    #cat-tb-ai-status.running { color: #d9a94e; }
    #cat-tb-ai-status.error { color: #e06060; }
    #cat-tb-ai-status.success { color: var(--tms-ui-accent); }

    /* AI 항목은 보라색 좌측 보더로 정규식과 구분 */
    .cat-tb-issue-row.ai-issue td:first-child {
      border-left: 3px solid #a855f7;
    }
    .cat-tb-ai-type { color: #c084fc; }

    /* 복원 실패 경고 */
    #cat-tb-ai-recover {
      margin-top: 8px; padding: 8px; background: #4a1c1c;
      border: 1px solid #e06060; border-radius: 4px;
      font-size: 11px; color: #ffcaca;
    }
    #cat-tb-ai-recover button {
      margin-top: 6px; background: #e06060; color: #fff;
      border: none; padding: 4px 10px; border-radius: 4px;
      cursor: pointer; font-size: 11px;
    }
    #cat-tb-ai-recover button:hover { background: #c44545; }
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
  document.getElementById('cat-tb-ai-run').addEventListener('click', runAICheck);

  // 단축키: Alt+B
  document.addEventListener('keydown', function (e) {
    if (!isPlainAltKey(e, 'b')) return;
    consumeShortcut(e);
    if (panel.classList.contains('visible')) {
      panel.classList.remove('visible');
    } else {
      runAll();
      panel.classList.add('visible');
      // AI 모델 드롭다운 첫 1회 로딩 (백그라운드)
      setupModelDropdown();
      // 미완 백업 감지 시 복원 UI 표시
      if (aiQAState.backupForRestore && !aiQAState.inProgress) {
        showRecoveryUI(aiQAState.backupForRestore);
      }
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

  function extractTbTerms() {
    const spans = document.querySelectorAll(SEL.TB_SPAN);
    const terms = {};
    for (const span of spans) {
      const source = span.textContent.trim();
      const target = span.getAttribute('data-tooltip');
      if (source && target) terms[source] = target;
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
      const tbSpans = seg.originEl.querySelectorAll('span.vb[data-tooltip]');
      if (tbSpans.length === 0) continue;
      for (const span of tbSpans) {
        const source = span.textContent.trim();
        const expectedTarget = span.getAttribute('data-tooltip');
        if (expectedTarget && !seg.targetText.includes(expectedTarget)) {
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
      html += `<tr class="cat-tb-issue-row" data-issue-idx="${i}">`;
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
    copyTextToClipboard(issue.expectedTarget).then(() => {
      document.getElementById('cat-tb-status').textContent =
        `✅ "${issue.expectedTarget}" 클립보드에 복사됨 → Ctrl+V로 붙여넣기`;
      if (window.catToast) window.catToast(`📋 "${issue.expectedTarget}" 복사됨 → Ctrl+V`);
      row.classList.add('cat-tb-copied-flash');
      setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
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

    if (srcTagsSorted.join(',') !== tgtTagsSorted.join(',')) {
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

    if (srcTagsSorted.join(',') === tgtTagsSorted.join(',') && srcTags.join(',') !== tgtTags.join(',')) {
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

  function checkPeriodMismatch(seg) {
    const srcEndsWithPeriod = /[。.]\s*$/.test(seg.sourceText);
    const tgtEndsWithPeriod = /[。.]\s*$/.test(seg.targetText);
    if (srcEndsWithPeriod === tgtEndsWithPeriod) return [];
    const detail = srcEndsWithPeriod
      ? '원문은 마침표로 끝나지만 번역문은 아닙니다.'
      : '번역문만 마침표로 끝납니다.';
    return [makeQaIssue(seg, QA_LABELS.PERIOD_MISMATCH, detail)];
  }

  function checkRepeatCharacters(seg) {
    const issues = [];
    const repeatRegex = /([가-힣]{1,4})\1/g;
    let repMatch;
    while ((repMatch = repeatRegex.exec(seg.targetText)) !== null) {
      issues.push(makeQaIssue(seg, QA_LABELS.REPEAT_CHAR, `"${repMatch[1]}" 반복 → "${repMatch[0]}"`, {
        selectStart: repMatch.index,
        selectEnd: repMatch.index + repMatch[0].length,
      }));
    }
    return issues;
  }

  function checkPlaceholderSpacing(seg) {
    const issues = [];
    const placeholderPattern = /\{[^}]+\}|%[sd]|%\d+\$[sd]/g;
    let phMatch;
    while ((phMatch = placeholderPattern.exec(seg.sourceText)) !== null) {
      const ph = phMatch[0];
      const phIdx = seg.targetText.indexOf(ph);
      if (phIdx < 0) continue;

      const srcBefore = phMatch.index > 0 ? seg.sourceText[phMatch.index - 1] === ' ' : false;
      const srcAfter = phMatch.index + ph.length < seg.sourceText.length
        ? seg.sourceText[phMatch.index + ph.length] === ' '
        : false;
      const tgtBefore = phIdx > 0 ? seg.targetText[phIdx - 1] === ' ' : false;
      const tgtAfter = phIdx + ph.length < seg.targetText.length ? seg.targetText[phIdx + ph.length] === ' ' : false;

      const diffs = [];
      if (srcBefore !== tgtBefore) diffs.push(`앞 공백 ${srcBefore ? '있음→없음' : '없음→있음'}`);
      if (srcAfter !== tgtAfter) diffs.push(`뒤 공백 ${srcAfter ? '있음→없음' : '없음→있음'}`);
      if (diffs.length > 0) {
        issues.push(makeQaIssue(seg, QA_LABELS.PLACEHOLDER_SPACE, `${ph}: ${diffs.join(', ')}`, {
          selectStart: phIdx,
          selectEnd: phIdx + ph.length,
        }));
      }
    }
    return issues;
  }

  // AI 검수 상태 (메모리 보관)
  const aiQAState = {
    issues: [],          // [{ segNum, originEl, textarea, source:'ai', type, original, suggestion, reason }]
    inProgress: false,
    backupForRestore: null,  // 복원 실패 시 보관용
  };

  function mergeQaIssues(regexIssues, aiIssues) {
    const allIssues = [
      ...regexIssues.map(issue => ({ ...issue, source: 'regex' })),
      ...aiIssues.map(issue => ({ ...issue, source: 'ai' })),
    ];
    allIssues.sort((x, y) => {
      if (x.segNum !== y.segNum) return x.segNum - y.segNum;
      if (x.source === y.source) return 0;
      return x.source === 'regex' ? -1 : 1;
    });
    return allIssues;
  }

  function formatQaIssueDetail(issue) {
    if (issue.source !== 'ai') return issue.detail;
    return issue.reason
      ? `${issue.original} → ${issue.suggestion} (${issue.reason})`
      : `${issue.original} → ${issue.suggestion}`;
  }

  function renderQaIssuesTable(allIssues) {
    let html = '<table class="tms-ui-table"><tr><th>#</th><th>유형</th><th>상세</th></tr>';
    for (let i = 0; i < allIssues.length; i++) {
      const issue = allIssues[i];
      const rowCls = issue.source === 'ai' ? 'cat-tb-issue-row ai-issue' : 'cat-tb-issue-row';
      const typeCls = issue.source === 'ai' ? 'cat-tb-ai-type' : 'cat-tb-warn';
      html += `<tr class="${rowCls}" data-qa-idx="${i}">`;
      html += `<td class="cat-tb-seg-num">${issue.segNum}</td>`;
      html += `<td class="${typeCls}">${escapeHtml(issue.type)}</td>`;
      html += `<td>${escapeHtml(formatQaIssueDetail(issue))}</td>`;
      html += `</tr>`;
    }
    html += '</table>';
    return html;
  }

  function handleQaIssueClick(row, issue) {
    if (issue.source === 'ai') {
      navigateToSegment(issue.originEl, issue.textarea);
      if (issue.suggestion) {
        copyTextToClipboard(issue.suggestion).then(() => {
          document.getElementById('cat-tb-status').textContent =
            `✅ "${issue.suggestion}" 클립보드에 복사됨 → Ctrl+V로 붙여넣기`;
          if (window.catToast) window.catToast(`📋 "${issue.suggestion}" 복사됨`);
        });
      }
    } else {
      navigateToSegment(issue.originEl, issue.textarea, issue.selectStart, issue.selectEnd);
    }
    row.classList.add('cat-tb-copied-flash');
    setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
  }

  function wireQaIssueRows(contentEl, allIssues) {
    contentEl.querySelectorAll('.cat-tb-issue-row').forEach(row => {
      row.addEventListener('click', () => {
        const issue = allIssues[parseInt(row.dataset.qaIdx, 10)];
        handleQaIssueClick(row, issue);
      });
    });
  }

  function displayQA() {
    const regexIssues = runQAChecks();
    const aiIssues = aiQAState.issues;
    const allIssues = mergeQaIssues(regexIssues, aiIssues);
    const contentEl = document.getElementById('cat-tb-qa-results');
    document.getElementById('cat-tb-qa-count').textContent = allIssues.length;

    if (allIssues.length === 0) {
      contentEl.innerHTML = '<div class="cat-tb-all-good">✅ QA 체크 완료: 문제가 발견되지 않았습니다!</div>';
      console.log(`${LOG_PREFIX} QA 체크 완료: 문제 없음`);
      return;
    }

    contentEl.innerHTML = renderQaIssuesTable(allIssues);
    wireQaIssueRows(contentEl, allIssues);
    console.log(`${LOG_PREFIX} QA 체크: 정규식 ${regexIssues.length}건 + AI ${aiIssues.length}건 = 총 ${allIssues.length}건`);
    if (window.catToast) window.catToast(`⚠ QA: ${allIssues.length}건 발견`);
  }
  // ═══════════════════════════════════════
  //  AI 맞춤법 검수 — 메인 흐름 (v5.0)
  // ═══════════════════════════════════════

  /** 모델 드롭다운 초기화 (1회) */
  let modelDropdownReady = false;
  async function setupModelDropdown() {
    if (modelDropdownReady) return;
    const select = document.getElementById('cat-tb-ai-model');
    select.innerHTML = '<option>로딩 중...</option>';
    try {
      const models = await fetchModelList();
      if (!models || models.length === 0) {
        select.innerHTML = `<option value="${DEFAULT_MODEL}">${DEFAULT_MODEL}</option>`;
      } else {
        select.innerHTML = models.map(m =>
          `<option value="${escapeHtml(m)}"${m === DEFAULT_MODEL ? ' selected' : ''}>${escapeHtml(m)}</option>`
        ).join('');
      }
      modelDropdownReady = true;
    } catch (e) {
      console.warn(`${LOG_PREFIX} 모델 목록 조회 실패, 기본값 사용:`, e);
      select.innerHTML = `<option value="${DEFAULT_MODEL}">${DEFAULT_MODEL}</option>`;
      modelDropdownReady = true;
    }
  }

  /** AI 상태 업데이트 헬퍼 */
  function setAIStatus(text, kind = '') {
    const el = document.getElementById('cat-tb-ai-status');
    el.textContent = text;
    el.className = '';
    if (kind) el.classList.add(kind);
  }

  /** 페이지 이탈 차단 (검수 진행 중) */
  function beforeUnloadGuard(e) {
    e.preventDefault();
    e.returnValue = 'AI 맞춤법 검수가 진행 중입니다. 지금 떠나면 마지막 세그먼트가 복원되지 않을 수 있습니다.';
  }

  function getSelectedAiModel() {
    return document.getElementById('cat-tb-ai-model').value || DEFAULT_MODEL;
  }

  function collectAiCheckTargets() {
    const pairs = getSegmentPairs();
    if (pairs.length === 0) {
      setAIStatus('검사할 세그먼트가 없습니다', 'error');
      return null;
    }

    const targetPairs = pairs.slice(0, -1)
      .filter(p => p.targetText.trim().length > 0)
      .map(p => ({
        segNum: p.segNum,
        src: p.sourceText,
        tgt: p.targetText,
        originEl: p.originEl,
        textarea: p.textarea,
      }));

    if (targetPairs.length === 0) {
      setAIStatus('번역문이 있는 세그먼트가 없습니다 (마지막 세그먼트 제외 시)', 'error');
      return null;
    }
    return { pairs, targetPairs, lastSegId: getLastSegmentId() };
  }

  function confirmLargeAiCheck(targetCount) {
    if (targetCount <= MAX_PAIRS_WARNING) return true;
    return confirm(
      `검사 대상이 ${targetCount}개입니다.\n` +
      `시간이 오래 걸리고 LLM 응답 안정성이 떨어질 수 있습니다.\n\n` +
      `진행할까요?`
    );
  }

  async function createAiCheckBackup(lastSegId) {
    const seg = await fetchSegmentDetail(lastSegId);
    if (!seg) {
      setAIStatus('마지막 세그먼트 조회 실패', 'error');
      return null;
    }
    const { languageId } = getUrlParams();
    return {
      segId: lastSegId,
      languageId: parseInt(languageId, 10),
      result: seg.active_result?.result || '',
      translator_type: seg.active_result?.translator_type ?? 2,
    };
  }

  function confirmAiCheckRun({ pairs, targetPairs, model, backup }) {
    const preview = backup.result.slice(0, 60) || '(빈 번역)';
    return confirm(
      `🤖 AI 맞춤법 검수를 시작합니다.\n\n` +
      `• 검사 대상: ${targetPairs.length}개 세그먼트\n` +
      `• 모델: ${model}\n` +
      `• 임시 사용(dummy) 세그먼트: #${pairs.length} (ID ${backup.segId}) — 검사 대상에서 제외됨\n` +
      `• 임시 세그먼트의 현재 번역문은 일시적으로 변경되었다가 자동 복원됩니다.\n\n` +
      `현재 번역문: ${preview}${backup.result.length > 60 ? '...' : ''}\n\n` +
      `진행할까요?`
    );
  }

  function startAiCheckUi(btn, backup) {
    aiQAState.inProgress = true;
    aiQAState.backupForRestore = backup;
    btn.disabled = true;
    window.addEventListener('beforeunload', beforeUnloadGuard);
    persistAiBackup(backup);
  }

  function finishAiCheckUi(btn) {
    aiQAState.inProgress = false;
    btn.disabled = false;
    window.removeEventListener('beforeunload', beforeUnloadGuard);
  }

  function persistAiBackup(backup) {
    sessionStorage.setItem(SESSION_BACKUP_KEY, JSON.stringify(backup));
    console.warn(`${LOG_PREFIX} 백업 저장. 복원 실패 시:`, backup);
  }

  async function executeAiCheckTask({ targetPairs, backup, model }) {
    const tbList = tbObjectToList(extractTbTerms());
    const prompt = buildQAPrompt({ pairs: targetPairs, tbList });
    console.log(`${LOG_PREFIX} 프롬프트 길이: ${prompt.length}자`);

    setAIStatus('호출 중...', 'running');
    const { projectId } = getUrlParams();
    const taskId = await callPrefixPromptTran({
      projectId,
      languageId: backup.languageId,
      stringId: backup.segId,
      prompt,
      model,
    });

    await pollTask(taskId, ({ attempt, status, counter }) => {
      const proc = counter.PROCESS ?? '?';
      const total = counter.TOTAL ?? '?';
      setAIStatus(`폴링 ${attempt}회: ${status} (${proc}/${total})`, 'running');
    });

    setAIStatus('결과 추출 중...', 'running');
    const segDetail = await fetchSegmentDetail(backup.segId);
    return segDetail?.active_result?.result || '';
  }

  function extractAndValidateAiReport(llmOutput, targetPairs) {
    console.log(`${LOG_PREFIX} LLM 원본 응답:`, llmOutput);
    const report = parseQAReport(llmOutput);
    const validated = validateQAReport(report, targetPairs.length);
    if (validated.dropped.length > 0) {
      console.warn(`${LOG_PREFIX} 검증 실패 항목 ${validated.dropped.length}건:`, validated.dropped);
    }
    return validated;
  }

  function mapAiReportToIssues(errors, targetPairs) {
    return errors.map(e => {
      const targetPair = targetPairs[e.seg_id - 1];
      if (!targetPair) {
        console.warn(`${LOG_PREFIX} seg_id ${e.seg_id} 매핑 실패`);
        return null;
      }
      return {
        segNum: targetPair.segNum,
        originEl: targetPair.originEl,
        textarea: targetPair.textarea,
        type: AI_QA_LABELS[e.type] || e.type,
        original: e.original,
        suggestion: e.suggestion,
        reason: e.reason,
      };
    }).filter(Boolean);
  }

  async function restoreAndVerifyBackup(backup) {
    setAIStatus('복원 중...', 'running');
    await restoreSegment(backup);
    const segAfter = await fetchSegmentDetail(backup.segId);
    const restoredText = segAfter?.active_result?.result || '';
    if (restoredText !== backup.result) {
      throw new Error('복원 후 번역문 불일치');
    }
    clearAiBackup();
  }

  function clearAiBackup() {
    sessionStorage.removeItem(SESSION_BACKUP_KEY);
    aiQAState.backupForRestore = null;
  }

  async function handleAiCheckError(err, backup) {
    console.error(`${LOG_PREFIX} AI 검수 오류:`, err);
    setAIStatus(`❌ 오류: ${err.message}`, 'error');
    try {
      await restoreSegment(backup);
      const segAfter = await fetchSegmentDetail(backup.segId);
      if ((segAfter?.active_result?.result || '') === backup.result) {
        clearAiBackup();
        console.log(`${LOG_PREFIX} 에러 후 복원 성공`);
      } else {
        showRecoveryUI(backup);
      }
    } catch (restoreErr) {
      console.error(`${LOG_PREFIX} 복원 실패:`, restoreErr);
      showRecoveryUI(backup);
    }
  }

  /** AI 검수 메인 함수 */
  async function runAICheck() {
    if (aiQAState.inProgress) {
      console.warn(`${LOG_PREFIX} 이미 진행 중`);
      return;
    }

    const btn = document.getElementById('cat-tb-ai-run');
    const model = getSelectedAiModel();
    const targetInfo = collectAiCheckTargets();
    if (!targetInfo || !confirmLargeAiCheck(targetInfo.targetPairs.length)) return;

    const backup = await createAiCheckBackup(targetInfo.lastSegId);
    if (!backup || !confirmAiCheckRun({ ...targetInfo, model, backup })) return;

    startAiCheckUi(btn, backup);
    try {
      const llmOutput = await executeAiCheckTask({ targetPairs: targetInfo.targetPairs, backup, model });
      const validated = extractAndValidateAiReport(llmOutput, targetInfo.targetPairs);
      aiQAState.issues = mapAiReportToIssues(validated.errors, targetInfo.targetPairs);
      await restoreAndVerifyBackup(backup);
      setAIStatus(`✅ 검수 완료 — ${aiQAState.issues.length}건 검출 (${targetInfo.targetPairs.length}개 검사)`, 'success');
      displayQA();
      if (window.catToast) window.catToast(`🤖 AI 검수: ${aiQAState.issues.length}건 검출`);
    } catch (err) {
      await handleAiCheckError(err, backup);
    } finally {
      finishAiCheckUi(btn);
    }
  }

  /** 복원 실패 시 수동 복구 UI */
  function showRecoveryUI(backup) {
    const ctrls = document.getElementById('cat-tb-ai-controls');
    let recover = document.getElementById('cat-tb-ai-recover');
    if (!recover) {
      recover = document.createElement('div');
      recover.id = 'cat-tb-ai-recover';
      ctrls.appendChild(recover);
    }
    recover.innerHTML = `
      ⚠️ <strong>마지막 세그먼트 복원 실패</strong><br>
      세그먼트 ID: ${backup.segId}<br>
      백업본 길이: ${backup.result.length}자 (콘솔 로그 + sessionStorage 보관)<br>
      <button id="cat-tb-ai-recover-btn">수동 복구 시도</button>
      <button id="cat-tb-ai-recover-dismiss">닫기 (수동 처리)</button>
    `;
    document.getElementById('cat-tb-ai-recover-btn').addEventListener('click', async () => {
      try {
        await restoreSegment(backup);
        clearAiBackup();
        recover.remove();
        setAIStatus('✅ 수동 복구 성공', 'success');
      } catch (e) {
        console.error(`${LOG_PREFIX} 수동 복구 실패:`, e);
        recover.querySelector('#cat-tb-ai-recover-btn').textContent = '재시도';
      }
    });
    document.getElementById('cat-tb-ai-recover-dismiss').addEventListener('click', () => {
      recover.remove();
    });
  }

  /** 페이지 진입 시 미완 백업 감지 */
  function checkPendingBackup() {
    const stored = sessionStorage.getItem(SESSION_BACKUP_KEY);
    if (!stored) return;
    try {
      const backup = JSON.parse(stored);
      console.warn(`${LOG_PREFIX} 미완 백업 감지:`, backup);
      // QA 탭 열린 후 표시되도록 상태 보관
      aiQAState.backupForRestore = backup;
    } catch (_) {
      sessionStorage.removeItem(SESSION_BACKUP_KEY);
    }
  }
  checkPendingBackup();
  // ═══════════════════════════════════════
  //  클립보드 복사
  // ═══════════════════════════════════════

  function copyToClipboard() {
    const activeTab = document.querySelector('.cat-tb-tab.active')?.dataset.tab;
    if (activeTab === 'validate') copyValidation();
    else if (activeTab === 'qa') copyQA();
    else copyList();
  }

  function copyList() {
    const terms = extractTbTerms();
    const entries = Object.entries(terms);
    if (entries.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 TB 용어가 없습니다.';
      return;
    }
    entries.sort((a, b) => a[0].localeCompare(b[0], 'zh'));
    let text = '원문\tTB 번역어\n';
    for (const [src, tgt] of entries) text += `${src}\t${tgt}\n`;
    copyTextToClipboard(text).then(() => {
      document.getElementById('cat-tb-status').textContent =
        `✅ ${entries.length}건 클립보드에 복사되었습니다. (탭 구분 형식)`;
    });
  }

  function copyValidation() {
    const rows = document.querySelectorAll('#cat-tb-tab-validate .cat-tb-issue-row');
    if (rows.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 검수 결과가 없습니다.';
      return;
    }
    let text = '세그먼트\t원문 용어\tTB 번역어\t상태\n';
    rows.forEach(row => {
      const cells = row.querySelectorAll('td');
      text += `${cells[0].textContent}\t${cells[1].textContent}\t${cells[2].textContent}\t${cells[3].textContent}\n`;
    });
    copyTextToClipboard(text).then(() => {
      document.getElementById('cat-tb-status').textContent =
        `✅ ${rows.length}건 검수 결과가 클립보드에 복사되었습니다.`;
    });
  }

  function copyQA() {
    const rows = document.querySelectorAll('#cat-tb-qa-results .cat-tb-issue-row');
    if (rows.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 QA 결과가 없습니다.';
      return;
    }
    let text = '세그먼트\t유형\t상세\n';
    rows.forEach(row => {
      const cells = row.querySelectorAll('td');
      text += `${cells[0].textContent}\t${cells[1].textContent}\t${cells[2].textContent}\n`;
    });
    copyTextToClipboard(text).then(() => {
      document.getElementById('cat-tb-status').textContent =
        `✅ ${rows.length}건 QA 결과가 클립보드에 복사되었습니다.`;
    });
  }
  // ═══════════════════════════════════════
  //  로드 완료
  // ═══════════════════════════════════════

  logLoaded(LOG_PREFIX, SCRIPT_VERSION, '(서버 컨텍스트 가드 + dummy 제외)');
  console.log('  Alt+B → TB/QA 도구 팝업 열기/닫기');
  console.log('  QA 탭의 [🤖 AI 검수 — 검사 실행] 버튼으로 LLM 기반 오타/조사/TB 검수 실행');
})();
