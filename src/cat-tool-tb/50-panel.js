  // ═══════════════════════════════════════
  //  팝업 UI
  // ═══════════════════════════════════════

  const panel = document.createElement('div');
  panel.id = 'cat-tb-panel';
  panel.className = 'tms-ui-panel tms-ui-root';
  injectTmsUiThemeStyles('cat-tb-ui-theme', { rootSelector: '#cat-tb-panel' });
  panel.innerHTML = `
    <div id="cat-tb-header" class="tms-ui-panel-header">
      <span id="cat-tb-title" class="tms-ui-panel-title">📖 TB/QA 도구 (<span id="cat-tb-count">0</span>건)</span>
      <div class="tms-ui-panel-actions">
        <button type="button" id="cat-tb-refresh" class="tms-ui-icon-button" title="새로고침">🔄</button>
        <button type="button" id="cat-tb-copy" class="tms-ui-icon-button" title="클립보드 복사">📋</button>
        <button type="button" id="cat-tb-close" class="tms-ui-icon-button" title="닫기">✕</button>
      </div>
    </div>
    <div id="cat-tb-body" class="tms-ui-panel-body">
      <div id="cat-tb-tabs">
        <button type="button" class="cat-tb-tab active" data-tab="list">목록</button>
        <button type="button" class="cat-tb-tab" data-tab="validate">TB검수 (<span id="cat-tb-issue-count">0</span>)</button>
        <button type="button" class="cat-tb-tab" data-tab="qa">QA (<span id="cat-tb-qa-count">0</span>)</button>
      </div>
      <div id="cat-tb-tab-list" class="cat-tb-tab-content active"></div>
      <div id="cat-tb-tab-validate" class="cat-tb-tab-content"></div>
      <div id="cat-tb-tab-qa" class="cat-tb-tab-content">
        <div id="cat-tb-qa-results"></div>
      </div>
      <div id="cat-tb-status" class="tms-ui-muted"></div>
    </div>
  `;

  // ─── 스타일 ───
  const style = document.createElement('style');
  style.textContent = `
    #cat-tb-panel {
      display: none;
      position: fixed;
      top: 60px;
      left: 20px;
      width: 480px;
      max-height: 75vh;
      z-index: 99999;
      flex-direction: column;
    }
    #cat-tb-panel.visible { display: flex; }
    #cat-tb-panel.collapsed #cat-tb-body { display: none; }
    #cat-tb-panel.collapsed { max-height: none; }
    #cat-tb-header:active { cursor: grabbing; }
    #cat-tb-title { cursor: pointer; }
    #cat-tb-tabs {
      display: flex;
      border-bottom: 1px solid var(--tms-ui-border);
      padding: 0 14px;
      background: var(--tms-ui-bg-2);
    }
    .cat-tb-tab {
      background: none;
      border: none;
      color: var(--tms-ui-muted);
      padding: 8px 12px;
      cursor: pointer;
      font-size: 13px;
      border-bottom: 2px solid transparent;
      transition: all 0.2s;
    }
    .cat-tb-tab:hover { color: var(--tms-ui-fg); }
    .cat-tb-tab.active {
      color: var(--tms-ui-accent);
      border-bottom-color: var(--tms-ui-accent);
      font-weight: bold;
    }
    .cat-tb-tab-content {
      display: none;
      overflow-y: auto;
      max-height: calc(75vh - 120px);
      padding: 8px 14px;
    }
    .cat-tb-tab-content.active { display: block; }
    .cat-tb-tab-content .tms-ui-table th {
      position: sticky;
      top: 0;
    }
    .cat-tb-tab-content .tms-ui-table td {
      word-break: break-all;
    }
    .cat-tb-issue-row { cursor: pointer; }
    .cat-tb-issue-row:hover td { background: #2d4a3e !important; }
    .cat-tb-seg-num { color: #4a90d9; font-weight: bold; white-space: nowrap; }
    .cat-tb-missing { color: #e06060; }
    .cat-tb-warn { color: #d9a94e; }
    .cat-tb-copied-flash { animation: cat-tb-flash 0.6s ease; }
    @keyframes cat-tb-flash {
      0% { background: #2d4a3e; } 50% { background: #3d6a5e; } 100% { background: transparent; }
    }
    #cat-tb-status { padding: 6px 14px 10px; font-size: 11px; }
    .cat-tb-no-data { padding: 20px; text-align: center; color: var(--tms-ui-muted); }
    .cat-tb-all-good { padding: 20px; text-align: center; color: var(--tms-ui-accent); font-size: 14px; }
  `;
  document.head.appendChild(style);
  document.body.appendChild(panel);

  // ═══════════════════════════════════════
  //  UI 이벤트
  // ═══════════════════════════════════════

  // 드래그
  makeDraggable(document.getElementById('cat-tb-header'), panel);

  // 접기/펼치기
  document.getElementById('cat-tb-title').addEventListener('click', () => {
    panel.classList.toggle('collapsed');
  });

  // 탭 전환
  document.querySelectorAll('.cat-tb-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.cat-tb-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.cat-tb-tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById('cat-tb-tab-' + tab.dataset.tab).classList.add('active');
    });
  });

  // 버튼 이벤트
  document.getElementById('cat-tb-close').addEventListener('click', () => {
    panel.classList.remove('visible');
  });
  document.getElementById('cat-tb-refresh').addEventListener('click', runAll);
  document.getElementById('cat-tb-copy').addEventListener('click', copyToClipboard);

  // 단축키: Alt+B
  document.addEventListener('keydown', function (e) {
    if (!isPlainAltKey(e, 'b')) return;
    consumeShortcut(e);
    if (panel.classList.contains('visible')) {
      panel.classList.remove('visible');
    } else {
      runAll();
      panel.classList.add('visible');
    }
  }, true);

  function runAll() {
    displayList();
    displayValidation();
    displayQA();
  }
