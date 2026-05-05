  // ═══════════════════════════════════════
  //  기능 함수: 태그 삽입
  // ═══════════════════════════════════════

  function insertNextTag() {
    const active = document.activeElement;
    if (!active || active.tagName !== 'TEXTAREA') {
      console.log(`${LOG_PREFIX} 번역 입력창에 포커스가 없습니다.`);
      return;
    }

    const originEl = findOriginForTextarea(active);
    if (!originEl) {
      console.log(`${LOG_PREFIX} 원문을 찾을 수 없습니다.`);
      return;
    }

    // 세그먼트 변경 시 리셋
    if (originEl !== tagSourceEl) {
      tagSourceEl = originEl;
      tagQueue = originEl.textContent.match(TAG_PATTERN) || [];
      tagIndex = 0;
      console.log(`${LOG_PREFIX} 태그 추출: [${tagQueue.join(', ')}] (${tagQueue.length}개)`);
    }

    if (tagQueue.length === 0) {
      showToast('⚠ 원문에 태그가 없습니다.');
      console.log(`${LOG_PREFIX} 원문에 태그가 없습니다.`);
      return;
    }

    if (tagIndex >= tagQueue.length) {
      console.log(`${LOG_PREFIX} 모든 태그를 삽입했습니다. 처음부터 다시 시작합니다.`);
      tagIndex = 0;
    }

    // 중복 건너뛰기
    const currentValue = active.value;
    let skipped = 0;
    while (tagIndex < tagQueue.length && skipped < tagQueue.length) {
      const candidate = tagQueue[tagIndex];
      const countInTranslation = countOccurrences(currentValue, candidate);
      const countInSource = countOccurrences(tagQueue.slice(0, tagIndex + 1).join('||'), candidate);
      if (countInTranslation >= countInSource) {
        console.log(`${LOG_PREFIX} "${candidate}" 이미 존재 → 건너뛰기`);
        tagIndex++;
        skipped++;
        if (tagIndex >= tagQueue.length) tagIndex = 0;
      } else {
        break;
      }
    }

    if (skipped >= tagQueue.length) {
      showToast('✅ 모든 태그가 이미 삽입되어 있습니다.');
      console.log(`${LOG_PREFIX} 모든 태그가 이미 번역문에 존재합니다.`);
      return;
    }

    const tag = tagQueue[tagIndex];
    insertTextAtCursor(tag);
    showToast(`🏷 태그 삽입: ${tag} (${tagIndex + 1}/${tagQueue.length})`);
    console.log(`${LOG_PREFIX} 태그 삽입: "${tag}" (${tagIndex + 1}/${tagQueue.length})`);
    tagIndex++;
  }
