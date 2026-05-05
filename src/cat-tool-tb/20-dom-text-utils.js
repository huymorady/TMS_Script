  // ═══════════════════════════════════════
  //  공통 유틸리티 함수
  // ═══════════════════════════════════════

  function navigateToSegment(originEl, textarea, selectStart, selectEnd) {
    originEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => {
      textarea.focus();
      textarea.click();
      // 문제 위치 하이라이트 — click 후 웹앱이 포커스를 잡은 뒤 다시 선택
      if (selectStart !== undefined && selectEnd !== undefined) {
        setTimeout(() => {
          textarea.focus();
          textarea.setSelectionRange(selectStart, selectEnd);
        }, 150);
      }
    }, 300);
  }
  function getSegmentPairs() {
    const origins = document.querySelectorAll(SEL.ORIGIN);
    const textareas = document.querySelectorAll(SEL.TEXTAREA);
    const pairs = [];

    // textarea 개수 기준으로 매칭 (origin이 더 많을 수 있음)
    const count = textareas.length;
    for (let i = 0; i < count; i++) {
      if (i >= origins.length) break;
      pairs.push({
        index: i,
        segNum: i + 1,
        originEl: origins[i],
        textarea: textareas[i],
        sourceText: origins[i].textContent.trim(),
        targetText: textareas[i].value,
      });
    }
    return pairs;
  }

  /** 텍스트에서 태그를 제거한 순수 텍스트 반환 */
  function stripTags(text) {
    return text.replace(TAG_PATTERN, '');
  }

  /** 텍스트에서 숫자 배열 추출 (태그 내부 제외) */
  function extractNumbers(text) {
    const stripped = stripTags(text);
    return (stripped.match(NUMBER_PATTERN) || []).sort();
  }

  /** 텍스트에서 태그 배열 추출 */
  function extractTags(text) {
    return (text.match(TAG_PATTERN) || []).sort();
  }

  /** 줄바꿈 개수 세기 */
  function countNewlines(text) {
    return (text.match(/\n/g) || []).length;
  }
