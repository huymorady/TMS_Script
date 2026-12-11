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
