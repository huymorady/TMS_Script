  // ═══════════════════════════════════════
  //  기능: 마크다운 테이블 파싱
  // ═══════════════════════════════════════

  function parseInput() {
    const raw = document.getElementById('cat-lookup-input').value.trim();
    if (!raw) {
      document.getElementById('cat-lookup-status').textContent = '⚠ 내용을 붙여넣어 주세요.';
      return;
    }

    const rows = parseTableRows(raw);
    if (rows.length < 2) {
      document.getElementById('cat-lookup-status').textContent = '⚠ 유효한 테이블을 찾을 수 없습니다.';
      return;
    }

    // 헤더 행에서 열 인덱스 자동 감지 (별칭 + 괄호 부가정보 + 대소문자 무시)
    const headerCells = rows[0];
    let keyIdx = -1;
    let srcIdx = -1;
    let tgtIdx = -1;

    for (let i = 0; i < headerCells.length; i++) {
      if (keyIdx === -1 && matchHeaderAlias(headerCells[i], HEADER_ALIASES.KEY)) {
        keyIdx = i;
        continue;
      }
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

    for (let i = 1; i < rows.length; i++) {
      const cells = rows[i];

      // 마크다운 정렬 구분선(:---, ---:, :---:)만 건너뛰기
      if (cells.length > 0 && cells.every(c => /^:?-{3,}:?$/.test(c))) continue;

      if (cells.length > Math.max(srcIdx, tgtIdx)) {
        const source = unescapeCell(cells[srcIdx]);
        const target = unescapeCell(cells[tgtIdx]);
        const key = (keyIdx !== -1 && cells.length > keyIdx) ? unescapeCell(cells[keyIdx]).trim() : '';

        if (source && normalize(source) && target && target.trim()) {
          registerEntry(source, target, key);
          parsed++;
        }
      }
    }

    rebuildIndex();
    saveToSession();

    const conflictCount = Object.keys(conflictData).length;
    const headerSummary = `원문="${headerCells[srcIdx]}", 번역문="${headerCells[tgtIdx]}"`
      + (keyIdx !== -1 ? `, 키="${headerCells[keyIdx]}"` : '');

    document.getElementById('cat-lookup-count').textContent = dataCount;
    if (conflictCount > 0) {
      const conflictNote = Object.keys(keyedData).length > 0
        ? `중복 원문 충돌 ${conflictCount}건 (키 미일치 시 자동 매칭 제외)`
        : `중복 원문 충돌 ${conflictCount}건 (자동 매칭 제외)`;
      document.getElementById('cat-lookup-status').textContent =
        `⚠️ ${parsed}건 파싱 완료 (총 ${dataCount}건 저장, ${conflictNote}) — ${headerSummary}`;
    } else {
      document.getElementById('cat-lookup-status').textContent =
        `✅ ${parsed}건 파싱 완료 (총 ${dataCount}건 저장) — ${headerSummary}`;
    }

    updatePreview();

    console.log(`${LOG_PREFIX} ${parsed}건 파싱, 총 ${dataCount}건 저장, 중복 충돌 ${conflictCount}건 (${headerSummary})`);
    if (window.catToast) {
      window.catToast(conflictCount > 0
        ? `⚠️ ${parsed}건 파싱 완료 (총 ${dataCount}건, 중복 충돌 ${conflictCount}건)`
        : `📋 ${parsed}건 파싱 완료 (총 ${dataCount}건)`);
    }
  }

  // ═══════════════════════════════════════
  //  기능: 매칭 삽입
  // ═══════════════════════════════════════

  function insertCurrent() {
    if (dataCount === 0 && Object.keys(conflictData).length === 0) {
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

    const rowKey = findRowKeyForTextarea(active);
    const resolved = resolveTranslation(sourceText, rowKey);
    if (resolved.status === 'conflict') {
      const preview = sourceText.replace(/\s+/g, ' ').substring(0, 20);
      console.warn(`${LOG_PREFIX} 중복 원문 충돌 (후보 ${resolved.targets.length}건): "${sourceText}"`, resolved.targets);
      if (window.catToast) {
        window.catToast(`⚠️ 중복 원문 충돌 (후보 ${resolved.targets.length}건): "${preview}"`);
      }
      return;
    }
    if (resolved.status !== 'match') {
      console.log(`${LOG_PREFIX} 매칭 실패: "${sourceText}"`);
      if (window.catToast) window.catToast(`❌ 매칭 실패: "${sourceText.substring(0, 20)}..."`);
      return;
    }

    setTextareaValue(active, convertTranslationForOrigin(resolved.translation, sourceText));
    console.log(`${LOG_PREFIX} 매칭 삽입: "${sourceText}" → "${resolved.translation}"`);
    if (window.catToast) window.catToast('✅ 매칭 삽입 완료');
  }

  let bulkInsertRunning = false;

  // The memo editor is a separate textarea in the same row. Only the translation
  // editContainer is eligible; never fall back to page-wide textarea positions.
  function getBulkRowFields(row) {
    const id = row.dataset.key?.match(/stringItem(\d+)$/)?.[1];
    if (!id || !row.isConnected) return null;
    const sources = [...row.querySelectorAll('[data-type="origin_string"].origin_string')]
      .filter(el => el.closest('.string-item') === row);
    const targets = [...row.querySelectorAll('.info-row .editContainer textarea.n-input__textarea-el')]
      .filter(el => el.closest('.string-item') === row && !el.closest('.translation-note'));
    if (sources.length !== 1 || targets.length !== 1) return null;
    const rowKey = (row.getAttribute('id') || '').trim();
    return { id, rowKey, source: sources[0], textarea: targets[0] };
  }

  function lookupFileContext() {
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    const values = ['projectId', 'fileId', 'languageId'].map(key => params.get(key));
    if (values.some(value => !/^[1-9]\d*$/.test(value || ''))) throw new Error('파일/언어 정보를 확인할 수 없습니다.');
    return { project: values[0], file: values[1], language: values[2], key: values.join(':') };
  }

  async function lookupJson(url, options = {}) {
    const response = await fetch(url, { ...options, credentials: 'same-origin' });
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) {
      throw new Error(`TMS 응답 오류 (${response.status})`);
    }
    const body = await response.json();
    if (body.result !== true) throw new Error('TMS 요청이 승인되지 않았습니다.');
    return body.data;
  }

  async function readLookupSegment(context, id) {
    const query = new URLSearchParams({ id, project: context.project, file: context.file, target_language: context.language });
    const data = await lookupJson(`/api/translate/strings/?${query}`);
    const items = Array.isArray(data) ? data : data?.items || data?.results;
    const matches = Array.isArray(items) ? items.filter(item => String(item.id) === id) : [];
    if (matches.length !== 1) throw new Error('세그먼트 재조회 ID 불일치');
    const item = matches[0];
    // List and detail serializers differ: detail uses target_language_id.
    // Accept either spelling, but reject conflicting aliases rather than trusting one.
    for (const [field, expected] of [['project', context.project], ['file', context.file], ['target_language', context.language]]) {
      const values = [item[field], item[`${field}_id`]].filter(value => value != null);
      if (!values.length || values.some(value => String(value) !== expected)) {
        throw new Error(`세그먼트 범위 확인 실패 (${field})`);
      }
    }
    if (!item.active_result || typeof item.active_result.result !== 'string') {
      throw new Error('세그먼트 번역값 형식 확인 실패');
    }
    return item;
  }

  function lookupRowById(id) {
    const rows = [...document.querySelectorAll('.string-item')]
      .filter(row => row.dataset.key?.match(/stringItem(\d+)$/)?.[1] === id);
    return rows.length === 1 ? getBulkRowFields(rows[0]) : null;
  }

  async function insertAll() {
    if (bulkInsertRunning || (dataCount === 0 && Object.keys(conflictData).length === 0)) return;
    bulkInsertRunning = true;
    const stats = { inserted: 0, existing: 0, unmatched: 0, unavailable: 0, failed: 0, conflict: 0 };
    const status = document.getElementById('cat-lookup-status');
    const announce = message => {
      if (status) status.textContent = message;
      console.log(`${LOG_PREFIX} ${message}`);
    };
    try {
      const context = lookupFileContext();
      const token = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith('csrftoken='))?.slice(10);
      if (!token) throw new Error('CSRF 인증 정보를 확인할 수 없습니다.');
      const plan = [];
      const seen = new Set();
      for (const row of document.querySelectorAll('.string-item')) {
        const fields = getBulkRowFields(row);
        if (!fields || fields.textarea.disabled || fields.textarea.readOnly || seen.has(fields.id)) {
          stats.unavailable++;
          continue;
        }
        seen.add(fields.id);
        if (fields.textarea.value.trim()) { stats.existing++; continue; }
        const sourceText = fields.source.textContent.trim();
        const resolved = sourceText ? resolveTranslation(sourceText, fields.rowKey) : { status: 'none' };
        if (resolved.status === 'conflict') {
          stats.conflict++;
          console.warn(`${LOG_PREFIX} #${fields.id} 중복 원문 충돌로 건너뜀: "${sourceText.replace(/\s+/g, ' ').substring(0, 40)}"`);
          continue;
        }
        if (resolved.status !== 'match' || typeof resolved.translation !== 'string' || !resolved.translation) {
          stats.unmatched++;
          continue;
        }
        plan.push({
          id: fields.id,
          rowKey: fields.rowKey,
          matchedByKey: resolved.matchedByKey,
          sourceText,
          value: convertTranslationForOrigin(resolved.translation, sourceText),
        });
      }
      const currentTarget = item => {
        if (lookupFileContext().key !== context.key) throw new Error('작업 파일이 변경되어 중단했습니다.');
        const fields = lookupRowById(item.id);
        if (!fields || fields.textarea.disabled || fields.textarea.readOnly
            || fields.source.textContent.trim() !== item.sourceText) return null;
        if (item.matchedByKey && fields.rowKey !== item.rowKey) return null;
        // A refresh may already show our saved value; never replace another edit.
        return !fields.textarea.value.trim() || fields.textarea.value === item.value ? fields : null;
      };
      for (const [index, item] of plan.entries()) {
        announce(`초안 저장 확인 중 ${index + 1}/${plan.length} — 포커스 이동 없이 처리`);
        if (!currentTarget(item)) { stats.conflict++; continue; }
        // Bulk save sends IDs only and refreshes server data. Persist the draft
        // through the same endpoint as native blur, without firing blur/focus.
        const before = await readLookupSegment(context, item.id);
        if (!currentTarget(item)) { stats.conflict++; continue; }
        if (before.origin_string?.trim() !== item.sourceText
            || (item.matchedByKey && before.context != null && String(before.context).trim() !== item.rowKey)
            || (before.active_result.result !== '' && before.active_result.result !== item.value)) {
          stats.conflict++;
          continue;
        }
        if (before.active_result.result !== item.value) {
          await lookupJson('/api/translate/results_active/', {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token, 'X-Requested-With': 'XMLHttpRequest' },
            body: JSON.stringify({ language: Number(context.language), belong_to: Number(item.id), result: item.value, translator_type: 1 }),
          });
        }
        const saved = await readLookupSegment(context, item.id);
        if (saved.active_result.result !== item.value || saved.origin_string?.trim() !== item.sourceText) {
          throw new Error(`#${item.id} 초안 저장 재조회 불일치. 추가 입력을 중단했습니다.`);
        }
        const fields = currentTarget(item);
        if (!fields) { stats.conflict++; continue; }
        if (fields.textarea.value !== item.value) setTextareaValue(fields.textarea, item.value);
        await new Promise(resolve => setTimeout(resolve, 0));
        const verified = currentTarget(item);
        if (verified && verified.textarea.value === item.value) stats.inserted++;
        else stats.failed++;
      }
    } catch (error) {
      stats.failed++;
      stats.error = error.message;
      // A lost response can mean the write succeeded. Stop; do not blindly retry.
      console.warn(`${LOG_PREFIX} 일괄 초안 저장 중단: ${error.message}`);
    } finally {
      bulkInsertRunning = false;
    }
    const message = `초안 저장·입력 확인 ${stats.inserted}, 기존값 ${stats.existing}, 미매칭 ${stats.unmatched}, 구조/편집불가 ${stats.unavailable}, 충돌 ${stats.conflict}, 실패 ${stats.failed}. ${stats.error || '검수/확정 저장은 별도입니다.'}`;
    announce(message);
    if (window.catToast) window.catToast(message);
    return stats;
  }
