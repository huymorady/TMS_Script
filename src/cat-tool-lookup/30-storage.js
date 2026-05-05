  // ═══════════════════════════════════════
  //  데이터 관리
  // ═══════════════════════════════════════

  let lookupData = {};       // 원본 키 → 번역문 (UI 표시용)
  let normalizedIndex = {};  // 정규화된 키 → 번역문 (매칭용)
  let dataCount = 0;

  /** lookupData에서 normalizedIndex 재구축 */
  function rebuildIndex() {
    normalizedIndex = {};
    for (const [key, value] of Object.entries(lookupData)) {
      const normKey = normalize(key);
      if (normKey) normalizedIndex[normKey] = value;
    }
  }

  /** sessionStorage 저장 */
  function saveToSession() {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(lookupData));
    } catch (e) {
      console.log(`${LOG_PREFIX} sessionStorage 저장 실패`);
    }
  }

  /** sessionStorage에서 복원 */
  function restoreFromSession() {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        lookupData = JSON.parse(saved);
        dataCount = Object.keys(lookupData).length;
        rebuildIndex();
        console.log(`${LOG_PREFIX} sessionStorage에서 ${dataCount}건 복원`);
      }
    } catch (e) {
      console.log(`${LOG_PREFIX} sessionStorage 복원 실패`);
    }
  }

  /** 데이터 초기화 */
  function clearData() {
    lookupData = {};
    normalizedIndex = {};
    dataCount = 0;
    saveToSession();
    document.getElementById('cat-lookup-input').value = '';
    document.getElementById('cat-lookup-count').textContent = '0';
    document.getElementById('cat-lookup-status').textContent = '데이터가 초기화되었습니다.';
    document.getElementById('cat-lookup-preview').innerHTML = '';
    console.log(`${LOG_PREFIX} 데이터 초기화`);
  }

  /** 정규화 인덱스로 번역문 검색 (O(1)) */
  function findTranslation(sourceText) {
    // 1순위: 원본 키 완전 일치 (가장 빠른 경로)
    if (lookupData[sourceText]) return lookupData[sourceText];

    // 2순위: 정규화 인덱스 조회
    const normSource = normalize(sourceText);
    if (normalizedIndex[normSource]) return normalizedIndex[normSource];

    return null;
  }

  // 시작 시 데이터 복원
  restoreFromSession();
