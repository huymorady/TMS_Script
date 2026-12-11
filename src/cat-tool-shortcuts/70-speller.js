  // ═══════════════════════════════════════
  //  기능 함수: 맞춤법 검사
  // ═══════════════════════════════════════

  async function copyForSpellCheck(text, successMessage, logMessage, record = null) {
    const copyPromise = copyTextToClipboard(text);
    const tab = window.open('about:blank', '_blank');
    try {
      const copied = await copyPromise;
      if (!copied) throw new Error('clipboard fallback failed');
      showToast(successMessage);
      console.log(logMessage);
      let url = SPELLER_URL;
      if (record) {
        try {
          const job = await requestLocalJson('POST', 'http://127.0.0.1:17843/jobs', record, 1500);
          url += '&reviewSession=1#review=' + encodeURIComponent(`${job.id}.${job.token}`);
        } catch (error) {
          showToast('⚠ 결과 기록 연결 실패: 일반 맞춤법 검사로 엽니다. CLI serve를 확인해 주세요.');
          console.log(`${LOG_PREFIX} 결과 기록 연결 실패`, error);
        }
      }
      if (tab) tab.location.href = url;
      else showToast('⚠ 검사기 팝업이 차단되었습니다. 이 사이트의 팝업을 허용해 주세요.');
    } catch (error) {
      tab?.close();
      showToast('⚠ 클립보드 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
      console.log(`${LOG_PREFIX} 클립보드 복사 실패`, error);
    }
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
