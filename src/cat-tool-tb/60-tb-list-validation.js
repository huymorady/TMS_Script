  // ═══════════════════════════════════════
  //  목록 탭
  // ═══════════════════════════════════════

  function extractTbTerms() {
    const spans = document.querySelectorAll(SEL.TB_SPAN);
    const terms = {};
    for (const span of spans) {
      const source = span.textContent.trim();
      const target = span.getAttribute('data-tooltip');
      if (source && target) terms[source] = target;
    }
    return terms;
  }

  function displayList() {
    const terms = extractTbTerms();
    const entries = Object.entries(terms);
    const count = entries.length;

    document.getElementById('cat-tb-count').textContent = count;
    const contentEl = document.getElementById('cat-tb-tab-list');
    const statusEl = document.getElementById('cat-tb-status');

    if (count === 0) {
      contentEl.innerHTML = '<div class="cat-tb-no-data">현재 파일에서 TB 용어를 찾을 수 없습니다.</div>';
      statusEl.textContent = '';
      return;
    }

    entries.sort((a, b) => a[0].localeCompare(b[0], 'zh'));

    let html = '<table class="tms-ui-table"><tr><th>원문</th><th>TB 번역어</th></tr>';
    for (const [src, tgt] of entries) {
      html += `<tr><td>${escapeHtml(src)}</td><td>${escapeHtml(tgt)}</td></tr>`;
    }
    html += '</table>';
    contentEl.innerHTML = html;
    statusEl.textContent = `${count}개 TB 용어 추출됨`;
  }

  // ═══════════════════════════════════════
  //  검수 탭
  // ═══════════════════════════════════════

  function collectValidationIssues() {
    const pairs = getSegmentPairs();
    const issues = [];
    for (const seg of pairs) {
      const tbSpans = seg.originEl.querySelectorAll('span.vb[data-tooltip]');
      if (tbSpans.length === 0) continue;
      for (const span of tbSpans) {
        const source = span.textContent.trim();
        const expectedTarget = span.getAttribute('data-tooltip');
        if (expectedTarget && !seg.targetText.includes(expectedTarget)) {
          issues.push({ ...seg, source, expectedTarget });
        }
      }
    }
    return issues;
  }

  function renderValidationIssues(issues) {
    if (issues.length === 0) {
      return '<div class="cat-tb-all-good">✅ 모든 TB 용어가 올바르게 반영되었습니다!</div>';
    }

    let html = '<table class="tms-ui-table"><tr><th>#</th><th>원문 용어</th><th>TB 번역어</th><th>상태</th></tr>';
    for (let i = 0; i < issues.length; i++) {
      const issue = issues[i];
      html += `<tr class="cat-tb-issue-row" data-issue-idx="${i}">`;
      html += `<td class="cat-tb-seg-num">${issue.segNum}</td>`;
      html += `<td>${escapeHtml(issue.source)}</td>`;
      html += `<td>${escapeHtml(issue.expectedTarget)}</td>`;
      html += `<td class="cat-tb-missing">미반영</td></tr>`;
    }
    html += '</table>';
    return html;
  }

  function handleValidationIssueClick(row, issue) {
    navigateToSegment(issue.originEl, issue.textarea);
    copyTextToClipboard(issue.expectedTarget).then(() => {
      document.getElementById('cat-tb-status').textContent =
        `✅ "${issue.expectedTarget}" 클립보드에 복사됨 → Ctrl+V로 붙여넣기`;
      if (window.catToast) window.catToast(`📋 "${issue.expectedTarget}" 복사됨 → Ctrl+V`);
      row.classList.add('cat-tb-copied-flash');
      setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
    });
  }

  function wireValidationIssueRows(contentEl, issues) {
    contentEl.querySelectorAll('.cat-tb-issue-row').forEach(row => {
      row.addEventListener('click', () => {
        const issue = issues[parseInt(row.dataset.issueIdx, 10)];
        handleValidationIssueClick(row, issue);
      });
    });
  }

  function displayValidation() {
    const issues = collectValidationIssues();
    const contentEl = document.getElementById('cat-tb-tab-validate');
    document.getElementById('cat-tb-issue-count').textContent = issues.length;
    contentEl.innerHTML = renderValidationIssues(issues);
    if (issues.length > 0) wireValidationIssueRows(contentEl, issues);
    console.log(`${LOG_PREFIX} TB 검수: ${issues.length}건 미반영`);
  }
