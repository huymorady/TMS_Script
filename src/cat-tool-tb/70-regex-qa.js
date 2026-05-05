  // ═══════════════════════════════════════
  //  QA 탭
  // ═══════════════════════════════════════

  function runQAChecks() {
    const pairs = getSegmentPairs();
    const issues = [];

    for (const seg of pairs) {
      const src = seg.sourceText;
      const tgt = seg.targetText;

      // 1. 미번역 (원문이 있는데 번역문이 비어있음)
      if (src && !tgt.trim()) {
        issues.push({ ...seg, type: QA_LABELS.UNTRANSLATED, detail: '번역문이 비어있습니다.' });
        continue; // 미번역이면 나머지 체크 의미 없음
      }

      if (!tgt.trim()) continue; // 원문도 번역문도 비어있으면 건너뛰기

      // 2. 원문과 번역문 동일
      if (src === tgt) {
        issues.push({ ...seg, type: QA_LABELS.IDENTICAL, detail: '원문과 번역문이 동일합니다.' });
      }

      // 3. 앞 공백
      if (tgt !== tgt.trimStart()) {
        const spaceLen = tgt.length - tgt.trimStart().length;
        issues.push({ ...seg, type: QA_LABELS.LEADING_SPACE, detail: '번역문 앞에 불필요한 공백이 있습니다.', selectStart: 0, selectEnd: spaceLen });
      }

      // 4. 뒤 공백
      if (tgt !== tgt.trimEnd()) {
        const trimmed = tgt.trimEnd();
        issues.push({ ...seg, type: QA_LABELS.TRAILING_SPACE, detail: '번역문 뒤에 불필요한 공백이 있습니다.', selectStart: trimmed.length, selectEnd: tgt.length });
      }

      // 5. 연속 공백 (줄바꿈 제외한 공백이 2개 이상)
      const consMatch = /[^\S\n]{2,}/.exec(tgt);
      if (consMatch) {
        issues.push({ ...seg, type: QA_LABELS.CONSECUTIVE_SPACE, detail: '연속 공백이 포함되어 있습니다.', selectStart: consMatch.index, selectEnd: consMatch.index + consMatch[0].length });
      }

      // 6. 숫자 불일치 (태그 내부 숫자 제외, 빈도 기반 비교)
      const srcNums = extractNumbers(src);
      const tgtNums = extractNumbers(tgt);

      // 빈도 맵 생성
      const srcFreq = {};
      const tgtFreq = {};
      for (const n of srcNums) srcFreq[n] = (srcFreq[n] || 0) + 1;
      for (const n of tgtNums) tgtFreq[n] = (tgtFreq[n] || 0) + 1;

      const allKeys = new Set([...Object.keys(srcFreq), ...Object.keys(tgtFreq)]);
      const diffs = [];
      for (const key of allKeys) {
        const sCount = srcFreq[key] || 0;
        const tCount = tgtFreq[key] || 0;
        if (sCount !== tCount) {
          if (tCount === 0) diffs.push(`"${key}" 누락`);
          else if (sCount === 0) diffs.push(`"${key}" 추가됨`);
          else diffs.push(`"${key}" 원문${sCount}개→번역문${tCount}개`);
        }
      }

      if (diffs.length > 0) {
        issues.push({ ...seg, type: QA_LABELS.NUMBER_MISMATCH, detail: diffs.join(', ') });
      }

      // 7. 괄호 짝 불일치
      for (const [open, close] of BRACKET_PAIRS) {
        const openCount = (tgt.match(new RegExp('\\' + open, 'g')) || []).length;
        const closeCount = (tgt.match(new RegExp('\\' + close, 'g')) || []).length;
        if (openCount !== closeCount) {
          issues.push({
            ...seg, type: QA_LABELS.BRACKET_MISMATCH,
            detail: `${open}${close} 짝 불일치: ${open}=${openCount}개, ${close}=${closeCount}개`,
          });
        }
      }

      // 8. 따옴표 짝 불일치
      for (const [open, close] of QUOTE_PAIRS) {
        if (open === close) continue; // 같은 문자 쌍은 건너뛰기
        const openCount = (tgt.match(new RegExp(open.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
        const closeCount = (tgt.match(new RegExp(close.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length;
        if (openCount !== closeCount) {
          issues.push({
            ...seg, type: QA_LABELS.QUOTE_MISMATCH,
            detail: `${open}${close} 짝 불일치: ${open}=${openCount}개, ${close}=${closeCount}개`,
          });
        }
      }

      // 9. 태그 개수 불일치
      const srcTags = extractTags(src);
      const tgtTags = extractTags(tgt);
      const srcTagsSorted = [...srcTags].sort();
      const tgtTagsSorted = [...tgtTags].sort();
      if (srcTagsSorted.join(',') !== tgtTagsSorted.join(',')) {
        const missingTags = [...srcTagsSorted];
        const extraTags = [...tgtTagsSorted];
        // 빈도 기반 차이 계산
        for (const t of srcTagsSorted) {
          const idx = extraTags.indexOf(t);
          if (idx >= 0) { extraTags.splice(idx, 1); missingTags.splice(missingTags.indexOf(t), 1); }
        }
        let detail = '';
        if (missingTags.length) detail += `누락: ${missingTags.join(', ')}`;
        if (extraTags.length) detail += `${detail ? ' / ' : ''}추가: ${extraTags.join(', ')}`;
        if (!detail) detail = '태그 개수가 다릅니다.';
        issues.push({ ...seg, type: QA_LABELS.TAG_MISMATCH, detail });
      }

      // 10. 태그 순서 불일치 (개수는 같지만 순서가 다른 경우)
      if (srcTagsSorted.join(',') === tgtTagsSorted.join(',') && srcTags.join(',') !== tgtTags.join(',')) {
        issues.push({
          ...seg, type: QA_LABELS.TAG_ORDER,
          detail: `원문: ${srcTags.join(' ')} → 번역문: ${tgtTags.join(' ')}`,
        });
      }

      // 11. 줄바꿈 개수 불일치
      const srcNewlines = countNewlines(src);
      const tgtNewlines = countNewlines(tgt);
      if (srcNewlines !== tgtNewlines) {
        issues.push({
          ...seg, type: QA_LABELS.NEWLINE_MISMATCH,
          detail: `원문: ${srcNewlines}개 → 번역문: ${tgtNewlines}개`,
        });
      }

      // 12. 문장 끝 마침표 불일치
      const srcEndsWithPeriod = /[。.]\s*$/.test(src);
      const tgtEndsWithPeriod = /[。.]\s*$/.test(tgt);
      if (srcEndsWithPeriod !== tgtEndsWithPeriod) {
        issues.push({
          ...seg, type: QA_LABELS.PERIOD_MISMATCH,
          detail: srcEndsWithPeriod ? '원문은 마침표로 끝나지만 번역문은 아닙니다.' : '번역문만 마침표로 끝납니다.',
        });
      }

      // 13. 반복 문자 (한글 1글자 이상 반복)
      const repeatRegex = /([가-힣]{1,4})\1/g;
      let repMatch;
      while ((repMatch = repeatRegex.exec(tgt)) !== null) {
        issues.push({
          ...seg, type: QA_LABELS.REPEAT_CHAR,
          detail: `"${repMatch[1]}" 반복 → "${repMatch[0]}"`,
          selectStart: repMatch.index,
          selectEnd: repMatch.index + repMatch[0].length,
        });
      }

      // 14. 플레이스홀더 앞뒤 공백 불일치
      const placeholderPattern = /\{[^}]+\}|%[sd]|%\d+\$[sd]/g;
      let phMatch;
      while ((phMatch = placeholderPattern.exec(src)) !== null) {
        const ph = phMatch[0];
        const phIdx = tgt.indexOf(ph);
        if (phIdx < 0) continue; // 태그 누락은 별도 체크

        // 원문에서 플레이스홀더 앞뒤 공백 확인
        const srcBefore = phMatch.index > 0 ? src[phMatch.index - 1] === ' ' : false;
        const srcAfter = phMatch.index + ph.length < src.length ? src[phMatch.index + ph.length] === ' ' : false;

        // 번역문에서 플레이스홀더 앞뒤 공백 확인
        const tgtBefore = phIdx > 0 ? tgt[phIdx - 1] === ' ' : false;
        const tgtAfter = phIdx + ph.length < tgt.length ? tgt[phIdx + ph.length] === ' ' : false;

        const diffs = [];
        if (srcBefore !== tgtBefore) diffs.push(`앞 공백 ${srcBefore ? '있음→없음' : '없음→있음'}`);
        if (srcAfter !== tgtAfter) diffs.push(`뒤 공백 ${srcAfter ? '있음→없음' : '없음→있음'}`);

        if (diffs.length > 0) {
          issues.push({
            ...seg, type: QA_LABELS.PLACEHOLDER_SPACE,
            detail: `${ph}: ${diffs.join(', ')}`,
            selectStart: phIdx,
            selectEnd: phIdx + ph.length,
          });
        }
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

  function displayQA() {
    const regexIssues = runQAChecks();
    const aiIssues = aiQAState.issues;
    const total = regexIssues.length + aiIssues.length;

    document.getElementById('cat-tb-qa-count').textContent = total;
    const contentEl = document.getElementById('cat-tb-qa-results');

    if (total === 0) {
      contentEl.innerHTML = '<div class="cat-tb-all-good">✅ QA 체크 완료: 문제가 발견되지 않았습니다!</div>';
      console.log(`${LOG_PREFIX} QA 체크 완료: 문제 없음`);
      return;
    }

    // 정규식 + AI 병합 (segNum 오름차순, 동일 segNum 내 정규식 우선)
    const allIssues = [];
    for (const r of regexIssues) {
      allIssues.push({ ...r, source: 'regex' });
    }
    for (const a of aiIssues) {
      allIssues.push({ ...a, source: 'ai' });
    }
    allIssues.sort((x, y) => {
      if (x.segNum !== y.segNum) return x.segNum - y.segNum;
      if (x.source === y.source) return 0;
      return x.source === 'regex' ? -1 : 1;
    });

    let html = '<table><tr><th>#</th><th>유형</th><th>상세</th></tr>';
    for (let i = 0; i < allIssues.length; i++) {
      const issue = allIssues[i];
      const rowCls = issue.source === 'ai' ? 'cat-tb-issue-row ai-issue' : 'cat-tb-issue-row';
      const typeCls = issue.source === 'ai' ? 'cat-tb-ai-type' : 'cat-tb-warn';

      let detail;
      if (issue.source === 'ai') {
        detail = issue.reason
          ? `${issue.original} → ${issue.suggestion} (${issue.reason})`
          : `${issue.original} → ${issue.suggestion}`;
      } else {
        detail = issue.detail;
      }

      html += `<tr class="${rowCls}" data-qa-idx="${i}">`;
      html += `<td class="cat-tb-seg-num">${issue.segNum}</td>`;
      html += `<td class="${typeCls}">${escapeHtml(issue.type)}</td>`;
      html += `<td>${escapeHtml(detail)}</td>`;
      html += `</tr>`;
    }
    html += '</table>';
    contentEl.innerHTML = html;

    // 클릭 이벤트
    contentEl.querySelectorAll('.cat-tb-issue-row').forEach(row => {
      row.addEventListener('click', () => {
        const issue = allIssues[parseInt(row.dataset.qaIdx)];
        if (issue.source === 'ai') {
          // AI 항목: 세그먼트로 이동 + 제안 텍스트 클립보드 복사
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
      });
    });

    console.log(`${LOG_PREFIX} QA 체크: 정규식 ${regexIssues.length}건 + AI ${aiIssues.length}건 = 총 ${total}건`);
    if (window.catToast && total > 0) window.catToast(`⚠ QA: ${total}건 발견`);
  }
