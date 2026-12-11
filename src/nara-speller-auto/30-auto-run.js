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
