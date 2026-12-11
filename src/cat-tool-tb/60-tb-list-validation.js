  // ═══════════════════════════════════════
  //  목록 탭
  // ═══════════════════════════════════════

  function parseTbCandidates(expectedTarget) {
    const raw = String(expectedTarget || '').trim();
    if (!raw) return [];
    const parts = raw
      .split('/')
      .map(part => part.trim())
      .filter(Boolean);
    return parts.length > 0 ? parts : [raw];
  }

  function isTbTermApplied(targetText, expectedTarget) {
    const text = String(targetText || '');
    const raw = String(expectedTarget || '').trim();
    if (!raw) return true;
    if (text.includes(raw)) return true;
    return parseTbCandidates(raw).some(candidate => text.includes(candidate));
  }

  function extractTbTerms() {
    const terms = {};
    for (const seg of getSegmentPairs()) {
      const spans = seg.originEl.querySelectorAll(SEL.TB_SPAN);
      for (const span of spans) {
        const source = (span.textContent || '').trim();
        const target = (span.getAttribute('data-tooltip') || '').trim();
        if (source && target) terms[source] = target;
      }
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
      const tbSpans = seg.originEl.querySelectorAll(SEL.TB_SPAN);
      if (tbSpans.length === 0) continue;
      const seen = new Set();
      for (const span of tbSpans) {
        const source = (span.textContent || '').trim();
        const expectedTarget = (span.getAttribute('data-tooltip') || '').trim();
        if (!expectedTarget) continue;
        const dedupKey = `${source}\u0000${expectedTarget}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        if (!isTbTermApplied(seg.targetText, expectedTarget)) {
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
      const candidates = parseTbCandidates(issue.expectedTarget);
      const copyValue = candidates[0] || issue.expectedTarget;
      const rowTitle = candidates.length > 1
        ? `클릭 시 첫 후보 "${copyValue}" 복사 (전체 후보: ${candidates.join(' / ')})`
        : `클릭 시 "${copyValue}" 복사`;
      html += `<tr class="cat-tb-issue-row" data-issue-idx="${i}" title="${escapeHtml(rowTitle)}">`;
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
    const candidates = parseTbCandidates(issue.expectedTarget);
    const copyValue = candidates[0] || issue.expectedTarget;
    return copyTextToClipboard(copyValue).then((copied) => {
      const statusEl = document.getElementById('cat-tb-status');
      if (!copied) {
        statusEl.textContent = `❌ "${copyValue}" 클립보드 복사 실패`;
        if (window.catToast) window.catToast(`❌ 복사 실패: "${copyValue}"`);
        return false;
      }
      const suffix = candidates.length > 1 ? ` (후보: ${candidates.join(' / ')})` : '';
      statusEl.textContent =
        `✅ "${copyValue}" 클립보드에 복사됨${suffix} → Ctrl+V로 붙여넣기`;
      if (window.catToast) window.catToast(`📋 "${copyValue}" 복사됨${suffix} → Ctrl+V`);
      row.classList.add('cat-tb-copied-flash');
      setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
      return true;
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
