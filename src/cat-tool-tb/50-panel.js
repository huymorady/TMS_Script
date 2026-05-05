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
        <div id="cat-tb-ai-controls">
          <div id="cat-tb-ai-row">
            <span id="cat-tb-ai-label">🤖 AI 검수</span>
            <select id="cat-tb-ai-model" class="tms-ui-select" title="모델 선택"></select>
            <button type="button" id="cat-tb-ai-run" class="tms-ui-button" title="AI 맞춤법 검수 실행">검사 실행</button>
          </div>
          <div id="cat-tb-ai-status" class="tms-ui-muted">대기 중</div>
        </div>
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

    /* ─── AI 검수 컨트롤 (v5.0) ─── */
    #cat-tb-ai-controls {
      padding: 8px 0 10px; margin-bottom: 8px;
      border-bottom: 1px solid var(--tms-ui-border);
    }
    #cat-tb-ai-row {
      display: flex; align-items: center; gap: 8px;
    }
    #cat-tb-ai-label {
      font-size: 12px; font-weight: bold; color: #a855f7;
    }
    #cat-tb-ai-model {
      flex: 1;
      cursor: pointer;
    }
    #cat-tb-ai-model:focus { outline: none; border-color: #a855f7; }
    #cat-tb-ai-run {
      background: #a855f7;
      color: #fff;
      font-weight: bold;
    }
    #cat-tb-ai-run:hover { background: #9333ea; }
    #cat-tb-ai-run:disabled {
      background: var(--tms-ui-border);
      color: var(--tms-ui-muted);
      cursor: not-allowed;
    }
    #cat-tb-ai-status {
      margin-top: 6px; font-size: 11px;
      min-height: 14px;
    }
    #cat-tb-ai-status.running { color: #d9a94e; }
    #cat-tb-ai-status.error { color: #e06060; }
    #cat-tb-ai-status.success { color: var(--tms-ui-accent); }

    /* AI 항목은 보라색 좌측 보더로 정규식과 구분 */
    .cat-tb-issue-row.ai-issue td:first-child {
      border-left: 3px solid #a855f7;
    }
    .cat-tb-ai-type { color: #c084fc; }

    /* 복원 실패 경고 */
    #cat-tb-ai-recover {
      margin-top: 8px; padding: 8px; background: #4a1c1c;
      border: 1px solid #e06060; border-radius: 4px;
      font-size: 11px; color: #ffcaca;
    }
    #cat-tb-ai-recover button {
      margin-top: 6px; background: #e06060; color: #fff;
      border: none; padding: 4px 10px; border-radius: 4px;
      cursor: pointer; font-size: 11px;
    }
    #cat-tb-ai-recover button:hover { background: #c44545; }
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
  document.getElementById('cat-tb-ai-run').addEventListener('click', runAICheck);

  // 단축키: Alt+B
  document.addEventListener('keydown', function (e) {
    if (!isPlainAltKey(e, 'b')) return;
    consumeShortcut(e);
    if (panel.classList.contains('visible')) {
      panel.classList.remove('visible');
    } else {
      runAll();
      panel.classList.add('visible');
      // AI 모델 드롭다운 첫 1회 로딩 (백그라운드)
      setupModelDropdown();
      // 미완 백업 감지 시 복원 UI 표시
      if (aiQAState.backupForRestore && !aiQAState.inProgress) {
        showRecoveryUI(aiQAState.backupForRestore);
      }
    }
  }, true);

  function runAll() {
    displayList();
    displayValidation();
    displayQA();
  }
