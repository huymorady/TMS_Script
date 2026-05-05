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
    let html = '<table><tr><th>원문</th><th>TB 번역어</th></tr>';
    for (const [src, tgt] of entries) {
      html += `<tr><td>${escapeHtml(src)}</td><td>${escapeHtml(tgt)}</td></tr>`;
    }
    html += '</table>';

    contentEl.innerHTML = html;
    statusEl.textContent = `총 ${count}건의 TB 용어가 추출되었습니다.`;
    console.log(`${LOG_PREFIX} ${count}건 TB 용어 추출 완료`);
    if (window.catToast) window.catToast(`📖 TB 용어 ${count}건 추출`);
  }

  // ═══════════════════════════════════════
  //  TB 검수 탭
  // ═══════════════════════════════════════

  function displayValidation() {
    const pairs = getSegmentPairs();
    const issues = [];

    for (const seg of pairs) {
      if (!seg.targetText.trim()) continue;

      const tbSpans = seg.originEl.querySelectorAll('span.vb[data-tooltip]');
      if (tbSpans.length === 0) continue;

      for (const span of tbSpans) {
        const source = span.textContent.trim();
        const target = span.getAttribute('data-tooltip');

        if (source && target && !seg.targetText.includes(target)) {
          issues.push({
            segNum: seg.segNum,
            source, expectedTarget: target,
            originEl: seg.originEl, textarea: seg.textarea,
          });
        }
      }
    }

    const issueCount = issues.length;
    document.getElementById('cat-tb-issue-count').textContent = issueCount;
    const contentEl = document.getElementById('cat-tb-tab-validate');

    if (issueCount === 0) {
      contentEl.innerHTML = '<div class="cat-tb-all-good">✅ 모든 TB 용어가 올바르게 반영되었습니다!</div>';
      return;
    }

    let html = '<table><tr><th>#</th><th>원문 용어</th><th>TB 번역어</th><th>상태</th></tr>';
    for (let i = 0; i < issues.length; i++) {
      const issue = issues[i];
      html += `<tr class="cat-tb-issue-row" data-issue-idx="${i}">`;
      html += `<td class="cat-tb-seg-num">${issue.segNum}</td>`;
      html += `<td>${escapeHtml(issue.source)}</td>`;
      html += `<td>${escapeHtml(issue.expectedTarget)}</td>`;
      html += `<td class="cat-tb-missing">미반영</td></tr>`;
    }
    html += '</table>';
    contentEl.innerHTML = html;

    // 클릭 이벤트
    contentEl.querySelectorAll('.cat-tb-issue-row').forEach(row => {
      row.addEventListener('click', () => {
        const issue = issues[parseInt(row.dataset.issueIdx)];
        navigateToSegment(issue.originEl, issue.textarea);
        copyTextToClipboard(issue.expectedTarget).then(() => {
          document.getElementById('cat-tb-status').textContent =
            `✅ "${issue.expectedTarget}" 클립보드에 복사됨 → Ctrl+V로 붙여넣기`;
          if (window.catToast) window.catToast(`📋 "${issue.expectedTarget}" 복사됨 → Ctrl+V`);
          row.classList.add('cat-tb-copied-flash');
          setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
        });
      });
    });

    console.log(`${LOG_PREFIX} TB 검수: ${issueCount}건 미반영`);
  }
