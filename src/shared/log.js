  function logLoaded(logPrefix, scriptVersion, message = "") {
    const suffix = message ? ` ${message}` : "";
    console.log(`${logPrefix} v${scriptVersion} 로드 완료${suffix}`);
  }

  function logInfo(logPrefix, ...args) {
    console.log(logPrefix, ...args);
  }
