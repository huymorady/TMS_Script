// ==UserScript==
// @name         CAT 단축키 + 나라 검사 기록 (브라우저 통합)
// @namespace    https://github.com/huymorady/TMS_Script
// @version      2.5.1
// @description  TMS 단축키와 나라 자동 검사 통합 · 세그먼트별 기록 · JSON/CSV 내보내기
// @match        https://tms.skyunion.net/*
// @match        https://nara-speller.co.kr/*
// @updateURL    https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-nara-review.user.js
// @downloadURL  https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-nara-review.user.js
// @run-at       document-idle
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.listValues
// @grant        GM.deleteValue
// ==/UserScript==
(function () {
  'use strict';
  const SCRIPT_VERSION = '2.5.1';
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
  const JOB_PREFIX = 'cat-nara-v2:job:';
  const EVENT_PREFIX = 'cat-nara-v2:event:';
  const normalizeReviewText = text => text.replace(/\r\n?/g, '\n');
  function reviewIdentity(job) {
    return JSON.stringify([job.projectId || '', job.fileId, job.languageId || '', job.segmentId]);
  }
  function compareReviewAge(a, b) { return a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id); }
  async function rawBrowserReviews() {
    const keys = await GM.listValues();
    return (await Promise.all(keys.filter(key => key.startsWith(JOB_PREFIX)).map(key => GM.getValue(key, null)))).filter(Boolean);
  }
  async function deleteBrowserReviews(ids) {
    const unique = [...new Set(ids)];
    // Remove the job first so an already-open result tab cannot restore it.
    await Promise.all(unique.map(id => GM.deleteValue(JOB_PREFIX + id)));
    const prefixes = unique.map(id => EVENT_PREFIX + id + ':');
    const keys = await GM.listValues();
    await Promise.all(keys.filter(key => prefixes.some(prefix => key.startsWith(prefix))).map(key => GM.deleteValue(key)));
    return unique.length;
  }
  async function createBrowserReview(record) {
    if (!record.fileId || !record.segmentId || !record.segmentNumber || !record.translation.trim()) throw new Error('세그먼트 정보가 부족합니다.');
    const previous = (await rawBrowserReviews()).filter(job => reviewIdentity(job) === reviewIdentity(record));
    const timestamp = Math.max(Date.now(), ...previous.map(job => Date.parse(job.createdAt) + 1));
    const job = { ...record, schemaVersion: 2, id: crypto.randomUUID(), createdAt: new Date(timestamp).toISOString() };
    await GM.setValue(JOB_PREFIX + job.id, job);
    if ((await GM.getValue(JOB_PREFIX + job.id))?.id !== job.id) throw new Error('검사 기록 저장을 확인하지 못했습니다.');
    await deleteBrowserReviews(previous.filter(old => compareReviewAge(old, job) < 0).map(old => old.id));
    return job;
  }
  async function readBrowserReview(id, keys = null) {
    if (!keys) keys = await GM.listValues();
    const job = await GM.getValue(JOB_PREFIX + id, null);
    if (!job || job.id !== id) throw new Error('이 브라우저에 연결된 검사 기록이 없습니다.');
    const events = (await Promise.all(keys.filter(key => key.startsWith(EVENT_PREFIX + id + ':'))
      .map(key => GM.getValue(key, null)))).filter(Boolean)
      .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
    // Completed snapshots dominate later failures; separate event keys prevent cross-tab lost updates.
    const event = events.find(e => e.status === 'complete') || events[events.length - 1];
    return { ...job, status: event?.status || 'pending', result: event?.result || null, updatedAt: event?.at || null };
  }
  async function saveBrowserReviewResult(id, payload) {
    const job = await readBrowserReview(id);
    if (!['complete', 'check_failed', 'collection_failed'].includes(payload.status)) throw new Error('알 수 없는 검사 상태입니다.');
    let result;
    if (payload.status === 'complete') {
      if (normalizeReviewText(payload.checkedText) !== normalizeReviewText(job.translation)) throw new Error('검사 문장과 저장한 번역문이 다릅니다.');
      if (!Array.isArray(payload.errors) || payload.errors.length !== payload.errorCount) throw new Error('오류 개수가 일치하지 않습니다.');
      for (const error of payload.errors) {
        if (!error.original || !payload.checkedText.includes(error.original) || !Array.isArray(error.suggestions) || error.suggestions.some(s => typeof s !== 'string') || typeof error.help !== 'string') throw new Error('잘못된 오류 정보입니다.');
      }
      result = { checkedText: payload.checkedText, errorCount: payload.errorCount, errors: payload.errors };
    } else result = { message: String(payload.message || '') };
    if (job.status === 'complete') {
      if (payload.status === 'complete' && JSON.stringify(job.result) !== JSON.stringify(result)) throw new Error('이미 저장된 결과와 다릅니다. 새 검사로 기록해 주세요.');
      return job;
    }
    const current = (await rawBrowserReviews()).filter(item => reviewIdentity(item) === reviewIdentity(job)).sort(compareReviewAge).at(-1);
    if (!current || current.id !== id) throw new Error('삭제되었거나 새 검사로 교체된 기록입니다.');
    const event = { id: crypto.randomUUID(), at: new Date().toISOString(), status: payload.status, result };
    const key = EVENT_PREFIX + id + ':' + event.id;
    await GM.setValue(key, event);
    if (!await GM.getValue(JOB_PREFIX + id, null)) {
      await GM.deleteValue(key);
      throw new Error('삭제되었거나 새 검사로 교체된 기록입니다.');
    }
    if ((await GM.getValue(key))?.id !== event.id) throw new Error('검사 결과 저장을 확인하지 못했습니다.');
    return readBrowserReview(id);
  }
  async function listBrowserReviews() {
    const latest = new Map();
    for (const job of await rawBrowserReviews()) {
      const identity = reviewIdentity(job), previous = latest.get(identity);
      if (!previous || compareReviewAge(previous, job) < 0) latest.set(identity, job);
    }
    const keys = await GM.listValues();
    const jobs = await Promise.all([...latest.values()].map(async job => {
      try { return await readBrowserReview(job.id, keys); }
      catch (error) { if (!await GM.getValue(JOB_PREFIX + job.id, null)) return null; throw error; }
    }));
    return jobs.filter(Boolean).sort(compareReviewAge);
  }
  function reviewStatusLabel(job) {
    if (job.status === 'complete') return job.result.errorCount ? `지적 ${job.result.errorCount}개` : '지적 없음';
    return { pending: '검사 대기/미수집', check_failed: '검사 실패', collection_failed: '결과 수집 실패' }[job.status] || job.status;
  }
  function serializeBrowserReviews(jobs, format) {
    if (format === 'json') return JSON.stringify({ schemaVersion: 2, exportedAt: new Date().toISOString(), records: jobs }, null, 2);
    if (format !== 'csv') throw new Error('지원하지 않는 내보내기 형식입니다.');
    const rows = [['파일 ID', '세그먼트 번호', '원문', '번역문 — 검사 당시', '상태', '맞춤법 검사 결과', '검사 ID', '검사 시각'], ...jobs.map(job => [
      job.fileId, job.segmentNumber, job.source, job.translation, reviewStatusLabel(job),
      job.status === 'complete' ? (job.result.errors.map(e => `${e.original} → ${e.suggestions.join(' / ')} · ${e.help}`).join('\n') || '지적 없음') : (job.result?.message || ''),
      job.id, job.createdAt,
    ])];
    const cell = value => {
      let text = String(value ?? '');
      if (/^[\s]*[=+@-]/.test(text) || /^[\t\r\n]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    return '\ufeff' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function downloadBrowserReviews(jobs, format) {
    if (!jobs.length) throw new Error('내보낼 검사 기록이 없습니다.');
    const blob = new Blob([serializeBrowserReviews(jobs, format)], { type: format === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nara-reviews-${new Date().toISOString().replace(/[:.]/g, '-')}.${format}`;
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function ensureReviewExportStyles() {
    if (!document.head) return;
    injectTmsUiThemeStyles('cat-nara-ui-theme', { rootSelector: '#cat-nara-export, #nara-auto-status' });
    if (document.getElementById('cat-nara-export-style')) return;
    const style = document.createElement('style'); style.id = 'cat-nara-export-style';
    style.textContent = `
      #cat-nara-export { position:fixed;right:20px;bottom:20px;z-index:2147483646;font:13px/1.5 var(--tms-ui-font-family);color:var(--tms-ui-fg); }
      #cat-nara-export * { box-sizing:border-box; }
      #cat-nara-export [hidden] { display:none!important; }
      #cat-nara-export button:focus-visible { outline:2px solid var(--tms-ui-accent);outline-offset:3px; }
      #cat-nara-export .review-launcher { display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--tms-ui-bg-2);color:var(--tms-ui-fg);border:1px solid var(--tms-ui-border);border-radius:8px;box-shadow:var(--tms-ui-shadow-panel);font-size:13px; }
      #cat-nara-export .review-launcher:hover,#cat-nara-export .review-launcher[aria-expanded="true"] { border-color:var(--tms-ui-accent);background:var(--tms-ui-bg-3); }
      #cat-nara-export .review-mark { color:var(--tms-ui-accent);font-size:16px;line-height:1; }
      #cat-nara-export .review-panel { position:absolute;right:0;bottom:calc(100% + 12px);width:min(360px,calc(100vw - 32px));max-height:calc(100dvh - 100px);display:flex;flex-direction:column;overflow:hidden; }
      #cat-nara-export .tms-ui-panel-header { cursor:default; }
      #cat-nara-export .review-body { padding:16px;gap:14px;overflow:auto; }
      #cat-nara-export .review-connection { padding:10px 12px;border:1px solid var(--tms-ui-border);border-left:3px solid var(--tms-ui-accent);border-radius:6px;background:var(--tms-ui-bg-2);font-size:12px;overflow-wrap:anywhere; }
      #cat-nara-export .review-label { display:block;font-size:12px;color:var(--tms-ui-muted);margin-bottom:6px; }
      #cat-nara-export .tms-ui-select { width:100%;min-height:36px; }
      #cat-nara-export .review-summary { font-size:12px;min-height:18px;color:var(--tms-ui-fg);overflow-wrap:anywhere; }
      #cat-nara-export .review-empty { color:var(--tms-ui-muted); }
      #cat-nara-export .review-buttons { display:grid;grid-template-columns:1fr 1fr;gap:8px; }
      #cat-nara-export .review-buttons button { min-height:36px;font-weight:600; }
      #cat-nara-export .review-footer { display:flex;justify-content:space-between;gap:12px;padding:10px 16px;background:var(--tms-ui-bg-2);border-top:1px solid var(--tms-ui-border);font-size:11px;color:var(--tms-ui-muted); }
      #cat-nara-export .review-note { margin:0;color:var(--tms-ui-muted);font-size:11px; }
      #nara-auto-status { background:var(--tms-ui-bg-2)!important;color:var(--tms-ui-fg)!important;border:1px solid var(--tms-ui-border)!important;border-left:3px solid var(--tms-ui-accent)!important;box-shadow:var(--tms-ui-shadow-panel)!important;font-family:var(--tms-ui-font-family)!important;font-size:12px!important; }
      #nara-auto-status button { background:var(--tms-ui-accent);color:#111;border:0;border-radius:4px;font-weight:600; }
      @media(max-width:480px) { #cat-nara-export { right:16px;bottom:16px; } #nara-auto-status { bottom:72px!important;max-width:calc(100vw - 32px)!important; } }
    `;
    document.head.appendChild(style);
  }
  let reviewExportRoot = null;
  function mountReviewExport() {
    ensureReviewExportStyles();
    if (!document.body || document.getElementById('cat-nara-export')) return;
    if (reviewExportRoot) { document.body.appendChild(reviewExportRoot); return; }
    const box = document.createElement('div'); box.id = 'cat-nara-export'; box.className = 'tms-ui-root';
    box.innerHTML = `
      <button type="button" class="tms-ui-button review-launcher" aria-expanded="false" aria-controls="cat-nara-record-panel"><span class="review-mark" aria-hidden="true">✓</span><span>검사 기록</span></button>
      <section id="cat-nara-record-panel" class="tms-ui-panel review-panel" aria-label="검사 기록" hidden>
        <div class="tms-ui-panel-header">
          <span class="tms-ui-panel-title">검사 기록</span>
          <div class="tms-ui-panel-actions">
            <button type="button" class="tms-ui-icon-button review-refresh" aria-label="기록 새로고침" title="기록 새로고침">↻</button>
            <button type="button" class="tms-ui-icon-button review-close" aria-label="닫기" title="닫기">✕</button>
          </div>
        </div>
        <div class="tms-ui-panel-body review-body">
          <div class="review-connection"></div>
          <div><label for="cat-nara-file-filter" class="review-label">내보낼 파일</label><select id="cat-nara-file-filter" class="tms-ui-select" aria-label="내보낼 파일"></select></div>
          <div class="review-summary" role="status" aria-live="polite"></div>
          <div class="review-buttons">
            <button type="button" class="tms-ui-button tms-ui-button-ghost" data-format="json" disabled>JSON 내보내기</button>
            <button type="button" class="tms-ui-button tms-ui-button-primary" data-format="csv" disabled>CSV 내보내기</button>
          </div>
          <button type="button" class="tms-ui-button tms-ui-button-ghost review-delete" disabled>전체 기록 삭제</button>
          <p class="review-note">JSON은 전체 검사 정보, CSV는 표로 저장합니다.</p>
        </div>
        <div class="review-footer"><span>이 브라우저에 저장됨</span><span>v${SCRIPT_VERSION}</span></div>
      </section>`;
    const toggle = box.querySelector('.review-launcher');
    const panel = box.querySelector('.review-panel');
    const filter = box.querySelector('select');
    const connection = box.querySelector('.review-connection');
    const summary = box.querySelector('.review-summary');
    const buttons = Array.from(box.querySelectorAll('[data-format]'));
    const deleteButton = box.querySelector('.review-delete');
    let jobs = [], loading = false;
    const selected = () => jobs.filter(job => !filter.value || job.fileId === filter.value);
    const summarize = () => {
      const records = selected();
      summary.textContent = records.length ? `${records.length}건 · 완료 ${records.filter(j => j.status === 'complete').length}건` : '아직 검사 기록이 없습니다. 번역칸에서 Alt+S로 시작하세요.';
      summary.classList.toggle('review-empty', !records.length);
      buttons.forEach(button => { button.disabled = loading || !records.length; });
      deleteButton.disabled = loading || !records.length;
      deleteButton.textContent = filter.value ? '선택 파일 기록 삭제' : '전체 기록 삭제';
    };
    const refresh = async () => {
      if (loading) return;
      loading = true; deleteButton.disabled = true; summary.textContent = '기록을 불러오는 중…'; buttons.forEach(button => { button.disabled = true; });
      try {
        const previous = filter.value; jobs = await listBrowserReviews(); filter.replaceChildren();
        for (const id of ['', ...new Set(jobs.map(j => j.fileId))]) {
          const option = document.createElement('option'); option.value = id; option.textContent = id ? `파일 ${id}` : '전체 파일'; filter.appendChild(option);
        }
        if (Array.from(filter.options).some(o => o.value === previous)) filter.value = previous;
        if (location.hostname === 'nara-speller.co.kr') {
          let context = null;
          try { context = JSON.parse(sessionStorage.getItem('cat-nara-browser-review-v2')); } catch (_) { /* no link */ }
          const linked = context && jobs.find(job => job.id === context.id);
          connection.textContent = linked ? `현재 검사 · 파일 ${linked.fileId} / 세그먼트 ${linked.segmentNumber}`
            : context ? '연결된 검사 기록을 찾지 못했습니다. 동일한 통합본 하나만 활성화되어 있는지 확인하세요.'
            : '세그먼트 연결 없음 · TMS의 번역칸에서 Alt+S로 열면 결과가 연결됩니다.';
        } else connection.textContent = '번역칸에서 Alt+S로 검사한 결과를 모아 내보냅니다.';
        loading = false; summarize();
      } catch (error) { loading = false; summary.textContent = error.message; }
    };
    const closePanel = () => { panel.hidden = true; toggle.setAttribute('aria-expanded', 'false'); toggle.focus(); };
    toggle.addEventListener('click', () => { panel.hidden = !panel.hidden; toggle.setAttribute('aria-expanded', String(!panel.hidden)); if (!panel.hidden) refresh(); });
    box.querySelector('.review-close').addEventListener('click', closePanel);
    box.querySelector('.review-refresh').addEventListener('click', refresh);
    box.addEventListener('keydown', event => { if (event.key === 'Escape' && !panel.hidden) { event.stopPropagation(); closePanel(); } });
    filter.addEventListener('change', summarize);
    for (const button of buttons) {
      button.addEventListener('click', async () => {
        if (loading) return;
        loading = true; buttons.forEach(b => { b.disabled = true; });
        try { jobs = await listBrowserReviews(); downloadBrowserReviews(selected(), button.dataset.format); loading = false; summarize(); }
        catch (error) { loading = false; summarize(); summary.textContent = error.message; }
      });
    }
    deleteButton.addEventListener('click', async () => {
      if (loading) return;
      loading = true; deleteButton.disabled = true; buttons.forEach(button => { button.disabled = true; });
      try {
        const scope = filter.value;
        const targets = (await rawBrowserReviews()).filter(job => !scope || job.fileId === scope);
        const count = new Set(targets.map(reviewIdentity)).size;
        if (targets.length && window.confirm(`${scope ? '파일 ' + scope : '전체 파일'}의 검사 기록 ${count}건을 삭제할까요? 이전 중복 기록도 함께 삭제되며 되돌릴 수 없습니다.`)) {
          await deleteBrowserReviews(targets.map(job => job.id));
        }
        loading = false; await refresh();
      } catch (error) { loading = false; summarize(); summary.textContent = `삭제 실패: ${error.message}`; }
    });
    reviewExportRoot = box; document.body.appendChild(box);
  }
  mountReviewExport();
  // Restore both UI and styles if hydration or SPA navigation removes them.
  const reviewExportObserver = new MutationObserver(() => {
    if (!reviewExportRoot?.isConnected || !document.getElementById('cat-nara-ui-theme') || !document.getElementById('cat-nara-export-style')) mountReviewExport();
  });
  reviewExportObserver.observe(document, { childList: true, subtree: true });
  (function () {
    if (location.hostname !== 'tms.skyunion.net') return;
  // ═══════════════════════════════════════
  //  상수 정의
  // ═══════════════════════════════════════

  const SCRIPT_VERSION = '7.3';
  const LOG_PREFIX = '[CAT 단축키]';

  // DOM 셀렉터
  const SEL = {
    ORIGIN: '.origin_string',
    TEXTAREA: 'textarea.n-input__textarea-el',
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
    if (!textarea || isTmsMemoTextarea(textarea)) return null;
    const row = findTmsRow(textarea);
    return row ? findTmsOriginInRow(row) : null;
  }

  /**
   * textarea에서 같은 행의 번역문 텍스트 가져오기
   */
  function getTranslationForOrigin(originEl) {
    const row = findTmsRow(originEl);
    if (!row) return '';
    const textarea = findTmsTextareaInRow(row);
    return textarea && textarea.value.trim() ? textarea.value.trim() : '';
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
      const currentValue = active.value;
      const start = typeof active.selectionStart === 'number' ? active.selectionStart : currentValue.length;
      const end = typeof active.selectionEnd === 'number' ? active.selectionEnd : start;
      const nextValue = currentValue.substring(0, start) + text + currentValue.substring(end);
      const nextPos = start + text.length;
      if (active.tagName === 'TEXTAREA') {
        setTextareaValue(active, nextValue, { dispatchChange: false });
      } else {
        setNativeValue(active, nextValue, { dispatchChange: false });
      }
      if (typeof active.setSelectionRange === 'function') {
        active.setSelectionRange(nextPos, nextPos);
      } else {
        active.selectionStart = active.selectionEnd = nextPos;
      }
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
  // A host document listener may consume Alt+Backquote before our document-idle listener.
  // Capture at window first; use the physical key as well as the layout-dependent key value.
  window.addEventListener('keydown', event => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.code !== 'Backquote' && event.key !== '`' && event.key !== '~') return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.toString().trim()) return;
    consumeShortcut(event);
    try { handleTbAdd(); }
    catch (error) {
      console.error(`${LOG_PREFIX} TB 추가 실패`, error);
      showToast(`⚠ TB 추가 실패: ${error.message}`);
    }
  }, true);
  // ═══════════════════════════════════════
  //  1단계: 키 이벤트 리스너 (document-start)
  // ═══════════════════════════════════════

  document.addEventListener('keydown', handleCtrlEnterSaveShortcut, true);
  document.addEventListener('keydown', handleAltShortcut, true);

  function handleCtrlEnterSaveShortcut(event) {
    if (!event.ctrlKey || event.key !== 'Enter' || imeFixInProgress) return;

    const active = document.activeElement;
    if (!active || active.tagName !== 'TEXTAREA') return;

    consumeShortcut(event);

    active.blur();
    active.focus();

    const original = active.value;
    const cleaned = original.replace(/ +$/gm, '');
    if (original !== cleaned) {
      setTextareaValue(active, cleaned);
      console.log(`${LOG_PREFIX} 줄 끝 공백 제거 완료`);
    }

    console.log(`${LOG_PREFIX} IME 조합 확정 후 저장 실행`);
    showToast('💾 저장 중...');

    imeFixInProgress = true;
    setTimeout(() => {
      active.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', code: 'Enter', ctrlKey: true, bubbles: true, cancelable: true,
      }));
      imeFixInProgress = false;
    }, 50);
  }

  function handleAltShortcut(event) {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;

    const active = document.activeElement;
    const hasSelection = hasTextSelection();

    // Alt+Shift+W는 번역 조회 스크립트가 처리한다.
    if (isAltShiftKey(event, 's')) {
      consumeShortcut(event);
      spellCheckAll();
      return;
    }

    if (event.shiftKey) return;

    if (isPlainAltKey(event, 'h')) {
      consumeShortcut(event);
      initHelpPanel();
      helpPanel.classList.toggle('visible');
      return;
    }

    if (isPlainAltKey(event, 's')) {
      consumeShortcut(event);
      spellCheckCurrent();
      return;
    }

    if (isPlainAltKey(event, 't')) {
      consumeShortcut(event);
      insertNextTag();
      return;
    }

    if (isPlainAltKey(event, '`') || isPlainAltKey(event, '~')) {
      if (!hasSelection) return;
      consumeShortcut(event);
      handleTbAdd();
      return;
    }

    const num = parseInt(event.key, 10);
    if (num >= 1 && num <= 6) {
      runNumberShortcut(event, num, active, hasSelection);
    }
  }

  function runNumberShortcut(event, num, active, hasSelection) {
    consumeShortcut(event);

    if (hasSelection) {
      const selectedText = getSelectedText();
      const isFromTextarea = (active && active.tagName === 'TEXTAREA');

      if (num === 1) {
        triggerGlobalSearch(selectedText, isFromTextarea);
      } else if (DICT_URLS[num]) {
        window.open(DICT_URLS[num] + encodeURIComponent(selectedText), '_blank');
        showToast(`📖 ${DICT_NAMES[num]} 사전: "${selectedText}"`);
        console.log(`${LOG_PREFIX} ${DICT_NAMES[num]} 사전 검색: "${selectedText}"`);
      }
    } else {
      clickCatCheckButton(num);
    }
  }
  // ═══════════════════════════════════════
  //  기능 함수: TB 추가
  // ═══════════════════════════════════════

  function handleTbAdd() {
    const selection = window.getSelection();
    if (!selection?.anchorNode || selection.isCollapsed) return;
    const selectedText = selection.toString().trim();
    const anchor = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement;
    const originEl = anchor?.closest(SEL.ORIGIN) || anchor;

    let translationText = '';
    if (originEl) {
      const row = findTmsRow(originEl);
      const input = findTmsTextareaInRow(row);
      translationText = input ? input.value : getTranslationForOrigin(originEl);
    }

    triggerContextMenu(MENU.ADD_TB, 'TB 추가', translationText, selectedText);
  }

  function triggerContextMenu(menuText, label, autoFillTranslation, autoFillSource) {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      console.log(`${LOG_PREFIX} ${label}: 선택된 텍스트가 없습니다.`);
      return;
    }

    console.log(`${LOG_PREFIX} ${label} 실행 - 선택: "${selection.toString()}"`);

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const anchor = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement;
    const target = anchor?.closest(SEL.ORIGIN) || document.elementFromPoint(x, y) || anchor;
    if (!target) throw new Error('선택한 원문 요소를 찾지 못했습니다.');
    const pageWindow = target.ownerDocument.defaultView;

    target.dispatchEvent(new pageWindow.MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2, view: pageWindow,
    }));

    waitForElement(menuText).then((btn) => {
      if (btn) {
        btn.click();
        console.log(`${LOG_PREFIX} ${menuText} 클릭 완료`);
        if (menuText === MENU.ADD_TB) {
          fillTbPopup(autoFillTranslation, autoFillSource);
        }
      } else {
        console.log(`${LOG_PREFIX} ${menuText} 버튼을 찾지 못했습니다.`);
        showToast('⚠ TB 추가 메뉴를 찾지 못했습니다. 원문을 선택했는지 확인해 주세요.');
      }
    });
  }

  function fillTbPopup(translationText, sourceText) {
    const checkPopup = (attempts = 0) => {
      const inputs = document.querySelectorAll(SEL.MODAL_INPUT);

      if (inputs.length < 3 && attempts < 20) {
        setTimeout(() => checkPopup(attempts + 1), 100);
        return;
      }
      if (inputs.length < 3) {
        console.log(`${LOG_PREFIX} TB 팝업 입력 필드를 찾지 못했습니다.`);
        showToast('⚠ TB 입력창을 찾지 못했습니다.');
        return;
      }

      setInputValue(inputs[0], TB_DEFAULT_NOTE);

      if (sourceText) {
        setInputValue(inputs[1], sourceText);
      }
      if (translationText) {
        setInputValue(inputs[2], translationText);
      }
      showToast(`✅ TB 추가: ${sourceText || '(원문)'} → ${translationText || '(번역문 없음)'}`);
      console.log(`${LOG_PREFIX} TB 팝업 자동 입력 완료`);
    };
    setTimeout(() => checkPopup(), 300);
  }
  // ═══════════════════════════════════════
  //  기능 함수: TM 검색 (全局搜索)
  // ═══════════════════════════════════════

  function triggerGlobalSearch(searchText, reverseDirection) {
    const tabs = document.querySelectorAll(SEL.TABS);
    let globalSearchTab = null;
    for (const tab of tabs) {
      if (tab.getAttribute('data-name') === MENU.GLOBAL_SEARCH || tab.textContent.trim() === MENU.GLOBAL_SEARCH_TEXT) {
        globalSearchTab = tab;
        break;
      }
    }

    if (!globalSearchTab) {
      console.log(`${LOG_PREFIX} 全局搜索 탭을 찾지 못했습니다.`);
      return;
    }

    globalSearchTab.click();
    console.log(`${LOG_PREFIX} 全局搜索 탭 클릭 완료 (방향: ${reverseDirection ? 'ko→zh' : 'zh→ko'})`);
    showToast(`🔍 TM 검색: "${searchText}" (${reverseDirection ? 'ko→zh' : 'zh→ko'})`);
    fillTmSearch(searchText, reverseDirection);
  }

  function fillTmSearch(searchText, reverseDirection) {
    const checkSearch = (attempts = 0) => {
      const searchInputs = document.querySelectorAll(SEL.SEARCH_INPUT);

      if (searchInputs.length === 0 && attempts < 20) {
        setTimeout(() => checkSearch(attempts + 1), 100);
        return;
      }
      if (searchInputs.length === 0) {
        console.log(`${LOG_PREFIX} TM 검색 입력란을 찾지 못했습니다.`);
        return;
      }

      // 검색 방향 라디오 버튼 선택
      const radios = document.querySelectorAll(SEL.RADIO_INPUT);
      const targetValue = reverseDirection ? '1' : '0';
      for (const radio of radios) {
        if (radio.value === targetValue && !radio.checked) {
          radio.closest('label').click();
          console.log(`${LOG_PREFIX} ${reverseDirection ? 'ko→zh-Hans' : 'zh-Hans→ko'} 방향 선택`);
          break;
        }
      }

      const searchInput = searchInputs[searchInputs.length - 1];
      setInputValue(searchInput, searchText);
      console.log(`${LOG_PREFIX} TM 검색어 → "${searchText}" 입력 완료`);

      // 검색 버튼 클릭
      const buttons = searchInput.closest('.n-input-group')?.querySelectorAll('button');
      if (buttons) {
        for (const btn of buttons) {
          if (btn.textContent.trim() === MENU.SEARCH_BTN) {
            btn.click();
            console.log(`${LOG_PREFIX} TM 검색 버튼 클릭 완료`);
            break;
          }
        }
      }
    };
    setTimeout(() => checkSearch(), 300);
  }
  // ═══════════════════════════════════════
  //  기능 함수: CAT 목록 체크
  // ═══════════════════════════════════════

  function clickCatCheckButton(n) {
    console.log(`${LOG_PREFIX} CAT 목록 ${n}번 체크 버튼 클릭 시도`);

    const container = document.getElementById('resultList');
    if (!container) {
      console.log(`${LOG_PREFIX} CAT 목록(#resultList)을 찾지 못했습니다.`);
      return;
    }

    // 각 행의 td.!px-[2px] 안에서 마지막 n-button--default-type 버튼을 수집
    // (X 버튼이 첫 번째, 체크/적용 버튼이 마지막에 위치)
    const actionCells = container.querySelectorAll('tbody td.\\!px-\\[2px\\]');
    const checkButtons = [];

    for (const td of actionCells) {
      const defaultBtns = td.querySelectorAll('button.n-button--default-type');
      if (defaultBtns.length > 0) {
        checkButtons.push(defaultBtns[defaultBtns.length - 1]); // 마지막 default-type 버튼
      }
    }

    if (checkButtons.length === 0) {
      console.log(`${LOG_PREFIX} 체크 버튼을 찾지 못했습니다.`);
      showToast('⚠ 체크 버튼을 찾지 못했습니다.');
      return;
    }
    if (n > checkButtons.length) {
      console.log(`${LOG_PREFIX} ${n}번 체크 버튼이 없습니다. (총 ${checkButtons.length}개)`);
      showToast(`⚠ ${n}번 항목이 없습니다. (총 ${checkButtons.length}개)`);
      return;
    }

    checkButtons[n - 1].click();
    showToast(`✓ CAT ${n}번 적용`);
    console.log(`${LOG_PREFIX} CAT 목록 ${n}번 체크 버튼 클릭 완료`);
  }
  // ═══════════════════════════════════════
  //  기능 함수: 태그 삽입
  // ═══════════════════════════════════════

  function insertNextTag() {
    const active = document.activeElement;
    if (!active || active.tagName !== 'TEXTAREA') {
      console.log(`${LOG_PREFIX} 번역 입력창에 포커스가 없습니다.`);
      return;
    }

    const originEl = findOriginForTextarea(active);
    if (!originEl) {
      console.log(`${LOG_PREFIX} 원문을 찾을 수 없습니다.`);
      return;
    }

    // 세그먼트 변경 시 리셋
    if (originEl !== tagSourceEl) {
      tagSourceEl = originEl;
      tagQueue = originEl.textContent.match(TAG_PATTERN) || [];
      tagIndex = 0;
      console.log(`${LOG_PREFIX} 태그 추출: [${tagQueue.join(', ')}] (${tagQueue.length}개)`);
    }

    if (tagQueue.length === 0) {
      showToast('⚠ 원문에 태그가 없습니다.');
      console.log(`${LOG_PREFIX} 원문에 태그가 없습니다.`);
      return;
    }

    if (tagIndex >= tagQueue.length) {
      console.log(`${LOG_PREFIX} 모든 태그를 삽입했습니다. 처음부터 다시 시작합니다.`);
      tagIndex = 0;
    }

    // 중복 건너뛰기
    const currentValue = active.value;
    let skipped = 0;
    while (tagIndex < tagQueue.length && skipped < tagQueue.length) {
      const candidate = tagQueue[tagIndex];
      const countInTranslation = countOccurrences(currentValue, candidate);
      const countInSource = countOccurrences(tagQueue.slice(0, tagIndex + 1).join('||'), candidate);
      if (countInTranslation >= countInSource) {
        console.log(`${LOG_PREFIX} "${candidate}" 이미 존재 → 건너뛰기`);
        tagIndex++;
        skipped++;
        if (tagIndex >= tagQueue.length) tagIndex = 0;
      } else {
        break;
      }
    }

    if (skipped >= tagQueue.length) {
      showToast('✅ 모든 태그가 이미 삽입되어 있습니다.');
      console.log(`${LOG_PREFIX} 모든 태그가 이미 번역문에 존재합니다.`);
      return;
    }

    const tag = tagQueue[tagIndex];
    insertTextAtCursor(tag);
    showToast(`🏷 태그 삽입: ${tag} (${tagIndex + 1}/${tagQueue.length})`);
    console.log(`${LOG_PREFIX} 태그 삽입: "${tag}" (${tagIndex + 1}/${tagQueue.length})`);
    tagIndex++;
  }
  // ═══════════════════════════════════════
  //  기능 함수: 맞춤법 검사
  // ═══════════════════════════════════════

  async function copyForSpellCheck(text, successMessage, logMessage, record = null) {
    let reservedTab = null;
    try {
      if (record) {
        reservedTab = window.open('about:blank', '_blank');
        const job = await createBrowserReview(record);
        // Stored text is authoritative; copying is best-effort and cannot block a linked check.
        copyTextToClipboard(text).catch(() => false);
        const tab = reservedTab;
        if (tab) tab.location.href = SPELLER_URL + '&reviewSession=2#review=' + job.id;
        showToast(tab ? successMessage : '⚠ 검사기 팝업이 차단되었습니다. TMS의 팝업을 허용하고 다시 시도해 주세요.');
      } else {
        const copying = copyTextToClipboard(text);
        const tab = window.open('about:blank', '_blank');
        try {
          if (!await copying) throw new Error('클립보드 복사 실패');
          if (tab) tab.location.href = SPELLER_URL;
          showToast(tab ? successMessage : '⚠ TMS의 팝업을 허용해 주세요.');
        } catch (error) { tab?.close(); throw error; }
      }
      console.log(logMessage);
    } catch (error) { reservedTab?.close(); showToast(`⚠ 검사 시작 실패: ${error.message}`); }
  }

  function captureSpellerSegment(active) {
    const row = findTmsRow(active);
    const translation = findTmsTextareaInRow(row);
    const origin = findTmsOriginInRow(row);
    const segmentId = row?.getAttribute('data-key')?.match(/stringItem(\d+)$/)?.[1];
    const segmentNumber = row?.getAttribute('id');
    if (!row || active !== translation || !origin || !segmentId || !segmentNumber) return null;
    const params = new URLSearchParams(location.hash.split('?')[1] || location.search);
    const fileId = params.get('fileId');
    if (!fileId) return null;
    return {
      projectId: params.get('projectId') || '', fileId, languageId: params.get('languageId') || '',
      segmentId, segmentNumber, displayIndex: row.querySelector('.string-index')?.textContent.trim() || '',
      source: origin.textContent, translation: translation.value,
    };
  }

  function spellCheckCurrent() {
    const active = document.activeElement;
    const record = captureSpellerSegment(active);
    let text = '';
    if (active && active.tagName === 'TEXTAREA') text = active.value.trim();
    else if (active && active.isContentEditable) text = active.textContent.trim();

    if (record) text = record.translation;
    if (!text.trim()) {
      console.log(`${LOG_PREFIX} 현재 세그먼트에 번역문이 없습니다.`);
      return;
    }

    copyForSpellCheck(
      text,
      record ? `📝 맞춤법 검사: ${text.length}자 복사됨` : '📝 일반 검사: 세그먼트 정보를 확인하지 못해 결과 연결 없이 엽니다.',
      `${LOG_PREFIX} 현재 세그먼트 복사 완료 (${text.length}자)`,
      record
    );
  }

  function spellCheckAll() {
    const rowPairs = collectTmsSegmentRows(document);
    const textareas = rowPairs.length > 0
      ? rowPairs.map(pair => pair.textarea)
      : Array.from(document.querySelectorAll(SEL.TEXTAREA)).filter(ta => !isTmsMemoTextarea(ta));
    const texts = [];
    for (const ta of textareas) {
      const val = ta.value.trim();
      if (val) texts.push(val);
    }

    if (texts.length === 0) {
      console.log(`${LOG_PREFIX} 번역문이 없습니다.`);
      return;
    }

    const combined = texts.join('\n');
    copyForSpellCheck(
      combined,
      `📝 전체 맞춤법 검사: ${texts.length}개 세그먼트 복사됨`,
      `${LOG_PREFIX} 전체 세그먼트 복사 완료 (${texts.length}개, ${combined.length}자)`
    );
  }
  // ═══════════════════════════════════════
  //  UI: 토스트 알림
  // ═══════════════════════════════════════

  let toastContainer = null;
  let toastTimer = null;

  function initToast() {
    if (toastContainer) return;

    injectTmsUiThemeStyles('cat-shortcuts-ui-theme', { rootSelector: '.cat-shortcuts-ui-root' });

    toastContainer = document.createElement('div');
    toastContainer.id = 'cat-toast-container';
    document.body.appendChild(toastContainer);

    const toastStyle = document.createElement('style');
    toastStyle.textContent = `
      #cat-toast-container {
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 100001;
        pointer-events: none;
      }
      .cat-toast {
        opacity: 0;
        transform: translateY(10px);
        transition: opacity 0.3s, transform 0.3s;
        white-space: nowrap;
      }
      .cat-toast.show {
        opacity: 1;
        transform: translateY(0);
      }
      .cat-toast.hide {
        opacity: 0;
        transform: translateY(-10px);
      }
    `;
    document.head.appendChild(toastStyle);
  }

  function showToast(message, duration = 2000) {
    initToast();

    if (toastTimer) clearTimeout(toastTimer);
    toastContainer.innerHTML = '';

    const toast = document.createElement('div');
    toast.className = 'cat-toast tms-ui-toast cat-shortcuts-ui-root';
    toast.textContent = message;
    toastContainer.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('show');
    });

    toastTimer = setTimeout(() => {
      toast.classList.remove('show');
      toast.classList.add('hide');
      setTimeout(() => { toastContainer.innerHTML = ''; }, 300);
    }, duration);
  }

  window.catToast = showToast;
  // ═══════════════════════════════════════
  //  UI: 단축키 도움말 패널
  // ═══════════════════════════════════════

  function initHelpPanel() {
    if (helpPanel) return;

    injectTmsUiThemeStyles('cat-shortcuts-ui-theme', { rootSelector: '.cat-shortcuts-ui-root' });

    helpPanel = document.createElement('div');
    helpPanel.id = 'cat-help-panel';
    helpPanel.className = 'tms-ui-panel tms-ui-root cat-shortcuts-ui-root';
    helpPanel.innerHTML = `
    <div id="cat-help-header" class="tms-ui-panel-header">
      <span id="cat-help-title" class="tms-ui-panel-title">❓ 단축키 도움말</span>
      <button type="button" id="cat-help-close" class="tms-ui-icon-button" title="닫기">✕</button>
    </div>
    <div id="cat-help-body" class="tms-ui-panel-body">
      <table class="tms-ui-table">
        <tr><th colspan="3" class="cat-help-section">📌 단축키 모음</th></tr>
        <tr><td>Alt + \`</td><td>드래그 필수</td><td>TB 추가 (비고/원문/번역문 자동 입력)</td></tr>
        <tr><td>Alt + 1</td><td>드래그 O</td><td>TM 검색 (원문: zh→ko / 번역문: ko→zh)</td></tr>
        <tr><td>Alt + 2</td><td>드래그 O</td><td>네이버 중국어 사전 검색</td></tr>
        <tr><td>Alt + 3</td><td>드래그 O</td><td>네이버 영어 사전 검색</td></tr>
        <tr><td>Alt + 4</td><td>드래그 O</td><td>네이버 한국어 사전 검색</td></tr>
        <tr><td>Alt + 1~6</td><td>드래그 X</td><td>CAT 목록 N번 체크 버튼 클릭</td></tr>
        <tr><td>Alt + T</td><td>입력창 포커스</td><td>원문 태그 순서대로 삽입 (중복 건너뛰기)</td></tr>
        <tr><td>Alt + S</td><td>입력창 포커스</td><td>현재 세그먼트 맞춤법 검사</td></tr>
        <tr><td>Alt + Shift + S</td><td>-</td><td>전체 세그먼트 맞춤법 검사</td></tr>
        <tr><td>Ctrl + Enter</td><td>입력창 포커스</td><td>IME 확정 + 줄 끝 공백 제거 후 저장</td></tr>
        <tr><th colspan="3" class="cat-help-section">📋 번역 조회</th></tr>
        <tr><td>Alt + Q</td><td>-</td><td>번역 조회 팝업 열기/닫기</td></tr>
        <tr><td>Alt + W</td><td>입력창 포커스</td><td>현재 세그먼트 매칭 삽입</td></tr>
        <tr><td>Alt + Shift + W</td><td>-</td><td>전체 세그먼트 일괄 매칭 삽입</td></tr>
        <tr><th colspan="3" class="cat-help-section">📖 TB 도구</th></tr>
        <tr><td>Alt + B</td><td>-</td><td>TB 도구 팝업 열기/닫기 (목록 + 검수)</td></tr>
        <tr><th colspan="3" class="cat-help-section">💡 팝업 공통</th></tr>
        <tr><td colspan="2">헤더 제목 클릭</td><td>접기/펼치기</td></tr>
        <tr><td colspan="2">헤더 드래그</td><td>위치 이동</td></tr>
        <tr><td>Alt + H</td><td>-</td><td>이 도움말 열기/닫기</td></tr>
      </table>
    </div>`;

    const helpStyle = document.createElement('style');
    helpStyle.textContent = `
      #cat-help-panel {
        display: none;
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 520px;
        max-height: 80vh;
        z-index: 100000;
        flex-direction: column;
      }
      #cat-help-panel.visible { display: flex; }
      #cat-help-panel.collapsed #cat-help-body { display: none; }
      #cat-help-panel.collapsed { max-height: none; transform: none; }
      #cat-help-header:active { cursor: grabbing; }
      #cat-help-title { cursor: pointer; }
      #cat-help-body {
        overflow-y: auto;
        max-height: calc(80vh - 50px);
        padding: 10px 14px 14px;
      }
      #cat-help-body th,
      #cat-help-body td { font-size: 12px; }
      .cat-help-section {
        color: var(--tms-ui-accent);
        font-size: 13px !important;
        padding: 8px !important;
      }
      #cat-help-body td:first-child {
        color: var(--tms-ui-warn);
        white-space: nowrap;
        font-weight: bold;
      }
      #cat-help-body td:nth-child(2) {
        color: var(--tms-ui-muted);
        white-space: nowrap;
        font-size: 11px;
      }
    `;
    document.head.appendChild(helpStyle);
    document.body.appendChild(helpPanel);

    document.getElementById('cat-help-close').addEventListener('click', () => {
      helpPanel.classList.remove('visible');
    });

    document.getElementById('cat-help-title').addEventListener('click', () => {
      helpPanel.classList.toggle('collapsed');
    });

    makeDraggable(document.getElementById('cat-help-header'), helpPanel);

    console.log(`${LOG_PREFIX} 도움말 패널 초기화 완료`);
  }

  if (document.body) {
    initHelpPanel();
  } else {
    document.addEventListener('DOMContentLoaded', initHelpPanel);
  }
  // ═══════════════════════════════════════
  //  로드 완료 로그
  // ═══════════════════════════════════════

  console.log(`${LOG_PREFIX} v${SCRIPT_VERSION} 로드 완료`);
  console.log('  Alt+`       → TB 추가 (드래그 필수)');
  console.log('  Alt+1       → 드래그 O: TM 검색 / 드래그 X: CAT 1번 체크');
  console.log('  Alt+2       → 드래그 O: 중국어 사전 / 드래그 X: CAT 2번 체크');
  console.log('  Alt+3       → 드래그 O: 영어 사전 / 드래그 X: CAT 3번 체크');
  console.log('  Alt+4       → 드래그 O: 한국어 사전 / 드래그 X: CAT 4번 체크');
  console.log('  Alt+5~6     → 드래그 X: CAT 5~6번 체크');
  console.log('  Alt+T       → 원문 태그 순서대로 삽입');
  console.log('  Alt+S       → 현재 세그먼트 맞춤법 검사');
  console.log('  Alt+Shift+S → 전체 세그먼트 맞춤법 검사');
  console.log('  Ctrl+Enter  → IME 확정 + 줄 끝 공백 제거 후 저장');
  console.log('  Alt+H       → 단축키 도움말');
  })();
  (function () {
    if (location.hostname !== 'nara-speller.co.kr') return;
  const SCRIPT_VERSION = '2.5.1';
  const LOG_PREFIX = '[맞춤법 자동검사]';
  const AUTO_MODE_PARAM = 'auto';
  const AUTO_MODE_VALUE = 'true';
  const READY_TIMEOUT_MS = 15000;
  const SUBMIT_DELAY_MS = 300;

  function isAutoMode() {
    const params = new URLSearchParams(window.location.search);
    return params.get(AUTO_MODE_PARAM) === AUTO_MODE_VALUE;
  }
  // Poll as well as observe: focus and disabled properties need not mutate the DOM.
  function waitForSpellerState(read, message, timeout = READY_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
      let observer;
      let interval;
      let timer;
      const cleanup = () => {
        observer?.disconnect();
        clearInterval(interval);
        clearTimeout(timer);
      };
      const check = () => {
        const value = read();
        if (!value) return false;
        cleanup();
        resolve(value);
        return true;
      };
      if (check()) return;
      observer = new MutationObserver(check);
      observer.observe(document.body, { childList: true, subtree: true, attributes: true });
      interval = setInterval(check, 100);
      timer = setTimeout(() => {
        if (check()) return;
        cleanup();
        reject(new Error(message));
      }, timeout);
    });
  }

  function waitForReady(timeout = READY_TIMEOUT_MS) {
    return waitForSpellerState(() => {
      const textarea = document.querySelector('textarea[name="speller-text"]');
      const button = document.querySelector('button[type="submit"]');
      return textarea && button ? { textarea, button } : null;
    }, '입력창을 찾지 못했습니다. 페이지가 열린 뒤 다시 시도해 주세요.', timeout);
  }
  let autoSpellerRunning = false;
  let autoSpellerComplete = false;

  function showSpellerStatus(message, retry = false, onRetry = () => runAutoSpeller(true), retryText = '붙여넣고 검사') {
    let panel = document.getElementById('nara-auto-status');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'nara-auto-status';
      panel.setAttribute('role', 'status');
      panel.style.cssText = 'position:fixed;bottom:16px;left:16px;z-index:2147483647;max-width:420px;padding:12px;background:#fff;color:#172033;border:1px solid #64748b;border-radius:8px;box-shadow:0 2px 12px #0003;font:14px/1.5 sans-serif;';
      document.body.appendChild(panel);
    }
    panel.replaceChildren();
    const label = document.createElement('div');
    label.textContent = `자동검사 v${SCRIPT_VERSION}: ${message}`;
    panel.appendChild(label);
    if (retry) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = retryText;
      button.style.cssText = 'margin-top:8px;padding:6px 12px;cursor:pointer;';
      // Read immediately in the click handler to retain user activation.
      button.addEventListener('click', onRetry);
      panel.appendChild(button);
    }
  }

  async function fillAndSubmitSpeller(text) {
    const deadline = Date.now() + READY_TIMEOUT_MS;
    let userEdited = false;
    let lastProblem = '입력창을 찾지 못했습니다.';
    const onInput = event => {
      if (event.isTrusted && event.target?.matches('textarea[name="speller-text"]')) userEdited = true;
    };
    document.addEventListener('input', onInput, true);
    try {
      while (Date.now() < deadline) {
        if (userEdited) throw new Error('직접 입력한 내용을 보호하기 위해 자동 검사를 멈췄습니다. 검사하기를 직접 눌러 주세요.');
        const textarea = document.querySelector('textarea[name="speller-text"]');
        if (!textarea) {
          await new Promise(resolve => setTimeout(resolve, 100));
          continue;
        }
        if (textarea.value && textarea.value !== text) {
          throw new Error('입력창에 다른 내용이 있어 자동으로 덮어쓰지 않았습니다. 내용을 확인해 주세요.');
        }
        textarea.focus();
        // A pre-hydration write can survive in the DOM without reaching React state.
        // Reset only our own value so the next input event is a real value change.
        if (textarea.value === text) setTextareaValue(textarea, '');
        setTextareaValue(textarea, text);
        await new Promise(resolve => setTimeout(resolve, SUBMIT_DELAY_MS));
        if (userEdited) continue;
        const current = document.querySelector('textarea[name="speller-text"]');
        const button = document.querySelector('button[type="submit"]');
        if (current === textarea && current.value === text && button && !button.disabled) {
          markReviewSubmitted();
          button.click();
          return;
        }
        lastProblem = !current || current !== textarea
          ? '페이지 초기화로 입력창이 교체되고 있습니다.'
          : current.value !== text
            ? '페이지 초기화 후 입력값이 유지되지 않습니다.'
            : '입력값은 들어갔지만 검사 버튼이 활성화되지 않았습니다.';
      }
      throw new Error(`${lastProblem} 다시 시도해 주세요.`);
    } finally {
      document.removeEventListener('input', onInput, true);
    }
  }

  async function runAutoSpeller(fromClick = false) {
    if (autoSpellerRunning || autoSpellerComplete) return;
    autoSpellerRunning = true;
    try {
      let text;
      if (reviewContext) text = (await getReviewJob()).translation;
      else if (fromClick) text = await readClipboardText();
      else {
        showSpellerStatus('탭 활성화와 입력창을 기다리는 중입니다.');
        await waitForReady();
        await waitForSpellerState(
          () => document.visibilityState === 'visible' && document.hasFocus(),
          '이 탭을 활성화한 뒤 붙여넣고 검사를 눌러 주세요.'
        );
        text = await readClipboardText();
      }
      if (!text || !text.trim()) throw new Error('클립보드가 비어 있습니다. TMS에서 다시 복사해 주세요.');
      // Clipboard CRLF becomes LF in a textarea, including on Windows.
      text = text.replace(/\r\n?/g, '\n');
      await fillAndSubmitSpeller(text);
      autoSpellerComplete = true;
      document.getElementById('nara-auto-status')?.remove();
      console.log(`${LOG_PREFIX} 검사 버튼 클릭 완료`);
    } catch (err) {
      const message = err?.name === 'NotAllowedError'
        ? '클립보드 읽기가 차단됐습니다. 사이트의 클립보드 권한을 허용한 뒤 아래 버튼을 눌러 주세요. 직접 Ctrl+V로 붙여넣을 수도 있습니다.'
        : (err?.message || '자동 검사에 실패했습니다. 다시 시도해 주세요.');
      console.log(`${LOG_PREFIX} 자동 검사 실패:`, err);
      await recordReviewFailure('check_failed', message);
      showSpellerStatus(message, true);
    } finally {
      autoSpellerRunning = false;
    }
  }
  const REVIEW_KEY = 'cat-nara-browser-review-v2';
  let reviewContext = null;
  let reviewJob = null;
  let reviewCaptureRunning = false;
  let reviewCaptureDone = false;
  let pendingReviewResult = null;

  function initReviewContext() {
    const value = new URLSearchParams(location.hash.slice(1)).get('review');
    if (value && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)) {
      const id = value;
      reviewContext = { id, createdAt: Date.now(), submitted: false };
      sessionStorage.setItem(REVIEW_KEY, JSON.stringify(reviewContext));
      history.replaceState(null, '', location.pathname + location.search);
    } else if (isAutoMode() && location.pathname.startsWith('/speller') && new URLSearchParams(location.search).get('reviewSession') !== '2') {
      // A new unlinked auto run must not inherit a previous segment in the same tab.
      sessionStorage.removeItem(REVIEW_KEY);
    } else {
      try { reviewContext = JSON.parse(sessionStorage.getItem(REVIEW_KEY)); } catch (_) { /* invalid cache */ }
    }
    if (reviewContext && (!/^[a-f0-9-]{36}$/.test(reviewContext.id) || Date.now() - reviewContext.createdAt > 2 * 60 * 60 * 1000)) {
      reviewContext = null; sessionStorage.removeItem(REVIEW_KEY);
    }
  }
  async function getReviewJob() {
    if (!reviewJob) reviewJob = await readBrowserReview(reviewContext.id);
    return reviewJob;
  }
  function markReviewSubmitted() {
    if (!reviewContext) return;
    reviewContext.submitted = true;
    sessionStorage.setItem(REVIEW_KEY, JSON.stringify(reviewContext));
  }
  async function recordReviewFailure(status, message) {
    if (!reviewContext) return;
    try { await saveBrowserReviewResult(reviewContext.id, { status, message }); }
    catch (error) { console.log(`${LOG_PREFIX} 실패 상태 기록 불가`, error.message); }
  }

  function extractNaraResult(root, expectedText) {
    const heading = Array.from(root.querySelectorAll('h2')).find(e => e.textContent.includes('맞춤법/문법 오류'));
    const countMatch = heading?.textContent.match(/오류\s*(\d+)\s*개/);
    const section = root.querySelector('section');
    if (!countMatch || !section) return null;
    // The correction preview embeds recommendation buttons beside the original words.
    const original = section.cloneNode(true);
    original.querySelectorAll('button').forEach(e => e.remove());
    const checkedText = original.textContent.replace(/\r\n?/g, '\n');
    if (checkedText !== expectedText.replace(/\r\n?/g, '\n')) throw new Error('결과 문장이 검사 당시 번역문과 다릅니다. 페이지 분할 또는 수동 수정 여부를 확인해 주세요.');
    const errorCount = Number(countMatch[1]);
    const errors = [];
    for (const dl of root.querySelectorAll('dl')) {
      const fields = new Map(Array.from(dl.querySelectorAll('dt')).map(dt => [dt.textContent.trim(), dt.nextElementSibling]));
      if (!fields.has('입력 내용')) continue;
      const input = fields.get('입력 내용')?.querySelector('button')?.textContent.trim();
      const candidates = fields.get('대치어');
      const helpNode = fields.get('도움말')?.querySelector('p');
      if (!input || !candidates || !helpNode) throw new Error('오류 설명 구조가 바뀌어 결과를 수집하지 못했습니다.');
      const suggestions = Array.from(candidates.querySelectorAll('button'))
        .filter(b => !b.querySelector('svg')) // Exclude the desktop/mobile edit buttons.
        .map(b => b.textContent.trim()).filter(Boolean);
      errors.push({ original: input, suggestions, help: helpNode.textContent.trim() });
    }
    if (errors.length !== errorCount) throw new Error(`오류 개수 불일치: 화면 ${errorCount}개 / 수집 ${errors.length}개`);
    return { status: 'complete', checkedText, errorCount, errors };
  }

  async function captureReviewResult() {
    if (!reviewContext?.submitted || reviewCaptureRunning || reviewCaptureDone) return;
    reviewCaptureRunning = true;
    try {
      const job = await getReviewJob();
      if (!pendingReviewResult) {
        const deadline = Date.now() + READY_TIMEOUT_MS;
        while (Date.now() < deadline) {
          pendingReviewResult = extractNaraResult(document.querySelector('main') || document, job.translation);
          if (pendingReviewResult) break;
          await new Promise(resolve => setTimeout(resolve, 300));
        }
        if (!pendingReviewResult) throw new Error('결과 화면이 준비되지 않았습니다.');
      }
      await saveBrowserReviewResult(reviewContext.id, pendingReviewResult);
      reviewCaptureDone = true;
      showSpellerStatus(`세그먼트 ${job.segmentNumber} 결과 저장 완료 · ${pendingReviewResult.errorCount ? '지적 ' + pendingReviewResult.errorCount + '개' : '지적 없음'}`);
    } catch (error) {
      await recordReviewFailure('collection_failed', error.message);
      showSpellerStatus(`결과 수집 실패: ${error.message}`, true, captureReviewResult, '결과 저장 다시 시도');
    } finally { reviewCaptureRunning = false; }
  }
  function startReviewWatcher() {
    if (!reviewContext) return;
    let attempted = false;
    const timer = setInterval(() => {
      if (!attempted && reviewContext.submitted && location.pathname.startsWith('/results')) {
        attempted = true; clearInterval(timer); captureReviewResult();
      }
    }, 300);
    // Bound the observer lifetime if the site never leaves the input screen.
    setTimeout(() => clearInterval(timer), 2 * 60 * 1000);
  }
  initReviewContext();
  startReviewWatcher();
  if (!isAutoMode() || !location.pathname.startsWith('/speller')) return;

  logLoaded(LOG_PREFIX, SCRIPT_VERSION, '자동 모드 감지됨');
  runAutoSpeller();
  })();
})();
