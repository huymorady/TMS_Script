  exposeLogHelpers();
  installFetchLogger();
  installXhrLogger();
  installWebSocketLogger();

  console.log(
    `%c${LOG_PREFIX} Logger armed v${SCRIPT_VERSION}. Use window.tmsLogs.last() / .find("keyword") / .dump() / .clear()`,
    'background:#4a9;color:#fff;padding:2px 6px',
  );
