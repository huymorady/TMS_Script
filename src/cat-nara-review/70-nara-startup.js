  initReviewContext();
  startReviewWatcher();
  if (!isAutoMode() || !location.pathname.startsWith('/speller')) return;

  logLoaded(LOG_PREFIX, SCRIPT_VERSION, '자동 모드 감지됨');
  runAutoSpeller();
