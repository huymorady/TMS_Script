  // ═══════════════════════════════════════
  //  기능 함수: TB 추가
  // ═══════════════════════════════════════

  function handleTbAdd() {
    const selection = window.getSelection();
    if (!selection?.anchorNode || selection.isCollapsed) return;
    const selectedText = selection.toString().trim();
    const anchor = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement;
    const originEl = anchor?.closest(SEL.ORIGIN) || anchor;

    let translationText = '';
    if (originEl) {
      const row = originEl.closest('.string-item');
      const input = row?.querySelector('.editContainer textarea[placeholder="请输入译文"]');
      translationText = input ? input.value : getTranslationForOrigin(originEl);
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
    const anchor = selection.anchorNode.nodeType === 1 ? selection.anchorNode : selection.anchorNode.parentElement;
    const target = anchor?.closest(SEL.ORIGIN) || document.elementFromPoint(x, y) || anchor;
    if (!target) throw new Error('선택한 원문 요소를 찾지 못했습니다.');
    const pageWindow = target.ownerDocument.defaultView;

    target.dispatchEvent(new pageWindow.MouseEvent('contextmenu', {
      bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2, view: pageWindow,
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
        showToast('⚠ TB 추가 메뉴를 찾지 못했습니다. 원문을 선택했는지 확인해 주세요.');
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
        showToast('⚠ TB 입력창을 찾지 못했습니다.');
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
