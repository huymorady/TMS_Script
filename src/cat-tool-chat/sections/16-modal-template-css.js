
    // ========================================================================
    // §16 모달 UI (HTML 템플릿 + CSS)
    // ========================================================================
    let modalEl = null;
    let currentStringId = null;
    let currentSegment = null;
    let currentMainTab = 'chat';
    let batchRun = null;
    // 리뷰 탭 필터/정렬 상태 (메모리 only — 세션 한정)
    // 비교 모드 상태 추가 — compareMode/compareRunId 가 set 되면
    // 검토 표 대신 직전 run 비교 표가 렌더된다.
    const reviewView = { filter: 'all', sort: 'id', compareMode: false, compareRunId: null, compareIncludeOverrides: false, lastFailedIds: [], showOnlyFailed: false };
    // 로그 탭 필터/검색 상태
    const logView = { level: 'all', query: '' };

    function createModal() {
        if (modalEl) return modalEl;

        const el = document.createElement('div');
        el.id = 'tms-workflow-modal';
        el.innerHTML = `
<div class="tw-header">
    <span class="tw-title">🎮 AI 번역 워크플로우</span>
    <span class="tw-seg-info"></span>
    <span class="tw-header-right">
        <button class="tw-btn tw-btn-ghost tw-btn-settings" title="시스템 프롬프트 설정">⚙️</button>
        <button class="tw-btn tw-btn-ghost tw-btn-close" title="닫기">✕</button>
    </span>
</div>
<div class="tw-main-tabs">
    <button class="tw-main-tab active" data-tab="chat">채팅</button>
    <button class="tw-main-tab" data-tab="batch">배치 실행</button>
    <button class="tw-main-tab" data-tab="review">결과 검토</button>
    <button class="tw-main-tab" data-tab="logs">JSON/로그</button>
</div>
<div class="tw-body tw-tab-content active" data-tab-content="chat">
    <div class="tw-context-panel">
        <div class="tw-panel-title">📄 세그먼트 정보</div>
        <div class="tw-context-content tw-muted">세그먼트 정보 로딩 중…</div>
    </div>
    <div class="tw-chat-panel">
        <div class="tw-chat-messages"></div>
        <div class="tw-chat-input-wrap">
            <div class="tw-input-controls">
                <label class="tw-ctrl">
                    프롬프트:
                    <select class="tw-prompt-select tw-chat-prompt-select"></select>
                </label>
                <label class="tw-ctrl">
                    모델:
                    <select class="tw-model-select"></select>
                </label>
            </div>
            <textarea class="tw-chat-input" placeholder="번역 요청 또는 수정 지시를 입력하세요... (Ctrl+Enter 전송)"></textarea>
            <div class="tw-chat-buttons">
                <button class="tw-btn tw-btn-ghost tw-btn-reset">세션 초기화</button>
                <button class="tw-btn tw-btn-primary tw-btn-adopt" disabled>번역 채택</button>
                <button class="tw-btn tw-btn-primary tw-btn-send">전송 ▶</button>
            </div>
        </div>
    </div>
</div>
<div class="tw-batch-panel tw-tab-content" data-tab-content="batch">
    <div class="tw-batch-sidebar">
        <div class="tw-batch-header-row">
            <div class="tw-batch-heading">
                <div class="tw-panel-title">배치 실행</div>
                <div class="tw-batch-meta tw-muted">현재 페이지 수집 후 Phase 1 → 2 → 3 순서로 실행합니다.</div>
            </div>
            <div class="tw-batch-status">대기 중</div>
        </div>
        <div class="tw-batch-header-right">
            <button class="tw-btn tw-btn-ghost tw-btn-toggle-prompt-log" title="ON이면 Phase 실행마다 LLM에 전달한 prompt 본문을 run.promptLog에 누적해 로그 탭에서 확인할 수 있고, OFF는 메타만 남김 (테스트/디버깅 전용, LS 용량 주의)" data-prompt-log="0">로그 OFF</button>
            <button class="tw-btn tw-btn-ghost tw-btn-toggle-compact" title="Phase 단계와 수집/검증 카드를 접어서 표를 더 빨리 보여줍니다 (localStorage 저장)" data-compact="0">컴팩트</button>
        </div>
        <!-- 활성 run 헤더 카드 -->
        <div class="tw-batch-run-header tw-hidden"></div>
        <!-- Phase stepper -->
        <div class="tw-batch-stepper"></div>
        <!-- 수집/검증 결과 카드 (클릭 시 review 탭 필터 자동 적용) -->
        <div class="tw-batch-summary-cards"></div>
        <!-- 사용 모델/프롬프트 표시 -->
        <div class="tw-batch-config-row tw-muted"></div>
        <div class="tw-batch-warning tw-muted"></div>
        <!-- 세그먼트 미리보기는 버튼 클릭 시 오버레이로 -->
        <button type="button" class="tw-btn tw-btn-ghost tw-btn-show-segments" disabled>📋 수집 세그먼트 보기</button>
    </div>
    <div class="tw-batch-chat-panel">
        <div class="tw-batch-timeline"></div>
        <!-- 세그먼트 오버레이 (배치 패널 우측 영역 위로 떠오름) -->
        <div class="tw-batch-segments-overlay tw-hidden">
            <div class="tw-batch-segments-overlay-header">
                <span class="tw-batch-segments-overlay-title">수집 세그먼트</span>
                <button type="button" class="tw-btn tw-btn-ghost tw-btn-close-segments" title="닫기">✕</button>
            </div>
            <div class="tw-batch-segments-overlay-body tw-batch-segments"></div>
        </div>
        <div class="tw-batch-input-wrap">
            <div class="tw-input-controls">
                <label class="tw-ctrl">
                    배치 모델:
                    <select class="tw-model-select tw-batch-model-select"></select>
                </label>
            </div>
            <div class="tw-batch-actions">
                <button class="tw-btn tw-btn-primary tw-btn-batch-collect">현재 페이지 수집</button>
                <button class="tw-btn tw-btn-primary tw-btn-phase12" disabled>Phase 1 실행</button>
                <button class="tw-btn tw-btn-primary tw-btn-phase3" disabled>Phase 2 실행</button>
                <button class="tw-btn tw-btn-primary tw-btn-phase45" disabled>Phase 3 실행</button>
                <button class="tw-btn tw-btn-ghost tw-btn-batch-refetch" disabled>결과 다시 읽기</button>
                <button class="tw-btn tw-btn-danger tw-btn-batch-reset">배치 초기화</button>
            </div>
        </div>
    </div>
</div>
<div class="tw-review-panel tw-tab-content" data-tab-content="review">
    <div class="tw-panel-title">결과 검토</div>
    <div class="tw-compare-banner-bar tw-hidden">
        <span class="tw-compare-banner-text">↔ 비교 모드</span>
        <label class="tw-review-compare-overrides-label" title="비교 시 직접 수정(override)을 final에 덮어 표시 (실제 적용 결과 기준 drift)">
            <input type="checkbox" class="tw-review-compare-overrides" /> override 포함
        </label>
        <button class="tw-btn tw-btn-ghost tw-btn-review-compare-exit" title="비교 모드 종료">↩ 검토로 돌아가기</button>
    </div>
    <div class="tw-review-summary tw-muted">아직 Phase 2 결과가 없습니다.</div>
    <div class="tw-review-toolbar">
        <span class="tw-review-toolbar-group" data-group="입력">
            <button class="tw-btn tw-btn-primary tw-btn-review-apply-selected" title="체크된 행만 일괄 입력 (textarea 값 주입까지만 수행)">선택 입력</button>
            <button class="tw-btn tw-btn-ghost tw-btn-review-apply-edited" title="Phase 3에서 수정된 행만 일괄 입력">수정만 입력</button>
            <button class="tw-btn tw-btn-ghost tw-btn-review-apply-all" title="모든 행 일괄 입력">전체 입력</button>
        </span>
        <span class="tw-review-toolbar-divider"></span>
        <span class="tw-review-toolbar-group" data-group="보기">
            <label class="tw-review-filter-label">필터
                <select class="tw-review-filter">
                    <option value="all">전체</option>
                    <option value="edited">Phase4+5 수정만</option>
                    <option value="kept">유지만</option>
                    <option value="overridden">직접 수정만</option>
                    <option value="placeholder">placeholder 누락</option>
                    <option value="hanja">한자 잔존</option>
                    <option value="applied">자동 적용됨</option>
                    <option value="drifted">적용 후 변경됨</option>
                    <option value="warn-charlimit">⚠ 길이 초과</option>
                    <option value="warn-order">⚠ placeholder 순서</option>
                    <option value="warn-tb">⚠ TB 용어 누락</option>
                </select>
            </label>
            <label class="tw-review-filter-label">정렬
                <select class="tw-review-sort">
                    <option value="id">ID</option>
                    <option value="group">그룹</option>
                    <option value="state">상태</option>
                </select>
            </label>
            <button class="tw-btn tw-btn-ghost tw-btn-review-failed-toggle tw-hidden" title="직전 일괄 입력에서 실패한 ID만 보기">🔁 실패만 보기</button>
            <span class="tw-review-failed-chips tw-hidden" title="클릭하면 해당 행으로 이동"></span>
        </span>
        <span class="tw-review-apply-status tw-muted">입력은 textarea 값 주입까지만 수행합니다.</span>
        <span class="tw-review-shortcut-hint tw-muted" title="검토 표 행에 포커스가 있을 때 사용할 수 있는 단축키">⌨ ↑↓ 이동 · E 편집 · A 입력 · C 복사</span>
        <button class="tw-btn tw-btn-ghost tw-btn-review-history" title="과거 run 목록 / 내보내기 / 설정">📚 history</button>
    </div>
    <div class="tw-review-history-panel tw-hidden">
        <div class="tw-history-panel-header">
            <span class="tw-history-panel-title">📚 Run history</span>
            <span class="tw-history-panel-actions">
                <button class="tw-btn tw-btn-ghost tw-btn-review-export-json" title="현재 run 결과를 JSON으로 내려받기 (raw 제외)">📥 JSON</button>
                <button class="tw-btn tw-btn-ghost tw-btn-review-export-csv" title="현재 run 결과를 CSV로 내려받기 (id/원문/phase3/45/override/final)">📥 CSV</button>
                <span class="tw-history-divider"></span>
                <button class="tw-btn tw-btn-ghost tw-btn-review-export-overrides" title="모든 직접 수정(override)을 JSON 파일로 내보내기">⤴ override</button>
                <button class="tw-btn tw-btn-ghost tw-btn-review-import-overrides" title="JSON 파일에서 직접 수정(override) 복원">⤵ override</button>
                <input type="file" class="tw-review-import-overrides-file" accept="application/json,.json" hidden />
                <span class="tw-history-divider"></span>
                <button class="tw-btn tw-btn-ghost tw-btn-review-gc" title="현재 활성 batch run 외에 남아있는 직접 수정 데이터 정리">🧹 override 정리</button>
            </span>
        </div>
        <div class="tw-history-list"></div>
    </div>
    <div class="tw-review-table"></div>
</div>
<div class="tw-log-panel tw-tab-content" data-tab-content="logs">
    <div class="tw-log-header">
        <div class="tw-panel-title">JSON/로그</div>
        <span class="tw-log-controls">
            <select class="tw-log-level" title="레벨 필터">
                <option value="all">전체</option>
                <option value="info">INFO</option>
                <option value="success">SUCCESS</option>
                <option value="warn">WARN</option>
                <option value="error">ERROR</option>
            </select>
            <input class="tw-log-search" type="search" placeholder="로그 본문 검색…" />
            <button class="tw-btn tw-btn-ghost tw-btn-log-download" title="필터링된 로그를 .txt 파일로 다운로드">⬇ 다운로드</button>
            <button class="tw-btn tw-btn-ghost tw-btn-log-copy">📋 전체 복사</button>
        </span>
    </div>
    <pre class="tw-log-output">아직 로그가 없습니다.</pre>
</div>
<div class="tw-resize-handle"></div>
`;
        document.body.appendChild(el);
        modalEl = el;

        injectStyles();
        attachHandlers(el);
        restoreModalPosition(el);
        populateSelects(el);
        // v0.7.6 (#7): 모달 폭이 좁아지면 toolbar 압축 클래스 토글 (ResizeObserver 미지원 환경은 무시)
        try {
            if (typeof ResizeObserver !== 'undefined') {
                const NARROW_PX = 900;
                const ro = new ResizeObserver(entries => {
                    for (const entry of entries) {
                        const w = entry.contentRect ? entry.contentRect.width : entry.target.offsetWidth;
                        el.classList.toggle('tw-narrow', w > 0 && w < NARROW_PX);
                    }
                });
                ro.observe(el);
            }
        } catch (e) { /* no-op */ }

        return el;
    }

    function injectStyles() {
        if ($('#tms-workflow-styles')) return;
        const style = document.createElement('style');
        style.id = 'tms-workflow-styles';
        style.textContent = `
/* 디자인 토큰 — 색·간격을 한 곳에서 관리. 신규 컴포넌트는 var(--tw-*) 사용을 권장 */
#tms-workflow-modal {
    --tw-accent: #4ade80;
    --tw-accent-soft: rgba(74, 222, 128, 0.18);
    --tw-edit: #fbbf24;        /* 사용자 직접 수정 (✏️) */
    --tw-edit-soft: rgba(251, 191, 36, 0.16);
    --tw-warn: #facc15;        /* 길이 등 경고 */
    --tw-warn-order: #93c5fd;  /* placeholder 순서 */
    --tw-warn-tb: #f9a8d4;     /* TB 용어 */
    --tw-danger: #e74c3c;
    --tw-info: #3498db;
    --tw-success: #27ae60;
    --tw-bg-1: #1e1e1e;
    --tw-bg-2: #252525;
    --tw-bg-3: #2a2a2a;
    --tw-fg: #e0e0e0;
    --tw-muted: #888;
    --tw-border: #3a3a3a;
}
#tms-workflow-modal {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 900px;
    height: 640px;
    min-width: 600px;
    min-height: 400px;
    background: #1e1e1e;
    color: #e0e0e0;
    border: 1px solid #3a3a3a;
    border-radius: 10px;
    box-shadow: 0 20px 60px rgba(0,0,0,0.5);
    z-index: 999999;
    display: flex;
    flex-direction: column;
    container-type: inline-size;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13px;
}
#tms-workflow-modal * { box-sizing: border-box; }
.tw-header {
    display: flex; align-items: center; padding: 12px 18px;
    background: #2a2a2a; border-bottom: 1px solid #3a3a3a;
    border-radius: 10px 10px 0 0; cursor: move; user-select: none;
    flex-shrink: 0;
}
.tw-title { font-weight: 600; color: #4ade80; margin-right: 12px; }
.tw-seg-info { flex: 1; color: #888; font-size: 12px; overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap; }
.tw-header-right { display: flex; gap: 4px; }
.tw-main-tabs {
    display: flex; gap: 4px; padding: 10px 14px 0;
    background: #202020; border-bottom: 1px solid #333;
    flex-shrink: 0;
}
.tw-main-tab {
    background: transparent; color: #999; border: 1px solid transparent;
    border-bottom: none; padding: 8px 14px; border-radius: 6px 6px 0 0;
    cursor: pointer; font-size: 12px; transition: all 0.15s;
}
.tw-main-tab:hover { color: #ddd; background: #282828; }
.tw-main-tab.active {
    background: #2a2a2a; color: #4ade80; border-color: #3a3a3a;
    font-weight: 600;
}
.tw-btn {
    cursor: pointer; border: none; border-radius: 4px;
    padding: 6px 12px; font-size: 12px; transition: all 0.15s;
}
.tw-btn-ghost { background: transparent; color: #aaa; }
.tw-btn-ghost:hover { background: #3a3a3a; color: #fff; }
.tw-btn-primary { background: #4ade80; color: #000; font-weight: 500; }
.tw-btn-primary:hover:not(:disabled) { background: #22c55e; }
.tw-btn-primary:disabled { background: #3a3a3a; color: #666; cursor: not-allowed; }
.tw-body { flex: 1; display: flex; overflow: hidden; }
.tw-tab-content { flex: 1; overflow: hidden; display: none; }
.tw-tab-content.active { display: flex; }
.tw-context-panel {
    width: 320px; flex-shrink: 0; padding: 16px;
    border-right: 1px solid #3a3a3a; overflow-y: auto;
    background: #252525;
    display: flex; flex-direction: column; gap: 14px;
}
.tw-panel-title { font-weight: 600; color: #4ade80; margin: 0 0 4px; font-size: 12px;
    padding-bottom: 8px; border-bottom: 1px solid #333; }
.tw-context-content { font-size: 12px; line-height: 1.55; word-break: break-word; }
.tw-muted { color: #888; }
.tw-context-section { margin: 0 0 14px; display: flex; flex-direction: column; gap: 6px; }
.tw-context-section:last-child { margin-bottom: 0; }
.tw-context-label { color: #4ade80; font-size: 10px; font-weight: 600;
    text-transform: uppercase; letter-spacing: 0.5px; margin: 0; }
.tw-context-value { background: #1a1a1a; padding: 8px 10px; border-radius: 4px; color: #ddd;
    white-space: pre-wrap; word-break: break-word; line-height: 1.5; }
.tw-chat-panel { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.tw-chat-messages { flex: 1; overflow-y: auto; padding: 18px; }
.tw-msg { margin-bottom: 16px; max-width: 90%; word-wrap: break-word; }
.tw-msg-user { margin-left: auto; }
.tw-msg-ai { margin-right: auto; }
.tw-msg-role { font-size: 11px; color: #888; margin-bottom: 4px; }
.tw-msg-user .tw-msg-role { text-align: right; }
.tw-msg-content { padding: 12px 16px; border-radius: 8px; white-space: pre-wrap;
    line-height: 1.55; }
.tw-msg-user .tw-msg-content { background: #2563eb; color: #fff; }
.tw-msg-ai .tw-msg-content { background: #2a2a2a; color: #e0e0e0; border: 1px solid #3a3a3a; }
.tw-msg-system .tw-msg-content { background: transparent; color: #888; font-style: italic;
    text-align: center; padding: 4px; font-size: 11px; }
.tw-msg-system { max-width: 100%; }
.tw-msg-progress { color: #fbbf24; }
/* AI 메시지 인라인 액션 버튼 */
.tw-msg-actions { display: flex; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
.tw-msg-progress .tw-msg-actions { display: none; }
.tw-msg-action {
    background: transparent; color: #94a3b8; border: 1px solid #3a3a3a;
    border-radius: 4px; padding: 3px 8px; font-size: 11px; cursor: pointer;
    transition: all 0.12s ease;
}
.tw-msg-action:hover { background: #2a2a2a; color: #e0e0e0; border-color: #4ade80; }
.tw-msg-action-apply:hover { color: #4ade80; }
/* v0.7.8 (#3): chat seed 메시지의 (run xxx) 클릭 가능 태그 */
.tw-chat-runid-tag {
    display: inline-block;
    margin: 0 4px;
    padding: 0 6px;
    border-radius: 8px;
    background: #2a3140;
    color: #93c5fd;
    text-decoration: none;
    font-size: 11px;
    border: 1px solid #3a4660;
    cursor: pointer;
}
.tw-chat-runid-tag:hover { background: #344056; color: #cfe5ff; border-color: #4ade80; }
.tw-chat-input-wrap { padding: 14px 16px; border-top: 1px solid #3a3a3a;
    background: #252525; flex-shrink: 0; }
.tw-input-controls { display: flex; gap: 14px; margin-bottom: 10px; font-size: 12px; color: #aaa; }
.tw-ctrl { display: flex; align-items: center; gap: 6px; }
.tw-prompt-select, .tw-model-select {
    background: #1a1a1a; color: #e0e0e0; border: 1px solid #3a3a3a;
    padding: 5px 8px; border-radius: 4px; font-size: 12px; min-width: 140px;
}
.tw-chat-input {
    width: 100%; min-height: 70px; max-height: 180px; resize: vertical;
    background: #1a1a1a; color: #e0e0e0; border: 1px solid #3a3a3a;
    border-radius: 6px; padding: 10px 12px; font-size: 13px; font-family: inherit;
    line-height: 1.45;
}
.tw-chat-input:focus { outline: none; border-color: #4ade80; }
.tw-chat-buttons { display: flex; gap: 8px; justify-content: flex-end;
    margin-top: 12px; align-items: center; }
.tw-btn-reset { margin-right: auto; }
.tw-review-panel, .tw-log-panel {
    flex-direction: column; padding: 14px; gap: 12px; background: #202020;
}
.tw-batch-panel {
    flex-direction: row; padding: 0; gap: 0; background: #202020; min-width: 0;
}
.tw-batch-sidebar {
    width: 320px; flex-shrink: 0; padding: 12px; border-right: 1px solid #3a3a3a;
    background: #252525; overflow-y: auto; display: flex; flex-direction: column; gap: 12px;
}
.tw-batch-chat-panel { flex: 1; display: flex; flex-direction: column; overflow: hidden; min-width: 0; }
.tw-batch-timeline { flex: 1; overflow-y: auto; padding: 14px; }
.tw-batch-event { margin-bottom: 14px; max-width: 92%; }
.tw-batch-event .tw-msg-role { color: #94a3b8; }
.tw-batch-event-info .tw-msg-content { background: #242a33; border-color: #334155; }
.tw-batch-event-success .tw-msg-content { background: #183225; border-color: #256d3d; }
.tw-batch-event-warn .tw-msg-content { background: #33290f; border-color: #7c5c11; color: #facc15; }
.tw-batch-event-error .tw-msg-content { background: #3a1d1d; border-color: #7f1d1d; color: #fecaca; }
.tw-batch-input-wrap {
    padding: 14px 16px; border-top: 1px solid #3a3a3a;
    background: #252525; flex-shrink: 0;
}
.tw-batch-header-row { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
.tw-batch-heading { min-width: 0; flex: 1 1 auto; }
.tw-batch-heading .tw-panel-title { line-height: 1.25; }
.tw-batch-meta { margin-top: 3px; line-height: 1.35; }
.tw-batch-status {
    padding: 5px 10px; border: 1px solid #3a3a3a; border-radius: 999px;
    color: #4ade80; background: #1a1a1a; font-size: 12px; white-space: nowrap;
    flex: 0 0 auto;
}
.tw-batch-card { min-width: 0; }
.tw-batch-file-info, .tw-batch-validation { white-space: pre-wrap; max-height: 150px; overflow: auto; }
.tw-batch-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.tw-batch-warning {
    color: #fbbf24; background: #2a2212; border: 1px solid #5a4214;
    border-radius: 6px; padding: 12px 14px; font-size: 11px; line-height: 1.55;
    word-break: break-word;
}
.tw-batch-warning:empty { display: none; }
/* 사용 모델/프롬프트 미니 표시 (사이드바) */
.tw-batch-config-row {
    display: flex; flex-wrap: wrap; gap: 6px 14px; font-size: 11px;
    padding: 8px 12px; border: 1px dashed var(--tw-border); border-radius: 6px;
    background: rgba(255,255,255,0.02);
}
.tw-batch-config-row:empty { display: none; }
.tw-batch-config-row .tw-batch-config-item { display: inline-flex; gap: 4px; align-items: baseline; min-width: 0; }
.tw-batch-config-row .tw-batch-config-key { color: var(--tw-muted); }
.tw-batch-config-row .tw-batch-config-val {
    color: var(--tw-fg); font-weight: 500;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px;
}
/* 세그먼트 보기 버튼 */
.tw-btn-show-segments {
    width: 100%; text-align: left; padding: 8px 10px; font-size: 12px;
    background: var(--tw-bg-2); border: 1px solid var(--tw-border); color: var(--tw-fg);
}
.tw-btn-show-segments:not(:disabled):hover { background: var(--tw-bg-3); border-color: var(--tw-accent); }
.tw-btn-show-segments:disabled { opacity: 0.5; cursor: not-allowed; }
/* 세그먼트 오버레이 (chat-panel 위로 떠오름) */
.tw-batch-chat-panel { position: relative; }
.tw-batch-segments-overlay {
    position: absolute; inset: 0; z-index: 20;
    display: flex; flex-direction: column;
    background: rgba(20, 20, 20, 0.97);
    border-left: 1px solid var(--tw-border);
}
.tw-batch-segments-overlay-header {
    display: flex; align-items: center; justify-content: space-between;
    padding: 10px 14px; border-bottom: 1px solid var(--tw-border);
    background: var(--tw-bg-2);
}
.tw-batch-segments-overlay-title { font-weight: 600; color: var(--tw-fg); }
.tw-btn-close-segments {
    width: 28px; height: 28px; padding: 0; border-radius: 50%;
    background: transparent; border: 1px solid var(--tw-border); color: var(--tw-muted);
    cursor: pointer; font-size: 14px;
}
.tw-btn-close-segments:hover { background: var(--tw-bg-3); color: var(--tw-fg); }
.tw-batch-segments-overlay-body {
    flex: 1; overflow: auto; padding: 14px; background: #181818;
    font-size: 12px; line-height: 1.6;
}
/* .tw-batch-segments는 v0.6.9 hotfix2부터 overlay-body 안에서만 사용됨 */
/* 활성 run 헤더 카드 — 좁은 사이드바에서도 정보 묶음이 섞이지 않게 정리 */
.tw-batch-run-header {
    display: flex; flex-direction: column; gap: 8px;
    padding: 10px 12px; border: 1px solid var(--tw-border); border-radius: 8px;
    background: linear-gradient(135deg, rgba(74,222,128,0.06) 0%, var(--tw-bg-2) 70%);
    font-size: 11px; line-height: 1.4;
}
.tw-batch-run-main {
    display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0;
}
.tw-batch-run-meta-row, .tw-batch-run-badges {
    display: flex; flex-wrap: wrap; gap: 6px 10px; min-width: 0;
}
.tw-batch-run-badges:empty { display: none; }
.tw-batch-run-header .tw-batch-run-id {
    font-family: monospace; color: var(--tw-accent); font-weight: 600;
    background: rgba(74,222,128,0.1); padding: 2px 8px; border-radius: 4px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
}
.tw-batch-run-header .tw-batch-run-meta { color: var(--tw-muted); }
.tw-batch-run-header .tw-batch-run-meta b { color: var(--tw-fg); font-weight: 500; }
.tw-batch-run-header .tw-batch-run-stamp {
    margin-left: auto; color: var(--tw-muted); font-size: 10px; white-space: nowrap;
}
.tw-batch-run-header .tw-run-categories-badge {
    background:#2a3a4a; color:#9ec1e6; padding:2px 6px; border-radius:3px; font-size:11px;
}
/* v0.7.16 (#4): run.page와 현재 URL의 page가 다를 때 경고 배지 */
.tw-batch-run-header .tw-run-page-mismatch {
    background: rgba(250,204,21,0.18); color: #facc15; border: 1px solid rgba(250,204,21,0.4);
    padding: 1px 6px; border-radius: 4px; font-size: 10px; white-space: nowrap; cursor: help;
}
/* v0.7.18 (#2): IDB 백업에서 복원된 run 배지 — Phase 재실행 불가 안내 */
.tw-batch-run-header .tw-run-restored-badge {
    background: rgba(96,165,250,0.18); color: #60a5fa; border: 1px solid rgba(96,165,250,0.4);
    padding: 1px 6px; border-radius: 4px; font-size: 10px; white-space: nowrap; cursor: help;
}
/* v0.7.24 (#C3-P0-4): currentStringId ≠ run.storageStringId 일 때 쓰기 대상 배지 */
.tw-batch-run-header .tw-run-storage-mismatch {
    background: rgba(244,114,182,0.18); color: #f472b6; border: 1px solid rgba(244,114,182,0.4);
    padding: 1px 6px; border-radius: 4px; font-size: 10px; white-space: nowrap; cursor: help;
}
/* Phase stepper — 좁은 사이드바(290px)에서도 깨지지 않게 세로 스택 */
.tw-batch-stepper {
    display: flex; align-items: stretch; gap: 0; flex-wrap: nowrap;
    padding: 0; background: transparent;
}
.tw-batch-stepper:empty { display: none; }
.tw-batch-step {
    flex: 1 1 0; min-width: 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 3px; padding: 8px 4px;
    border: 1px solid var(--tw-border);
    background: var(--tw-bg-1); color: var(--tw-muted);
    text-align: center; line-height: 1.2;
}
.tw-batch-step:not(:last-child) { border-right: none; }
.tw-batch-step:first-child { border-top-left-radius: 6px; border-bottom-left-radius: 6px; }
.tw-batch-step:last-child { border-top-right-radius: 6px; border-bottom-right-radius: 6px; }
.tw-batch-step .tw-batch-step-icon { font-size: 14px; line-height: 1; flex-shrink: 0; }
.tw-batch-step .tw-batch-step-name {
    font-weight: 500; color: var(--tw-fg); font-size: 11px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%;
}
.tw-batch-step .tw-batch-step-detail {
    font-size: 10px; color: var(--tw-muted); white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis; max-width: 100%;
}
.tw-batch-step.tw-step-done { background: rgba(39, 174, 96, 0.10); border-color: rgba(39, 174, 96, 0.4); }
.tw-batch-step.tw-step-done .tw-batch-step-name { color: var(--tw-success); }
.tw-batch-step.tw-step-warn { background: rgba(250, 204, 21, 0.08); border-color: rgba(250, 204, 21, 0.4); }
.tw-batch-step.tw-step-warn .tw-batch-step-name { color: var(--tw-warn); }
.tw-batch-step.tw-step-fail { background: rgba(231, 76, 60, 0.10); border-color: rgba(231, 76, 60, 0.4); }
.tw-batch-step.tw-step-fail .tw-batch-step-name { color: var(--tw-danger); }
.tw-batch-step.tw-step-busy { background: rgba(52, 152, 219, 0.10); border-color: rgba(52, 152, 219, 0.4); }
.tw-batch-step.tw-step-busy .tw-batch-step-name { color: var(--tw-info); }
/* v0.7.1: 실행 중 phase의 아이콘을 회전시켜 작업 중임을 시각적으로 표시 */
@keyframes tw-batch-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.tw-batch-step-icon-spin { display: inline-block; animation: tw-batch-spin 1.2s linear infinite; transform-origin: center; }
/* v0.7.0 G1-b 보강: fail/warn step은 클릭 가능 (로그 탭으로 점프) */
.tw-batch-step.tw-step-actionable { cursor: pointer; transition: filter 0.12s ease; }
.tw-batch-step.tw-step-actionable:hover { filter: brightness(1.25); }
/* 수집/검증 결과 카드 그리드 — 290px 사이드바에서 2열 정도 들어가게 */
.tw-batch-summary-cards {
    display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
    gap: 8px;
}
.tw-batch-summary-cards:empty { display: none; }
.tw-summary-card {
    padding: 8px 10px; border: 1px solid var(--tw-border); border-radius: 6px;
    background: var(--tw-bg-2); display: flex; flex-direction: column; gap: 2px;
    min-height: 56px; transition: transform 0.08s ease, border-color 0.12s ease;
    min-width: 0;
}
.tw-summary-card.tw-summary-clickable { cursor: pointer; }
.tw-summary-card.tw-summary-clickable:hover { border-color: var(--tw-accent); transform: translateY(-1px); }
.tw-summary-card .tw-summary-label { font-size: 10px; color: var(--tw-muted); text-transform: uppercase; letter-spacing: 0.3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tw-summary-card .tw-summary-value { font-size: 15px; font-weight: 600; color: var(--tw-fg); line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tw-summary-card .tw-summary-sub { font-size: 10px; color: var(--tw-muted); margin-top: 1px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tw-summary-card.tw-summary-ok .tw-summary-value { color: var(--tw-success); }
.tw-summary-card.tw-summary-warn .tw-summary-value { color: var(--tw-warn); }
.tw-summary-card.tw-summary-fail .tw-summary-value { color: var(--tw-danger); }
.tw-summary-card.tw-summary-info .tw-summary-value { color: var(--tw-info); }
.tw-review-summary { flex-shrink: 0; }
/* v0.7.3: 결과 검토 요약을 칩으로 시각화 */
.tw-review-summary.tw-review-summary-chips {
    display: flex; flex-wrap: wrap; gap: 6px; align-items: center;
    padding: 4px 0; font-size: 12px;
}
.tw-summary-chip {
    display: inline-flex; align-items: center; gap: 4px;
    padding: 3px 9px; border-radius: 999px;
    border: 1px solid var(--tw-border); background: var(--tw-bg-2);
    color: var(--tw-fg); white-space: nowrap; line-height: 1.3;
}
.tw-summary-chip b { font-weight: 600; }
.tw-summary-chip .tw-summary-chip-label { color: var(--tw-muted); font-size: 11px; }
.tw-summary-chip-info { background: rgba(52, 152, 219, 0.10); border-color: rgba(52, 152, 219, 0.35); }
.tw-summary-chip-info b { color: var(--tw-info); }
.tw-summary-chip-edit { background: var(--tw-edit-soft); border-color: rgba(251, 191, 36, 0.4); }
.tw-summary-chip-edit b { color: var(--tw-edit); }
.tw-summary-chip-ok { background: rgba(39, 174, 96, 0.10); border-color: rgba(39, 174, 96, 0.4); }
.tw-summary-chip-ok b { color: var(--tw-success); }
.tw-summary-chip-warn { background: rgba(250, 204, 21, 0.08); border-color: rgba(250, 204, 21, 0.45); }
.tw-summary-chip-warn b { color: var(--tw-warn); }
.tw-summary-chip-fail { background: rgba(231, 76, 60, 0.10); border-color: rgba(231, 76, 60, 0.4); }
.tw-summary-chip-fail b { color: var(--tw-danger); }
.tw-summary-chip-muted { background: transparent; border-color: var(--tw-border); }
.tw-summary-chip-muted b { color: var(--tw-muted); }
.tw-summary-chip-filter { background: rgba(74, 222, 128, 0.10); border-color: rgba(74, 222, 128, 0.4); cursor: pointer; }
.tw-summary-chip-filter b { color: var(--tw-success); }
.tw-summary-divider { width: 1px; height: 14px; background: var(--tw-border); margin: 0 2px; }
.tw-review-toolbar {
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
    padding: 10px; border: 1px solid #333; border-radius: 8px;
    background: linear-gradient(135deg, #202820 0%, #181818 70%);
}
.tw-review-apply-status { margin-left: auto; font-size: 12px; }
/* 일괄 입력 실패 ID 칩 */
.tw-review-failed-chips { display: inline-flex; flex-wrap: wrap; gap: 4px; align-items: center; max-width: 360px; }
.tw-review-failed-chip {
    display: inline-flex; align-items: center; padding: 2px 8px; border-radius: 9999px;
    font-size: 11px; font-weight: 500; line-height: 1.4; cursor: pointer;
    background: rgba(231, 76, 60, 0.18); color: #fca5a5; border: 1px solid rgba(231, 76, 60, 0.45);
}
.tw-review-failed-chip:hover { background: rgba(231, 76, 60, 0.32); color: #fff; }
.tw-btn-review-failed-toggle.tw-active { background: var(--tw-danger); color: #fff; border-color: var(--tw-danger); }
.tw-review-row.tw-review-row-flash { animation: tw-row-flash 1.6s ease-out; }
@keyframes tw-row-flash {
    0% { background: rgba(251, 191, 36, 0.45); }
    100% { background: transparent; }
}
/* 필터/정렬 컨트롤 */
.tw-review-filter-group { display: flex; gap: 8px; align-items: center; }
.tw-review-filter-label { display: flex; align-items: center; gap: 4px; font-size: 12px; color: #aaa; }
.tw-review-filter, .tw-review-sort {
    background: #1a1a1a; color: #e0e0e0; border: 1px solid #3a3a3a;
    padding: 3px 6px; border-radius: 4px; font-size: 12px;
}
/* phase3 ↔ phase4+5 단어 단위 diff */
.tw-diff-add { background: rgba(74, 222, 128, 0.18); color: #86efac; border-radius: 2px; padding: 0 2px; }
.tw-diff-del { background: rgba(248, 113, 113, 0.18); color: #fca5a5; text-decoration: line-through; border-radius: 2px; padding: 0 2px; opacity: 0.85; }
/* warn-only chip (final 셀에 부착) — 클릭 시 행 스크롤/flash */
.tw-review-warn-row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.tw-review-warn-chip {
    display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 9999px;
    font-size: 11px; font-weight: 500; line-height: 1.4; cursor: pointer;
    background: rgba(250, 204, 21, 0.14); color: #fde047; border: 1px solid rgba(250, 204, 21, 0.35);
    transition: filter 0.12s ease;
}
.tw-review-warn-chip:hover { filter: brightness(1.25); }
.tw-review-warn-chip.tw-review-warn-tb { background: rgba(244, 114, 182, 0.14); color: #f9a8d4; border-color: rgba(244, 114, 182, 0.35); }
.tw-review-warn-chip.tw-review-warn-order { background: rgba(96, 165, 250, 0.14); color: #93c5fd; border-color: rgba(96, 165, 250, 0.35); }
.tw-review-table {
    flex: 1; overflow: auto; border: 1px solid #333; border-radius: 10px; background: #151515;
}
.tw-review-row {
    display: grid; grid-template-columns: 34px 78px 54px minmax(120px, 0.8fr) minmax(130px, 0.95fr) minmax(120px, 0.85fr) minmax(150px, 1fr) 178px;
    gap: 10px; padding: 12px 14px; border-bottom: 1px solid #303030; align-items: start;
}
.tw-review-row:last-child { border-bottom: none; }
.tw-review-head { color: #4ade80; font-weight: 600; background: #202020; position: sticky; top: 0; z-index: 1; }
/* 기본 셀은 normal whitespace, 텍스트 보존이 필요한 셀만 pre-wrap */
.tw-review-cell { word-break: break-word; line-height: 1.45; }
.tw-review-cell.tw-review-text { white-space: pre-wrap; }
.tw-review-row:not(.tw-review-head):hover { background: #1d241f; }
.tw-review-check { display: flex; align-items: center; justify-content: center; }
.tw-review-select, .tw-review-select-all { accent-color: #4ade80; }
.tw-review-source { color: #aaa; max-height: 90px; overflow: hidden; }
.tw-review-actions {
    display: flex; flex-direction: row; flex-wrap: wrap; gap: 4px;
    align-items: center; justify-content: flex-start;
}
.tw-review-actions .tw-btn {
    width: auto; min-width: 0; padding: 4px 8px; font-size: 12px; line-height: 1.3;
}
.tw-review-flag-chip {
    display: inline-block; padding: 2px 7px; border-radius: 10px;
    font-size: 10px; line-height: 1.4; background: #25304a; color: #cbd5e1; border: 1px solid #334155;
    white-space: nowrap; align-self: flex-start;
}
/* revision 텍스트와 함께 표시될 때만 윗 여백 */
.tw-review-text + .tw-review-flag-chip { margin-top: 4px; }
.tw-review-flag-chip.tw-review-flag-keep { background: #1f2a1f; color: #86efac; border-color: #2f4a32; }
/* "직접 수정" 의미는 amber(--tw-edit)로 통일 (✏️ chip / button / badge 공통 톤) */
.tw-review-flag-chip.tw-review-flag-edit { background: var(--tw-edit-soft); color: var(--tw-edit); border-color: rgba(251, 191, 36, 0.4); }
/* 적용 자동화 배지 (renderReviewTable의 appliedBadge 대상). 기존엔 룰 없음 — 토큰 톤으로 정의 */
.tw-review-applied-badge {
    margin-left: 6px; font-size: 11px; opacity: 0.85; cursor: help;
    color: var(--tw-info);
}
/* override 되어 있을 때 ✏️ 액션 버튼 강조 (주변 chip과 같은 amber) */
.tw-review-row[data-has-override="1"] .tw-btn-edit-final {
    color: var(--tw-edit); border-color: rgba(251, 191, 36, 0.4);
}
.tw-review-final-wrap { display: flex; flex-direction: column; gap: 4px; }
.tw-review-final-edit { display: flex; flex-direction: column; gap: 6px; }
.tw-review-final-edit textarea {
    width: 100%; min-height: 64px; resize: vertical; box-sizing: border-box;
    background: #0f1612; color: #e6e6e6; border: 1px solid #4ade80; border-radius: 6px;
    padding: 6px 8px; font-size: 12px; line-height: 1.45; font-family: inherit;
}
.tw-review-edit-buttons { display: flex; gap: 4px; }
.tw-review-edit-buttons .tw-btn { padding: 3px 8px; font-size: 11px; }
.tw-review-chat-badge {
    margin-left: 6px; font-size: 11px; opacity: 0.85;
    cursor: help;
}
.tw-log-output {
    flex: 1; margin: 0; overflow: auto; white-space: pre-wrap; word-break: break-word;
    background: #181818; border: 1px solid #333; border-radius: 6px; padding: 10px;
    color: #ddd; font-size: 12px; line-height: 1.5;
}
.tw-log-header {
    display: flex; align-items: center; justify-content: space-between;
    gap: 8px; flex-shrink: 0;
}
/* 로그 필터/검색/다운로드 컨트롤 */
.tw-log-controls { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.tw-log-controls .tw-log-level,
.tw-log-controls .tw-log-search {
    background: var(--tw-bg-2); color: var(--tw-fg);
    border: 1px solid var(--tw-border); border-radius: 4px;
    padding: 3px 6px; font-size: 12px;
}
.tw-log-controls .tw-log-search { width: 160px; }
.tw-log-controls .tw-log-search:focus,
.tw-log-controls .tw-log-level:focus { outline: none; border-color: var(--tw-accent); }
/* 검토 툴바 구분선 */
.tw-review-toolbar-divider {
    display: inline-block; width: 1px; height: 18px; background: var(--tw-border);
    margin: 0 4px; align-self: center;
}
.tw-review-compare-select {
    background: var(--tw-bg-2); color: var(--tw-fg);
    border: 1px solid var(--tw-border); border-radius: 4px;
    padding: 3px 6px; font-size: 12px; max-width: 220px;
}
/* 비교 모드 표 */
.tw-compare-banner {
    margin: 4px 0 8px; padding: 6px 10px; border-radius: 6px;
    background: var(--tw-accent-soft); color: var(--tw-accent);
    border: 1px solid rgba(74, 222, 128, 0.35); font-size: 12px;
}
.tw-compare-table { display: flex; flex-direction: column; gap: 6px; padding: 4px 0; overflow: auto; }
.tw-compare-row {
    display: grid; grid-template-columns: 70px 1.4fr 1.6fr 1.6fr 90px;
    gap: 8px; padding: 8px 10px; border: 1px solid var(--tw-border);
    border-radius: 6px; background: var(--tw-bg-2); font-size: 12px;
}
.tw-compare-row.tw-compare-head { background: var(--tw-bg-3); color: var(--tw-accent); font-weight: 600; }
.tw-compare-row.tw-compare-changed { border-color: var(--tw-edit); }
.tw-compare-row.tw-compare-only { border-color: var(--tw-info); }
.tw-compare-cell { word-break: break-word; }
.tw-compare-status {
    display: inline-block; padding: 2px 7px; border-radius: 10px;
    font-size: 10px; line-height: 1.4; white-space: nowrap;
}
.tw-compare-status-same { background: #1f2a1f; color: #86efac; border: 1px solid #2f4a32; }
.tw-compare-status-changed { background: var(--tw-edit-soft); color: var(--tw-edit); border: 1px solid rgba(251, 191, 36, 0.4); }
.tw-compare-status-only { background: rgba(52, 152, 219, 0.18); color: #93c5fd; border: 1px solid rgba(52, 152, 219, 0.4); }
/* v0.7.0 G1-c: history 패널 — 같은 file의 과거 run 목록 (v0.7.2: 라벨 수정 + 비교 액션) */
.tw-review-history-panel {
    margin: 6px 0; padding: 6px;
    border: 1px solid var(--tw-border); border-radius: 6px;
    background: var(--tw-bg-2); max-height: 280px; overflow: auto;
}
.tw-history-row {
    display: grid; grid-template-columns: 130px minmax(180px, 1.2fr) 110px 50px minmax(280px, 2fr);
    gap: 8px; padding: 5px 8px; align-items: center; font-size: 12px;
    border-bottom: 1px solid var(--tw-border);
}
.tw-history-row:last-child { border-bottom: none; }
.tw-history-row.tw-history-active { background: rgba(74, 222, 128, 0.08); }
.tw-history-row.tw-history-comparing { background: rgba(52, 152, 219, 0.10); }
.tw-history-row.tw-history-head { font-weight: 600; color: var(--tw-accent); border-bottom: 1px solid var(--tw-border); }
.tw-history-row > div { word-break: break-all; }
.tw-history-row .tw-history-status { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tw-history-row .tw-history-name { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.tw-history-row .tw-history-name-text { font-weight: 500; color: var(--tw-fg); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tw-history-row .tw-history-runid { font-size: 10px; color: var(--tw-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tw-history-row .tw-history-badge { display: inline-block; padding: 1px 5px; margin-left: 4px; font-size: 10px; border-radius: 3px; background: rgba(74, 222, 128, 0.18); color: var(--tw-success); }
.tw-history-row .tw-history-badge.tw-history-badge-compare { background: rgba(52, 152, 219, 0.18); color: var(--tw-info); }
.tw-history-actions { display: flex; gap: 4px; flex-wrap: nowrap; justify-content: flex-end; }
.tw-history-actions .tw-btn { padding: 2px 7px; font-size: 11px; white-space: nowrap; }
.tw-history-empty { padding: 12px; text-align: center; color: var(--tw-muted, #888); font-size: 12px; }
/* v0.7.4: history 패널 헤더 (데이터/override 운용 그룹 이주) */
.tw-history-panel-header {
    display: flex; align-items: center; justify-content: space-between;
    gap: 8px; flex-wrap: wrap; padding: 4px 6px 8px;
    border-bottom: 1px solid var(--tw-border); margin-bottom: 6px;
}
.tw-history-panel-title { font-weight: 600; color: var(--tw-accent); font-size: 12px; }
.tw-history-panel-actions { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }
.tw-history-panel-actions .tw-btn { padding: 3px 8px; font-size: 11px; white-space: nowrap; }
.tw-history-divider {
    display: inline-block; width: 1px; height: 14px; background: var(--tw-border); margin: 0 3px;
}
.tw-history-list { display: block; }
/* v0.7.4: 비교 모드 banner (toolbar 외 상단에 고정 표시) */
.tw-compare-banner-bar {
    display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
    margin: 4px 0 6px; padding: 6px 10px; border-radius: 6px;
    background: var(--tw-accent-soft); border: 1px solid rgba(74, 222, 128, 0.35);
    font-size: 12px;
}
.tw-compare-banner-bar .tw-compare-banner-text { color: var(--tw-accent); font-weight: 600; }
.tw-compare-banner-bar .tw-review-filter-label { margin-left: auto; color: var(--tw-fg); }
.tw-compare-banner-bar .tw-btn { padding: 3px 10px; font-size: 12px; }
/* v0.7.4: toolbar 그룹화 (입력 / 보기 / 운용) */
.tw-review-toolbar-group {
    display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap;
}
.tw-btn-review-history { margin-left: 0; }
@container (max-width: 760px) {
    .tw-context-panel { width: 260px; }
    .tw-batch-panel { flex-direction: column; }
    .tw-batch-sidebar {
        width: 100%; max-height: 240px; border-right: none; border-bottom: 1px solid #3a3a3a;
    }
    .tw-batch-event { max-width: 100%; }
    .tw-input-controls { flex-direction: column; align-items: stretch; }
    .tw-ctrl { align-items: flex-start; flex-direction: column; }
    .tw-prompt-select, .tw-model-select { width: 100%; }
    .tw-review-toolbar { align-items: stretch; }
    .tw-review-apply-status { width: 100%; margin-left: 0; }
    .tw-review-row {
        grid-template-columns: minmax(0, 1fr);
        gap: 6px; padding: 12px; margin: 10px;
        border: 1px solid #303030; border-radius: 10px;
        background: #181818;
    }
    .tw-review-head { display: none; }
    .tw-review-cell {
        display: grid; grid-template-columns: 82px minmax(0, 1fr);
        gap: 8px; align-items: start;
    }
    .tw-review-cell::before {
        content: attr(data-label);
        color: #4ade80; font-size: 11px; font-weight: 700;
    }
    .tw-review-check { justify-content: flex-start; }
    .tw-review-check::before { content: "선택"; }
    .tw-review-source { max-height: none; }
    .tw-review-actions { flex-direction: row; align-items: center; flex-wrap: wrap; }
    .tw-review-actions .tw-btn { width: auto; }
}
@media (max-width: 760px) {
    #tms-workflow-modal { min-width: 420px; }
    .tw-main-tabs { overflow-x: auto; }
    .tw-review-head { display: none; }
    .tw-review-row { grid-template-columns: minmax(0, 1fr); }
}
.tw-resize-handle {
    position: absolute; right: 0; bottom: 0; width: 16px; height: 16px;
    cursor: nwse-resize;
    background: linear-gradient(135deg, transparent 50%, #555 50%, #555 60%, transparent 60%, transparent 70%, #555 70%, #555 80%, transparent 80%);
}
.tw-hidden { display: none !important; }

/* 시스템 프롬프트 편집 오버레이 */
.tw-settings-overlay {
    position: absolute; inset: 0; background: rgba(0,0,0,0.85); z-index: 10;
    display: flex; align-items: center; justify-content: center;
    border-radius: 10px;
}
.tw-settings-panel {
    width: 92%; height: 85%; background: #1e1e1e; border: 1px solid #4ade80;
    border-radius: 8px; padding: 16px; display: flex; flex-direction: column;
}
.tw-settings-header { display: flex; align-items: center; margin-bottom: 12px; gap: 8px; }
.tw-settings-header-title { font-weight: 600; color: #4ade80; }
.tw-settings-tabs { display: flex; gap: 4px; flex: 1; margin-left: 16px; }
.tw-settings-tab {
    background: transparent; color: #888; border: 1px solid transparent;
    padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 12px;
    transition: all 0.15s;
}
.tw-settings-tab:hover { color: #ccc; background: #252525; }
.tw-settings-tab.active { background: #2a2a2a; color: #4ade80; border-color: #4ade80; }
.tw-settings-content { flex: 1; display: flex; gap: 12px; overflow: hidden; }
.tw-settings-tab-prompts { flex-direction: column; }
.tw-settings-prompt-body { flex: 1; display: flex; gap: 12px; overflow: hidden; min-height: 0; }
.tw-settings-list { width: 200px; background: #252525; border-radius: 6px; padding: 8px;
    overflow-y: auto; }
.tw-settings-list-item {
    padding: 6px 10px; cursor: pointer; border-radius: 4px; margin-bottom: 2px;
    font-size: 12px; color: #ccc;
    display: flex; align-items: center; gap: 6px;
}
.tw-settings-list-item:hover { background: #2a2a2a; }
.tw-settings-list-item.active { background: #4ade80; color: #000; font-weight: 500; }
.tw-prompt-list-name {
    flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.tw-prompt-badges {
    display: inline-flex; gap: 2px; flex-shrink: 0; font-size: 11px;
}
.tw-prompt-badge {
    display: inline-block; line-height: 1;
}
.tw-settings-editor { flex: 1; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.tw-prompt-header-row { display: flex; gap: 8px; align-items: center; }
.tw-prompt-name {
    flex: 1; background: #1a1a1a; color: #e0e0e0; border: 1px solid #3a3a3a;
    padding: 6px 10px; border-radius: 4px; font-size: 13px;
}
.tw-prompt-content {
    flex: 1; background: #1a1a1a; color: #e0e0e0; border: 1px solid #3a3a3a;
    padding: 10px; border-radius: 4px; font-size: 12px; font-family: monospace;
    resize: none; line-height: 1.5;
}
.tw-settings-buttons { display: flex; gap: 8px; margin-top: 8px; }
.tw-btn-danger { background: #dc2626; color: #fff; }
.tw-btn-danger:hover:not(:disabled) { background: #b91c1c; }

/* v0.7.5: 자체 confirm 모달 */
.tw-confirm-overlay {
    position: fixed; inset: 0; z-index: 2147483647;
    background: rgba(0,0,0,0.55);
    display: flex; align-items: center; justify-content: center;
    font-family: system-ui, -apple-system, sans-serif;
}
.tw-confirm-dialog {
    background: #2a2a2a; color: #e0e0e0;
    border: 1px solid #3a3a3a; border-radius: 8px;
    min-width: 320px; max-width: 520px;
    padding: 20px 22px;
    box-shadow: 0 10px 40px rgba(0,0,0,0.5);
}
.tw-confirm-dialog.tw-confirm-danger { border-color: #dc2626; }
.tw-confirm-title {
    font-size: 14px; font-weight: 600;
    color: #4ade80; margin-bottom: 12px;
}
.tw-confirm-dialog.tw-confirm-danger .tw-confirm-title { color: #f87171; }
.tw-confirm-message {
    font-size: 13px; line-height: 1.55;
    white-space: pre-wrap; word-break: break-word;
    margin-bottom: 18px; color: #d0d0d0;
}
.tw-confirm-buttons {
    display: flex; justify-content: flex-end; gap: 8px;
}
.tw-confirm-buttons .tw-btn { min-width: 72px; }

/* v0.7.5: 검토 표 행 키보드 포커스 */
.tw-review-row[tabindex="0"] { outline: none; }
.tw-review-row[tabindex="0"]:focus,
.tw-review-row.tw-review-row-focused {
    box-shadow: inset 3px 0 0 #4ade80, inset 0 0 0 1px rgba(74,222,128,0.35);
    background: rgba(74,222,128,0.05);
}
.tw-review-shortcut-hint {
    font-size: 11px; opacity: 0.7; padding: 0 4px;
}

/* 세션 관리 탭 */
.tw-session-stats, .tw-session-actions, .tw-session-info {
    background: #252525; border-radius: 6px; padding: 14px;
}
.tw-stat-title { font-weight: 600; color: #4ade80; margin-bottom: 10px; font-size: 13px; }
.tw-stat-body { display: flex; flex-direction: column; gap: 6px; }
.tw-stat-row { display: flex; justify-content: space-between; font-size: 13px; padding: 4px 0; }
.tw-stat-label { color: #888; }
.tw-stat-value { color: #e0e0e0; font-weight: 500; }
.tw-session-buttons { display: flex; flex-wrap: wrap; gap: 8px; }
.tw-session-info-body { font-size: 12px; color: #aaa; line-height: 1.7; }
.tw-stat-hint { font-size: 11px; color: #888; margin-top: 8px; font-style: italic; }

/* v0.7.9: 워크스페이스 관리 (run/override/IDB slot 표) */
.tw-ws-section-head {
    display: flex; justify-content: space-between; align-items: center;
    margin-bottom: 10px;
}
.tw-ws-section-head .tw-stat-title { margin-bottom: 0; }
.tw-ws-section-head-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.tw-ws-table {
    width: 100%; border-collapse: collapse; font-size: 12px;
    background: #1f1f1f; border: 1px solid #333; border-radius: 4px;
    overflow: hidden;
}
.tw-ws-table th, .tw-ws-table td {
    padding: 6px 8px; text-align: left; border-bottom: 1px solid #2c2c2c;
}
.tw-ws-table th {
    background: #2a2a2a; color: #888; font-weight: 600;
    font-size: 11px; text-transform: uppercase; letter-spacing: 0.4px;
}
.tw-ws-table tr:last-child td { border-bottom: none; }
.tw-ws-table tr:hover td { background: #262626; }
.tw-ws-table tr.tw-ws-row-active td { background: rgba(74,222,128,0.08); }
.tw-ws-table tr.tw-ws-row-active td:first-child { border-left: 2px solid #4ade80; }
.tw-ws-table tr.tw-ws-row-orphan td { color: #fbbf24; }
.tw-ws-table .tw-ws-actions {
    display: flex; gap: 4px; flex-wrap: nowrap; align-items: center;
    justify-content: flex-start;
}
.tw-ws-table .tw-ws-actions .tw-btn {
    padding: 2px 6px; font-size: 11px; min-width: 0;
    white-space: nowrap; flex: 0 0 auto;
}
/* v0.7.11 (#1): action 컬럼 정렬 — 활성/세션 버튼은 고정폭으로 자리 유지 */
.tw-ws-table .tw-btn-ws-run-activate { min-width: 56px; text-align: center; }
.tw-ws-table .tw-btn-ws-run-sessions { min-width: 44px; text-align: center; }
.tw-ws-table .tw-btn-ws-run-export,
.tw-ws-table .tw-btn-ws-run-delete { min-width: 28px; text-align: center; }
.tw-ws-table .tw-btn-ws-run-activate.is-active {
    background: rgba(74,222,128,0.15); border-color: rgba(74,222,128,0.5); color: #4ade80;
    cursor: default; opacity: 1;
}
.tw-ws-table .tw-btn-ws-run-sessions[disabled] {
    opacity: 0.35; cursor: default;
}
/* v0.7.10: export 체크박스 매트릭스 + import diff */
.tw-ws-export-matrix {
    display: flex; flex-wrap: wrap; gap: 10px 14px; padding: 8px 10px;
    background: #1a1a1a; border: 1px solid #333; border-radius: 6px; margin-bottom: 8px;
}
.tw-ws-export-matrix label {
    display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #ccc;
    cursor: pointer; user-select: none;
}
.tw-ws-export-matrix label.disabled { color: #555; cursor: not-allowed; }
.tw-ws-export-matrix input[type="checkbox"] { margin: 0; cursor: pointer; }
.tw-ws-export-matrix .tw-ws-matrix-count { color: #888; font-size: 11px; }
.tw-ws-import-diff {
    background: #1a1a1a; border: 1px solid #333; border-radius: 6px;
    padding: 8px 10px; font-size: 12px; line-height: 1.6;
    margin-top: 6px; max-width: 480px;
}
.tw-ws-import-diff-row { display: flex; justify-content: space-between; gap: 12px; }
.tw-ws-import-diff-row .label { color: #ccc; }
.tw-ws-import-diff-row .num-new { color: #4ade80; font-weight: 600; }
.tw-ws-import-diff-row .num-overwrite { color: #fbbf24; font-weight: 600; }
.tw-ws-import-diff-row .num-same { color: #666; }
.tw-ws-empty {
    padding: 20px; text-align: center; color: #666; font-size: 12px; font-style: italic;
}
.tw-ws-warn-badge {
    display: inline-block; padding: 1px 6px; font-size: 11px; font-weight: 600;
    background: rgba(251,191,36,0.15); color: #fbbf24; border-radius: 8px;
    border: 1px solid rgba(251,191,36,0.4);
}
.tw-ws-quota-bar {
    height: 6px; background: #2a2a2a; border-radius: 3px; overflow: hidden;
    margin-top: 4px;
}
.tw-ws-quota-bar-fill {
    height: 100%; background: linear-gradient(90deg, #4ade80, #facc15 70%, #ef4444);
    transition: width 0.3s;
}
/* v0.7.11: Activity ring + Danger Zone */
.tw-ws-activity-section {
    border-left: 3px solid #60a5fa; padding-left: 10px;
    background: rgba(96,165,250,0.04);
}
.tw-ws-activity-section .tw-stat-title { color: #60a5fa; }
.tw-ws-danger-section {
    border-left: 3px solid #ef4444; padding-left: 10px;
    background: rgba(239,68,68,0.04);
}
.tw-ws-activity-body {
    max-height: 320px; overflow-y: auto; background: #1a1a1a;
    border: 1px solid #2a2a2a; border-radius: 6px;
}
.tw-ws-activity-body:empty::after {
    content: '감사 로그가 비어 있습니다.';
    display: block; padding: 12px; color: #666; font-size: 12px; text-align: center;
}
.tw-ws-activity-row {
    display: grid; grid-template-columns: 130px 70px 1fr;
    gap: 8px; padding: 6px 10px; font-size: 12px;
    border-bottom: 1px solid #262626; align-items: baseline;
}
.tw-ws-activity-row:last-child { border-bottom: none; }
.tw-ws-activity-row .ts { color: #888; font-family: monospace; font-size: 11px; }
.tw-ws-activity-row .cat {
    display: inline-block; padding: 1px 6px; font-size: 10px;
    border-radius: 4px; text-align: center; text-transform: uppercase;
    background: #2a2a2a; color: #aaa;
}
.tw-ws-activity-row .cat.cat-error { background: rgba(239,68,68,0.18); color: #fca5a5; }
.tw-ws-activity-row .cat.cat-warn { background: rgba(251,191,36,0.18); color: #fbbf24; }
.tw-ws-activity-row .cat.cat-backup { background: rgba(74,222,128,0.18); color: #4ade80; }
.tw-ws-activity-row .cat.cat-restore { background: rgba(96,165,250,0.18); color: #60a5fa; }
.tw-ws-activity-row .cat.cat-prune { background: rgba(196,181,253,0.18); color: #c4b5fd; }
.tw-ws-activity-row .cat.cat-reset { background: rgba(239,68,68,0.28); color: #fca5a5; font-weight: 700; }
.tw-ws-activity-row .msg { color: #ddd; word-break: break-word; }
.tw-ws-activity-row .meta { display: block; color: #777; font-size: 10px; font-family: monospace; margin-top: 2px; }
.tw-ws-log-controls {
    display: inline-flex; gap: 4px; align-items: center;
}
.tw-ws-log-btn {
    padding: 2px 8px; font-size: 11px;
    background: #2a2a2a; color: #888; border: 1px solid #333; border-radius: 4px;
    cursor: pointer; transition: all 0.15s;
}
.tw-ws-log-btn:hover { color: #ddd; border-color: #555; }
.tw-ws-log-btn.is-active { background: rgba(74,222,128,0.18); color: #4ade80; border-color: rgba(74,222,128,0.5); }
.tw-ws-danger-section .tw-stat-title { color: #f87171; }
.tw-ws-danger-buttons {
    display: flex; flex-wrap: wrap; gap: 8px; padding: 8px 0;
}
.tw-btn-danger-zone {
    background: rgba(239,68,68,0.10); color: #fca5a5; border: 1px solid rgba(239,68,68,0.5);
}
.tw-btn-danger-zone:hover { background: rgba(239,68,68,0.20); color: #fee2e2; }
/* v0.7.11: run 행 → 세션 역방향 점프 버튼 */
.tw-ws-run-sessions-popover {
    position: absolute; z-index: 99999; max-width: 420px; min-width: 280px;
    background: #1a1a1a; border: 1px solid #444; border-radius: 6px;
    padding: 8px; font-size: 12px; box-shadow: 0 8px 24px rgba(0,0,0,0.6);
}
.tw-ws-run-sessions-popover .head {
    display: flex; justify-content: space-between; align-items: center;
    border-bottom: 1px solid #2a2a2a; padding-bottom: 6px; margin-bottom: 6px;
    color: #4ade80; font-weight: 600;
}
.tw-ws-run-sessions-popover .session-row {
    display: block; padding: 6px 4px; border-radius: 4px; cursor: pointer;
    color: #ddd; text-decoration: none; border-bottom: 1px solid #232323;
}
.tw-ws-run-sessions-popover .session-row:last-child { border-bottom: none; }
.tw-ws-run-sessions-popover .session-row:hover { background: #262626; }
.tw-ws-run-sessions-popover .session-row .sid {
    font-family: monospace; font-size: 11px; color: #60a5fa;
}
.tw-ws-run-sessions-popover .session-row .preview {
    color: #aaa; font-size: 11px; margin-top: 2px;
}

/* v0.7.6 (#4): 컴팩트 모드 — Phase stepper와 수집/검증 카드 접기 */
.tw-batch-header-right {
    display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px;
}
.tw-batch-header-right .tw-btn {
    width: 100%; justify-content: center; min-width: 0;
}
.tw-btn-toggle-compact,
.tw-btn-toggle-prompt-log {
    font-size: 11px; padding: 5px 8px; white-space: nowrap;
}
.tw-btn-toggle-compact[data-compact="1"],
.tw-btn-toggle-prompt-log[data-prompt-log="1"] {
    background: rgba(74,222,128,0.15); border-color: rgba(74,222,128,0.5); color: #4ade80;
}
.tw-batch-panel.tw-compact .tw-batch-stepper,
.tw-batch-panel.tw-compact .tw-batch-summary-cards {
    display: none !important;
}

/* v0.7.6 (#7): 좁은 모달 폭(<900px) 대응 — toolbar 압축 */
#tms-workflow-modal.tw-narrow .tw-review-toolbar { gap: 4px; row-gap: 4px; }
#tms-workflow-modal.tw-narrow .tw-review-toolbar .tw-btn { padding: 4px 7px; font-size: 11px; }
#tms-workflow-modal.tw-narrow .tw-review-toolbar-divider { display: none; }
#tms-workflow-modal.tw-narrow .tw-review-shortcut-hint { display: none; }
#tms-workflow-modal.tw-narrow .tw-review-filter-label { font-size: 11px; gap: 2px; }
#tms-workflow-modal.tw-narrow .tw-review-filter,
#tms-workflow-modal.tw-narrow .tw-review-sort { font-size: 11px; padding: 2px 4px; }
#tms-workflow-modal.tw-narrow .tw-review-toolbar-group { gap: 4px; }

/* v0.7.6 (#5): 최종 후보 편집 모달 */
.tw-final-edit-overlay {
    position: fixed; inset: 0; z-index: 2147483646;
    background: rgba(0,0,0,0.55);
    display: flex; align-items: center; justify-content: center;
    font-family: system-ui, -apple-system, sans-serif;
}
.tw-final-edit-dialog {
    background: #1f1f1f; color: #e0e0e0;
    border: 1px solid #3a3a3a; border-radius: 8px;
    width: min(960px, 92vw); max-height: 86vh;
    display: flex; flex-direction: column;
    box-shadow: 0 14px 48px rgba(0,0,0,0.55);
}
.tw-final-edit-header {
    display: flex; justify-content: space-between; align-items: center;
    padding: 12px 18px; border-bottom: 1px solid #3a3a3a;
}
.tw-final-edit-title { font-size: 14px; font-weight: 600; color: #4ade80; }
.tw-final-edit-close {
    background: transparent; border: none; color: #888; font-size: 18px;
    cursor: pointer; padding: 0 6px; line-height: 1;
}
.tw-final-edit-close:hover { color: #e0e0e0; }
.tw-final-edit-body {
    display: grid; grid-template-columns: 1fr 1fr; gap: 12px;
    padding: 14px 18px; overflow: auto; flex: 1 1 auto; min-height: 0;
}
.tw-final-edit-col { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.tw-final-edit-section {
    display: flex; flex-direction: column; gap: 4px;
    background: #252525; border: 1px solid #333; border-radius: 6px;
    padding: 8px 10px;
}
.tw-final-edit-section-label {
    font-size: 11px; font-weight: 600; color: #4ade80; text-transform: uppercase;
}
.tw-final-edit-section-body {
    font-size: 13px; line-height: 1.5; white-space: pre-wrap; word-break: break-word;
    color: #d0d0d0; max-height: 180px; overflow: auto;
}
.tw-final-edit-section-body.tw-empty { color: #666; font-style: italic; }
.tw-final-edit-textarea {
    width: 100%; min-height: 220px; resize: vertical;
    background: #1a1a1a; color: #e0e0e0; border: 1px solid #3a3a3a;
    border-radius: 6px; padding: 8px 10px;
    font-family: inherit; font-size: 13px; line-height: 1.5;
    box-sizing: border-box;
}
.tw-final-edit-textarea:focus { outline: 2px solid #4ade80; outline-offset: -2px; }
.tw-final-edit-meta { font-size: 11px; color: #888; }
.tw-final-edit-footer {
    display: flex; justify-content: flex-end; gap: 8px;
    padding: 10px 18px; border-top: 1px solid #3a3a3a;
}
@media (max-width: 760px) {
    .tw-final-edit-body { grid-template-columns: 1fr; }
}

/* v0.7.39: 카테고리 가이드라인 탭 — 최종 후보 편집 모달과 동일한 카드 스타일 */
/* v0.7.47: 카드 그리드 + 인라인 확장 패널 구조로 전환 (4열 반응형). */
.tw-category-list {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    align-items: stretch;
}
@media (max-width: 1280px) { .tw-category-list { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 920px)  { .tw-category-list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px)  { .tw-category-list { grid-template-columns: 1fr; } }
/* v0.7.43: Phase 프롬프트 섹션 */
.tw-phase-prompts-section { display: flex; flex-direction: column; gap: 6px; }
.tw-phase-prompts-list { display: flex; flex-direction: column; gap: 10px; }
.tw-phase-prompt-item {
    background: #252525; border: 1px solid #333; border-radius: 6px;
    padding: 8px 10px; display: flex; flex-direction: column; gap: 6px;
}
.tw-phase-prompt-head {
    display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
    font-size: 12px; font-weight: 600; color: #4ade80;
}
.tw-phase-prompt-key { color: #888; font-weight: 400; font-size: 11px; }
.tw-phase-prompt-len { color: #888; font-weight: 400; font-size: 11px; margin-left: auto; }
.tw-phase-prompt-status { font-size: 11px; padding: 1px 6px; border-radius: 4px; }
.tw-phase-prompt-status.is-custom { background: rgba(74,222,128,0.15); color: #4ade80; }
.tw-phase-prompt-status.is-fallback { background: rgba(255,255,255,0.06); color: #888; }
.tw-phase-prompt-content {
    width: 100%; min-height: 120px; resize: vertical;
    background: #1a1a1a; color: #e0e0e0; border: 1px solid #3a3a3a;
    border-radius: 4px; padding: 6px 8px; font-family: inherit; font-size: 12px;
}
.tw-phase-prompt-content:focus { outline: 2px solid #4ade80; outline-offset: -2px; }
.tw-phase-prompt-actions { display: flex; gap: 6px; justify-content: flex-end; }
/* v0.7.45: Phase 프롬프트 미리보기 영역 (Frame + 슬롯 본문 조합 결과). 기본 숨김. */
.tw-phase-prompt-preview {
    display: none; margin-top: 4px;
    background: #141414; color: #cfcfcf; border: 1px solid #2a2a2a;
    border-radius: 4px; padding: 8px 10px;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px; line-height: 1.5; white-space: pre-wrap; word-break: break-word;
    max-height: 360px; overflow: auto;
}
.tw-phase-prompt-preview.is-open { display: block; }
.tw-phase-prompt-preview-meta { color: #888; font-size: 11px; margin-bottom: 6px; }
.tw-phase-prompts-divider { height: 1px; background: #333; margin: 8px 0; }
/* v0.7.47: 카테고리 카드 (read-only 상태 표시 + 클릭으로 편집 패널 확장) */
.tw-category-card {
    appearance: none;
    background: #252525; color: #ddd;
    border: 1px solid #333; border-radius: 6px;
    padding: 8px 10px;
    display: flex; flex-direction: column; gap: 4px;
    text-align: left; cursor: pointer; user-select: none;
    transition: border-color 0.12s ease, background 0.12s ease, transform 0.06s ease;
    min-height: 56px;
}
.tw-category-card:hover { background: #2c2c2c; border-color: #444; }
.tw-category-card:active { transform: translateY(1px); }
.tw-category-card.is-active {
    border: 2px solid #4ade80;
    padding: 7px 9px; /* border 보정 */
    background: rgba(74, 222, 128, 0.06);
}
.tw-category-card.is-empty { opacity: 0.55; }
.tw-category-card.is-expanded {
    background: #1d2a1d; border-color: #4ade80;
    box-shadow: inset 0 0 0 1px rgba(74,222,128,0.4);
}
.tw-category-card.is-hidden { display: none; }
.tw-category-card .tw-card-head {
    display: flex; align-items: baseline; gap: 6px;
    font-size: 12px; font-weight: 600;
    overflow: hidden;
}
.tw-category-card .tw-card-id { color: #888; font-weight: 400; flex: 0 0 auto; }
.tw-category-card .tw-card-name {
    flex: 1 1 auto; min-width: 0;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    color: #e8e8e8;
}
.tw-category-card.is-active .tw-card-name { color: #4ade80; }
.tw-category-card .tw-card-meta {
    display: flex; align-items: center; gap: 6px;
    font-size: 10px; color: #888;
}
.tw-category-card .tw-card-len { flex: 0 0 auto; }
.tw-category-card .tw-card-status {
    flex: 0 0 auto;
    padding: 1px 6px; border-radius: 8px;
    font-weight: 700; font-size: 9px;
    background: rgba(255,255,255,0.06); color: #aaa;
}
.tw-category-card.is-active .tw-card-status {
    background: #4ade80; color: #052e16;
}
/* v0.7.47: 인라인 확장 편집 패널 (한 번에 하나만 열림, 카드 행 아래 풀폭으로 삽입) */
.tw-category-expand {
    grid-column: 1 / -1;
    background: #1a1a1a; border: 1px solid #4ade80; border-radius: 6px;
    padding: 10px 12px;
    display: flex; flex-direction: column; gap: 8px;
}
.tw-category-expand .tw-expand-head {
    display: flex; align-items: center; gap: 8px;
    font-size: 12px; font-weight: 600; color: #4ade80;
}
.tw-category-expand .tw-expand-title { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tw-category-expand .tw-expand-len { color: #888; font-weight: 400; font-size: 11px; }
.tw-category-expand .tw-btn-card-close {
    appearance: none; background: transparent; color: #aaa;
    border: 1px solid #444; border-radius: 4px;
    padding: 2px 8px; cursor: pointer; font-size: 12px;
}
.tw-category-expand .tw-btn-card-close:hover { color: #fff; border-color: #888; }
.tw-category-content {
    width: 100%; min-height: 220px; resize: vertical;
    background: #141414; color: #e0e0e0; border: 1px solid #3a3a3a;
    border-radius: 4px; padding: 8px 10px;
    font-family: inherit; font-size: 13px; line-height: 1.5;
    box-sizing: border-box;
}
.tw-category-content::placeholder { color: #555; font-style: italic; }
.tw-category-content:focus { outline: 2px solid #4ade80; outline-offset: -2px; }

/* v0.7.40: 카테고리 가이드라인 탭 toolbar + summary 보강 */
.tw-category-toolbar {
    display: flex; align-items: center; gap: 12px; flex-wrap: wrap;
    background: #1f1f1f; border: 1px solid #333; border-radius: 6px;
    padding: 8px 12px;
}
.tw-category-master-toggle {
    display: inline-flex; align-items: center; gap: 6px;
    cursor: pointer; user-select: none;
    font-size: 12px; font-weight: 600; color: #4ade80;
    padding-right: 12px; border-right: 1px solid #333;
}
.tw-category-master-toggle input[type="checkbox"] { cursor: pointer; }
.tw-settings-tab-categories.is-disabled .tw-category-enable-text { color: #888; }
.tw-settings-tab-categories.is-disabled .tw-category-list { opacity: 0.55; }
.tw-category-stats { display: inline-flex; gap: 6px; align-items: center; }
.tw-category-actions { display: inline-flex; gap: 6px; align-items: center; margin-left: auto; flex-wrap: wrap; }
/* v0.7.47: 카테고리 검색 박스 (이름 필터) */
.tw-category-search {
    appearance: none;
    background: #1a1a1a; color: #e0e0e0; border: 1px solid #3a3a3a;
    border-radius: 4px; padding: 4px 8px;
    font-size: 12px; min-width: 180px;
}
.tw-category-search:focus { outline: 2px solid #4ade80; outline-offset: -2px; }
.tw-category-disabled-banner {
    background: rgba(248,113,113,0.08);
    border-left: 3px solid #f87171;
    padding: 6px 10px; border-radius: 4px;
    color: #f3a3a3 !important;
}
.tw-category-disabled-banner b { color: #fca5a5; }
/* v0.7.47: Phase별 토큰/글자수 라이브 미터 */
.tw-category-token-meter {
    display: flex; flex-wrap: wrap; align-items: center; gap: 10px;
    background: #1a1a1a; border: 1px solid #2a2a2a; border-radius: 4px;
    padding: 4px 10px; font-size: 11px; color: #aaa;
}
.tw-token-meter-label { color: #888; font-weight: 600; }
.tw-token-meter-cell {
    display: inline-flex; align-items: center; gap: 4px;
    padding: 1px 6px; border-radius: 3px;
    background: rgba(255,255,255,0.04);
}
.tw-token-meter-cell b { color: #4ade80; font-weight: 700; }
.tw-token-meter-cell.is-warn b { color: #f59e0b; }
.tw-token-meter-cell.is-danger b { color: #f87171; }
`;
        document.head.appendChild(style);
    }

    function populateSelects(el) {
        renderAllPromptSelects(el);
        renderAllModelSelects(el);
    }

    function renderAllPromptSelects(root = modalEl) {
        if (!root) return;
        $$('.tw-chat-prompt-select', root).forEach(selectEl => renderChatPromptSelect(selectEl));
    }

    function renderAllModelSelects(root = modalEl) {
        $$('.tw-model-select', root).forEach(selectEl => renderModelSelect(selectEl));
    }

    // v0.7.48: 채팅 드롭다운 변경 → 활성 ID 저장. 배치 동기화는 제거됨.
    function syncChatPromptSelects(promptId) {
        setActivePromptId(promptId);
        if (!modalEl) return;
        $$('.tw-chat-prompt-select', modalEl).forEach(selectEl => {
            selectEl.value = promptId;
        });
    }

    function syncModelSelects(model) {
        lsSet(LS_KEYS.MODEL, model);
        if (!modalEl) return;
        $$('.tw-model-select', modalEl).forEach(selectEl => {
            selectEl.value = model;
        });
    }

    function renderModelSelect(modelSelect) {
        if (!modelSelect) return;
        modelSelect.innerHTML = MODELS.map(m =>
            `<option value="${m}">${m}</option>`).join('');
        modelSelect.value = lsGet(LS_KEYS.MODEL, MODELS[0]);
        modelSelect.onchange = () => syncModelSelects(modelSelect.value);
    }

    function renderChatPromptSelect(selectEl) {
        if (!selectEl) return;
        const prompts = loadPrompts();
        const activeId = getActivePromptId();
        selectEl.innerHTML = prompts.map(p =>
            `<option value="${escapeHtml(String(p.id))}" ${p.id === activeId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
        ).join('');
        selectEl.onchange = () => syncChatPromptSelects(selectEl.value);
    }
