  // ═══════════════════════════════════════
  //  QA 탭
  // ═══════════════════════════════════════

  function makeQaIssue(seg, type, detail, extra = {}) {
    return { ...seg, type, detail, ...extra };
  }

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function countMatches(text, token) {
    return (text.match(new RegExp(escapeRegExp(token), 'g')) || []).length;
  }

  function buildFrequencyMap(values) {
    const freq = {};
    for (const value of values) freq[value] = (freq[value] || 0) + 1;
    return freq;
  }

  function runQAChecks() {
    const issues = [];
    for (const seg of getSegmentPairs()) {
      issues.push(...collectRegexQaIssuesForSegment(seg));
    }
    return issues;
  }

  function collectRegexQaIssuesForSegment(seg) {
    const required = checkRequiredTranslation(seg);
    if (required.skipRest) return required.issues;
    return [
      ...required.issues,
      ...checkWhitespaceIssues(seg),
      ...checkNumberMismatch(seg),
      ...checkPairMismatches(seg, BRACKET_PAIRS, QA_LABELS.BRACKET_MISMATCH),
      ...checkPairMismatches(seg, QUOTE_PAIRS, QA_LABELS.QUOTE_MISMATCH, { skipSame: true }),
      ...checkTagMismatches(seg),
      ...checkNewlineMismatch(seg),
      ...checkPeriodMismatch(seg),
      ...checkRepeatCharacters(seg),
      ...checkPlaceholderSpacing(seg),
    ];
  }

  function checkRequiredTranslation(seg) {
    const src = seg.sourceText;
    const tgt = seg.targetText;
    if (src && !tgt.trim()) {
      return {
        skipRest: true,
        issues: [makeQaIssue(seg, QA_LABELS.UNTRANSLATED, '번역문이 비어있습니다.')],
      };
    }
    if (!tgt.trim()) return { skipRest: true, issues: [] };
    const issues = src === tgt
      ? [makeQaIssue(seg, QA_LABELS.IDENTICAL, '원문과 번역문이 동일합니다.')]
      : [];
    return { skipRest: false, issues };
  }

  function checkWhitespaceIssues(seg) {
    const tgt = seg.targetText;
    const issues = [];
    if (tgt !== tgt.trimStart()) {
      const spaceLen = tgt.length - tgt.trimStart().length;
      issues.push(makeQaIssue(seg, QA_LABELS.LEADING_SPACE, '번역문 앞에 불필요한 공백이 있습니다.', {
        selectStart: 0,
        selectEnd: spaceLen,
      }));
    }
    if (tgt !== tgt.trimEnd()) {
      const trimmed = tgt.trimEnd();
      issues.push(makeQaIssue(seg, QA_LABELS.TRAILING_SPACE, '번역문 뒤에 불필요한 공백이 있습니다.', {
        selectStart: trimmed.length,
        selectEnd: tgt.length,
      }));
    }
    const consMatch = /[^\S\n]{2,}/.exec(tgt);
    if (consMatch) {
      issues.push(makeQaIssue(seg, QA_LABELS.CONSECUTIVE_SPACE, '연속 공백이 포함되어 있습니다.', {
        selectStart: consMatch.index,
        selectEnd: consMatch.index + consMatch[0].length,
      }));
    }
    return issues;
  }

  function checkNumberMismatch(seg) {
    const srcFreq = buildFrequencyMap(extractNumbers(seg.sourceText));
    const tgtFreq = buildFrequencyMap(extractNumbers(seg.targetText));
    const diffs = [];
    for (const key of new Set([...Object.keys(srcFreq), ...Object.keys(tgtFreq)])) {
      const sCount = srcFreq[key] || 0;
      const tCount = tgtFreq[key] || 0;
      if (sCount === tCount) continue;
      if (tCount === 0) diffs.push(`"${key}" 누락`);
      else if (sCount === 0) diffs.push(`"${key}" 추가됨`);
      else diffs.push(`"${key}" 원문${sCount}개→번역문${tCount}개`);
    }
    return diffs.length > 0
      ? [makeQaIssue(seg, QA_LABELS.NUMBER_MISMATCH, diffs.join(', '))]
      : [];
  }

  function checkPairMismatches(seg, pairs, type, options = {}) {
    const issues = [];
    for (const [open, close] of pairs) {
      if (options.skipSame && open === close) continue;
      const openCount = countMatches(seg.targetText, open);
      const closeCount = countMatches(seg.targetText, close);
      if (openCount !== closeCount) {
        issues.push(makeQaIssue(
          seg,
          type,
          `${open}${close} 짝 불일치: ${open}=${openCount}개, ${close}=${closeCount}개`,
        ));
      }
    }
    return issues;
  }

  function checkTagMismatches(seg) {
    const srcTags = extractTags(seg.sourceText);
    const tgtTags = extractTags(seg.targetText);
    const srcTagsSorted = [...srcTags].sort();
    const tgtTagsSorted = [...tgtTags].sort();
    const issues = [];

    if (srcTagsSorted.join(',') !== tgtTagsSorted.join(',')) {
      const missingTags = [...srcTagsSorted];
      const extraTags = [...tgtTagsSorted];
      for (const tag of srcTagsSorted) {
        const idx = extraTags.indexOf(tag);
        if (idx >= 0) {
          extraTags.splice(idx, 1);
          missingTags.splice(missingTags.indexOf(tag), 1);
        }
      }
      let detail = '';
      if (missingTags.length) detail += `누락: ${missingTags.join(', ')}`;
      if (extraTags.length) detail += `${detail ? ' / ' : ''}추가: ${extraTags.join(', ')}`;
      issues.push(makeQaIssue(seg, QA_LABELS.TAG_MISMATCH, detail || '태그 개수가 다릅니다.'));
    }

    if (srcTagsSorted.join(',') === tgtTagsSorted.join(',') && srcTags.join(',') !== tgtTags.join(',')) {
      issues.push(makeQaIssue(seg, QA_LABELS.TAG_ORDER, `원문: ${srcTags.join(' ')} → 번역문: ${tgtTags.join(' ')}`));
    }
    return issues;
  }

  function checkNewlineMismatch(seg) {
    const srcNewlines = countNewlines(seg.sourceText);
    const tgtNewlines = countNewlines(seg.targetText);
    return srcNewlines !== tgtNewlines
      ? [makeQaIssue(seg, QA_LABELS.NEWLINE_MISMATCH, `원문: ${srcNewlines}개 → 번역문: ${tgtNewlines}개`)]
      : [];
  }

  function checkPeriodMismatch(seg) {
    const srcEndsWithPeriod = /[。.]\s*$/.test(seg.sourceText);
    const tgtEndsWithPeriod = /[。.]\s*$/.test(seg.targetText);
    if (srcEndsWithPeriod === tgtEndsWithPeriod) return [];
    const detail = srcEndsWithPeriod
      ? '원문은 마침표로 끝나지만 번역문은 아닙니다.'
      : '번역문만 마침표로 끝납니다.';
    return [makeQaIssue(seg, QA_LABELS.PERIOD_MISMATCH, detail)];
  }

  function checkRepeatCharacters(seg) {
    const issues = [];
    const repeatRegex = /([가-힣]{1,4})\1/g;
    let repMatch;
    while ((repMatch = repeatRegex.exec(seg.targetText)) !== null) {
      issues.push(makeQaIssue(seg, QA_LABELS.REPEAT_CHAR, `"${repMatch[1]}" 반복 → "${repMatch[0]}"`, {
        selectStart: repMatch.index,
        selectEnd: repMatch.index + repMatch[0].length,
      }));
    }
    return issues;
  }

  function checkPlaceholderSpacing(seg) {
    const issues = [];
    const placeholderPattern = /\{[^}]+\}|%[sd]|%\d+\$[sd]/g;
    let phMatch;
    while ((phMatch = placeholderPattern.exec(seg.sourceText)) !== null) {
      const ph = phMatch[0];
      const phIdx = seg.targetText.indexOf(ph);
      if (phIdx < 0) continue;

      const srcBefore = phMatch.index > 0 ? seg.sourceText[phMatch.index - 1] === ' ' : false;
      const srcAfter = phMatch.index + ph.length < seg.sourceText.length
        ? seg.sourceText[phMatch.index + ph.length] === ' '
        : false;
      const tgtBefore = phIdx > 0 ? seg.targetText[phIdx - 1] === ' ' : false;
      const tgtAfter = phIdx + ph.length < seg.targetText.length ? seg.targetText[phIdx + ph.length] === ' ' : false;

      const diffs = [];
      if (srcBefore !== tgtBefore) diffs.push(`앞 공백 ${srcBefore ? '있음→없음' : '없음→있음'}`);
      if (srcAfter !== tgtAfter) diffs.push(`뒤 공백 ${srcAfter ? '있음→없음' : '없음→있음'}`);
      if (diffs.length > 0) {
        issues.push(makeQaIssue(seg, QA_LABELS.PLACEHOLDER_SPACE, `${ph}: ${diffs.join(', ')}`, {
          selectStart: phIdx,
          selectEnd: phIdx + ph.length,
        }));
      }
    }
    return issues;
  }

  // AI 검수 상태 (메모리 보관)
  const aiQAState = {
    issues: [],          // [{ segNum, originEl, textarea, source:'ai', type, original, suggestion, reason }]
    inProgress: false,
    backupForRestore: null,  // 복원 실패 시 보관용
  };

  function mergeQaIssues(regexIssues, aiIssues) {
    const allIssues = [
      ...regexIssues.map(issue => ({ ...issue, source: 'regex' })),
      ...aiIssues.map(issue => ({ ...issue, source: 'ai' })),
    ];
    allIssues.sort((x, y) => {
      if (x.segNum !== y.segNum) return x.segNum - y.segNum;
      if (x.source === y.source) return 0;
      return x.source === 'regex' ? -1 : 1;
    });
    return allIssues;
  }

  function formatQaIssueDetail(issue) {
    if (issue.source !== 'ai') return issue.detail;
    return issue.reason
      ? `${issue.original} → ${issue.suggestion} (${issue.reason})`
      : `${issue.original} → ${issue.suggestion}`;
  }

  function renderQaIssuesTable(allIssues) {
    let html = '<table class="tms-ui-table"><tr><th>#</th><th>유형</th><th>상세</th></tr>';
    for (let i = 0; i < allIssues.length; i++) {
      const issue = allIssues[i];
      const rowCls = issue.source === 'ai' ? 'cat-tb-issue-row ai-issue' : 'cat-tb-issue-row';
      const typeCls = issue.source === 'ai' ? 'cat-tb-ai-type' : 'cat-tb-warn';
      html += `<tr class="${rowCls}" data-qa-idx="${i}">`;
      html += `<td class="cat-tb-seg-num">${issue.segNum}</td>`;
      html += `<td class="${typeCls}">${escapeHtml(issue.type)}</td>`;
      html += `<td>${escapeHtml(formatQaIssueDetail(issue))}</td>`;
      html += `</tr>`;
    }
    html += '</table>';
    return html;
  }

  function handleQaIssueClick(row, issue) {
    if (issue.source === 'ai') {
      navigateToSegment(issue.originEl, issue.textarea);
      if (issue.suggestion) {
        copyTextToClipboard(issue.suggestion).then(() => {
          document.getElementById('cat-tb-status').textContent =
            `✅ "${issue.suggestion}" 클립보드에 복사됨 → Ctrl+V로 붙여넣기`;
          if (window.catToast) window.catToast(`📋 "${issue.suggestion}" 복사됨`);
        });
      }
    } else {
      navigateToSegment(issue.originEl, issue.textarea, issue.selectStart, issue.selectEnd);
    }
    row.classList.add('cat-tb-copied-flash');
    setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
  }

  function wireQaIssueRows(contentEl, allIssues) {
    contentEl.querySelectorAll('.cat-tb-issue-row').forEach(row => {
      row.addEventListener('click', () => {
        const issue = allIssues[parseInt(row.dataset.qaIdx, 10)];
        handleQaIssueClick(row, issue);
      });
    });
  }

  function displayQA() {
    const regexIssues = runQAChecks();
    const aiIssues = aiQAState.issues;
    const allIssues = mergeQaIssues(regexIssues, aiIssues);
    const contentEl = document.getElementById('cat-tb-qa-results');
    document.getElementById('cat-tb-qa-count').textContent = allIssues.length;

    if (allIssues.length === 0) {
      contentEl.innerHTML = '<div class="cat-tb-all-good">✅ QA 체크 완료: 문제가 발견되지 않았습니다!</div>';
      console.log(`${LOG_PREFIX} QA 체크 완료: 문제 없음`);
      return;
    }

    contentEl.innerHTML = renderQaIssuesTable(allIssues);
    wireQaIssueRows(contentEl, allIssues);
    console.log(`${LOG_PREFIX} QA 체크: 정규식 ${regexIssues.length}건 + AI ${aiIssues.length}건 = 총 ${allIssues.length}건`);
    if (window.catToast) window.catToast(`⚠ QA: ${allIssues.length}건 발견`);
  }
