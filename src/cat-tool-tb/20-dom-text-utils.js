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
    return collectTmsSegmentRows(document).map(({ row, origin, textarea }, i) => ({
      index: i,
      segNum: i + 1,
      row,
      originEl: origin,
      textarea,
      sourceText: origin.textContent.trim(),
      targetText: textarea.value,
    }));
  }

  /** 텍스트에서 태그를 공백으로 치환한 순수 텍스트 반환 (태그 경계 분리 유지) */
  function stripTags(text) {
    return text.replace(TAG_PATTERN, ' ');
  }

  /** 텍스트에서 숫자 배열 추출 (태그 내부 제외, 천단위 쉼표 정규화) */
  function extractNumbers(text) {
    const stripped = stripTags(text);
    return (stripped.match(NUMBER_PATTERN) || [])
      .map(num => num.replace(/,/g, ''))
      .sort();
  }

  /** 텍스트에서 태그 배열 추출 (등장 순서 유지) */
  function extractTags(text) {
    return text.match(TAG_PATTERN) || [];
  }

  /** 줄바꿈 개수 세기 */
  function countNewlines(text) {
    return (text.match(/\n/g) || []).length;
  }
