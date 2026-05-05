  function clickSubmitAfterDelay(button) {
    setTimeout(() => {
      button.click();
      console.log(`${LOG_PREFIX} 검사 버튼 클릭 완료`);
    }, SUBMIT_DELAY_MS);
  }

  async function runAutoSpeller() {
    const { textarea, button } = await waitForReady();
    try {
      const text = await readClipboardText();

      if (!text || !text.trim()) {
        console.log(`${LOG_PREFIX} 클립보드가 비어있습니다.`);
        return;
      }

      console.log(`${LOG_PREFIX} 클립보드 텍스트 (${text.length}자) 붙여넣기 중...`);
      textarea.focus();
      setTextareaValue(textarea, text);
      clickSubmitAfterDelay(button);
    } catch (err) {
      console.log(`${LOG_PREFIX} 클립보드 접근 실패:`, err);
      console.log(`${LOG_PREFIX} Ctrl+V로 직접 붙여넣기 해주세요.`);
    }
  }
