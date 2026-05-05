  // ═══════════════════════════════════════
  //  기능: 마크다운 테이블 파싱
  // ═══════════════════════════════════════

  function parseInput() {
    const raw = document.getElementById('cat-lookup-input').value.trim();
    if (!raw) {
      document.getElementById('cat-lookup-status').textContent = '⚠ 내용을 붙여넣어 주세요.';
      return;
    }

    const lines = raw.split('\n').map(l => l.trim()).filter(l => l.startsWith('|'));
    if (lines.length < 2) {
      document.getElementById('cat-lookup-status').textContent = '⚠ 유효한 테이블을 찾을 수 없습니다.';
      return;
    }

    // 헤더 행에서 열 인덱스 자동 감지 (별칭 + 괄호 부가정보 허용)
    const headerCells = splitCells(lines[0]);
    let srcIdx = -1;
    let tgtIdx = -1;

    for (let i = 0; i < headerCells.length; i++) {
      if (srcIdx === -1 && matchHeaderAlias(headerCells[i], HEADER_ALIASES.SOURCE)) {
        srcIdx = i;
        continue;
      }
      if (tgtIdx === -1 && matchHeaderAlias(headerCells[i], HEADER_ALIASES.TARGET)) {
        tgtIdx = i;
      }
    }

    if (srcIdx === -1 || tgtIdx === -1) {
      const srcList = HEADER_ALIASES.SOURCE.join(' / ');
      const tgtList = HEADER_ALIASES.TARGET.join(' / ');
      document.getElementById('cat-lookup-status').textContent =
        `⚠ 헤더에서 원문 열(${srcList})과 번역문 열(${tgtList})을 찾을 수 없습니다.`;
      return;
    }

    let parsed = 0;
    const newData = {};

    for (let i = 1; i < lines.length; i++) {
      const cells = splitCells(lines[i]);

      // 구분선(---) 건너뛰기
      if (cells.some(c => /^[-:]+$/.test(c))) continue;

      if (cells.length > Math.max(srcIdx, tgtIdx)) {
        const source = unescapeCell(cells[srcIdx]);
        const target = unescapeCell(cells[tgtIdx]);

        if (source && target) {
          newData[source] = target;
          parsed++;
        }
      }
    }

    // 기존 데이터에 추가
    Object.assign(lookupData, newData);
    dataCount = Object.keys(lookupData).length;
    rebuildIndex();
    saveToSession();

    document.getElementById('cat-lookup-count').textContent = dataCount;
    document.getElementById('cat-lookup-status').textContent =
      `✅ ${parsed}건 파싱 완료 (총 ${dataCount}건 저장) — 원문="${headerCells[srcIdx]}", 번역문="${headerCells[tgtIdx]}"`;

    updatePreview();

    console.log(`${LOG_PREFIX} ${parsed}건 파싱, 총 ${dataCount}건 저장 (헤더: "${headerCells[srcIdx]}" / "${headerCells[tgtIdx]}")`);
    if (window.catToast) window.catToast(`📋 ${parsed}건 파싱 완료 (총 ${dataCount}건)`);
  }

  // ═══════════════════════════════════════
  //  기능: 매칭 삽입
  // ═══════════════════════════════════════

  function insertCurrent() {
    if (dataCount === 0) {
      console.log(`${LOG_PREFIX} 저장된 데이터가 없습니다.`);
      return;
    }

    const active = document.activeElement;
    if (!active || active.tagName !== 'TEXTAREA') {
      console.log(`${LOG_PREFIX} 번역 입력창에 포커스가 없습니다.`);
      return;
    }

    const sourceText = findOriginForTextarea(active);
    if (!sourceText) {
      console.log(`${LOG_PREFIX} 원문을 찾을 수 없습니다.`);
      return;
    }

    const translation = findTranslation(sourceText);
    if (!translation) {
      console.log(`${LOG_PREFIX} 매칭 실패: "${sourceText}"`);
      if (window.catToast) window.catToast(`❌ 매칭 실패: "${sourceText.substring(0, 20)}..."`);
      return;
    }

    setTextareaValue(active, convertTranslationForOrigin(translation, sourceText));
    console.log(`${LOG_PREFIX} 매칭 삽입: "${sourceText}" → "${translation}"`);
    if (window.catToast) window.catToast('✅ 매칭 삽입 완료');
  }

  function insertAll() {
    if (dataCount === 0) {
      console.log(`${LOG_PREFIX} 저장된 데이터가 없습니다.`);
      return;
    }

    const origins = document.querySelectorAll(SEL.ORIGIN);
    const textareas = document.querySelectorAll(SEL.TEXTAREA);

    let matched = 0;
    let skipped = 0;

    const count = Math.min(origins.length, textareas.length);
    for (let i = 0; i < count; i++) {
      const sourceText = origins[i].textContent.trim();
      const textarea = textareas[i];

      if (textarea.value.trim()) {
        skipped++;
        continue;
      }

      const translation = findTranslation(sourceText);
      if (translation) {
        setTextareaValue(textarea, convertTranslationForOrigin(translation, sourceText));
        matched++;
      }
    }

    console.log(`${LOG_PREFIX} 일괄 삽입 완료: ${matched}건 매칭, ${skipped}건 건너뛰기`);
    if (window.catToast) window.catToast(`✅ 일괄 삽입: ${matched}건 매칭, ${skipped}건 건너뛰기`);
  }
