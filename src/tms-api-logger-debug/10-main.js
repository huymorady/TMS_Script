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
