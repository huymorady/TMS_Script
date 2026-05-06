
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
    const reviewView = { filter: 'all', sort: 'id', compareMode: false, compareRunId: null, compareIncludeOverrides: false, lastFailedIds: [], showOnlyFailed: false, needsRender: true, hasRendered: false };
    // 로그 탭 필터/검색 상태
    const logView = { level: 'all', query: '' };
    const batchValidationView = { expanded: false, procedurePhaseKey: '' };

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
        <div class="tw-batch-validation-panel tw-hidden"></div>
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
                <button class="tw-btn tw-btn-primary tw-btn-phase1" disabled>Phase 1 실행</button>
                <button class="tw-btn tw-btn-primary tw-btn-phase2" disabled>Phase 2 실행</button>
                <button class="tw-btn tw-btn-primary tw-btn-phase3" disabled>Phase 3 실행</button>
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
                    <option value="edited">Phase 3 수정만</option>
                    <option value="kept">유지만</option>
                    <option value="overridden">직접 수정만</option>
                    <option value="placeholder">placeholder 누락</option>
                    <option value="hanja">한자 잔존</option>
                    <option value="applied">자동 적용됨</option>
                    <option value="drifted">적용 후 변경됨</option>
                    <option value="warn-charlimit">⚠ 길이 초과</option>
                    <option value="warn-order">⚠ placeholder 순서</option>
                    <option value="warn-tb">⚠ TB 용어 누락</option>
                    <option value="warn-preserve">⚠ 보존 토큰</option>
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
                <button class="tw-btn tw-btn-ghost tw-btn-review-export-csv" title="현재 run 결과를 CSV로 내려받기 (id/원문/Phase 2/Phase 3/override/final)">📥 CSV</button>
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
        // 모달 폭이 좁아지면 toolbar 압축 클래스 토글 (ResizeObserver 미지원 환경은 무시).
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
