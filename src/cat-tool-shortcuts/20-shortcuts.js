  // ═══════════════════════════════════════
  //  1단계: 키 이벤트 리스너 (document-start)
  // ═══════════════════════════════════════

  document.addEventListener('keydown', handleCtrlEnterSaveShortcut, true);
  document.addEventListener('keydown', handleAltShortcut, true);

  function handleCtrlEnterSaveShortcut(event) {
    if (!event.ctrlKey || event.key !== 'Enter' || imeFixInProgress) return;

    const active = document.activeElement;
    if (!active || active.tagName !== 'TEXTAREA') return;

    consumeShortcut(event);

    active.blur();
    active.focus();

    const original = active.value;
    const cleaned = original.replace(/ +$/gm, '');
    if (original !== cleaned) {
      setTextareaValue(active, cleaned);
      console.log(`${LOG_PREFIX} 줄 끝 공백 제거 완료`);
    }

    console.log(`${LOG_PREFIX} IME 조합 확정 후 저장 실행`);
    showToast('💾 저장 중...');

    imeFixInProgress = true;
    setTimeout(() => {
      active.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', code: 'Enter', ctrlKey: true, bubbles: true, cancelable: true,
      }));
      imeFixInProgress = false;
    }, 50);
  }

  function handleAltShortcut(event) {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;

    const active = document.activeElement;
    const hasSelection = hasTextSelection();

    // Alt+Shift+W는 번역 조회 스크립트가 처리한다.
    if (isAltShiftKey(event, 's')) {
      consumeShortcut(event);
      spellCheckAll();
      return;
    }

    if (event.shiftKey) return;

    if (isPlainAltKey(event, 'h')) {
      consumeShortcut(event);
      initHelpPanel();
      helpPanel.classList.toggle('visible');
      return;
    }

    if (isPlainAltKey(event, 's')) {
      consumeShortcut(event);
      spellCheckCurrent();
      return;
    }

    if (isPlainAltKey(event, 't')) {
      consumeShortcut(event);
      insertNextTag();
      return;
    }

    if (isPlainAltKey(event, '`') || isPlainAltKey(event, '~')) {
      if (!hasSelection) return;
      consumeShortcut(event);
      handleTbAdd();
      return;
    }

    const num = parseInt(event.key, 10);
    if (num >= 1 && num <= 6) {
      runNumberShortcut(event, num, active, hasSelection);
    }
  }

  function runNumberShortcut(event, num, active, hasSelection) {
    consumeShortcut(event);

    if (hasSelection) {
      const selectedText = getSelectedText();
      const isFromTextarea = (active && active.tagName === 'TEXTAREA');

      if (num === 1) {
        triggerGlobalSearch(selectedText, isFromTextarea);
      } else if (DICT_URLS[num]) {
        window.open(DICT_URLS[num] + encodeURIComponent(selectedText), '_blank');
        showToast(`📖 ${DICT_NAMES[num]} 사전: "${selectedText}"`);
        console.log(`${LOG_PREFIX} ${DICT_NAMES[num]} 사전 검색: "${selectedText}"`);
      }
    } else {
      clickCatCheckButton(num);
    }
  }
