  // ═══════════════════════════════════════
  //  기능 함수: TM 검색 (全局搜索)
  // ═══════════════════════════════════════

  function triggerGlobalSearch(searchText, reverseDirection) {
    const tabs = document.querySelectorAll(SEL.TABS);
    let globalSearchTab = null;
    for (const tab of tabs) {
      if (tab.getAttribute('data-name') === MENU.GLOBAL_SEARCH || tab.textContent.trim() === MENU.GLOBAL_SEARCH_TEXT) {
        globalSearchTab = tab;
        break;
      }
    }

    if (!globalSearchTab) {
      console.log(`${LOG_PREFIX} 全局搜索 탭을 찾지 못했습니다.`);
      return;
    }

    globalSearchTab.click();
    console.log(`${LOG_PREFIX} 全局搜索 탭 클릭 완료 (방향: ${reverseDirection ? 'ko→zh' : 'zh→ko'})`);
    showToast(`🔍 TM 검색: "${searchText}" (${reverseDirection ? 'ko→zh' : 'zh→ko'})`);
    fillTmSearch(searchText, reverseDirection);
  }

  function fillTmSearch(searchText, reverseDirection) {
    const checkSearch = (attempts = 0) => {
      const searchInputs = document.querySelectorAll(SEL.SEARCH_INPUT);

      if (searchInputs.length === 0 && attempts < 20) {
        setTimeout(() => checkSearch(attempts + 1), 100);
        return;
      }
      if (searchInputs.length === 0) {
        console.log(`${LOG_PREFIX} TM 검색 입력란을 찾지 못했습니다.`);
        return;
      }

      // 검색 방향 라디오 버튼 선택
      const radios = document.querySelectorAll(SEL.RADIO_INPUT);
      const targetValue = reverseDirection ? '1' : '0';
      for (const radio of radios) {
        if (radio.value === targetValue && !radio.checked) {
          radio.closest('label').click();
          console.log(`${LOG_PREFIX} ${reverseDirection ? 'ko→zh-Hans' : 'zh-Hans→ko'} 방향 선택`);
          break;
        }
      }

      const searchInput = searchInputs[searchInputs.length - 1];
      setInputValue(searchInput, searchText);
      console.log(`${LOG_PREFIX} TM 검색어 → "${searchText}" 입력 완료`);

      // 검색 버튼 클릭
      const buttons = searchInput.closest('.n-input-group')?.querySelectorAll('button');
      if (buttons) {
        for (const btn of buttons) {
          if (btn.textContent.trim() === MENU.SEARCH_BTN) {
            btn.click();
            console.log(`${LOG_PREFIX} TM 검색 버튼 클릭 완료`);
            break;
          }
        }
      }
    };
    setTimeout(() => checkSearch(), 300);
  }
