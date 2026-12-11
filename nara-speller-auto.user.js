// ==UserScript==
// @name         나라 맞춤법 검사기 - 자동 붙여넣기
// @namespace    https://github.com/huymorady/TMS_Script
// @version      1.5
// @description  CAT 툴에서 열었을 때 (?auto=true) 클립보드 자동 붙여넣기 + 검사 실행
// @match        https://nara-speller.co.kr/*
// @updateURL    https://raw.githubusercontent.com/huymorady/TMS_Script/main/nara-speller-auto.user.js
// @downloadURL  https://raw.githubusercontent.com/huymorady/TMS_Script/main/nara-speller-auto.user.js
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @connect      127.0.0.1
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
  // Privileged loopback requests avoid HTTPS mixed-content and private-network fetch limits.
  function requestLocalJson(method, url, body, timeout = 3000) {
    return new Promise((resolve, reject) => {
      if (typeof GM_xmlhttpRequest !== 'function') {
        reject(new Error('Tampermonkey에서 새 스크립트 권한을 허용해 주세요.'));
        return;
      }
      GM_xmlhttpRequest({ method, url, timeout,
        headers: { 'Content-Type': 'application/json', 'X-Local-Client': 'userscript' },
        data: body === undefined ? undefined : JSON.stringify(body),
        onload(response) {
          try {
            const result = JSON.parse(response.responseText);
            if (response.status < 200 || response.status >= 300) throw new Error(result.error || `HTTP ${response.status}`);
            resolve(result);
          } catch (error) { reject(error); }
        },
        onerror: () => reject(new Error('로컬 검사 수신기에 연결할 수 없습니다. CLI serve 실행을 확인해 주세요.')),
        ontimeout: () => reject(new Error('로컬 검사 수신기 응답 시간이 초과되었습니다.')),
      });
    });
  }
  function logLoaded(logPrefix, scriptVersion, message = "") {
    const suffix = message ? ` ${message}` : "";
    console.log(`${logPrefix} v${scriptVersion} 로드 완료${suffix}`);
  }

  function logInfo(logPrefix, ...args) {
    console.log(logPrefix, ...args);
  }
  const SCRIPT_VERSION = '1.5';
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
  const REVIEW_BASE = 'http://127.0.0.1:17843/jobs/';
  const REVIEW_KEY = 'nara-segment-review-v1';
  let reviewContext = null;
  let reviewJob = null;
  let reviewCaptureRunning = false;
  let reviewCaptureDone = false;
  let pendingReviewResult = null;

  function initReviewContext() {
    const value = new URLSearchParams(location.hash.slice(1)).get('review');
    if (value && /^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(value)) {
      const [id, token] = value.split('.');
      reviewContext = { id, token, createdAt: Date.now(), submitted: false };
      sessionStorage.setItem(REVIEW_KEY, JSON.stringify(reviewContext));
      history.replaceState(null, '', location.pathname + location.search);
    } else if (isAutoMode() && location.pathname.startsWith('/speller') && new URLSearchParams(location.search).get('reviewSession') !== '1') {
      // A new unlinked auto run must not inherit a previous segment in the same tab.
      sessionStorage.removeItem(REVIEW_KEY);
    } else {
      try { reviewContext = JSON.parse(sessionStorage.getItem(REVIEW_KEY)); } catch (_) { /* invalid cache */ }
    }
    if (reviewContext && (!/^[a-f0-9-]{36}$/.test(reviewContext.id) || !/^[a-f0-9]{64}$/.test(reviewContext.token) || Date.now() - reviewContext.createdAt > 2 * 60 * 60 * 1000)) {
      reviewContext = null; sessionStorage.removeItem(REVIEW_KEY);
    }
  }
  function reviewUrl(suffix = '') {
    return REVIEW_BASE + reviewContext.id + suffix + '?token=' + reviewContext.token;
  }
  async function getReviewJob() {
    if (!reviewJob) reviewJob = await requestLocalJson('GET', reviewUrl());
    return reviewJob;
  }
  function markReviewSubmitted() {
    if (!reviewContext) return;
    reviewContext.submitted = true;
    sessionStorage.setItem(REVIEW_KEY, JSON.stringify(reviewContext));
  }
  async function recordReviewFailure(status, message) {
    if (!reviewContext) return;
    try { await requestLocalJson('POST', reviewUrl('/result'), { status, message }); }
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
      await requestLocalJson('POST', reviewUrl('/result'), pendingReviewResult);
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
