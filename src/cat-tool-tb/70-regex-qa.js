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
    const sameTagSet = srcTagsSorted.join('\u0000') === tgtTagsSorted.join('\u0000');

    if (!sameTagSet) {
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

    if (sameTagSet && srcTags.join('\u0000') !== tgtTags.join('\u0000')) {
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

  function endsWithSinglePeriod(text) {
    const trimmed = String(text || '').trimEnd();
    if (/(?:\.{2,}|…+)$/.test(trimmed)) return false;
    return /[。.]$/.test(trimmed);
  }

  function checkPeriodMismatch(seg) {
    const srcEndsWithPeriod = endsWithSinglePeriod(seg.sourceText);
    const tgtEndsWithPeriod = endsWithSinglePeriod(seg.targetText);
    if (srcEndsWithPeriod === tgtEndsWithPeriod) return [];
    const detail = srcEndsWithPeriod
      ? '원문은 마침표로 끝나지만 번역문은 아닙니다.'
      : '번역문만 마침표로 끝납니다.';
    return [makeQaIssue(seg, QA_LABELS.PERIOD_MISMATCH, detail)];
  }

  function checkRepeatCharacters(seg) {
    const issues = [];
    const tgt = seg.targetText;
    const tripleSyllableRegex = /([가-힣])\1{2,}/g;
    let match;
    while ((match = tripleSyllableRegex.exec(tgt)) !== null) {
      issues.push(makeQaIssue(seg, QA_LABELS.REPEAT_CHAR, `"${match[1]}" 연속 반복 → "${match[0]}"`, {
        selectStart: match.index,
        selectEnd: match.index + match[0].length,
      }));
    }

    const repeatedWordRegex = /(^|\s)([가-힣]{2,})\s+\2(?=\s|$|[.,!?])/g;
    while ((match = repeatedWordRegex.exec(tgt)) !== null) {
      const start = match.index + match[1].length;
      const phrase = match[0].slice(match[1].length);
      issues.push(makeQaIssue(seg, QA_LABELS.REPEAT_CHAR, `"${match[2]}" 단어 반복 → "${phrase}"`, {
        selectStart: start,
        selectEnd: start + phrase.length,
      }));
    }
    return issues;
  }

  function checkPlaceholderSpacing(seg) {
    const issues = [];
    const tgt = seg.targetText;
    const brokenPlaceholderRegex = /\{\s+[^{}]*\}|\{[^{}]*\s+\}|%\s+(?:\d+\$)?[@sd]|%\d+\$\s+[@sd]/g;
    let match;
    while ((match = brokenPlaceholderRegex.exec(tgt)) !== null) {
      const token = match[0];
      if (seg.sourceText.includes(token)) continue;
      issues.push(makeQaIssue(seg, QA_LABELS.PLACEHOLDER_SPACE, `플레이스홀더 내부 공백: "${token}"`, {
        selectStart: match.index,
        selectEnd: match.index + token.length,
      }));
    }

    const fullWidthAdjRegex = /\u3000(?=\{[^{}]+\}|%\d+\$[@sd]|%[@sd])|(?:\{[^{}]+\}|%\d+\$[@sd]|%[@sd])\u3000/g;
    while ((match = fullWidthAdjRegex.exec(tgt)) !== null) {
      issues.push(makeQaIssue(seg, QA_LABELS.PLACEHOLDER_SPACE, `플레이스홀더 인접 전각 공백: "${match[0]}"`, {
        selectStart: match.index,
        selectEnd: match.index + match[0].length,
      }));
    }
    return issues;
  }

  function renderQaIssuesTable(issues) {
    let html = '<table class="tms-ui-table"><tr><th>#</th><th>유형</th><th>상세</th></tr>';
    for (let i = 0; i < issues.length; i++) {
      const issue = issues[i];
      html += `<tr class="cat-tb-issue-row" data-qa-idx="${i}">`;
      html += `<td class="cat-tb-seg-num">${issue.segNum}</td>`;
      html += `<td class="cat-tb-warn">${escapeHtml(issue.type)}</td>`;
      html += `<td>${escapeHtml(issue.detail)}</td>`;
      html += `</tr>`;
    }
    html += '</table>';
    return html;
  }

  function handleQaIssueClick(row, issue) {
    navigateToSegment(issue.originEl, issue.textarea, issue.selectStart, issue.selectEnd);
    row.classList.add('cat-tb-copied-flash');
    setTimeout(() => row.classList.remove('cat-tb-copied-flash'), 600);
  }

  function wireQaIssueRows(contentEl, issues) {
    contentEl.querySelectorAll('.cat-tb-issue-row').forEach(row => {
      row.addEventListener('click', () => {
        const issue = issues[parseInt(row.dataset.qaIdx, 10)];
        handleQaIssueClick(row, issue);
      });
    });
  }

  function displayQA() {
    const issues = runQAChecks();
    const contentEl = document.getElementById('cat-tb-qa-results');
    document.getElementById('cat-tb-qa-count').textContent = issues.length;

    if (issues.length === 0) {
      contentEl.innerHTML = '<div class="cat-tb-all-good">✅ QA 체크 완료: 문제가 발견되지 않았습니다!</div>';
      console.log(`${LOG_PREFIX} QA 체크 완료: 문제 없음`);
      return;
    }

    contentEl.innerHTML = renderQaIssuesTable(issues);
    wireQaIssueRows(contentEl, issues);
    console.log(`${LOG_PREFIX} 정규식 QA 체크: ${issues.length}건 발견`);
    if (window.catToast) window.catToast(`⚠ QA: ${issues.length}건 발견`);
  }
