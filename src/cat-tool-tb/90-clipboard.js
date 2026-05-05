  // ═══════════════════════════════════════
  //  클립보드 복사
  // ═══════════════════════════════════════

  function copyToClipboard() {
    const activeTab = document.querySelector('.cat-tb-tab.active')?.dataset.tab;
    if (activeTab === 'validate') copyValidation();
    else if (activeTab === 'qa') copyQA();
    else copyList();
  }

  function copyList() {
    const terms = extractTbTerms();
    const entries = Object.entries(terms);
    if (entries.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 TB 용어가 없습니다.';
      return;
    }
    entries.sort((a, b) => a[0].localeCompare(b[0], 'zh'));
    let text = '원문\tTB 번역어\n';
    for (const [src, tgt] of entries) text += `${src}\t${tgt}\n`;
    copyTextToClipboard(text).then(() => {
      document.getElementById('cat-tb-status').textContent =
        `✅ ${entries.length}건 클립보드에 복사되었습니다. (탭 구분 형식)`;
    });
  }

  function copyValidation() {
    const rows = document.querySelectorAll('#cat-tb-tab-validate .cat-tb-issue-row');
    if (rows.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 검수 결과가 없습니다.';
      return;
    }
    let text = '세그먼트\t원문 용어\tTB 번역어\t상태\n';
    rows.forEach(row => {
      const cells = row.querySelectorAll('td');
      text += `${cells[0].textContent}\t${cells[1].textContent}\t${cells[2].textContent}\t${cells[3].textContent}\n`;
    });
    copyTextToClipboard(text).then(() => {
      document.getElementById('cat-tb-status').textContent =
        `✅ ${rows.length}건 검수 결과가 클립보드에 복사되었습니다.`;
    });
  }

  function copyQA() {
    const rows = document.querySelectorAll('#cat-tb-qa-results .cat-tb-issue-row');
    if (rows.length === 0) {
      document.getElementById('cat-tb-status').textContent = '⚠ 복사할 QA 결과가 없습니다.';
      return;
    }
    let text = '세그먼트\t유형\t상세\n';
    rows.forEach(row => {
      const cells = row.querySelectorAll('td');
      text += `${cells[0].textContent}\t${cells[1].textContent}\t${cells[2].textContent}\n`;
    });
    copyTextToClipboard(text).then(() => {
      document.getElementById('cat-tb-status').textContent =
        `✅ ${rows.length}건 QA 결과가 클립보드에 복사되었습니다.`;
    });
  }
