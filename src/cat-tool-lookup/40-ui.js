  // ═══════════════════════════════════════
  //  팝업 UI
  // ═══════════════════════════════════════

  const panel = document.createElement('div');
  panel.id = 'cat-lookup-panel';
  panel.innerHTML = `
    <div id="cat-lookup-header">
      <span id="cat-lookup-title">📋 번역 조회 (<span id="cat-lookup-count">0</span>건)</span>
      <div>
        <button id="cat-lookup-clear" title="데이터 초기화">🗑</button>
        <button id="cat-lookup-close" title="닫기">✕</button>
      </div>
    </div>
    <div id="cat-lookup-body">
      <textarea id="cat-lookup-input" wrap="off" placeholder="마크다운 테이블을 여기에 붙여넣기&#10;&#10;| Text_key | 원문 | 번역문 |&#10;| :--- | :--- | :--- |&#10;| key1 | 中文原文 | 한국어 번역 |"></textarea>
      <button id="cat-lookup-parse">파싱하기</button>
      <div id="cat-lookup-status"></div>
      <div id="cat-lookup-preview"></div>
    </div>
  `;

  // ─── 스타일 ───
  const style = document.createElement('style');
  style.textContent = `
    #cat-lookup-panel {
      display: none; position: fixed; top: 60px; right: 20px;
      width: 420px; max-height: 70vh; background: #2a2a2e;
      border: 1px solid #555; border-radius: 8px; z-index: 99999;
      font-family: -apple-system, sans-serif; font-size: 13px;
      color: #e0e0e0; box-shadow: 0 4px 20px rgba(0,0,0,0.5);
      flex-direction: column;
    }
    #cat-lookup-panel.visible { display: flex; }
    #cat-lookup-panel.collapsed #cat-lookup-body { display: none; }
    #cat-lookup-panel.collapsed { max-height: none; }
    #cat-lookup-body { display: flex; flex-direction: column; overflow: hidden; }
    #cat-lookup-header {
      display: flex; justify-content: space-between; align-items: center;
      padding: 10px 14px; background: #3a3a3e; border-radius: 8px 8px 0 0;
      font-weight: bold; font-size: 14px; cursor: grab; user-select: none;
    }
    #cat-lookup-header:active { cursor: grabbing; }
    #cat-lookup-panel.collapsed #cat-lookup-header { border-radius: 8px; }
    #cat-lookup-title { cursor: pointer; }
    #cat-lookup-header button {
      background: none; border: none; color: #e0e0e0; cursor: pointer;
      font-size: 16px; padding: 2px 6px; border-radius: 4px;
    }
    #cat-lookup-header button:hover { background: #555; }
    #cat-lookup-input {
      margin: 10px 14px; height: 150px; background: #1e1e22;
      border: 1px solid #555; border-radius: 6px; color: #e0e0e0;
      padding: 10px; font-size: 12px; font-family: monospace;
      resize: vertical; white-space: pre; overflow-x: auto; word-wrap: normal;
    }
    #cat-lookup-input:focus { outline: none; border-color: #5ac8a0; }
    #cat-lookup-parse {
      margin: 0 14px 10px; padding: 8px; background: #5ac8a0;
      color: #1e1e22; border: none; border-radius: 6px;
      font-weight: bold; cursor: pointer; font-size: 13px;
    }
    #cat-lookup-parse:hover { background: #4ab890; }
    #cat-lookup-status { padding: 0 14px; font-size: 12px; color: #aaa; }
    #cat-lookup-preview {
      margin: 8px 14px 14px; max-height: 200px; overflow-y: auto; font-size: 11px;
    }
    #cat-lookup-preview table { width: 100%; border-collapse: collapse; }
    #cat-lookup-preview th, #cat-lookup-preview td {
      padding: 4px 8px; border: 1px solid #444; text-align: left;
    }
    #cat-lookup-preview th { background: #3a3a3e; font-size: 11px; }
    #cat-lookup-preview td { font-size: 11px; word-break: break-all; }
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
    if (entries.length === 0) {
      document.getElementById('cat-lookup-preview').innerHTML = '';
      return;
    }

    const srcLabel = HEADER_ALIASES.SOURCE[0];
    const tgtLabel = HEADER_ALIASES.TARGET[0];

    let html = `<table><tr><th>${srcLabel}</th><th>${tgtLabel}</th></tr>`;
    const show = entries.slice(-20);
    for (const [src, tgt] of show) {
      html += `<tr><td>${escapeHtml(src)}</td><td>${escapeHtml(tgt)}</td></tr>`;
    }
    if (entries.length > 20) {
      html += `<tr><td colspan="2" style="text-align:center;color:#888;">... 외 ${entries.length - 20}건</td></tr>`;
    }
    html += '</table>';
    document.getElementById('cat-lookup-preview').innerHTML = html;
  }

  // ═══════════════════════════════════════
  //  복원된 데이터 UI 반영
  // ═══════════════════════════════════════

  if (dataCount > 0) {
    document.getElementById('cat-lookup-count').textContent = dataCount;
    document.getElementById('cat-lookup-status').textContent =
      `🔄 이전 세션에서 ${dataCount}건 복원됨`;
    updatePreview();
  }
