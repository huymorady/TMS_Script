  // ═══════════════════════════════════════
  //  기능 함수: TB 추가
  // ═══════════════════════════════════════

  function handleTbAdd() {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();
    const originEl = selection.anchorNode.parentElement?.closest(SEL.ORIGIN)
      || selection.anchorNode.parentElement;

    let translationText = '';
    if (originEl) {
      translationText = getTranslationForOrigin(originEl);
    }

    triggerContextMenu(MENU.ADD_TB, 'TB 추가', translationText, selectedText);
  }

  function triggerContextMenu(menuText, label, autoFillTranslation, autoFillSource) {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      console.log(`${LOG_PREFIX} ${label}: 선택된 텍스트가 없습니다.`);
      return;
    }

    console.log(`${LOG_PREFIX} ${label} 실행 - 선택: "${selection.toString()}"`);

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const target = document.elementFromPoint(x, y) || selection.anchorNode.parentElement;

    target.dispatchEvent(new MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2, view: window,
    }));

    waitForElement(menuText).then((btn) => {
      if (btn) {
        btn.click();
        console.log(`${LOG_PREFIX} ${menuText} 클릭 완료`);
        if (menuText === MENU.ADD_TB) {
          fillTbPopup(autoFillTranslation, autoFillSource);
        }
      } else {
        console.log(`${LOG_PREFIX} ${menuText} 버튼을 찾지 못했습니다.`);
      }
    });
  }

  function fillTbPopup(translationText, sourceText) {
    const checkPopup = (attempts = 0) => {
      const inputs = document.querySelectorAll(SEL.MODAL_INPUT);

      if (inputs.length < 3 && attempts < 20) {
        setTimeout(() => checkPopup(attempts + 1), 100);
        return;
      }
      if (inputs.length < 3) {
        console.log(`${LOG_PREFIX} TB 팝업 입력 필드를 찾지 못했습니다.`);
        return;
      }

      setInputValue(inputs[0], TB_DEFAULT_NOTE);

      if (sourceText) {
        setInputValue(inputs[1], sourceText);
      }
      if (translationText) {
        setInputValue(inputs[2], translationText);
      }
      showToast(`✅ TB 추가: ${sourceText || '(원문)'} → ${translationText || '(번역문 없음)'}`);
      console.log(`${LOG_PREFIX} TB 팝업 자동 입력 완료`);
    };
    setTimeout(() => checkPopup(), 300);
  }
