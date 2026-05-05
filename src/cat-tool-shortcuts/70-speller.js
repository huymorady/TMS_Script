  // ═══════════════════════════════════════
  //  기능 함수: 맞춤법 검사
  // ═══════════════════════════════════════

  async function copyForSpellCheck(text, successMessage, logMessage) {
    try {
      const copied = await copyTextToClipboard(text);
      if (!copied) throw new Error('clipboard fallback failed');
      showToast(successMessage);
      console.log(logMessage);
      window.open(SPELLER_URL, '_blank');
    } catch (error) {
      showToast('⚠ 클립보드 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
      console.log(`${LOG_PREFIX} 클립보드 복사 실패`, error);
    }
  }

  function spellCheckCurrent() {
    const active = document.activeElement;
    let text = '';
    if (active && active.tagName === 'TEXTAREA') text = active.value.trim();
    else if (active && active.isContentEditable) text = active.textContent.trim();

    if (!text) {
      console.log(`${LOG_PREFIX} 현재 세그먼트에 번역문이 없습니다.`);
      return;
    }

    copyForSpellCheck(
      text,
      `📝 맞춤법 검사: ${text.length}자 복사됨`,
      `${LOG_PREFIX} 현재 세그먼트 복사 완료 (${text.length}자)`
    );
  }

  function spellCheckAll() {
    const textareas = document.querySelectorAll(SEL.TEXTAREA);
    const texts = [];
    for (const ta of textareas) {
      const val = ta.value.trim();
      if (val) texts.push(val);
    }

    if (texts.length === 0) {
      console.log(`${LOG_PREFIX} 번역문이 없습니다.`);
      return;
    }

    const combined = texts.join('\n');
    copyForSpellCheck(
      combined,
      `📝 전체 맞춤법 검사: ${texts.length}개 세그먼트 복사됨`,
      `${LOG_PREFIX} 전체 세그먼트 복사 완료 (${texts.length}개, ${combined.length}자)`
    );
  }
