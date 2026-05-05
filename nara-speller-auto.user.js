// ==UserScript==
// @name         나라 맞춤법 검사기 - 자동 붙여넣기
// @namespace    https://github.com/huymorady/TMS_Script
// @version      1.2
// @description  CAT 툴에서 열었을 때 (?auto=true) 클립보드 자동 붙여넣기 + 검사 실행
// @match        https://nara-speller.co.kr/speller/*
// @updateURL    https://raw.githubusercontent.com/huymorady/TMS_Script/main/nara-speller-auto.user.js
// @downloadURL  https://raw.githubusercontent.com/huymorady/TMS_Script/main/nara-speller-auto.user.js
// @run-at       document-idle
// @grant        none
// ==/UserScript==
(function () {
  'use strict';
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
  const SCRIPT_VERSION = '1.2';
  const LOG_PREFIX = '[맞춤법 자동검사]';
  const AUTO_MODE_PARAM = 'auto';
  const AUTO_MODE_VALUE = 'true';
  const READY_TIMEOUT_MS = 5000;
  const SUBMIT_DELAY_MS = 300;

  function isAutoMode() {
    const params = new URLSearchParams(window.location.search);
    return params.get(AUTO_MODE_PARAM) === AUTO_MODE_VALUE;
  }
  /**
   * textarea와 검사 버튼이 준비될 때까지 대기
   */
  function waitForReady(timeout = READY_TIMEOUT_MS) {
    return new Promise((resolve) => {
      const check = () => {
        const textarea = document.querySelector('textarea[name="speller-text"]');
        const button = document.querySelector('button[type="submit"]');
        if (textarea && button) {
          resolve({ textarea, button });
          return true;
        }
        return false;
      };

      if (check()) return;

      const observer = new MutationObserver(() => {
        if (check()) observer.disconnect();
      });

      observer.observe(document.body, {
        childList: true,
        subtree: true,
      });

      setTimeout(() => {
        observer.disconnect();
        check();
      }, timeout);
    });
  }
  function clickSubmitAfterDelay(button) {
    setTimeout(() => {
      button.click();
      console.log(`${LOG_PREFIX} 검사 버튼 클릭 완료`);
    }, SUBMIT_DELAY_MS);
  }

  async function runAutoSpeller() {
    const { textarea, button } = await waitForReady();
    try {
      const text = await readClipboardText();

      if (!text || !text.trim()) {
        console.log(`${LOG_PREFIX} 클립보드가 비어있습니다.`);
        return;
      }

      console.log(`${LOG_PREFIX} 클립보드 텍스트 (${text.length}자) 붙여넣기 중...`);
      textarea.focus();
      setTextareaValue(textarea, text);
      clickSubmitAfterDelay(button);
    } catch (err) {
      console.log(`${LOG_PREFIX} 클립보드 접근 실패:`, err);
      console.log(`${LOG_PREFIX} Ctrl+V로 직접 붙여넣기 해주세요.`);
    }
  }
  if (!isAutoMode()) return;

  logLoaded(LOG_PREFIX, SCRIPT_VERSION, '자동 모드 감지됨');
  runAutoSpeller();
})();
