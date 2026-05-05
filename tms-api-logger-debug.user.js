// ==UserScript==
// @name         TMS API Logger (Debug)
// @namespace    https://github.com/huymorady/TMS_Script
// @version      1.0.0
// @description  TMS API 호출 로그 수집용 디버그 스크립트
// @match        https://tms.skyunion.net/*
// @updateURL    https://raw.githubusercontent.com/huymorady/TMS_Script/main/tms-api-logger-debug.user.js
// @downloadURL  https://raw.githubusercontent.com/huymorady/TMS_Script/main/tms-api-logger-debug.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==
(function() {
  'use strict';
  const SCRIPT_VERSION = '1.0.0';
  const LOG_PREFIX = '[TMS-LOG]';
  const LOG_KEY = '__tms_api_log__';
  const MAX_LOGS = 200;
  const MAX_TEXT_LOG_LENGTH = 500;
  const MAX_WS_LOG_LENGTH = 1000;

  function getUrlString(url) {
    if (typeof url === 'string') return url;
    if (url && typeof url.url === 'string') return url.url;
    return String(url || '');
  }

  function isApiUrl(url) {
    return getUrlString(url).includes('/api/');
  }

  function parseMaybeJson(value, maxLength = MAX_TEXT_LOG_LENGTH) {
    if (!value) return null;
    const text = typeof value === 'string' ? value : String(value);
    try {
      return JSON.parse(text);
    } catch {
      return text.slice(0, maxLength);
    }
  }

  function loadLogs() {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveLogs(logs) {
    localStorage.setItem(LOG_KEY, JSON.stringify(logs.slice(-MAX_LOGS)));
  }

  function addLog(entry) {
    const logs = loadLogs();
    logs.push({ t: new Date().toISOString(), ...entry });
    saveLogs(logs);
    console.log(`%c${LOG_PREFIX} ${entry.kind}`, 'color:#4a9', entry);
  }

  function exposeLogHelpers() {
    window.tmsLogs = {
      version: SCRIPT_VERSION,
      all: () => loadLogs(),
      clear: () => {
        localStorage.removeItem(LOG_KEY);
        console.log(`${LOG_PREFIX} Cleared`);
      },
      last: (n = 10) => loadLogs().slice(-n),
      find: (keyword = '') => {
        const needle = String(keyword).toLowerCase();
        return loadLogs().filter((log) => JSON.stringify(log).toLowerCase().includes(needle));
      },
      dump: () => {
        const logs = loadLogs();
        console.log(JSON.stringify(logs, null, 2));
        return logs;
      },
    };
  }
  function installFetchLogger() {
    if (typeof window.fetch !== 'function') return;

    const nativeFetch = window.fetch;
    window.fetch = async function(...args) {
      const [url, opts = {}] = args;
      const urlStr = getUrlString(url);
      const isApi = isApiUrl(urlStr);

      if (isApi) {
        addLog({
          kind: 'FETCH-REQ',
          method: opts.method || 'GET',
          url: urlStr,
          body: parseMaybeJson(opts.body),
        });
      }

      const res = await nativeFetch.apply(this, args);

      if (isApi && res && typeof res.clone === 'function') {
        res.clone().text().then((text) => {
          addLog({
            kind: 'FETCH-RES',
            url: urlStr,
            status: res.status,
            body: parseMaybeJson(text),
          });
        }).catch(() => {});
      }

      return res;
    };
  }
  function installXhrLogger() {
    if (typeof window.XMLHttpRequest !== 'function') return;

    const NativeXMLHttpRequest = window.XMLHttpRequest;

    function LoggedXMLHttpRequest() {
      const xhr = new NativeXMLHttpRequest();
      const nativeOpen = xhr.open;
      const nativeSend = xhr.send;

      xhr.open = function(method, url, ...rest) {
        this._tmsLoggerMethod = method;
        this._tmsLoggerUrl = getUrlString(url);
        return nativeOpen.call(this, method, url, ...rest);
      };

      xhr.send = function(body) {
        const url = this._tmsLoggerUrl || '';
        if (isApiUrl(url)) {
          addLog({
            kind: 'XHR-REQ',
            method: this._tmsLoggerMethod,
            url,
            body: parseMaybeJson(body),
          });
          this.addEventListener('load', () => {
            addLog({
              kind: 'XHR-RES',
              url,
              status: this.status,
              body: parseMaybeJson(this.responseText),
            });
          });
        }
        return nativeSend.call(this, body);
      };

      return xhr;
    }

    LoggedXMLHttpRequest.prototype = NativeXMLHttpRequest.prototype;
    for (const key of ['UNSENT', 'OPENED', 'HEADERS_RECEIVED', 'LOADING', 'DONE']) {
      LoggedXMLHttpRequest[key] = NativeXMLHttpRequest[key];
    }
    window.XMLHttpRequest = LoggedXMLHttpRequest;
  }
  function installWebSocketLogger() {
    if (typeof window.WebSocket !== 'function') return;

    const NativeWebSocket = window.WebSocket;

    function LoggedWebSocket(url, protocols) {
      const urlStr = getUrlString(url);
      addLog({ kind: 'WS-OPEN', url: urlStr });

      const ws = protocols !== undefined
        ? new NativeWebSocket(url, protocols)
        : new NativeWebSocket(url);
      const nativeSend = ws.send;

      ws.send = function(data) {
        addLog({
          kind: 'WS-SEND',
          url: urlStr,
          data: String(data).slice(0, MAX_WS_LOG_LENGTH),
        });
        return nativeSend.call(this, data);
      };

      ws.addEventListener('message', (event) => {
        addLog({
          kind: 'WS-RECV',
          url: urlStr,
          data: String(event.data).slice(0, MAX_WS_LOG_LENGTH),
        });
      });

      return ws;
    }

    LoggedWebSocket.prototype = NativeWebSocket.prototype;
    for (const key of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) {
      LoggedWebSocket[key] = NativeWebSocket[key];
    }
    window.WebSocket = LoggedWebSocket;
  }
  exposeLogHelpers();
  installFetchLogger();
  installXhrLogger();
  installWebSocketLogger();

  console.log(
    `%c${LOG_PREFIX} Logger armed v${SCRIPT_VERSION}. Use window.tmsLogs.last() / .find("keyword") / .dump() / .clear()`,
    'background:#4a9;color:#fff;padding:2px 6px',
  );
})();
