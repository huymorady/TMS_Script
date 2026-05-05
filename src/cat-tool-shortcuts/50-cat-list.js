  // ═══════════════════════════════════════
  //  기능 함수: CAT 목록 체크
  // ═══════════════════════════════════════

  function clickCatCheckButton(n) {
    console.log(`${LOG_PREFIX} CAT 목록 ${n}번 체크 버튼 클릭 시도`);

    const container = document.getElementById('resultList');
    if (!container) {
      console.log(`${LOG_PREFIX} CAT 목록(#resultList)을 찾지 못했습니다.`);
      return;
    }

    // 각 행의 td.!px-[2px] 안에서 마지막 n-button--default-type 버튼을 수집
    // (X 버튼이 첫 번째, 체크/적용 버튼이 마지막에 위치)
    const actionCells = container.querySelectorAll('tbody td.\\!px-\\[2px\\]');
    const checkButtons = [];

    for (const td of actionCells) {
      const defaultBtns = td.querySelectorAll('button.n-button--default-type');
      if (defaultBtns.length > 0) {
        checkButtons.push(defaultBtns[defaultBtns.length - 1]); // 마지막 default-type 버튼
      }
    }

    if (checkButtons.length === 0) {
      console.log(`${LOG_PREFIX} 체크 버튼을 찾지 못했습니다.`);
      showToast('⚠ 체크 버튼을 찾지 못했습니다.');
      return;
    }
    if (n > checkButtons.length) {
      console.log(`${LOG_PREFIX} ${n}번 체크 버튼이 없습니다. (총 ${checkButtons.length}개)`);
      showToast(`⚠ ${n}번 항목이 없습니다. (총 ${checkButtons.length}개)`);
      return;
    }

    checkButtons[n - 1].click();
    showToast(`✓ CAT ${n}번 적용`);
    console.log(`${LOG_PREFIX} CAT 목록 ${n}번 체크 버튼 클릭 완료`);
  }
