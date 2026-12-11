  // ═══════════════════════════════════════
  //  팝업 UI
  // ═══════════════════════════════════════

  const panel = document.createElement('div');
  panel.id = 'cat-lookup-panel';
  panel.className = 'tms-ui-panel tms-ui-root';
  panel.dataset.version = SCRIPT_VERSION;
  injectTmsUiThemeStyles('cat-lookup-ui-theme', { rootSelector: '#cat-lookup-panel' });
  panel.innerHTML = `
    <div id="cat-lookup-header" class="tms-ui-panel-header">
      <span id="cat-lookup-title" class="tms-ui-panel-title">📋 번역 조회 v${SCRIPT_VERSION} (<span id="cat-lookup-count">0</span>건)</span>
      <div class="tms-ui-panel-actions">
        <button type="button" id="cat-lookup-clear" class="tms-ui-icon-button" title="데이터 초기화">🗑</button>
        <button type="button" id="cat-lookup-close" class="tms-ui-icon-button" title="닫기">✕</button>
      </div>
    </div>
    <div id="cat-lookup-body" class="tms-ui-panel-body">
      <textarea id="cat-lookup-input" class="tms-ui-textarea" wrap="off" placeholder="마크다운 테이블을 여기에 붙여넣기&#10;&#10;| Text_key | 원문 | 번역문 |&#10;| :--- | :--- | :--- |&#10;| key1 | 中文原文 | 한국어 번역 |"></textarea>
      <button type="button" id="cat-lookup-parse" class="tms-ui-button tms-ui-button-primary">파싱하기</button>
      <div class="tms-ui-muted" style="margin:0 14px 8px;font-size:12px;">Alt+Shift+W: 현재 행의 빈 번역칸에 삽입하고 서버 초안까지 저장합니다. 검수/확정 저장은 별도입니다.</div>
      <div id="cat-lookup-status" class="tms-ui-muted"></div>
      <div id="cat-lookup-preview"></div>
    </div>
  `;

  // ─── 스타일 ───
  const style = document.createElement('style');
  style.textContent = `
    #cat-lookup-panel {
      display: none;
      position: fixed;
      top: 60px;
      right: 20px;
      width: 420px;
      max-height: 70vh;
      z-index: 99999;
      flex-direction: column;
    }
    #cat-lookup-panel.visible { display: flex; }
    #cat-lookup-panel.collapsed #cat-lookup-body { display: none; }
    #cat-lookup-panel.collapsed { max-height: none; }
    #cat-lookup-header:active { cursor: grabbing; }
    #cat-lookup-title { cursor: pointer; }
    #cat-lookup-input {
      margin: 10px 14px;
      height: 150px;
      font-family: monospace;
      white-space: pre;
      overflow-x: auto;
      word-wrap: normal;
    }
    #cat-lookup-parse {
      margin: 0 14px 10px;
      padding: 8px;
      font-size: 13px;
      font-weight: 700;
    }
    #cat-lookup-status {
      padding: 0 14px;
      font-size: 12px;
    }
    #cat-lookup-preview {
      margin: 8px 14px 14px;
      max-height: 200px;
      overflow-y: auto;
    }
    #cat-lookup-preview .tms-ui-table {
      font-size: 11px;
    }
    #cat-lookup-preview .tms-ui-table th,
    #cat-lookup-preview .tms-ui-table td {
      padding: 4px 8px;
      font-size: 11px;
    }
    #cat-lookup-preview .tms-ui-table td { word-break: break-all; }
  `;
  document.head.appendChild(style);
  document.body.appendChild(panel);

  // ═══════════════════════════════════════
  //  UI 이벤트
  // ═══════════════════════════════════════

  // 드래그
  makeDraggable(document.getElementById('cat-lookup-header'), panel);

  // 접기/펼치기
  document.getElementById('cat-lookup-title').addEventListener('click', () => {
    panel.classList.toggle('collapsed');
  });

  // 버튼 이벤트
  document.getElementById('cat-lookup-parse').addEventListener('click', parseInput);
  document.getElementById('cat-lookup-close').addEventListener('click', () => {
    panel.classList.remove('visible');
  });
  document.getElementById('cat-lookup-clear').addEventListener('click', clearData);

  // ═══════════════════════════════════════
  //  기능: 미리보기 테이블
  // ═══════════════════════════════════════

  function updatePreview() {
    const entries = Object.entries(lookupData);
    const conflicts = Object.values(conflictData);
    if (entries.length === 0 && conflicts.length === 0) {
      document.getElementById('cat-lookup-preview').innerHTML = '';
      return;
    }

    const srcLabel = HEADER_ALIASES.SOURCE[0];
    const tgtLabel = HEADER_ALIASES.TARGET[0];
    let html = '';

    if (conflicts.length > 0) {
      html += `<div class="tms-ui-muted" style="margin-bottom:6px;font-size:11px;font-weight:700;">⚠️ 중복 원문 충돌 (${conflicts.length}건 — 원문 단독 자동 매칭 제외)</div>`;
      html += `<table class="tms-ui-table" style="margin-bottom:8px;"><tr><th>충돌 ${srcLabel}</th><th>후보 ${tgtLabel}</th></tr>`;
      for (const item of conflicts.slice(0, 10)) {
        const candidates = item.targets.map((t, idx) => `${idx + 1}) ${t}`).join('\n');
        html += `<tr><td>${escapeHtml(item.source)}</td><td style="white-space:pre-wrap;">${escapeHtml(candidates)}</td></tr>`;
      }
      if (conflicts.length > 10) {
        html += `<tr><td colspan="2" class="tms-ui-muted" style="text-align:center;">... 외 충돌 ${conflicts.length - 10}건</td></tr>`;
      }
      html += '</table>';
    }

    if (entries.length > 0) {
      html += `<table class="tms-ui-table"><tr><th>${srcLabel}</th><th>${tgtLabel}</th></tr>`;
      const show = entries.slice(-20);
      for (const [src, tgt] of show) {
        html += `<tr><td>${escapeHtml(src)}</td><td>${escapeHtml(tgt)}</td></tr>`;
      }
      if (entries.length > 20) {
        html += `<tr><td colspan="2" class="tms-ui-muted" style="text-align:center;">... 외 ${entries.length - 20}건</td></tr>`;
      }
      html += '</table>';
    }

    document.getElementById('cat-lookup-preview').innerHTML = html;
  }

  // ═══════════════════════════════════════
  //  복원된 데이터 UI 반영
  // ═══════════════════════════════════════

  const restoredConflicts = Object.keys(conflictData).length;
  if (dataCount > 0 || restoredConflicts > 0) {
    document.getElementById('cat-lookup-count').textContent = dataCount;
    document.getElementById('cat-lookup-status').textContent = restoredConflicts > 0
      ? `🔄 이전 세션에서 ${dataCount}건 복원됨 (중복 원문 충돌 ${restoredConflicts}건)`
      : `🔄 이전 세션에서 ${dataCount}건 복원됨`;
    updatePreview();
  }
