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
