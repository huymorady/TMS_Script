  // ═══════════════════════════════════════
  //  기능 함수: 맞춤법 검사
  // ═══════════════════════════════════════

  async function copyForSpellCheck(text, successMessage, logMessage, record = null) {
    let reservedTab = null;
    try {
      if (record) {
        reservedTab = window.open('about:blank', '_blank');
        const job = await createBrowserReview(record);
        // Stored text is authoritative; copying is best-effort and cannot block a linked check.
        copyTextToClipboard(text).catch(() => false);
        const tab = reservedTab;
        if (tab) tab.location.href = SPELLER_URL + '&reviewSession=2#review=' + job.id;
        showToast(tab ? successMessage : '⚠ 검사기 팝업이 차단되었습니다. TMS의 팝업을 허용하고 다시 시도해 주세요.');
      } else {
        const copying = copyTextToClipboard(text);
        const tab = window.open('about:blank', '_blank');
        try {
          if (!await copying) throw new Error('클립보드 복사 실패');
          if (tab) tab.location.href = SPELLER_URL;
          showToast(tab ? successMessage : '⚠ TMS의 팝업을 허용해 주세요.');
        } catch (error) { tab?.close(); throw error; }
      }
      console.log(logMessage);
    } catch (error) { reservedTab?.close(); showToast(`⚠ 검사 시작 실패: ${error.message}`); }
  }

  function captureSpellerSegment(active) {
    const row = findTmsRow(active);
    const translation = findTmsTextareaInRow(row);
    const origin = findTmsOriginInRow(row);
    const segmentId = row?.getAttribute('data-key')?.match(/stringItem(\d+)$/)?.[1];
    const segmentNumber = row?.getAttribute('id');
    if (!row || active !== translation || !origin || !segmentId || !segmentNumber) return null;
    const params = new URLSearchParams(location.hash.split('?')[1] || location.search);
    const fileId = params.get('fileId');
    if (!fileId) return null;
    return {
      projectId: params.get('projectId') || '', fileId, languageId: params.get('languageId') || '',
      segmentId, segmentNumber, displayIndex: row.querySelector('.string-index')?.textContent.trim() || '',
      source: origin.textContent, translation: translation.value,
    };
  }

  function spellCheckCurrent() {
    const active = document.activeElement;
    const record = captureSpellerSegment(active);
    let text = '';
    if (active && active.tagName === 'TEXTAREA') text = active.value.trim();
    else if (active && active.isContentEditable) text = active.textContent.trim();

    if (record) text = record.translation;
    if (!text.trim()) {
      console.log(`${LOG_PREFIX} 현재 세그먼트에 번역문이 없습니다.`);
      return;
    }

    copyForSpellCheck(
      text,
      record ? `📝 맞춤법 검사: ${text.length}자 복사됨` : '📝 일반 검사: 세그먼트 정보를 확인하지 못해 결과 연결 없이 엽니다.',
      `${LOG_PREFIX} 현재 세그먼트 복사 완료 (${text.length}자)`,
      record
    );
  }

  function spellCheckAll() {
    const rowPairs = collectTmsSegmentRows(document);
    const textareas = rowPairs.length > 0
      ? rowPairs.map(pair => pair.textarea)
      : Array.from(document.querySelectorAll(SEL.TEXTAREA)).filter(ta => !isTmsMemoTextarea(ta));
    const texts = [];
    for (const ta of textareas) {
      const val = ta.value.trim();
      if (val) texts.push(val);
    }

    if (texts.length === 0) {
      console.log(`${LOG_PREFIX} 번역문이 없습니다.`);
      return;
    }

    const combined = texts.join('\n');
    copyForSpellCheck(
      combined,
      `📝 전체 맞춤법 검사: ${texts.length}개 세그먼트 복사됨`,
      `${LOG_PREFIX} 전체 세그먼트 복사 완료 (${texts.length}개, ${combined.length}자)`
    );
  }
