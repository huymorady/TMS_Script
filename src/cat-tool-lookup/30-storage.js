  // ═══════════════════════════════════════
  //  데이터 관리
  // ═══════════════════════════════════════

  const STORAGE_FORMAT_VERSION = 2;
  const KEY_SEP = '\u0000';

  let lookupData = {};       // 비중복 원본 키 → 번역문 (UI 표시 및 원문 단독 매칭)
  let normalizedIndex = {};  // 정규화된 원문 → 번역문 (비중복 원문 매칭용)
  let conflictData = {};     // 정규화된 원문 → { source, targets: [...] } (동일 원문 충돌)
  let keyedData = {};        // `${rowKey}\0${normSource}` → { key, source, target } (키+원문 매칭용)
  let keyedConflicts = {};   // `${rowKey}\0${normSource}` → [...] (동일 키+원문 충돌)
  let dataCount = 0;

  function makeCompositeKey(rowKey, normSource) {
    return `${rowKey}${KEY_SEP}${normSource}`;
  }

  function isPlainObject(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
  }

  function computeDataCount() {
    let keyOnlyCount = 0;
    for (const entry of Object.values(keyedData)) {
      const norm = normalize(entry?.source || '');
      if (norm && Object.prototype.hasOwnProperty.call(conflictData, norm)) {
        keyOnlyCount++;
      }
    }
    return Object.keys(lookupData).length + keyOnlyCount;
  }

  /** lookupData에서 normalizedIndex 및 dataCount 재구축 */
  function rebuildIndex() {
    normalizedIndex = {};
    for (const [key, value] of Object.entries(lookupData)) {
      const normKey = normalize(key);
      if (normKey && !Object.prototype.hasOwnProperty.call(conflictData, normKey)) {
        normalizedIndex[normKey] = value;
      }
    }
    dataCount = computeDataCount();
  }

  function addConflictTarget(normSource, source, target) {
    if (!Object.prototype.hasOwnProperty.call(conflictData, normSource)) {
      conflictData[normSource] = { source, targets: [] };
    }
    if (!conflictData[normSource].targets.includes(target)) {
      conflictData[normSource].targets.push(target);
    }
  }

  function removeSourceEntriesByNorm(normSource) {
    for (const existingKey of Object.keys(lookupData)) {
      if (normalize(existingKey) === normSource) {
        delete lookupData[existingKey];
      }
    }
    delete normalizedIndex[normSource];
  }

  function getCompositeNormSource(compositeKey) {
    const sepIdx = compositeKey.indexOf(KEY_SEP);
    return sepIdx === -1 ? '' : compositeKey.slice(sepIdx + 1);
  }

  function quarantineConflictingKeyedEntries(normSource, target) {
    for (const [compositeKey, targets] of Object.entries(keyedConflicts)) {
      if (getCompositeNormSource(compositeKey) === normSource && !targets.includes(target)) {
        targets.push(target);
      }
    }
    for (const [compositeKey, entry] of Object.entries(keyedData)) {
      if (getCompositeNormSource(compositeKey) === normSource && entry.target !== target) {
        keyedConflicts[compositeKey] = [entry.target, target];
        delete keyedData[compositeKey];
      }
    }
  }

  /**
   * 파싱된 단일 항목 등록:
   *  - 선택 키(Text_key / context)가 있으면 (키 + 정규화 원문) 인덱스에도 기록
   *  - 키 없는 항목이 기존 keyedData의 동일 원문과 충돌하면 해당 keyedData도 충돌로 격리
   *  - 동일 정규화 원문에 동일 번역문이 오면 중복 제거 (충돌 아님)
   *  - 동일 정규화 원문에 서로 다른 번역문이 오면 conflictData로 격리하고 원문 단독 자동 매칭 제외
   */
  function registerEntry(source, target, key = '') {
    const normSource = normalize(source);
    if (!normSource) return;

    const cleanKey = String(key || '').trim();
    if (cleanKey) {
      const compositeKey = makeCompositeKey(cleanKey, normSource);
      if (Object.prototype.hasOwnProperty.call(keyedConflicts, compositeKey)) {
        if (!keyedConflicts[compositeKey].includes(target)) {
          keyedConflicts[compositeKey].push(target);
        }
      } else if (Object.prototype.hasOwnProperty.call(keyedData, compositeKey)) {
        if (keyedData[compositeKey].target !== target) {
          keyedConflicts[compositeKey] = [keyedData[compositeKey].target, target];
          delete keyedData[compositeKey];
        }
      } else {
        keyedData[compositeKey] = { key: cleanKey, source, target };
      }
    } else {
      quarantineConflictingKeyedEntries(normSource, target);
    }

    if (Object.prototype.hasOwnProperty.call(conflictData, normSource)) {
      addConflictTarget(normSource, source, target);
      return;
    }

    if (Object.prototype.hasOwnProperty.call(normalizedIndex, normSource)) {
      const existingTarget = normalizedIndex[normSource];
      if (existingTarget === target) return;
      addConflictTarget(normSource, source, existingTarget);
      addConflictTarget(normSource, source, target);
      removeSourceEntriesByNorm(normSource);
      return;
    }

    lookupData[source] = target;
    normalizedIndex[normSource] = target;
  }

  /** sessionStorage 저장 (성공 여부 반환) */
  function saveToSession() {
    try {
      const payload = {
        __v: STORAGE_FORMAT_VERSION,
        lookupData,
        conflictData,
        keyedData,
        keyedConflicts,
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (e) {
      console.warn(`${LOG_PREFIX} sessionStorage 저장 실패`, e);
      return false;
    }
  }

  /** sessionStorage에서 복원 (기존 평면 { [source]: target } 형식 하위 호환) */
  function restoreFromSession() {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (!saved) return;
      const parsed = JSON.parse(saved);
      if (!isPlainObject(parsed)) return;

      if (parsed.__v === STORAGE_FORMAT_VERSION && isPlainObject(parsed.lookupData)) {
        lookupData = parsed.lookupData;
        conflictData = isPlainObject(parsed.conflictData) ? parsed.conflictData : {};
        keyedData = isPlainObject(parsed.keyedData) ? parsed.keyedData : {};
        keyedConflicts = isPlainObject(parsed.keyedConflicts) ? parsed.keyedConflicts : {};
      } else {
        lookupData = parsed;
        conflictData = {};
        keyedData = {};
        keyedConflicts = {};
      }
      rebuildIndex();
      const conflictCount = Object.keys(conflictData).length;
      console.log(`${LOG_PREFIX} sessionStorage에서 ${dataCount}건 복원` + (conflictCount ? ` (중복 충돌 ${conflictCount}건)` : ''));
    } catch (e) {
      console.log(`${LOG_PREFIX} sessionStorage 복원 실패`);
    }
  }

  /** 데이터 초기화 */
  function clearData() {
    lookupData = {};
    normalizedIndex = {};
    conflictData = {};
    keyedData = {};
    keyedConflicts = {};
    dataCount = 0;
    const saved = saveToSession();
    document.getElementById('cat-lookup-input').value = '';
    document.getElementById('cat-lookup-count').textContent = '0';
    document.getElementById('cat-lookup-status').textContent = saved
      ? '데이터가 초기화되었습니다.'
      : '데이터가 초기화되었습니다. (⚠ 세션 저장 실패)';
    document.getElementById('cat-lookup-preview').innerHTML = '';
    console.log(`${LOG_PREFIX} 데이터 초기화`);
  }

  /**
   * 번역문 상세 조회 (키 우선 → 원문 충돌 차단 → 원문/정규화 매칭)
   * 반환:
   *  - { status: 'match', translation, matchedByKey }
   *  - { status: 'conflict', targets }
   *  - { status: 'none' }
   */
  function resolveTranslation(sourceText, rowKey = '') {
    const normSource = normalize(sourceText || '');
    const cleanKey = String(rowKey || '').trim();

    // 1순위: (키 + 정규화 원문) 매칭 — 중복 원문도 키가 일치하면 정확히 분기
    if (cleanKey && normSource) {
      const compositeKey = makeCompositeKey(cleanKey, normSource);
      if (Object.prototype.hasOwnProperty.call(keyedConflicts, compositeKey)) {
        return { status: 'conflict', targets: keyedConflicts[compositeKey].slice() };
      }
      if (Object.prototype.hasOwnProperty.call(keyedData, compositeKey)) {
        return { status: 'match', translation: keyedData[compositeKey].target, matchedByKey: true };
      }
    }

    // 2순위: 원문 단독 충돌 차단 — 서로 다른 번역 후보가 있으면 맹목 삽입 금지
    if (normSource && Object.prototype.hasOwnProperty.call(conflictData, normSource)) {
      return { status: 'conflict', targets: conflictData[normSource].targets.slice() };
    }

    // 3순위: 원본 키 완전 일치 (가장 빠른 경로)
    if (Object.prototype.hasOwnProperty.call(lookupData, sourceText)) {
      return { status: 'match', translation: lookupData[sourceText], matchedByKey: false };
    }

    // 4순위: 정규화 인덱스 조회
    if (normSource && Object.prototype.hasOwnProperty.call(normalizedIndex, normSource)) {
      return { status: 'match', translation: normalizedIndex[normSource], matchedByKey: false };
    }

    return { status: 'none' };
  }

  /** 정규화 인덱스로 번역문 검색 (충돌 시 null 반환) */
  function findTranslation(sourceText, rowKey = '') {
    const resolved = resolveTranslation(sourceText, rowKey);
    return resolved.status === 'match' ? resolved.translation : null;
  }

  // 시작 시 데이터 복원
  restoreFromSession();
