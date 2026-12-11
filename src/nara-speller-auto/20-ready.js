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
