// ==UserScript==
// @name         CAT Tool - 번역 조회 팝업
// @namespace    https://github.com/huymorady/TMS_Script
// @version      3.6.3
// @description  Alt+Q → 팝업 열기/닫기 / Alt+W → 현재 세그먼트 매칭 삽입 / Alt+Shift+W → 현재 로드된 행 초안 저장/삽입
// @match        https://tms.skyunion.net/*
// @updateURL    https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-lookup.user.js
// @downloadURL  https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-lookup.user.js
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
  function getNativeValueSetter(element) {
    if (!element) return null;
    const doc = element.ownerDocument || document;
    const win = doc.defaultView || window;
    const tagName = String(element.tagName || "").toUpperCase();
    let proto = null;
    if (tagName === "TEXTAREA") proto = win.HTMLTextAreaElement && win.HTMLTextAreaElement.prototype;
    else if (tagName === "INPUT") proto = win.HTMLInputElement && win.HTMLInputElement.prototype;
    const descriptor = proto && Object.getOwnPropertyDescriptor(proto, "value");
    return descriptor && descriptor.set ? descriptor.set : null;
  }

  function dispatchValueEvents(element, options = {}) {
    if (!element) return;
    const dispatchChange = options.dispatchChange !== false;
    const doc = element.ownerDocument || document;
    const win = doc.defaultView || window;
    const EventCtor = win.Event || Event;
    element.dispatchEvent(new EventCtor("input", { bubbles: true }));
    if (dispatchChange) element.dispatchEvent(new EventCtor("change", { bubbles: true }));
  }

  function setNativeValue(element, value, options = {}) {
    if (!element) return null;
    const setter = getNativeValueSetter(element);
    if (setter) setter.call(element, value);
    else element.value = value;
    dispatchValueEvents(element, options);
    return element;
  }

  function setTextareaValue(textarea, value, options = {}) {
    return setNativeValue(textarea, value, { dispatchChange: true, ...options });
  }

  function setInputValue(input, value, options = {}) {
    return setNativeValue(input, value, { dispatchChange: false, ...options });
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

  const SCRIPT_VERSION = '3.6.3';
  const LOG_PREFIX = '[번역 조회]';

  // sessionStorage 키
  const STORAGE_KEY = 'cat-lookup-data';

  // 헤더 별칭 (괄호 안 부가정보 — 예: "(zh-CN)", "(ko-KR)" — 는 자동 제거 후 대소문자 무시 비교)
  // 배열의 첫 번째 원소가 "대표 이름"으로 미리보기 등 UI에 표시됨
  const HEADER_ALIASES = {
    KEY: ['Text_key', 'Text key', 'key', 'String ID', 'String_ID', '源字符串ID'],
    SOURCE: ['원문'],
    TARGET: ['번역문', '최종 수정안', '최종 번역문', '수정안'],
  };

  // 동일 표에 번역문 후보 열이 여러 개일 때 우선 선택 순서
  const TARGET_HEADER_PRIORITY = ['최종 수정안', '최종 번역문', '수정안', '번역문'];
  /**
   * '"'로 시작하는 셀이 유효한 따옴표 셀인지 선행 검사:
   * 이스케이프 쌍("")을 건너뛰고 나오는 닫는 '"' 뒤에 공백/탭 후 '|', '\n', EOF가
   * 이어질 때만 따옴표 셀로 인정한다. 닫히지 않은 대사 따옴표(| "你好 | 「안녕 |)가
   * 이후 셀과 행을 삼키는 문제를 방지한다.
   */
  function hasValidQuotedCellEnd(text, startIdx) {
    const len = text.length;
    let j = startIdx + 1;
    while (j < len) {
      if (text[j] === '\n') {
        // '| ... |\n| ...' 패턴은 마크다운 표의 행 경계이므로 따옴표 셀이 이를 넘어가지 않음
        let prev = j - 1;
        while (prev > startIdx && (text[prev] === ' ' || text[prev] === '\t')) prev--;
        let next = j + 1;
        while (next < len && (text[next] === ' ' || text[next] === '\t')) next++;
        if (prev > startIdx && text[prev] === '|' && next < len && text[next] === '|') {
          return false;
        }
        j++;
        continue;
      }
      if (text[j] === '"') {
        if (j + 1 < len && text[j + 1] === '"') {
          j += 2;
          continue;
        }
        let k = j + 1;
        while (k < len && (text[k] === ' ' || text[k] === '\t')) k++;
        if (k < len && text[k] === '|') return true;
        if (k >= len || text[k] === '\n') {
          // '| "\n' 형태는 다음 셀의 여는 멀티라인 따옴표이므로 닫는 따옴표로 오인하지 않음
          let prev = j - 1;
          while (prev > startIdx && (text[prev] === ' ' || text[prev] === '\t')) prev--;
          if (prev > startIdx && text[prev] === '|') return false;
          return true;
        }
        return false;
      }
      j++;
    }
    return false;
  }

  /**
   * 마크다운 표 원문에서 논리 행(셀 배열) 목록을 추출.
   *
   * - 줄 시작(앞 공백 무시)이 '|'인 행만 표 행으로 인식 (표 앞뒤 문단·빈 줄 무시)
   * - 셀이 '"'로 시작하고 유효한 닫는 '"'가 있으면 따옴표 셀로 취급해 내부의 실제 줄바꿈(\n),
   *   빈 줄, '|', CSV 이스케이프("")를 하나의 셀로 유지
   * - 닫는 '"'가 없으면 선두 '"'를 일반 문자로 처리
   * - 마크다운 파이프 이스케이프(\|)는 리터럴 '|'로 복원
   * - 단일 행 마크다운 표와 100% 호환
   */
  function parseTableRows(raw) {
    const text = String(raw || '').replace(/\r\n?/g, '\n');
    const rows = [];
    const len = text.length;
    let i = 0;

    while (i < len) {
      while (i < len && (text[i] === ' ' || text[i] === '\t')) i++;
      if (i >= len) break;
      if (text[i] === '\n') { i++; continue; }

      if (text[i] !== '|') {
        while (i < len && text[i] !== '\n') i++;
        if (i < len && text[i] === '\n') i++;
        continue;
      }

      i++; // 선두 '|' 소비
      const cells = [];

      while (i < len) {
        while (i < len && (text[i] === ' ' || text[i] === '\t')) i++;
        if (i >= len) break;
        if (text[i] === '\n') { i++; break; }

        let cell = '';
        let inQuotes = false;

        if (text[i] === '"' && hasValidQuotedCellEnd(text, i)) {
          inQuotes = true;
          cell += '"';
          i++;
        }

        while (i < len) {
          const ch = text[i];

          if (inQuotes) {
            if (ch === '"') {
              if (i + 1 < len && text[i + 1] === '"') {
                cell += '""';
                i += 2;
                continue;
              }
              cell += '"';
              inQuotes = false;
              i++;
              continue;
            }
            if (ch === '\\' && i + 1 < len && text[i + 1] === '|') {
              cell += '|';
              i += 2;
              continue;
            }
            cell += ch;
            i++;
            continue;
          }

          if (ch === '\\' && i + 1 < len && text[i + 1] === '|') {
            cell += '|';
            i += 2;
            continue;
          }
          if (ch === '|') {
            i++;
            break;
          }
          if (ch === '\n') {
            break;
          }
          cell += ch;
          i++;
        }

        cells.push(cell.trim());

        if (i < len && text[i] === '\n') {
          i++;
          break;
        }
      }

      if (cells.length > 0) rows.push(cells);
    }

    return rows;
  }

  /**
   * 마크다운 표 셀 값을 정리:
   *  1) 엑셀 CSV/멀티라인 따옴표 래핑 해제 ("..." 안에 \n 또는 "" 이스케이프가 있고
   *     쌍이 맞지 않는 단일 "가 없을 때만 외곽 "..." 제거 — 일반 단일 행 대사 "..." 및 '...' 보존)
   *  2) 셀 안의 엑셀 CSV 이스케이프 해제 ("" → ")
   *
   * 예) "<link=""store?{{X}}"">" → <link="store?{{X}}">
   *     "欢迎光临！"              → "欢迎光临！" (보존)
   *     '你好'                    → '你好' (보존)
   */
  function unescapeCell(s) {
    if (!s) return s;
    let result = s;
    if (result.length >= 2 && result[0] === '"' && result[result.length - 1] === '"') {
      const inner = result.slice(1, -1);
      const isCsvQuoted = inner.includes('\n') || inner.includes('""');
      if (isCsvQuoted && !inner.replace(/""/g, '').includes('"')) {
        result = inner;
      }
    }
    // 엑셀 CSV "" → " 디이스케이프
    result = result.replace(/""/g, '"');
    return result;
  }

  /**
   * 텍스트 정규화 (매칭용 키 생성)
   *
   * 다음 변형들을 모두 같은 키로 흡수해서 매칭 성공률을 높임:
   *  - <br> ↔ \n 통일
   *  - \r\n / \r → \n 통일
   *  - 빈 줄(연속된 \n) 압축 — 엑셀 원본의 <br>+\n 이중 줄바꿈 대응
   *  - 각 줄의 양 끝 공백 제거 — 엑셀 셀의 들여쓰기 공백, 줄 끝 trailing space 대응
   *  - 빈 줄 자체는 제거
   *
   * 단어 사이 공백은 보존 (의도적 차이를 흡수하지 않음)
   */
  function normalize(text) {
    return text
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map(line => line.trim())
      .filter(line => line)
      .join('\n');
  }

  /**
   * 헤더 셀에서 마크다운 강조(** / __ / `)와 괄호 안 부가정보를 제거하고 별칭과 비교
   * 예) "**원문** (zh-CN)"      → "원문"        → SOURCE 매칭
   *     "**최종 수정안** (ko-KR)" → "최종 수정안" → TARGET 매칭
   *     "`Text_key`"            → "text_key"    → KEY 매칭
   *
   * 괄호는 반각 () 와 전각 () 모두 인식.
   * 공백은 모두 단일 공백으로 압축한 뒤 양 끝 trim.
   */
  function matchHeaderAlias(cell, aliases) {
    if (!cell) return false;
    const normalized = String(cell)
      .replace(/\*\*|__|`/g, '')
      .replace(/[\(（][^)）]*[\)）]/g, '') // 괄호와 그 내용 제거 (반각/전각 모두)
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    return aliases.some(alias => normalized === alias.toLowerCase());
  }

  /** GFM 마크다운 표 정렬 구분선 판별 (-, ---, :---, ---:, :-: 등) */
  function isSeparatorRow(cells) {
    return Array.isArray(cells) && cells.length > 0 && cells.every(c => /^:?-+:?$/.test(c));
  }

  /**
   * 헤더 행에서 키/원문/번역문 열 인덱스 감지.
   * 번역문 후보 열이 여러 개이면 TARGET_HEADER_PRIORITY 순서(최종 수정안 > 최종 번역문 > 수정안 > 번역문)로 선택.
   */
  function detectTableHeader(headerCells) {
    if (!Array.isArray(headerCells)) return null;
    let keyIdx = -1;
    let srcIdx = -1;
    let tgtIdx = -1;
    let bestTgtPriority = Infinity;

    for (let i = 0; i < headerCells.length; i++) {
      if (keyIdx === -1 && matchHeaderAlias(headerCells[i], HEADER_ALIASES.KEY)) {
        keyIdx = i;
        continue;
      }
      if (srcIdx === -1 && matchHeaderAlias(headerCells[i], HEADER_ALIASES.SOURCE)) {
        srcIdx = i;
        continue;
      }
      const priority = TARGET_HEADER_PRIORITY.findIndex(alias => matchHeaderAlias(headerCells[i], [alias]));
      if (priority !== -1 && priority < bestTgtPriority) {
        bestTgtPriority = priority;
        tgtIdx = i;
      }
    }

    if (srcIdx === -1 || tgtIdx === -1) return null;
    return {
      keyIdx,
      srcIdx,
      tgtIdx,
      keyLabel: keyIdx !== -1 ? headerCells[keyIdx] : '',
      srcLabel: headerCells[srcIdx],
      tgtLabel: headerCells[tgtIdx],
    };
  }

  /**
   * 텍스트를 단락으로 분할.
   * - <br>과 \n은 모두 줄바꿈 효과를 가짐
   * - 줄바꿈 효과가 ≥ 2 연속이면 단락 경계 (즉 "빈 줄" 발생)
   * - 첫 단락 앞의 선두 구분자(leading)와 각 단락 뒤의 separatorAfter를 원본 그대로 보존
   *
   * 반환: { leading, paragraphs: [{ text, separatorAfter }, ...] }
   */
  function parseParagraphs(text) {
    const tempText = String(text || '').replace(/<br\s*\/?>/gi, '<<BR>>');

    // 토큰화
    const tokens = [];
    let i = 0;
    while (i < tempText.length) {
      if (tempText.startsWith('<<BR>>', i)) {
        tokens.push({ type: 'BR' });
        i += 6;
      } else if (tempText[i] === '\n') {
        tokens.push({ type: 'NL' });
        i += 1;
      } else if (tempText[i] === '\r') {
        i += 1;
      } else {
        let buf = '';
        while (i < tempText.length && !tempText.startsWith('<<BR>>', i) && tempText[i] !== '\n' && tempText[i] !== '\r') {
          buf += tempText[i];
          i += 1;
        }
        tokens.push({ type: 'TEXT', raw: buf });
      }
    }

    // 단락 분할
    const paragraphs = [];
    let leading = '';
    let currentText = '';
    let buffer = '';
    let bufferLineBreaks = 0;

    function commitBuffer() {
      if (!currentText) {
        if (paragraphs.length === 0) {
          leading += buffer;
        }
      } else if (bufferLineBreaks >= 2) {
        paragraphs.push({ text: currentText, separatorAfter: buffer });
        currentText = '';
      } else {
        currentText += buffer;
      }
      buffer = '';
      bufferLineBreaks = 0;
    }

    for (const tok of tokens) {
      if (tok.type === 'TEXT') {
        if (tok.raw.trim() === '') {
          buffer += tok.raw;
        } else {
          if (buffer || bufferLineBreaks > 0) commitBuffer();
          currentText += tok.raw;
        }
      } else if (tok.type === 'BR') {
        buffer += '<<BR>>';
        bufferLineBreaks += 1;
      } else if (tok.type === 'NL') {
        buffer += '\n';
        bufferLineBreaks += 1;
      }
    }

    if (currentText) {
      paragraphs.push({ text: currentText, separatorAfter: buffer });
    } else if (paragraphs.length === 0 && buffer) {
      leading += buffer;
    }

    return {
      leading: leading.replace(/<<BR>>/g, '<br>'),
      paragraphs: paragraphs.map(p => ({
        text: p.text.replace(/<<BR>>/g, '<br>'),
        separatorAfter: p.separatorAfter.replace(/<<BR>>/g, '<br>'),
      })),
    };
  }

  /**
   * 원문의 <br>/줄 구조에 맞춰 번역문을 변환
   *
   * 1) 원문에 <br>이 노출되어 있지 않으면 → <br> → \n 변환 (기존 동작)
   *
   * 2) 원문에 <br>이 노출되어 있으면:
   *    a) 단락 개수가 일치 → 단락 인덱스 매핑
   *       각 번역문 단락 사이에 원문 단락 사이의 separator를 그대로 삽입
   *       선두/말미 줄바꿈·<br>은 원문에 명시된 경우 우선 사용하고, 원문이 trim된 경우 번역문 것을 보존
   *    b) 단락 개수가 불일치 → 안전 폴백
   *       - 원문에 <br><br> 있으면: 번역문의 <br>은 모두 보존
   *       - 원문에 <br><br> 없으면: 번역문의 <br><br>을 단락 구분자(\n\n)로 변환
   *       - 어느 경우든 모든 <br> 뒤에 줄바꿈 추가
   */
  function convertTranslationForOrigin(translation, origin) {
    const originHasBrText = origin && /<br\s*\/?>/i.test(origin);
    if (!originHasBrText) {
      return translation.replace(/<br\s*\/?>/gi, '\n');
    }

    const originParsed = parseParagraphs(origin);
    const transParsed = parseParagraphs(translation);
    const originParas = originParsed.paragraphs;
    const transParas = transParsed.paragraphs;
    const hasBreak = s => /<br\s*\/?>|\n/i.test(s);

    // 단락 개수 일치 → 인덱스 매핑
    if (originParas.length > 0 && originParas.length === transParas.length) {
      const leadingSep = hasBreak(originParsed.leading)
        ? originParsed.leading
        : transParsed.leading;
      let result = leadingSep;
      for (let idx = 0; idx < transParas.length; idx++) {
        result += transParas[idx].text;
        if (idx === transParas.length - 1) {
          const origTrailing = originParas[idx].separatorAfter;
          const transTrailing = transParas[idx].separatorAfter;
          result += hasBreak(origTrailing) ? origTrailing : transTrailing;
        } else {
          result += originParas[idx].separatorAfter;
        }
      }
      // 단락 안의 <br> 뒤에 줄바꿈 추가 (시각 정렬)
      result = result.replace(/<br\s*\/?>(\r?\n)?/gi, (match, existingNL) => {
        return existingNL ? match : match + '\n';
      });
      return result;
    }

    // 폴백: 해석 B
    const originHasConsecutiveBr = /<br\s*\/?>\s*<br\s*\/?>/i.test(origin);
    let result = translation;

    if (!originHasConsecutiveBr) {
      // 원문에 <br><br>이 없으면 번역문의 <br><br>은 단락 구분자로 변환
      result = result.replace(/(<br\s*\/?>)((?:\s*<br\s*\/?>)+)/gi, (match, first, rest) => {
        const extraBrCount = (rest.match(/<br\s*\/?>/gi) || []).length;
        return first + '\n' + '\n'.repeat(extraBrCount);
      });
    }

    // 모든 <br> 뒤에 줄바꿈 추가
    result = result.replace(/<br\s*\/?>(\r?\n)?/gi, (match, existingNL) => {
      return existingNL ? match : match + '\n';
    });
    return result;
  }

  /** textarea에서 같은 행의 원문 원본 텍스트(선두/말미 줄바꿈 보존, 개행 정규화) 찾기 */
  function findRawOriginForTextarea(textarea) {
    if (!textarea || isTmsMemoTextarea(textarea)) return null;
    const row = findTmsRow(textarea);
    if (!row) return null;
    const origin = findTmsOriginInRow(row);
    return origin ? String(origin.textContent || '').replace(/\r\n?/g, '\n') : null;
  }

  /** textarea에서 같은 행의 원문 찾기 */
  function findOriginForTextarea(textarea) {
    const raw = findRawOriginForTextarea(textarea);
    return raw !== null ? raw.trim() : null;
  }

  /** textarea가 속한 .string-item 행의 키(HTML id = API context) 조회 */
  function findRowKeyForTextarea(textarea) {
    const row = findTmsRow(textarea);
    return row ? (row.getAttribute('id') || '').trim() : '';
  }
  // ═══════════════════════════════════════
  //  데이터 관리
  // ═══════════════════════════════════════

  const STORAGE_FORMAT_VERSION = 2;
  const KEY_SEP = '\u0000';

  let lookupData = {};       // 비중복 원본 키 → 번역문 (UI 표시 및 원문 단독 매칭)
  let normalizedIndex = {};  // 정규화된 원문 → 번역문 (비중복 원문 매칭용)
  let conflictData = {};     // 정규화된 원문 → { source, targets: [...] } (동일 원문 충돌)
  let keyedData = {};        // `${rowKey}\0${normSource}` → { key, source, target } (키+원문 매칭용)
  let keyedConflicts = {};   // `${rowKey}\0${normSource}` → [...] (동일 키+원문 충돌)
  let dataCount = 0;

  function makeCompositeKey(rowKey, normSource) {
    return `${rowKey}${KEY_SEP}${normSource}`;
  }

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function computeDataCount() {
    let keyOnlyCount = 0;
    for (const entry of Object.values(keyedData)) {
      const norm = normalize(entry?.source || '');
      if (norm && Object.prototype.hasOwnProperty.call(conflictData, norm)) {
        keyOnlyCount++;
      }
    }
    return Object.keys(lookupData).length + keyOnlyCount;
  }

  /** lookupData에서 normalizedIndex 및 dataCount 재구축 */
  function rebuildIndex() {
    normalizedIndex = {};
    for (const [key, value] of Object.entries(lookupData)) {
      const normKey = normalize(key);
      if (normKey && !Object.prototype.hasOwnProperty.call(conflictData, normKey)) {
        normalizedIndex[normKey] = value;
      }
    }
    dataCount = computeDataCount();
  }

  function addConflictTarget(normSource, source, target) {
    if (!Object.prototype.hasOwnProperty.call(conflictData, normSource)) {
      conflictData[normSource] = { source, targets: [] };
    }
    if (!conflictData[normSource].targets.includes(target)) {
      conflictData[normSource].targets.push(target);
    }
  }

  function removeSourceEntriesByNorm(normSource) {
    for (const existingKey of Object.keys(lookupData)) {
      if (normalize(existingKey) === normSource) {
        delete lookupData[existingKey];
      }
    }
    delete normalizedIndex[normSource];
  }

  function getCompositeNormSource(compositeKey) {
    const sepIdx = compositeKey.indexOf(KEY_SEP);
    return sepIdx === -1 ? '' : compositeKey.slice(sepIdx + 1);
  }

  function quarantineConflictingKeyedEntries(normSource, target) {
    for (const [compositeKey, targets] of Object.entries(keyedConflicts)) {
      if (getCompositeNormSource(compositeKey) === normSource && !targets.includes(target)) {
        targets.push(target);
      }
    }
    for (const [compositeKey, entry] of Object.entries(keyedData)) {
      if (getCompositeNormSource(compositeKey) === normSource && entry.target !== target) {
        keyedConflicts[compositeKey] = [entry.target, target];
        delete keyedData[compositeKey];
      }
    }
  }

  /**
   * 파싱된 단일 항목 등록:
   *  - 선택 키(Text_key / context)가 있으면 (키 + 정규화 원문) 인덱스에도 기록
   *  - 키 없는 항목이 기존 keyedData의 동일 원문과 충돌하면 해당 keyedData도 충돌로 격리
   *  - 동일 정규화 원문에 동일 번역문이 오면 중복 제거 (충돌 아님)
   *  - 동일 정규화 원문에 서로 다른 번역문이 오면 conflictData로 격리하고 원문 단독 자동 매칭 제외
   */
  function registerEntry(source, target, key = '') {
    const normSource = normalize(source);
    if (!normSource) return;

    const cleanKey = String(key || '').trim();
    if (cleanKey) {
      const compositeKey = makeCompositeKey(cleanKey, normSource);
      if (Object.prototype.hasOwnProperty.call(keyedConflicts, compositeKey)) {
        if (!keyedConflicts[compositeKey].includes(target)) {
          keyedConflicts[compositeKey].push(target);
        }
      } else if (Object.prototype.hasOwnProperty.call(keyedData, compositeKey)) {
        if (keyedData[compositeKey].target !== target) {
          keyedConflicts[compositeKey] = [keyedData[compositeKey].target, target];
          delete keyedData[compositeKey];
        }
      } else {
        keyedData[compositeKey] = { key: cleanKey, source, target };
      }
    } else {
      quarantineConflictingKeyedEntries(normSource, target);
    }

    if (Object.prototype.hasOwnProperty.call(conflictData, normSource)) {
      addConflictTarget(normSource, source, target);
      return;
    }

    if (Object.prototype.hasOwnProperty.call(normalizedIndex, normSource)) {
      const existingTarget = normalizedIndex[normSource];
      if (existingTarget === target) return;
      addConflictTarget(normSource, source, existingTarget);
      addConflictTarget(normSource, source, target);
      removeSourceEntriesByNorm(normSource);
      return;
    }

    lookupData[source] = target;
    normalizedIndex[normSource] = target;
  }

  /** sessionStorage 저장 (성공 여부 반환) */
  function saveToSession() {
    try {
      const payload = {
        __v: STORAGE_FORMAT_VERSION,
        lookupData,
        conflictData,
        keyedData,
        keyedConflicts,
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (e) {
      console.warn(`${LOG_PREFIX} sessionStorage 저장 실패`, e);
      return false;
    }
  }

  /** sessionStorage에서 복원 (기존 평면 { [source]: target } 형식 하위 호환) */
  function restoreFromSession() {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!isPlainObject(parsed)) return;

      if (parsed.__v === STORAGE_FORMAT_VERSION && isPlainObject(parsed.lookupData)) {
        lookupData = parsed.lookupData;
        conflictData = isPlainObject(parsed.conflictData) ? parsed.conflictData : {};
        keyedData = isPlainObject(parsed.keyedData) ? parsed.keyedData : {};
        keyedConflicts = isPlainObject(parsed.keyedConflicts) ? parsed.keyedConflicts : {};
      } else {
        lookupData = parsed;
        conflictData = {};
        keyedData = {};
        keyedConflicts = {};
      }
      rebuildIndex();
      const conflictCount = Object.keys(conflictData).length;
      console.log(`${LOG_PREFIX} sessionStorage에서 ${dataCount}건 복원` + (conflictCount ? ` (중복 충돌 ${conflictCount}건)` : ''));
    } catch (e) {
      console.log(`${LOG_PREFIX} sessionStorage 복원 실패`);
    }
  }

  /** 데이터 초기화 */
  function clearData() {
    lookupData = {};
    normalizedIndex = {};
    conflictData = {};
    keyedData = {};
    keyedConflicts = {};
    dataCount = 0;
    const saved = saveToSession();
    document.getElementById('cat-lookup-input').value = '';
    document.getElementById('cat-lookup-count').textContent = '0';
    document.getElementById('cat-lookup-status').textContent = saved
      ? '데이터가 초기화되었습니다.'
      : '데이터가 초기화되었습니다. (⚠ 세션 저장 실패)';
    document.getElementById('cat-lookup-preview').innerHTML = '';
    console.log(`${LOG_PREFIX} 데이터 초기화`);
  }

  /**
   * 번역문 상세 조회 (키 우선 → 원문 충돌 차단 → 원문/정규화 매칭)
   * 반환:
   *  - { status: 'match', translation, matchedByKey }
   *  - { status: 'conflict', targets }
   *  - { status: 'none' }
   */
  function resolveTranslation(sourceText, rowKey = '') {
    const normSource = normalize(sourceText || '');
    const cleanKey = String(rowKey || '').trim();

    // 1순위: (키 + 정규화 원문) 매칭 — 중복 원문도 키가 일치하면 정확히 분기
    if (cleanKey && normSource) {
      const compositeKey = makeCompositeKey(cleanKey, normSource);
      if (Object.prototype.hasOwnProperty.call(keyedConflicts, compositeKey)) {
        return { status: 'conflict', targets: keyedConflicts[compositeKey].slice() };
      }
      if (Object.prototype.hasOwnProperty.call(keyedData, compositeKey)) {
        return { status: 'match', translation: keyedData[compositeKey].target, matchedByKey: true };
      }
    }

    // 2순위: 원문 단독 충돌 차단 — 서로 다른 번역 후보가 있으면 맹목 삽입 금지
    if (normSource && Object.prototype.hasOwnProperty.call(conflictData, normSource)) {
      return { status: 'conflict', targets: conflictData[normSource].targets.slice() };
    }

    // 3순위: 원본 키 완전 일치 (가장 빠른 경로)
    if (Object.prototype.hasOwnProperty.call(lookupData, sourceText)) {
      return { status: 'match', translation: lookupData[sourceText], matchedByKey: false };
    }

    // 4순위: 정규화 인덱스 조회
    if (normSource && Object.prototype.hasOwnProperty.call(normalizedIndex, normSource)) {
      return { status: 'match', translation: normalizedIndex[normSource], matchedByKey: false };
    }

    return { status: 'none' };
  }

  /** 정규화 인덱스로 번역문 검색 (충돌 시 null 반환) */
  function findTranslation(sourceText, rowKey = '') {
    const resolved = resolveTranslation(sourceText, rowKey);
    return resolved.status === 'match' ? resolved.translation : null;
  }

  // 시작 시 데이터 복원
  restoreFromSession();
  // ═══════════════════════════════════════
  //  팝업 UI
  // ═══════════════════════════════════════

  const panel = document.createElement('div');
  panel.id = 'cat-lookup-panel';
  panel.className = 'tms-ui-panel tms-ui-root';
  panel.dataset.version = SCRIPT_VERSION;
  injectTmsUiThemeStyles('cat-lookup-ui-theme', { rootSelector: '#cat-lookup-panel' });
  panel.innerHTML = `
    <div id="cat-lookup-header" class="tms-ui-panel-header">
      <span id="cat-lookup-title" class="tms-ui-panel-title">📋 번역 조회 v${SCRIPT_VERSION} (<span id="cat-lookup-count">0</span>건)</span>
      <div class="tms-ui-panel-actions">
        <button type="button" id="cat-lookup-clear" class="tms-ui-icon-button" title="데이터 초기화">🗑</button>
        <button type="button" id="cat-lookup-close" class="tms-ui-icon-button" title="닫기">✕</button>
      </div>
    </div>
    <div id="cat-lookup-body" class="tms-ui-panel-body">
      <textarea id="cat-lookup-input" class="tms-ui-textarea" wrap="off" placeholder="마크다운 테이블을 여기에 붙여넣기&#10;&#10;| Text_key | 원문 | 번역문 |&#10;| :--- | :--- | :--- |&#10;| key1 | 中文原文 | 한국어 번역 |"></textarea>
      <button type="button" id="cat-lookup-parse" class="tms-ui-button tms-ui-button-primary">파싱하기</button>
      <div class="tms-ui-muted" style="margin:0 14px 8px;font-size:12px;">Alt+Shift+W: 현재 행의 빈 번역칸에 삽입하고 서버 초안까지 저장합니다. 검수/확정 저장은 별도입니다.</div>
      <div id="cat-lookup-status" class="tms-ui-muted"></div>
      <div id="cat-lookup-preview"></div>
    </div>
  `;

  // ─── 스타일 ───
  const style = document.createElement('style');
  style.textContent = `
    #cat-lookup-panel {
      display: none;
      position: fixed;
      top: 60px;
      right: 20px;
      width: 420px;
      max-height: 70vh;
      z-index: 99999;
      flex-direction: column;
    }
    #cat-lookup-panel.visible { display: flex; }
    #cat-lookup-panel.collapsed #cat-lookup-body { display: none; }
    #cat-lookup-panel.collapsed { max-height: none; }
    #cat-lookup-header:active { cursor: grabbing; }
    #cat-lookup-title { cursor: pointer; }
    #cat-lookup-input {
      margin: 10px 14px;
      height: 150px;
      font-family: monospace;
      white-space: pre;
      overflow-x: auto;
      word-wrap: normal;
    }
    #cat-lookup-parse {
      margin: 0 14px 10px;
      padding: 8px;
      font-size: 13px;
      font-weight: 700;
    }
    #cat-lookup-status {
      padding: 0 14px;
      font-size: 12px;
    }
    #cat-lookup-preview {
      margin: 8px 14px 14px;
      max-height: 200px;
      overflow-y: auto;
    }
    #cat-lookup-preview .tms-ui-table {
      font-size: 11px;
    }
    #cat-lookup-preview .tms-ui-table th,
    #cat-lookup-preview .tms-ui-table td {
      padding: 4px 8px;
      font-size: 11px;
    }
    #cat-lookup-preview .tms-ui-table td {
      word-break: break-all;
      white-space: pre-wrap;
    }
  `;
  document.head.appendChild(style);
  document.body.appendChild(panel);

  // ═══════════════════════════════════════
  //  UI 이벤트
  // ═══════════════════════════════════════

  // 드래그
  const headerEl = document.getElementById('cat-lookup-header');
  const titleEl = document.getElementById('cat-lookup-title');
  makeDraggable(headerEl, panel);

  // 드래그 이동(>3px) 직후의 클릭으로는 접기/펼치기가 발동하지 않도록 보호
  let suppressTitleClick = false;
  headerEl.addEventListener('mousedown', (event) => {
    if (event.target && event.target.closest && event.target.closest('button, input, textarea, select, a, [data-no-drag]')) {
      return;
    }
    suppressTitleClick = false;
    const startX = event.clientX;
    const startY = event.clientY;
    function onMove(moveEvent) {
      if (Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) > 3) {
        suppressTitleClick = true;
      }
    }
    function onUp() {
      document.removeEventListener('mousemove', onMove);
      if (suppressTitleClick) {
        setTimeout(() => { suppressTitleClick = false; }, 0);
      }
    }
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp, { once: true });
  });

  // 접기/펼치기
  titleEl.addEventListener('click', () => {
    if (suppressTitleClick) {
      suppressTitleClick = false;
      return;
    }
    panel.classList.toggle('collapsed');
  });

  // 버튼 이벤트
  document.getElementById('cat-lookup-parse').addEventListener('click', parseInput);
  document.getElementById('cat-lookup-close').addEventListener('click', () => {
    panel.classList.remove('visible');
  });
  document.getElementById('cat-lookup-clear').addEventListener('click', clearData);

  // ═══════════════════════════════════════
  //  기능: 미리보기 테이블
  // ═══════════════════════════════════════

  function updatePreview() {
    const entries = Object.entries(lookupData);
    const keyOnlyEntries = Object.values(keyedData).filter(entry => {
      const norm = normalize(entry?.source || '');
      return norm && Object.prototype.hasOwnProperty.call(conflictData, norm);
    });
    const conflicts = Object.values(conflictData);
    if (entries.length === 0 && keyOnlyEntries.length === 0 && conflicts.length === 0) {
      document.getElementById('cat-lookup-preview').innerHTML = '';
      return;
    }

    const keyLabel = HEADER_ALIASES.KEY[0];
    const srcLabel = HEADER_ALIASES.SOURCE[0];
    const tgtLabel = HEADER_ALIASES.TARGET[0];
    let html = '';

    if (conflicts.length > 0) {
      html += `<div class="tms-ui-muted" style="margin-bottom:6px;font-size:11px;font-weight:700;">⚠️ 중복 원문 충돌 (${conflicts.length}건 — 원문 단독 자동 매칭 제외)</div>`;
      html += `<table class="tms-ui-table" style="margin-bottom:8px;"><tr><th>충돌 ${srcLabel}</th><th>후보 ${tgtLabel}</th></tr>`;
      for (const item of conflicts.slice(0, 10)) {
        const candidates = item.targets.map((t, idx) => `${idx + 1}) ${t}`).join('\n');
        html += `<tr><td>${escapeHtml(item.source)}</td><td>${escapeHtml(candidates)}</td></tr>`;
      }
      if (conflicts.length > 10) {
        html += `<tr><td colspan="2" class="tms-ui-muted" style="text-align:center;">... 외 충돌 ${conflicts.length - 10}건</td></tr>`;
      }
      html += '</table>';
    }

    if (keyOnlyEntries.length > 0) {
      html += `<div class="tms-ui-muted" style="margin-bottom:6px;font-size:11px;font-weight:700;">🔑 키 분기 항목 (${keyOnlyEntries.length}건)</div>`;
      html += `<table class="tms-ui-table" style="margin-bottom:8px;"><tr><th>${keyLabel}</th><th>${srcLabel}</th><th>${tgtLabel}</th></tr>`;
      const showKeyed = keyOnlyEntries.slice(-20);
      for (const item of showKeyed) {
        html += `<tr><td>${escapeHtml(item.key)}</td><td>${escapeHtml(item.source)}</td><td>${escapeHtml(item.target)}</td></tr>`;
      }
      if (keyOnlyEntries.length > 20) {
        html += `<tr><td colspan="3" class="tms-ui-muted" style="text-align:center;">... 외 키 분기 ${keyOnlyEntries.length - 20}건</td></tr>`;
      }
      html += '</table>';
    }

    if (entries.length > 0) {
      html += `<table class="tms-ui-table"><tr><th>${srcLabel}</th><th>${tgtLabel}</th></tr>`;
      const show = entries.slice(-20);
      for (const [src, tgt] of show) {
        html += `<tr><td>${escapeHtml(src)}</td><td>${escapeHtml(tgt)}</td></tr>`;
      }
      if (entries.length > 20) {
        html += `<tr><td colspan="2" class="tms-ui-muted" style="text-align:center;">... 외 ${entries.length - 20}건</td></tr>`;
      }
      html += '</table>';
    }

    document.getElementById('cat-lookup-preview').innerHTML = html;
  }

  // ═══════════════════════════════════════
  //  복원된 데이터 UI 반영
  // ═══════════════════════════════════════

  const restoredConflicts = Object.keys(conflictData).length;
  if (dataCount > 0 || restoredConflicts > 0) {
    document.getElementById('cat-lookup-count').textContent = dataCount;
    document.getElementById('cat-lookup-status').textContent = restoredConflicts > 0
      ? `🔄 이전 세션에서 ${dataCount}건 복원됨 (중복 원문 충돌 ${restoredConflicts}건)`
      : `🔄 이전 세션에서 ${dataCount}건 복원됨`;
    updatePreview();
  }
  // ═══════════════════════════════════════
  //  기능: 마크다운 테이블 파싱
  // ═══════════════════════════════════════

  function parseInput() {
    const raw = document.getElementById('cat-lookup-input').value.trim();
    if (!raw) {
      document.getElementById('cat-lookup-status').textContent = '⚠ 내용을 붙여넣어 주세요.';
      return;
    }

    const rows = parseTableRows(raw);
    if (rows.length < 2) {
      document.getElementById('cat-lookup-status').textContent = '⚠ 유효한 테이블을 찾을 수 없습니다.';
      return;
    }

    let activeHeader = null;
    const matchedHeaders = [];
    let parsed = 0;

    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i];

      // 다음 행이 GFM 구분선(| - | - |, | :--- | 등)이면 현재 행은 새 테이블의 헤더
      if (i + 1 < rows.length && isSeparatorRow(rows[i + 1])) {
        const detected = detectTableHeader(cells);
        activeHeader = detected;
        if (detected) matchedHeaders.push(detected);
        i++; // 구분선 행 건너뛰기
        continue;
      }

      // 단독 구분선 행은 건너뛰기
      if (isSeparatorRow(cells)) continue;

      // 구분선 없이 시작하는 단일 테이블 하위 호환
      if (!activeHeader && i === 0) {
        const detected = detectTableHeader(cells);
        if (detected) {
          activeHeader = detected;
          matchedHeaders.push(detected);
          continue;
        }
      }

      if (!activeHeader) continue;

      // 테이블 내부에 반복 등장한 헤더 행 건너뛰기
      if (
        cells.length > Math.max(activeHeader.srcIdx, activeHeader.tgtIdx)
        && matchHeaderAlias(cells[activeHeader.srcIdx], HEADER_ALIASES.SOURCE)
        && matchHeaderAlias(cells[activeHeader.tgtIdx], HEADER_ALIASES.TARGET)
      ) {
        continue;
      }

      if (cells.length > Math.max(activeHeader.srcIdx, activeHeader.tgtIdx)) {
        const source = unescapeCell(cells[activeHeader.srcIdx]);
        const target = unescapeCell(cells[activeHeader.tgtIdx]);
        const key = (activeHeader.keyIdx !== -1 && cells.length > activeHeader.keyIdx)
          ? unescapeCell(cells[activeHeader.keyIdx]).trim()
          : '';

        if (source && normalize(source) && target && target.trim()) {
          registerEntry(source, target, key);
          parsed++;
        }
      }
    }

    if (matchedHeaders.length === 0) {
      const srcList = HEADER_ALIASES.SOURCE.join(' / ');
      const tgtList = HEADER_ALIASES.TARGET.join(' / ');
      document.getElementById('cat-lookup-status').textContent =
        `⚠ 헤더에서 원문 열(${srcList})과 번역문 열(${tgtList})을 찾을 수 없습니다.`;
      return;
    }

    rebuildIndex();
    const savedToSession = saveToSession();
    const storageWarn = savedToSession ? '' : ' (⚠ 세션 저장 실패: 새로고침 시 초기화됨)';

    const conflictCount = Object.keys(conflictData).length;
    const uniqueSummaries = [];
    for (const h of matchedHeaders) {
      const s = `원문="${h.srcLabel}", 번역문="${h.tgtLabel}"`
        + (h.keyIdx !== -1 ? `, 키="${h.keyLabel}"` : '');
      if (!uniqueSummaries.includes(s)) uniqueSummaries.push(s);
    }
    const headerSummary = matchedHeaders.length > 1
      ? `${matchedHeaders.length}개 표 (${uniqueSummaries.join(' / ')})`
      : uniqueSummaries[0];

    document.getElementById('cat-lookup-count').textContent = dataCount;
    if (conflictCount > 0) {
      const conflictNote = Object.keys(keyedData).length > 0
        ? `중복 원문 충돌 ${conflictCount}건 (키 미일치 시 자동 매칭 제외)`
        : `중복 원문 충돌 ${conflictCount}건 (자동 매칭 제외)`;
      document.getElementById('cat-lookup-status').textContent =
        `⚠️ ${parsed}건 파싱 완료 (총 ${dataCount}건 저장, ${conflictNote}) — ${headerSummary}${storageWarn}`;
    } else {
      document.getElementById('cat-lookup-status').textContent =
        `✅ ${parsed}건 파싱 완료 (총 ${dataCount}건 저장) — ${headerSummary}${storageWarn}`;
    }

    updatePreview();

    console.log(`${LOG_PREFIX} ${parsed}건 파싱, 총 ${dataCount}건 저장, 중복 충돌 ${conflictCount}건 (${headerSummary})`);
    if (window.catToast) {
      window.catToast(conflictCount > 0
        ? `⚠️ ${parsed}건 파싱 완료 (총 ${dataCount}건, 중복 충돌 ${conflictCount}건)`
        : `📋 ${parsed}건 파싱 완료 (총 ${dataCount}건)`);
    }
  }

  // ═══════════════════════════════════════
  //  기능: 매칭 삽입
  // ═══════════════════════════════════════

  function insertCurrent() {
    if (dataCount === 0 && Object.keys(conflictData).length === 0) {
      console.log(`${LOG_PREFIX} 저장된 데이터가 없습니다.`);
      return;
    }

    const active = document.activeElement;
    if (!active || active.tagName !== 'TEXTAREA') {
      console.log(`${LOG_PREFIX} 번역 입력창에 포커스가 없습니다.`);
      return;
    }
    if (active.disabled || active.readOnly) {
      console.warn(`${LOG_PREFIX} 편집 불가 입력창(disabled/readOnly)이라 삽입을 건너뛰었습니다.`);
      if (window.catToast) window.catToast('⚠️ 편집할 수 없는 입력창입니다.');
      return;
    }

    const rawOrigin = findRawOriginForTextarea(active);
    const sourceText = rawOrigin ? rawOrigin.trim() : null;
    if (!sourceText) {
      console.log(`${LOG_PREFIX} 원문을 찾을 수 없습니다.`);
      return;
    }

    const rowKey = findRowKeyForTextarea(active);
    const resolved = resolveTranslation(sourceText, rowKey);
    if (resolved.status === 'conflict') {
      const preview = sourceText.replace(/\s+/g, ' ').substring(0, 20);
      console.warn(`${LOG_PREFIX} 중복 원문 충돌 (후보 ${resolved.targets.length}건): "${sourceText}"`, resolved.targets);
      if (window.catToast) {
        window.catToast(`⚠️ 중복 원문 충돌 (후보 ${resolved.targets.length}건): "${preview}"`);
      }
      return;
    }
    if (resolved.status !== 'match') {
      console.log(`${LOG_PREFIX} 매칭 실패: "${sourceText}"`);
      if (window.catToast) window.catToast(`❌ 매칭 실패: "${sourceText.substring(0, 20)}..."`);
      return;
    }

    setTextareaValue(active, convertTranslationForOrigin(resolved.translation, rawOrigin));
    console.log(`${LOG_PREFIX} 매칭 삽입: "${sourceText}" → "${resolved.translation}"`);
    if (window.catToast) window.catToast('✅ 매칭 삽입 완료');
  }

  let bulkInsertRunning = false;

  // The memo editor is a separate textarea in the same row. Only the translation
  // editContainer is eligible; never fall back to page-wide textarea positions.
  function getBulkRowFields(row) {
    const id = row.dataset.key?.match(/stringItem(\d+)$/)?.[1];
    if (!id || !row.isConnected) return null;
    const sources = queryTmsRowMatches(row, TMS_ORIGIN_SELECTORS[0]);
    const targets = queryTmsRowMatches(row, TMS_TEXTAREA_SELECTORS[0], el => !isTmsMemoTextarea(el));
    if (sources.length !== 1 || targets.length !== 1) return null;
    const rowKey = (row.getAttribute('id') || '').trim();
    return { id, rowKey, source: sources[0], textarea: targets[0] };
  }

  function lookupFileContext() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const values = ['projectId', 'fileId', 'languageId'].map(key => params.get(key));
    if (values.some(value => !/^[1-9]\d*$/.test(value || ''))) throw new Error('파일/언어 정보를 확인할 수 없습니다.');
    return { project: values[0], file: values[1], language: values[2], key: values.join(':') };
  }

  async function lookupJson(url, options = {}) {
    const response = await fetch(url, { ...options, credentials: 'same-origin' });
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
      throw new Error(`TMS 응답 오류 (${response.status})`);
    }
    const body = await response.json();
    if (body.result !== true) throw new Error('TMS 요청이 승인되지 않았습니다.');
    return body.data;
  }

  async function readLookupSegment(context, id) {
    const query = new URLSearchParams({ id, project: context.project, file: context.file, target_language: context.language });
    const data = await lookupJson(`/api/translate/strings/?${query}`);
    const items = Array.isArray(data) ? data : data?.items || data?.results;
    const matches = Array.isArray(items) ? items.filter(item => String(item.id) === id) : [];
    if (matches.length !== 1) throw new Error('세그먼트 재조회 ID 불일치');
    const item = matches[0];
    // List and detail serializers differ: detail uses target_language_id.
    // Accept either spelling, but reject conflicting aliases rather than trusting one.
    for (const [field, expected] of [['project', context.project], ['file', context.file], ['target_language', context.language]]) {
      const values = [item[field], item[`${field}_id`]].filter(value => value != null);
      if (!values.length || values.some(value => String(value) !== expected)) {
        throw new Error(`세그먼트 범위 확인 실패 (${field})`);
      }
    }
    if (!item.active_result || typeof item.active_result.result !== 'string') {
      throw new Error('세그먼트 번역값 형식 확인 실패');
    }
    return item;
  }

  function lookupRowById(id) {
    const rows = [...document.querySelectorAll('.string-item')]
      .filter(row => row.dataset.key?.match(/stringItem(\d+)$/)?.[1] === id);
    return rows.length === 1 ? getBulkRowFields(rows[0]) : null;
  }

  function normalizeLineEndings(text) {
    return String(text ?? '').replace(/\r\n?/g, '\n');
  }

  async function insertAll() {
    if (bulkInsertRunning || (dataCount === 0 && Object.keys(conflictData).length === 0)) return;
    bulkInsertRunning = true;
    const stats = { inserted: 0, existing: 0, unmatched: 0, unavailable: 0, failed: 0, conflict: 0 };
    const status = document.getElementById('cat-lookup-status');
    const announce = message => {
      if (status) status.textContent = message;
      console.log(`${LOG_PREFIX} ${message}`);
    };
    try {
      const context = lookupFileContext();
      const token = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith('csrftoken='))?.slice(10);
      if (!token) throw new Error('CSRF 인증 정보를 확인할 수 없습니다.');
      const plan = [];
      const seen = new Set();
      for (const row of document.querySelectorAll('.string-item')) {
        const fields = getBulkRowFields(row);
        if (!fields || fields.textarea.disabled || fields.textarea.readOnly || seen.has(fields.id)) {
          stats.unavailable++;
          continue;
        }
        seen.add(fields.id);
        if (fields.textarea.value.trim()) { stats.existing++; continue; }
        const rawSourceText = normalizeLineEndings(fields.source.textContent);
        const sourceText = rawSourceText.trim();
        const resolved = sourceText ? resolveTranslation(sourceText, fields.rowKey) : { status: 'none' };
        if (resolved.status === 'conflict') {
          stats.conflict++;
          console.warn(`${LOG_PREFIX} #${fields.id} 중복 원문 충돌로 건너뜀: "${sourceText.replace(/\s+/g, ' ').substring(0, 40)}"`);
          continue;
        }
        if (resolved.status !== 'match' || typeof resolved.translation !== 'string' || !resolved.translation) {
          stats.unmatched++;
          continue;
        }
        plan.push({
          id: fields.id,
          rowKey: fields.rowKey,
          matchedByKey: resolved.matchedByKey,
          sourceText,
          value: convertTranslationForOrigin(resolved.translation, rawSourceText),
        });
      }
      const currentTarget = item => {
        if (lookupFileContext().key !== context.key) throw new Error('작업 파일이 변경되어 중단했습니다.');
        const fields = lookupRowById(item.id);
        if (!fields || fields.textarea.disabled || fields.textarea.readOnly
            || normalizeLineEndings(fields.source.textContent).trim() !== item.sourceText) return null;
        if (item.matchedByKey && fields.rowKey !== item.rowKey) return null;
        // A refresh may already show our saved value; never replace another edit.
        return !fields.textarea.value.trim() || fields.textarea.value === item.value ? fields : null;
      };
      for (const [index, item] of plan.entries()) {
        announce(`초안 저장 확인 중 ${index + 1}/${plan.length} — 포커스 이동 없이 처리`);
        if (!currentTarget(item)) { stats.conflict++; continue; }
        // Bulk save sends IDs only and refreshes server data. Persist the draft
        // through the same endpoint as native blur, without firing blur/focus.
        const before = await readLookupSegment(context, item.id);
        if (!currentTarget(item)) { stats.conflict++; continue; }
        if (typeof before.origin_string !== 'string'
            || normalizeLineEndings(before.origin_string).trim() !== item.sourceText
            || (item.matchedByKey && String(before.context ?? '').trim() !== item.rowKey)
            || (before.active_result.result !== '' && before.active_result.result !== item.value)) {
          stats.conflict++;
          continue;
        }
        if (before.active_result.result !== item.value) {
          await lookupJson('/api/translate/results_active/', {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token, 'X-Requested-With': 'XMLHttpRequest' },
            body: JSON.stringify({ language: Number(context.language), belong_to: Number(item.id), result: item.value, translator_type: 1 }),
          });
        }
        const saved = await readLookupSegment(context, item.id);
        if (saved.active_result.result !== item.value
            || typeof saved.origin_string !== 'string'
            || normalizeLineEndings(saved.origin_string).trim() !== item.sourceText) {
          throw new Error(`#${item.id} 초안 저장 재조회 불일치. 추가 입력을 중단했습니다.`);
        }
        const fields = currentTarget(item);
        if (!fields) {
          console.warn(`${LOG_PREFIX} #${item.id} 서버 초안은 이미 저장되었으나 화면 입력창이 변경/분리되어 DOM 반영을 건너뛰었습니다.`);
          stats.conflict++;
          continue;
        }
        if (fields.textarea.value !== item.value) setTextareaValue(fields.textarea, item.value);
        await new Promise(resolve => setTimeout(resolve, 0));
        const verified = currentTarget(item);
        if (verified && verified.textarea.value === item.value) stats.inserted++;
        else stats.failed++;
      }
    } catch (error) {
      stats.failed++;
      stats.error = error.message;
      // A lost response can mean the write succeeded. Stop; do not blindly retry.
      console.warn(`${LOG_PREFIX} 일괄 초안 저장 중단: ${error.message}`);
    } finally {
      bulkInsertRunning = false;
    }
    const message = `초안 저장·입력 확인 ${stats.inserted}, 기존값 ${stats.existing}, 미매칭 ${stats.unmatched}, 구조/편집불가 ${stats.unavailable}, 충돌 ${stats.conflict}, 실패 ${stats.failed}. ${stats.error || '검수/확정 저장은 별도입니다.'}`;
    announce(message);
    if (window.catToast) window.catToast(message);
    return stats;
  }
  // ═══════════════════════════════════════
  //  단축키
  // ═══════════════════════════════════════

  document.addEventListener('keydown', function (e) {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.repeat) return;

    const isKeyW = e.code === 'KeyW' || e.key === 'w' || e.key === 'W';
    const isKeyQ = e.code === 'KeyQ' || e.key === 'q' || e.key === 'Q';

    // Alt+Shift+W: 현재 로드된 행 일괄 삽입
    if (e.shiftKey && isKeyW) {
      e.preventDefault(); e.stopImmediatePropagation();
      insertAll();
      return;
    }

    if (e.shiftKey) return;

    // Alt+Q: 팝업 토글
    if (isKeyQ) {
      e.preventDefault(); e.stopImmediatePropagation();
      panel.classList.toggle('visible');
      if (panel.classList.contains('visible')) {
        document.getElementById('cat-lookup-input').focus();
      }
      return;
    }

    // Alt+W: 현재 세그먼트 매칭 삽입
    if (isKeyW) {
      e.preventDefault(); e.stopImmediatePropagation();
      insertCurrent();
      return;
    }
  }, true);
  // ═══════════════════════════════════════
  //  로드 완료
  // ═══════════════════════════════════════

  console.log(`${LOG_PREFIX} v${SCRIPT_VERSION} 로드 완료`);
  console.log('  Alt+Q       → 팝업 열기/닫기');
  console.log('  Alt+W       → 현재 세그먼트 매칭 삽입');
  console.log('  Alt+Shift+W → 현재 로드된 행 초안 저장/삽입');
  console.log(`  지원 헤더(원문):   ${HEADER_ALIASES.SOURCE.join(' / ')} (+ "(zh-CN)" 같은 괄호 부가정보 허용)`);
  console.log(`  지원 헤더(번역문): ${HEADER_ALIASES.TARGET.join(' / ')} (+ "(ko-KR)" 같은 괄호 부가정보 허용)`);
  console.log(`  선택 헤더(키):     ${HEADER_ALIASES.KEY.join(' / ')} (동일 원문 분기용)`);
})();
