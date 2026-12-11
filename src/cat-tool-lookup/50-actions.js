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

    let activeHeader = null;
    const matchedHeaders = [];
    let parsed = 0;

    for (let i = 0; i < rows.length; i++) {
      const cells = rows[i];

      // 다음 행이 GFM 구분선(| - | - |, | :--- | 등)이면 현재 행은 새 테이블의 헤더
      if (i + 1 < rows.length && isSeparatorRow(rows[i + 1])) {
        const detected = detectTableHeader(cells);
        activeHeader = detected;
        if (detected) matchedHeaders.push(detected);
        i++; // 구분선 행 건너뛰기
        continue;
      }

      // 단독 구분선 행은 건너뛰기
      if (isSeparatorRow(cells)) continue;

      // 구분선 없이 시작하는 단일 테이블 하위 호환
      if (!activeHeader && i === 0) {
        const detected = detectTableHeader(cells);
        if (detected) {
          activeHeader = detected;
          matchedHeaders.push(detected);
          continue;
        }
      }

      if (!activeHeader) continue;

      // 테이블 내부에 반복 등장한 헤더 행 건너뛰기
      if (
        cells.length > Math.max(activeHeader.srcIdx, activeHeader.tgtIdx)
        && matchHeaderAlias(cells[activeHeader.srcIdx], HEADER_ALIASES.SOURCE)
        && matchHeaderAlias(cells[activeHeader.tgtIdx], HEADER_ALIASES.TARGET)
      ) {
        continue;
      }

      if (cells.length > Math.max(activeHeader.srcIdx, activeHeader.tgtIdx)) {
        const source = unescapeCell(cells[activeHeader.srcIdx]);
        const target = unescapeCell(cells[activeHeader.tgtIdx]);
        const key = (activeHeader.keyIdx !== -1 && cells.length > activeHeader.keyIdx)
          ? unescapeCell(cells[activeHeader.keyIdx]).trim()
          : '';

        if (source && normalize(source) && target && target.trim()) {
          registerEntry(source, target, key);
          parsed++;
        }
      }
    }

    if (matchedHeaders.length === 0) {
      const srcList = HEADER_ALIASES.SOURCE.join(' / ');
      const tgtList = HEADER_ALIASES.TARGET.join(' / ');
      document.getElementById('cat-lookup-status').textContent =
        `⚠ 헤더에서 원문 열(${srcList})과 번역문 열(${tgtList})을 찾을 수 없습니다.`;
      return;
    }

    rebuildIndex();
    const savedToSession = saveToSession();
    const storageWarn = savedToSession ? '' : ' (⚠ 세션 저장 실패: 새로고침 시 초기화됨)';

    const conflictCount = Object.keys(conflictData).length;
    const uniqueSummaries = [];
    for (const h of matchedHeaders) {
      const s = `원문="${h.srcLabel}", 번역문="${h.tgtLabel}"`
        + (h.keyIdx !== -1 ? `, 키="${h.keyLabel}"` : '');
      if (!uniqueSummaries.includes(s)) uniqueSummaries.push(s);
    }
    const headerSummary = matchedHeaders.length > 1
      ? `${matchedHeaders.length}개 표 (${uniqueSummaries.join(' / ')})`
      : uniqueSummaries[0];

    document.getElementById('cat-lookup-count').textContent = dataCount;
    if (conflictCount > 0) {
      const conflictNote = Object.keys(keyedData).length > 0
        ? `중복 원문 충돌 ${conflictCount}건 (키 미일치 시 자동 매칭 제외)`
        : `중복 원문 충돌 ${conflictCount}건 (자동 매칭 제외)`;
      document.getElementById('cat-lookup-status').textContent =
        `⚠️ ${parsed}건 파싱 완료 (총 ${dataCount}건 저장, ${conflictNote}) — ${headerSummary}${storageWarn}`;
    } else {
      document.getElementById('cat-lookup-status').textContent =
        `✅ ${parsed}건 파싱 완료 (총 ${dataCount}건 저장) — ${headerSummary}${storageWarn}`;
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
    if (active.disabled || active.readOnly) {
      console.warn(`${LOG_PREFIX} 편집 불가 입력창(disabled/readOnly)이라 삽입을 건너뛰었습니다.`);
      if (window.catToast) window.catToast('⚠️ 편집할 수 없는 입력창입니다.');
      return;
    }

    const rawOrigin = findRawOriginForTextarea(active);
    const sourceText = rawOrigin ? rawOrigin.trim() : null;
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

    setTextareaValue(active, convertTranslationForOrigin(resolved.translation, rawOrigin));
    console.log(`${LOG_PREFIX} 매칭 삽입: "${sourceText}" → "${resolved.translation}"`);
    if (window.catToast) window.catToast('✅ 매칭 삽입 완료');
  }

  let bulkInsertRunning = false;

  // The memo editor is a separate textarea in the same row. Only the translation
  // editContainer is eligible; never fall back to page-wide textarea positions.
  function getBulkRowFields(row) {
    const id = row.dataset.key?.match(/stringItem(\d+)$/)?.[1];
    if (!id || !row.isConnected) return null;
    const sources = queryTmsRowMatches(row, TMS_ORIGIN_SELECTORS[0]);
    const targets = queryTmsRowMatches(row, TMS_TEXTAREA_SELECTORS[0], el => !isTmsMemoTextarea(el));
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

  function normalizeLineEndings(text) {
    return String(text ?? '').replace(/\r\n?/g, '\n');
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
        const rawSourceText = normalizeLineEndings(fields.source.textContent);
        const sourceText = rawSourceText.trim();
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
          value: convertTranslationForOrigin(resolved.translation, rawSourceText),
        });
      }
      const currentTarget = item => {
        if (lookupFileContext().key !== context.key) throw new Error('작업 파일이 변경되어 중단했습니다.');
        const fields = lookupRowById(item.id);
        if (!fields || fields.textarea.disabled || fields.textarea.readOnly
            || normalizeLineEndings(fields.source.textContent).trim() !== item.sourceText) return null;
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
        if (typeof before.origin_string !== 'string'
            || normalizeLineEndings(before.origin_string).trim() !== item.sourceText
            || (item.matchedByKey && String(before.context ?? '').trim() !== item.rowKey)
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
        if (saved.active_result.result !== item.value
            || typeof saved.origin_string !== 'string'
            || normalizeLineEndings(saved.origin_string).trim() !== item.sourceText) {
          throw new Error(`#${item.id} 초안 저장 재조회 불일치. 추가 입력을 중단했습니다.`);
        }
        const fields = currentTarget(item);
        if (!fields) {
          console.warn(`${LOG_PREFIX} #${item.id} 서버 초안은 이미 저장되었으나 화면 입력창이 변경/분리되어 DOM 반영을 건너뛰었습니다.`);
          stats.conflict++;
          continue;
        }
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
