// ==UserScript==
// @name         TMS CAT Tool - 대화형 번역 워크플로우
// @namespace    https://github.com/huymorady/TMS_Script
// @version      0.8.41
// @description  Alt+Z로 대화형 AI 번역 워크플로우 모달 오픈 (TMS의 prefix_prompt_tran API 활용)
// @match        https://tms.skyunion.net/*
// @updateURL    https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-chat.user.js
// @downloadURL  https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-chat.user.js
// @run-at       document-end
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    // ========================================================================
    // 📑 모듈 ToC (v0.8.41)  —  빌드 산출물 기준 대략적 라인 범위 (편집 후 ±20줄 오차 가능)
    // ------------------------------------------------------------------------
    //   §1  상수 & 설정 (LS_KEYS, SCHEMA, BACKUP, ...)        ............  ~307
    //   §2  유틸리티 (lsGet/Set, escapeHtml, twConfirm, ...)  ............  ~529
    //   §3  Activity ring (감사 로그)                          ............  ~836
    //   §4  API 래퍼 (apiJson, maskSensitive)                  ............ ~1034
    //   §5  Batch compact workflow helpers                     ............ ~1226
    //   §6  번역 입력창 탐색 & 값 주입                         ............ ~2637
    //   §7  세션 관리 (TTL 자동 정리)                          ............ ~2779
    //   §8  IndexedDB ring 백업 (snapshots)                    ............ ~3445
    //   §9  시스템 프롬프트 관리                               ............ ~3839
    //   §10 활성 세그먼트 식별 / 통합 상태                     ............ ~4254
    //   §11 applied-from-batch 추적                            ............ ~4431
    //   §12 리뷰 override (run+id 키)                          ............ ~4635
    //   §13 batch → chat 시드 (importBatchResultToChat)        ............ ~5006
    //   §14 컨텍스트 수집 / 프롬프트 조립 (§14a/§14b)         ............ ~5100
    //   §15 Batch workflow state + prompt builders             ............ ~5190
    //   §16 모달 UI (HTML 템플릿 + CSS)                        ............ ~6015
    //   §17 이벤트 핸들러 (배치/리뷰/세션/워크스페이스)        ............ ~7506
    //   §18 모달 Show/Hide + 세그먼트 자동 감지                ........... ~10937
    //   §19 채팅 흐름                                          ........... ~11152
    //   §20 시스템 프롬프트/설정 패널 (모달 우측)              ........... ~11597
    //   §21 단축키 등록 (Alt+Z) + 디버그 export                ........... ~13380
    // ========================================================================
    // 버전 주석 정책 (v0.7.15~):
    //   - v0.7.x : 변경 맥락이 살아있을 동안 inline 유지
    //   - v0.6.x : prefix 제거 (이력은 git blame). 설명만 보존.
    //   - v0.5.x : 동일 (현재 0건)
    // ========================================================================
  const TMS_UI_THEME = Object.freeze({
    colors: Object.freeze({
      accent: "#4ade80",
      accentHover: "#22c55e",
      accentSoft: "rgba(74, 222, 128, 0.18)",
      edit: "#fbbf24",
      editSoft: "rgba(251, 191, 36, 0.16)",
      warn: "#facc15",
      danger: "#e74c3c",
      info: "#3498db",
      success: "#27ae60",
      bg1: "#1e1e1e",
      bg2: "#252525",
      bg3: "#2a2a2a",
      inputBg: "#1a1a1a",
      fg: "#e0e0e0",
      muted: "#888",
      border: "#3a3a3a",
    }),
    radius: Object.freeze({
      control: "4px",
      input: "6px",
      panel: "8px",
      modal: "10px",
      pill: "999px",
    }),
    shadow: Object.freeze({
      panel: "0 4px 20px rgba(0,0,0,0.5)",
      modal: "0 20px 60px rgba(0,0,0,0.5)",
      toast: "0 4px 12px rgba(0,0,0,0.4)",
    }),
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  });

  function buildTmsUiThemeVars(rootSelector = ".tms-ui-root") {
    return `
${rootSelector} {
  --tms-ui-accent: ${TMS_UI_THEME.colors.accent};
  --tms-ui-accent-hover: ${TMS_UI_THEME.colors.accentHover};
  --tms-ui-accent-soft: ${TMS_UI_THEME.colors.accentSoft};
  --tms-ui-edit: ${TMS_UI_THEME.colors.edit};
  --tms-ui-edit-soft: ${TMS_UI_THEME.colors.editSoft};
  --tms-ui-warn: ${TMS_UI_THEME.colors.warn};
  --tms-ui-danger: ${TMS_UI_THEME.colors.danger};
  --tms-ui-info: ${TMS_UI_THEME.colors.info};
  --tms-ui-success: ${TMS_UI_THEME.colors.success};
  --tms-ui-bg-1: ${TMS_UI_THEME.colors.bg1};
  --tms-ui-bg-2: ${TMS_UI_THEME.colors.bg2};
  --tms-ui-bg-3: ${TMS_UI_THEME.colors.bg3};
  --tms-ui-input-bg: ${TMS_UI_THEME.colors.inputBg};
  --tms-ui-fg: ${TMS_UI_THEME.colors.fg};
  --tms-ui-muted: ${TMS_UI_THEME.colors.muted};
  --tms-ui-border: ${TMS_UI_THEME.colors.border};
  --tms-ui-radius-control: ${TMS_UI_THEME.radius.control};
  --tms-ui-radius-input: ${TMS_UI_THEME.radius.input};
  --tms-ui-radius-panel: ${TMS_UI_THEME.radius.panel};
  --tms-ui-radius-modal: ${TMS_UI_THEME.radius.modal};
  --tms-ui-radius-pill: ${TMS_UI_THEME.radius.pill};
  --tms-ui-shadow-panel: ${TMS_UI_THEME.shadow.panel};
  --tms-ui-shadow-modal: ${TMS_UI_THEME.shadow.modal};
  --tms-ui-shadow-toast: ${TMS_UI_THEME.shadow.toast};
  --tms-ui-font-family: ${TMS_UI_THEME.fontFamily};
}
`.trim();
  }

  function buildTmsUiBaseStyles(options = {}) {
    const rootSelector = options.rootSelector || ".tms-ui-root";
    return `
${buildTmsUiThemeVars(rootSelector)}
.tms-ui-panel {
  background: var(--tms-ui-bg-1);
  color: var(--tms-ui-fg);
  border: 1px solid var(--tms-ui-border);
  border-radius: var(--tms-ui-radius-panel);
  box-shadow: var(--tms-ui-shadow-panel);
  font-family: var(--tms-ui-font-family);
  font-size: 13px;
  box-sizing: border-box;
}
.tms-ui-panel * {
  box-sizing: border-box;
}
.tms-ui-panel.is-visible {
  display: flex;
}
.tms-ui-panel.is-collapsed .tms-ui-panel-body {
  display: none;
}
.tms-ui-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  background: var(--tms-ui-bg-3);
  border-bottom: 1px solid var(--tms-ui-border);
  border-radius: var(--tms-ui-radius-panel) var(--tms-ui-radius-panel) 0 0;
  cursor: grab;
  user-select: none;
}
.tms-ui-panel.is-collapsed .tms-ui-panel-header {
  border-radius: var(--tms-ui-radius-panel);
  border-bottom: none;
}
.tms-ui-panel-title {
  min-width: 0;
  color: var(--tms-ui-accent);
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tms-ui-panel-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
}
.tms-ui-panel-body {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}
.tms-ui-button,
.tms-ui-icon-button {
  border: none;
  border-radius: var(--tms-ui-radius-control);
  cursor: pointer;
  font-family: inherit;
  transition: background 0.15s, border-color 0.15s, color 0.15s, opacity 0.15s;
}
.tms-ui-button {
  padding: 6px 12px;
  font-size: 12px;
  font-weight: 500;
}
.tms-ui-icon-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  background: transparent;
  color: var(--tms-ui-fg);
}
.tms-ui-icon-button:hover {
  background: var(--tms-ui-border);
  color: #fff;
}
.tms-ui-button-primary {
  background: var(--tms-ui-accent);
  color: #000;
}
.tms-ui-button-primary:hover:not(:disabled) {
  background: var(--tms-ui-accent-hover);
}
.tms-ui-button-ghost {
  background: transparent;
  color: #aaa;
  border: 1px solid var(--tms-ui-border);
}
.tms-ui-button-ghost:hover:not(:disabled) {
  background: var(--tms-ui-bg-3);
  color: var(--tms-ui-fg);
}
.tms-ui-button-danger {
  background: var(--tms-ui-danger);
  color: #fff;
}
.tms-ui-button:disabled,
.tms-ui-icon-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.tms-ui-input,
.tms-ui-select,
.tms-ui-textarea {
  background: var(--tms-ui-input-bg);
  color: var(--tms-ui-fg);
  border: 1px solid var(--tms-ui-border);
  border-radius: var(--tms-ui-radius-input);
  font-family: inherit;
  font-size: 12px;
}
.tms-ui-input,
.tms-ui-select {
  min-height: 28px;
  padding: 4px 8px;
}
.tms-ui-textarea {
  padding: 8px 10px;
  line-height: 1.5;
  resize: vertical;
}
.tms-ui-input:focus,
.tms-ui-select:focus,
.tms-ui-textarea:focus {
  outline: none;
  border-color: var(--tms-ui-accent);
}
.tms-ui-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.tms-ui-table th,
.tms-ui-table td {
  padding: 5px 8px;
  border: 1px solid var(--tms-ui-border);
  text-align: left;
}
.tms-ui-table th {
  background: var(--tms-ui-bg-3);
  color: var(--tms-ui-fg);
  font-weight: 600;
}
.tms-ui-table tr:hover td {
  background: var(--tms-ui-bg-3);
}
.tms-ui-muted {
  color: var(--tms-ui-muted);
}
.tms-ui-status-success {
  color: var(--tms-ui-success);
}
.tms-ui-status-warn {
  color: var(--tms-ui-warn);
}
.tms-ui-status-danger {
  color: var(--tms-ui-danger);
}
.tms-ui-toast {
  background: var(--tms-ui-bg-3);
  color: var(--tms-ui-fg);
  padding: 8px 18px;
  border-left: 3px solid var(--tms-ui-accent);
  border-radius: var(--tms-ui-radius-input);
  box-shadow: var(--tms-ui-shadow-toast);
  font-family: var(--tms-ui-font-family);
  font-size: 13px;
}
`.trim();
  }

  function injectTmsUiThemeStyles(styleId = "tms-ui-theme-styles", options = {}) {
    if (typeof document === "undefined") return null;
    const id = String(styleId || "tms-ui-theme-styles");
    const existing = document.getElementById(id);
    if (existing) return existing;
    const style = document.createElement("style");
    style.id = id;
    style.textContent = buildTmsUiBaseStyles(options);
    document.head.appendChild(style);
    return style;
  }

    // ========================================================================
    // §1  상수 & 설정
    // ========================================================================
    // @version 헤더와 동기화. 콘솔 banner / 진단 출력의 단일 소스.
    const SCRIPT_VERSION = '0.8.41';

    const PHASE_TAGS = Object.freeze({
        PHASE1: 'phase1',
        PHASE2: 'phase2',
        PHASE3: 'phase3',
    });

    const LS_KEYS = {
        SYSTEM_PROMPTS: 'tms_workflow_system_prompts_v1',
        ACTIVE_PROMPT_ID: 'tms_workflow_active_prompt_v1', // 시스템 프롬프트 활성 ID (채팅 탭에서만 사용; 워크플로우는 Phase 슬롯 사용).
        SESSIONS: 'tms_workflow_sessions_v1',
        MODEL: 'tms_workflow_model_v1',
        MODAL_POS: 'tms_workflow_modal_pos_v1',
        MODAL_SIZE: 'tms_workflow_modal_size_v1',
        BATCH_RUNS: 'tms_workflow_batch_runs_v1',
        ACTIVE_BATCH_RUN: 'tms_workflow_active_batch_run_v1',
        APPLIED_FROM_BATCH: 'tms_workflow_applied_from_batch_v1', // textarea가 배치에서 자동 적용된 세그먼트 추적
        REVIEW_OVERRIDES: 'tms_workflow_review_overrides_v1', // 사용자가 리뷰 탭에서 직접 수정한 최종 후보 (run+id 키)
        COMPACT_MODE: 'tms_workflow_compact_mode_v1', // 배치 패널 컴팩트 모드 (stepper + 카드 접기)
        SCHEMA_VERSION: 'tms_workflow_schema_version', // LS 스키마 버전 가드 (정수). 향후 마이그레이션 분기점.
        BACKUP_NEXT_SLOT: 'tms_workflow_backup_next_slot', // IDB ring 안의 다음 쓸 slot 인덱스 (0..N-1)
        OVERRIDE_WRITE_COUNTER: 'tms_workflow_override_write_counter', // override 쓰기 누적 카운터 (threshold마다 백업 트리거)
        SESSION_WRITE_COUNTER: 'tms_workflow_session_write_counter', // 세션 쓰기 누적 카운터
        ACTIVITY_LOG: 'tms_workflow_activity_log_v1', // Activity ring (감사 로그). 메모리 + LS 동기화.
        // Phase 1 출력의 active_categories와 짝을 이루는 카테고리별 세부 가이드라인.
        //   구조: { [id:number]: { name:string, content:string } }. id 0–21 (V3.1 프롬프트 명세).
        //   프로젝트 파일별로 동기화되지 않는 전역 설정.
        CATEGORY_GUIDELINES: 'tms_workflow_category_guidelines_v1',
        // 카테고리 가이드라인 주입 전역 활성화 스위치 (boolean, 기본 true).
        //   중/한 게임 번역 외 프롬프트에서는 false로 두면 Phase 2/3 프롬프트에 카테고리 블록이 주입되지 않는다.
        CATEGORY_GUIDELINES_ENABLED: 'tms_workflow_category_guidelines_enabled_v1',
        // 테스트/디버깅용. ON이면 phase 실행 시 LLM에 전달한 prompt 본문을
        //   run.promptLog에 누적 저장한다 (phase당 최근 3건 + 총 1MB cap).
        //   기본 false. 용량 압박이 있으면 즉시 OFF로 되돌리는 테스트/디버깅용 설정.
        VERBOSE_PROMPT_LOG_ENABLED: 'tms_workflow_verbose_prompt_log_enabled_v1',
        // Phase별 프롬프트 슬롯 (3개). 구조: { phase1?:string, phase2?:string, phase3?:string }
        //   각 슬롯 본문은 사용자 편집 가능하며 비어 있거나 미설정 시 기존
        //   getWorkflowBasePrompt() (chat 프롬프트 목록 기반)로 폴백한다.
        //   내부 키는 phase1 / phase2 / phase3, 표시명은
        //   설정 탭에서 Phase 1 / Phase 2 / Phase 3.
        BATCH_PHASE_PROMPTS: 'tms_workflow_batch_phase_prompts_v1',
        // Phase frame/default seed 설정. 코드 fallback을 LS 설정으로 감싸
        //   이후 프롬프트 스펙 변경 시 런타임 config를 먼저 교체할 수 있게 한다.
        BATCH_PHASE_PROMPT_CONFIG: 'tms_workflow_batch_phase_prompt_config_v1',
        STORAGE_TUNING: 'tms_workflow_storage_tuning_v1',
    };

    // 현재 스키마 버전. 신규 LS key/필드를 추가하거나 기존 구조를 변경할 때 +1.
    // 마이그레이션 step은 SCHEMA_MIGRATIONS에 등록한다.
    const CURRENT_SCHEMA_VERSION = 3;
    const SCHEMA_MIGRATIONS = {
        2: function migrateTo2() {
            migrateAppliedFromBatchStorage();
            migrateReviewOverridesStorage();
        },
        3: function migrateTo3() {
            migrateBatchPhasePromptConfigStorage();
        },
    };

    // IndexedDB ring 백업 설정. LS 손실(quota/수동 삭제/다른 유저스크립트 충돌) 시 복구용.
    // 대상: REVIEW_OVERRIDES 전체 + BATCH_RUNS (raw 제외) + SESSIONS 전체. raw segments/raw LLM 응답은 백업하지 않음 (크기 이유).
    // trigger: override 수정 누적 OVERRIDE_BACKUP_THRESHOLD회 또는 Phase 3 완료.
    const BACKUP_DB_NAME = 'tms-workflow-backup';
    const BACKUP_DB_VERSION = 1;
    const BACKUP_STORE = 'snapshots';
    const BACKUP_SLOT_COUNT = 5;
    const OVERRIDE_BACKUP_THRESHOLD = 10;
    const IDB_REQUEST_TIMEOUT_MS = 8000;
    const IDB_TRANSACTION_TIMEOUT_MS = 10000;
    // 세션 쓰기 누적 N회마다 자동 백업. override보다 빈도가 높아서 threshold는 크게.
    const SESSION_BACKUP_THRESHOLD = 30;

    const DEFAULT_PROMPT = {
        id: 'default',
        name: '기본',
        content: '',
    };

    // Phase 1 출력의 active_categories[].id와 일치하는 22개 카테고리 카탈로그.
    //   V3.1 워크플로우 프롬프트 명세 그대로. 0번은 항상 활성(공통 가이드라인).
    //   실제 가이드라인 텍스트는 LS_KEYS.CATEGORY_GUIDELINES에 사용자가 채워 넣음.
    const CATEGORY_CATALOG_VERSION = 1;
    const CATEGORY_CATALOG = Object.freeze([
        { id: 0,  name: '📌 공통 번역 가이드라인 (항상 활성)' },
        { id: 1,  name: '🖥️ 인터페이스(UI)' },
        { id: 2,  name: '📢 시스템 메시지' },
        { id: 3,  name: '💡 툴팁 및 힌트' },
        { id: 4,  name: '📖 튜토리얼 및 가이드' },
        { id: 5,  name: '💬 메인 시나리오 대사' },
        { id: 6,  name: '🗨️ 서브 이벤트 대사' },
        { id: 7,  name: '🎙️ 성우 녹음 대본' },
        { id: 8,  name: '📺 컷신 및 영상 자막' },
        { id: 9,  name: '⚔️ 아이템 정보' },
        { id: 10, name: '✨ 스킬 및 능력 설명' },
        { id: 11, name: '📜 퀘스트 목표 및 진행 안내' },
        { id: 12, name: '🌍 배경 설정 및 세계관 정보' },
        { id: 13, name: '📣 게임 공지 및 이벤트 안내' },
        { id: 14, name: '📈 마케팅 및 프로모션 콘텐츠' },
        { id: 15, name: '🛒 스토어 및 상점 콘텐츠' },
        { id: 16, name: '🏆 업적 및 칭호' },
        { id: 17, name: '📌 커뮤니티 및 소셜 메시지' },
        { id: 18, name: '🛠️ 패치 및 업데이트 내역' },
        { id: 19, name: '🔐 법적 고지 및 정책 문서' },
        { id: 20, name: '🧩 기타 번역 항목 및 사용자 지정 카테고리' },
        { id: 21, name: '⭐ 문체 참고 가이드' },
    ]);
    const CATEGORY_ID_SET = new Set(CATEGORY_CATALOG.map(c => c.id));
    function getCategoryName(id) {
        const c = CATEGORY_CATALOG.find(x => x.id === id);
        return c ? c.name : `(unknown id ${id})`;
    }

    const MODELS = ['claude-sonnet-4-6', 'gpt-5.2-chat', 'deepseek-v3'];

    const PHASE_DISPLAY_LABELS = Object.freeze({
        [PHASE_TAGS.PHASE1]: 'Phase 1',
        [PHASE_TAGS.PHASE2]: 'Phase 2',
        [PHASE_TAGS.PHASE3]: 'Phase 3',
    });
    const PHASE_KEY_DISPLAY_LABELS = Object.freeze({
        phase1: PHASE_DISPLAY_LABELS[PHASE_TAGS.PHASE1],
        phase2: PHASE_DISPLAY_LABELS[PHASE_TAGS.PHASE2],
        phase3: PHASE_DISPLAY_LABELS[PHASE_TAGS.PHASE3],
    });
    function phaseDisplayLabel(phaseTag) {
        const key = String(phaseTag || '');
        return PHASE_DISPLAY_LABELS[key] || (key ? `Phase ${key}` : 'Phase');
    }
    function phaseKeyDisplayLabel(phaseKey) {
        return PHASE_KEY_DISPLAY_LABELS[phaseKey] || String(phaseKey || '');
    }
    function phaseDisplayText(text) {
        return String(text == null ? '' : text)
            .replace(/\bphase=(phase1|phase2|phase3)\b/g, (_, tag) => `phase=${phaseDisplayLabel(tag)}`)
            .replace(/\[CURRENT_PHASE: (phase1|phase2|phase3)\]/g, (_, tag) => `[CURRENT_PHASE: ${phaseDisplayLabel(tag)}]`);
    }

    const _pendingSettingsCommits = new Set();
    function registerSettingsCommit(commit) {
        if (typeof commit === 'function') _pendingSettingsCommits.add(commit);
    }
    function unregisterSettingsCommit(commit) {
        _pendingSettingsCommits.delete(commit);
    }
    function flushPendingSettingsCommits() {
        const commits = Array.from(_pendingSettingsCommits);
        _pendingSettingsCommits.clear();
        for (const commit of commits) {
            try { commit(); }
            catch (e) { try { dwarn('설정 편집 대기분 flush 실패', e); } catch (_) {} }
        }
    }
    window.addEventListener('pagehide', flushPendingSettingsCommits);

    // 세션 관리 설정
    const SESSION_TTL_DAYS = 30;        // 30일 지난 세션은 자동 삭제
    const SESSION_CHECK_INTERVAL = 500; // ms, 세그먼트 변경 감지 폴링 주기
    const MODAL_MAINTENANCE_INTERVAL_MS = 24 * 60 * 60 * 1000; // 모달 open 유지보수 재실행 간격
    const BATCH_DEFAULT_PAGE_SIZE = 50;
    // localStorage quota 보호용: 최근 N개 run만 보관. activeRunId는 잘리지 않음.
    const BATCH_RUNS_LIMIT = 10;
    // appendBatchLog 핫패스에서 LS쓰기를 묶어 처리하기 위한 디바운스 간격 (ms).
    const BATCH_LOG_PERSIST_DEBOUNCE_MS = 400;
    const BATCH_POLL_INTERVAL_MS = 5000;
    const BATCH_MAX_POLL_ATTEMPTS = 90;
    const BATCH_RESULT_RETRY_INTERVAL_MS = 2000;
    const BATCH_RESULT_RETRY_ATTEMPTS = 30;
    const BATCH_NOTES_CHUNK_SIZE = 100;
    const BATCH_NOTES_CHUNK_MIN = 10;
    const BATCH_STALE_CONFIRM_ATTEMPTS = 3;
    const BATCH_STALE_CONFIRM_INTERVAL_MS = 1000;
    const STORAGE_TUNING_DEFAULTS = Object.freeze({
        sessionTtlDays: SESSION_TTL_DAYS,
        batchRunsLimit: BATCH_RUNS_LIMIT,
        batchRunMaxAgeDays: 30,
        segmentPollIntervalMs: SESSION_CHECK_INTERVAL,
        sessionBackupThreshold: SESSION_BACKUP_THRESHOLD,
    });
    const STORAGE_TUNING_LIMITS = Object.freeze({
        sessionTtlDays: { min: 1, max: 365 },
        batchRunsLimit: { min: 3, max: 100 },
        batchRunMaxAgeDays: { min: 1, max: 365 },
        segmentPollIntervalMs: { min: 250, max: 5000 },
        sessionBackupThreshold: { min: 5, max: 500 },
    });
    // BATCH_STATUS_LABELS: 실제 사용되는 batchRun.status값 모음.
    // - idle / collecting / ready: 초기~수집 단계
    // - phase1_ready / phase2_ready / phase3_ready: 각 Phase 완료 단계 (검증 ok=true)
    // - failed / stale: 오류행 혹은 저장본 불일치
    const BATCH_STATUS_LABELS = {
        idle: '대기 중',
        collecting: '수집 중',
        ready: '수집 완료',
        phase1_running: 'Phase 1 실행 중',
        phase1_ready: 'Phase 1 완료',
        phase2_running: 'Phase 2 실행 중',
        phase2_ready: 'Phase 2 완료',
        phase3_running: 'Phase 3 실행 중',
        phase3_ready: 'Phase 3 완료',
        failed: '오류',
        stale: '저장본 불일치',
    };

    // 번역 입력창 셀렉터 후보 (TMS UI에 맞게 여러 패턴 시도)
    // 현재 포커스 된 textarea를 "번역 입력창"으로 간주하는 정책
    const TRANSLATION_TEXTAREA_HINTS = [
        'textarea[placeholder*="翻译"]',
        'textarea[placeholder*="translation" i]',
        'textarea.translation-input',
        '.cat-tool-translation textarea',
        'tr.active textarea',
        'tr.selected textarea',
    ];

    // 출력 강제 규칙 (LLM이 설명 붙이는 것 방지)
    const OUTPUT_RULE = `
=== 필수 출력 규칙 ===
- 오직 한국어 번역문만 출력하세요.
- 설명, 해설, 주석, 마크다운(**, *, #, etc.), 한자 병기, 괄호 설명을 일체 금지합니다.
- 코드펜스(\`\`\`), 양끝 따옴표 감싸기, '번역:' / '번역 결과:' 같은 라벨도 출력하지 마세요.
- 원문에 있던 플레이스홀더(%s, {0}, \\n 등)와 태그는 그대로 유지하세요.`.trim();

    // ========================================================================
    // §2  유틸리티
    // ========================================================================
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));

    function getCsrfToken() {
        const m = document.cookie.match(/csrftoken=([^;]+)/);
        return m ? m[1] : null;
    }

    function getUrlParams() {
        // URL hash: #/translating?projectId=237&fileId=26179&languageId=27&...
        const hashQuery = location.hash.split('?')[1] || '';
        const p = new URLSearchParams(hashQuery);
        return {
            projectId: p.get('projectId'),
            fileId: p.get('fileId'),
            languageId: p.get('languageId'),
            projectName: p.get('projectName'),
            fileName: p.get('fileName'),
            page: p.get('page') || '1',
            pageSize: p.get('pageSize') || p.get('page_size') || String(BATCH_DEFAULT_PAGE_SIZE),
        };
    }

    function parseRequiredInt(value, label) {
        // parseInt는 "123abc"도 123으로 통과시키므로 URL param은 정규식으로 검증한다.
        const s = String(value ?? '').trim();
        const shown = s ? `"${s.slice(0, 40)}${s.length > 40 ? '…' : ''}"` : '비어 있음';
        if (!/^-?\d+$/.test(s)) {
            throw new Error(`${label} 값을 URL에서 확인하지 못했습니다. 현재값: ${shown}`);
        }
        const n = parseInt(s, 10);
        if (!Number.isFinite(n)) {
            throw new Error(`${label} 값을 URL에서 확인하지 못했습니다. 현재값: ${shown}`);
        }
        return n;
    }

    function lsGet(key, def = null) {
        // 손상된 JSON은 기본값으로 조용히 덮지 않고, 원본을 잃지 않도록 격리소로 옮긴다.
        let raw = null;
        try { raw = localStorage.getItem(key); } catch { return def; }
        if (raw == null || raw === '') return def;
        try { return JSON.parse(raw); }
        catch (e) {
            try {
                const quarantineKey = `__tms_corrupted_${key}_${Date.now()}`;
                localStorage.setItem(quarantineKey, raw);
                console.error('[TMS Workflow] LS 손상 감지', key, '→', quarantineKey, e);
                if (typeof logActivity === 'function') {
                    logActivity('error', `LS 손상 격리: ${key} → ${quarantineKey}`, { len: raw.length, head: String(raw).slice(0, 80) });
                }
                if (typeof toast === 'function') {
                    try { toast(`${key} 데이터 손상 — 원본은 ${quarantineKey}에 보관. 워크스페이스 탭 > IDB 슬롯에서 복원하세요.`, 'error'); } catch {}
                }
            } catch (_) {}
            return def;
        }
    }
    // 저장 성공/실패를 반환한다.
    //   호출부에서 quota 등 실패를 감지해 UI/토스트로 올릴 수 있도록.
    //   과거 코드는 반환값을 무시하므로 호환성 문제 없음.
    function lsSet(key, val) {
        try { localStorage.setItem(key, JSON.stringify(val)); return true; }
        catch (e) { console.error('[TMS Workflow] localStorage write failed', key, e); return false; }
    }
    function clampStorageTuningValue(key, value) {
        const limits = STORAGE_TUNING_LIMITS[key] || {};
        const fallback = STORAGE_TUNING_DEFAULTS[key];
        const n = Number(value);
        if (!Number.isFinite(n)) return fallback;
        const rounded = Math.round(n);
        return Math.max(limits.min, Math.min(limits.max, rounded));
    }
    function normalizeStorageTuning(raw = {}) {
        const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
        const out = {};
        for (const key of Object.keys(STORAGE_TUNING_DEFAULTS)) {
            out[key] = clampStorageTuningValue(key, source[key] == null ? STORAGE_TUNING_DEFAULTS[key] : source[key]);
        }
        return out;
    }
    function loadStorageTuning() {
        return normalizeStorageTuning(lsGet(LS_KEYS.STORAGE_TUNING, {}));
    }
    function saveStorageTuning(patch = {}) {
        const next = normalizeStorageTuning({ ...loadStorageTuning(), ...(patch || {}) });
        const ok = lsSet(LS_KEYS.STORAGE_TUNING, next);
        return ok ? next : loadStorageTuning();
    }
    function resetStorageTuning() {
        const next = normalizeStorageTuning(STORAGE_TUNING_DEFAULTS);
        const ok = lsSet(LS_KEYS.STORAGE_TUNING, next);
        return ok ? next : loadStorageTuning();
    }
    function getStorageTuningValue(key) {
        const tuning = loadStorageTuning();
        return tuning[key] == null ? STORAGE_TUNING_DEFAULTS[key] : tuning[key];
    }
    function getBatchRunRetentionPolicy() {
        const tuning = loadStorageTuning();
        return {
            keepRecent: tuning.batchRunsLimit,
            maxAgeDays: tuning.batchRunMaxAgeDays,
        };
    }
    const CORRUPTED_STORAGE_PREFIX = '__tms_corrupted_';
    const CORRUPTED_STORAGE_RETENTION_DAYS = 30;
    const DAY_MS = 24 * 60 * 60 * 1000;
    function parseCorruptedStorageTimestamp(key) {
        if (!String(key || '').startsWith(CORRUPTED_STORAGE_PREFIX)) return null;
        const suffix = String(key).slice(CORRUPTED_STORAGE_PREFIX.length).match(/_(\d{10,})$/);
        if (!suffix) return null;
        const ts = Number(suffix[1]);
        return Number.isFinite(ts) ? ts : null;
    }
    function pruneCorruptedStorageQuarantine({ now = Date.now(), retentionDays = CORRUPTED_STORAGE_RETENTION_DAYS } = {}) {
        let removed = 0;
        let kept = 0;
        const cutoff = now - (retentionDays * DAY_MS);
        try {
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const key = localStorage.key(i);
                if (!key || !key.startsWith(CORRUPTED_STORAGE_PREFIX)) continue;
                const ts = parseCorruptedStorageTimestamp(key);
                if (ts != null && ts < cutoff) {
                    localStorage.removeItem(key);
                    removed++;
                } else {
                    kept++;
                }
            }
        } catch (e) {
            try { dwarn('LS 손상 격리 정리 실패', e); } catch (_) {}
            return { removed, kept, error: e };
        }
        if (removed > 0) {
            try { logActivity('cleanup', `오래된 LS 손상 격리 ${removed}개 정리`, { removed, kept, retentionDays }); } catch (_) {}
            try { dinfo(`오래된 LS 손상 격리 ${removed}개 정리`, { kept, retentionDays }); } catch (_) {}
        }
        return { removed, kept };
    }
    const _storageFallbackWarned = new Set();
    function warnStorageFallback(key, reason, meta = {}) {
        const tag = `${key}:${reason}`;
        if (_storageFallbackWarned.has(tag)) return;
        _storageFallbackWarned.add(tag);
        try { logActivity('warn', `LS 기본값 사용: ${key} — ${reason}`, meta); } catch (_) {}
        try { dwarn('LS 기본값 사용', key, reason, meta); } catch (_) {}
    }

    // LS 스키마 버전 가드.
    // - 저장된 버전이 없으면(=신규 설치 또는 구버전) CURRENT로 도장만 찍는다.
    // - 저장 버전 < CURRENT: SCHEMA_MIGRATIONS의 step을 순서대로 실행 후 도장 갱신.
    // - 저장 버전 > CURRENT: 다운그레이드 시나리오. 스키마 변경 없이 경고만 남긴다 (데이터 보존 우선).
    function ensureSchemaVersion() {
        let stored;
        try { stored = lsGet(LS_KEYS.SCHEMA_VERSION, null); } catch { stored = null; }
        if (stored == null) {
            lsSet(LS_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
            return { migrated: false, from: null, to: CURRENT_SCHEMA_VERSION };
        }
        const from = Number(stored);
        if (!Number.isInteger(from) || from < 0) {
            console.warn('[TMS Workflow] schema version invalid, resetting to current', stored);
            lsSet(LS_KEYS.SCHEMA_VERSION, CURRENT_SCHEMA_VERSION);
            return { migrated: false, from: null, to: CURRENT_SCHEMA_VERSION };
        }
        if (from > CURRENT_SCHEMA_VERSION) {
            console.warn(`[TMS Workflow] stored schema (v${from}) is newer than this script (v${CURRENT_SCHEMA_VERSION}). 데이터 변경 없이 진행합니다.`);
            return { migrated: false, from, to: from, downgrade: true };
        }
        if (from === CURRENT_SCHEMA_VERSION) {
            return { migrated: false, from, to: from };
        }
        // from < CURRENT: 마이그레이션 실행
        let cur = from;
        while (cur < CURRENT_SCHEMA_VERSION) {
            const next = cur + 1;
            const step = SCHEMA_MIGRATIONS[next];
            if (typeof step !== 'function') {
                console.warn(`[TMS Workflow] migration step v${next} 없음 — 스키마 도장만 갱신합니다.`);
                cur = next;
                continue;
            }
            try {
                step();
                cur = next;
            } catch (e) {
                console.error(`[TMS Workflow] migration v${cur}→v${next} 실패`, e);
                // 실패 시 도장 갱신 중단 → 다음 실행에서 재시도
                lsSet(LS_KEYS.SCHEMA_VERSION, cur);
                return { migrated: true, from, to: cur, error: e };
            }
        }
        lsSet(LS_KEYS.SCHEMA_VERSION, cur);
        return { migrated: true, from, to: cur };
    }

    function escapeHtml(s) {
        if (s == null) return '';
        return String(s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function toast(msg, type = 'info', ms = 3000) {
        // 기존 API Logger의 catToast 재사용 가능하면 사용
        if (window.catToast && typeof window.catToast[type] === 'function') {
            window.catToast[type](msg);
            return;
        }
        // 폴백: 간단한 자체 토스트 (색상은 모달의 design token과 동일)
        const PALETTE = { error: '#e74c3c', success: '#27ae60', warn: '#fbbf24', info: '#3498db' };
        const bg = PALETTE[type] || PALETTE.info;
        const el = document.createElement('div');
        el.textContent = msg;
        el.style.cssText = `
            position:fixed; top:20px; right:20px; z-index:999999;
            padding:10px 16px; border-radius:6px; color:#fff;
            font-size:13px; font-family:system-ui;
            background:${bg};
            box-shadow:0 4px 12px rgba(0,0,0,0.2);
        `;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), ms);
    }

    // 로그 레벨 가드 — localStorage 'tms_workflow_log_level' (silent/error/warn/info/verbose)
    // 기본은 'warn' — info/verbose 는 디버깅 시에만. dverbose/dinfo/dwarn/derror 헬퍼로 wrap.
    const LOG_LEVEL_RANK = { silent: 0, error: 1, warn: 2, info: 3, verbose: 4 };
    const LOG_TAG = '[TMS-WF]';
    function getLogRank() {
        let lvl = 'warn';
        try {
            const stored = localStorage.getItem('tms_workflow_log_level');
            if (stored && LOG_LEVEL_RANK[stored] != null) lvl = stored;
        } catch {}
        return LOG_LEVEL_RANK[lvl];
    }
    let LOG_RANK = getLogRank();
    function dverbose(...args) { if (LOG_RANK >= 4) console.log(LOG_TAG, ...args); }
    function dinfo(...args) { if (LOG_RANK >= 3) console.log(LOG_TAG, ...args); }
    function dwarn(...args) { if (LOG_RANK >= 2) console.warn(LOG_TAG, ...args); }
    function derror(...args) { if (LOG_RANK >= 1) console.error(LOG_TAG, ...args); }

    const DEBUG_SURFACE_STORAGE_KEY = 'tms_workflow_debug_surface';
    let _debugSurfaceInvalidWarned = false;
    function getDebugSurfaceSetting({ warn = false } = {}) {
        let raw = null;
        try { raw = localStorage.getItem(DEBUG_SURFACE_STORAGE_KEY); } catch { raw = null; }
        const value = String(raw == null ? '' : raw).trim().toLowerCase();
        if (!value || value === 'off') return 'off';
        if (value === 'on') return 'on';
        if (warn && !_debugSurfaceInvalidWarned) {
            _debugSurfaceInvalidWarned = true;
            const shown = String(raw).slice(0, 40);
            try { toast(`${DEBUG_SURFACE_STORAGE_KEY} 값이 "${shown}"라서 off로 처리합니다. on/off만 사용하세요.`, 'warn', 5000); } catch (_) {}
            try { dwarn('debug surface 설정값 무시', { key: DEBUG_SURFACE_STORAGE_KEY, value: raw }); } catch (_) {}
        }
        return 'off';
    }
    function isDebugSurfaceEnabled(options) {
        return getDebugSurfaceSetting(options) === 'on';
    }

    // 민감 데이터 마스킹.
    // 에러 메시지가 toast/배치 로그/스크린샷으로 새어나갈 때 응답 본문을 그대로 노출하지 않는다.
    // - 기본: { length, hash, head: 첫 N자 } 요약 문자열 반환
    // - verbose 모드(LOG_RANK >= 4): 원문 그대로 반환 (디버깅용)
    // hash는 의존성 없이 빠른 djb2 32bit hex (식별/대조용, 보안용 아님)
    function maskSensitive(value, { headChars = 80, force = false } = {}) {
        if (value == null) return '<null>';
        const s = typeof value === 'string' ? value : (() => {
            try { return JSON.stringify(value); } catch { return String(value); }
        })();
        if (!force && LOG_RANK >= 4) return s; // verbose: 그대로
        const len = s.length;
        let h = 5381;
        for (let i = 0; i < len; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
        const hex = (h >>> 0).toString(16).padStart(8, '0');
        const head = s.slice(0, headChars).replace(/\s+/g, ' ').trim();
        const ellipsis = len > headChars ? '…' : '';
        return `len=${len} hash=${hex} head="${head}${ellipsis}"`;
    }
    // 사용자가 콘솔에서 즉시 토글 — window.tmsLog('verbose') / 'silent' 등
    // debug surface gate — getDebugSurfaceSetting()이 on/off만 인정한다.
    //   window에 노출. 일반 사용자에게는 숨겼다가 진단 필요할 때만 열어주는 패턴.
    try {
        if (isDebugSurfaceEnabled({ warn: true })) {
            window.tmsLog = function (level) {
                if (level && LOG_LEVEL_RANK[level] != null) {
                    try { localStorage.setItem('tms_workflow_log_level', level); } catch {}
                    LOG_RANK = LOG_LEVEL_RANK[level];
                    console.log(LOG_TAG, `log level → ${level}`);
                } else {
                    console.log(LOG_TAG, `current level rank=${LOG_RANK}, choices: silent/error/warn/info/verbose`);
                }
            };
        }
    } catch {}

    // ========================================================================
    // §3  Activity ring (감사 로그)
    // - 메모리 ring + LS 동기화. 워크스페이스 탭에서 가시화.
    // - logActivity(category, message, meta) 로 호출. 콘솔 출력은 LOG_RANK 가드.
    // - getActivityLog() 로 최근 N개 조회 (최신이 0번 인덱스).
    // - clearActivityLog() 로 비우기.
    // - 위험 작업 (factory reset, 슬롯 복원, run/override 일괄 정리)은 반드시 logActivity 한 번 남긴다.
    // ========================================================================
    const ACTIVITY_RING_CAP = 200;
    let _activityRing = (() => {
        try {
            const raw = localStorage.getItem(LS_KEYS.ACTIVITY_LOG);
            if (!raw) return [];
            const arr = JSON.parse(raw);
            return Array.isArray(arr) ? arr.slice(0, ACTIVITY_RING_CAP) : [];
        } catch { return []; }
    })();
    let _activityPersistTimer = null;
    function _persistActivityDebounced() {
        if (_activityPersistTimer) return;
        _activityPersistTimer = setTimeout(() => {
            _activityPersistTimer = null;
            try { localStorage.setItem(LS_KEYS.ACTIVITY_LOG, JSON.stringify(_activityRing)); }
            catch (e) { try { console.warn(LOG_TAG, 'activity persist 실패', e); } catch {} }
        }, 250);
    }
    function _copyActivityMetaValue(value, seen, depth = 0) {
        if (value == null) return value;
        const type = typeof value;
        if (type === 'string' || type === 'number' || type === 'boolean') return value;
        if (type === 'bigint' || type === 'symbol' || type === 'function') return String(value);
        if (type !== 'object') return String(value);
        if (seen.has(value)) throw new Error('circular activity meta');
        if (depth >= 3) return Array.isArray(value) ? `[Array(${value.length})]` : '[Object]';
        seen.add(value);
        try {
            if (Array.isArray(value)) {
                return value.slice(0, 20).map(item => _copyActivityMetaValue(item, seen, depth + 1));
            }
            const out = {};
            for (const key of Object.keys(value).slice(0, 20)) {
                const copied = _copyActivityMetaValue(value[key], seen, depth + 1);
                if (copied !== undefined) out[key] = copied;
            }
            return out;
        } finally {
            seen.delete(value);
        }
    }
    function copyActivityMeta(meta) {
        if (meta == null) return undefined;
        try { return _copyActivityMetaValue(meta, new WeakSet(), 0); }
        catch { return String(meta); }
    }
    function logActivity(category, message, meta) {
        const entry = {
            t: Date.now(),
            cat: String(category || 'misc'),
            msg: String(message || ''),
        };
        if (meta != null) {
            entry.meta = copyActivityMeta(meta);
        }
        _activityRing.unshift(entry);
        if (_activityRing.length > ACTIVITY_RING_CAP) _activityRing.length = ACTIVITY_RING_CAP;
        _persistActivityDebounced();
        // 콘솔 출력은 LOG_RANK >= info 일 때만 (warn 카테고리는 dwarn 가드 사용)
        try {
            if (entry.cat === 'error') derror(`[activity:${entry.cat}]`, entry.msg, entry.meta || '');
            else if (entry.cat === 'warn') dwarn(`[activity:${entry.cat}]`, entry.msg, entry.meta || '');
            else dinfo(`[activity:${entry.cat}]`, entry.msg, entry.meta || '');
        } catch {}
    }
    function getActivityLog() { return _activityRing.slice(); }
    function clearActivityLog() {
        _activityRing = [];
        try { localStorage.removeItem(LS_KEYS.ACTIVITY_LOG); } catch {}
    }
    // debug surface는 명시적으로 on일 때만 window.tmsActivity를 노출한다.
    // 기본 노출은 page script와의 prototype pollution 표면을 키우므로 opt-in으로 둔다.
    try {
        if (isDebugSurfaceEnabled({ warn: true })) {
            window.tmsActivity = { get: getActivityLog, clear: clearActivityLog, log: logActivity };
        }
    } catch {}

    // 자체 confirm 모달: 브라우저 confirm() 대신 Promise<boolean> 반환.
    // \n 줄바꿈 보존 + 모달 톤 일관성 + Esc/Enter 단축키.
    function twConfirm({ title = '확인', message = '', confirmLabel = '확인', cancelLabel = '취소', danger = false } = {}) {
        return new Promise((resolve) => {
            const overlay = document.createElement('div');
            overlay.className = 'tw-confirm-overlay';
            const dialog = document.createElement('div');
            dialog.className = 'tw-confirm-dialog' + (danger ? ' tw-confirm-danger' : '');
            const titleEl = document.createElement('div');
            titleEl.className = 'tw-confirm-title';
            titleEl.textContent = title;
            const msgEl = document.createElement('div');
            msgEl.className = 'tw-confirm-message';
            msgEl.textContent = message;
            const btns = document.createElement('div');
            btns.className = 'tw-confirm-buttons';
            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'tw-btn tw-btn-ghost tw-confirm-cancel';
            cancelBtn.textContent = cancelLabel;
            const okBtn = document.createElement('button');
            okBtn.className = 'tw-btn ' + (danger ? 'tw-btn-danger' : 'tw-btn-primary') + ' tw-confirm-ok';
            okBtn.textContent = confirmLabel;
            btns.append(cancelBtn, okBtn);
            dialog.append(titleEl, msgEl, btns);
            overlay.appendChild(dialog);
            document.body.appendChild(overlay);
            const shouldLetEnterPass = (target) => {
                const el = target?.nodeType === 1 ? target : target?.parentElement;
                if (!el || !dialog.contains(el)) return false;
                return !!el.closest('button, input, textarea, select, [contenteditable]');
            };
            const cleanup = (val) => {
                document.removeEventListener('keydown', onKey, true);
                overlay.remove();
                resolve(val);
            };
            const onKey = (e) => {
                if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cleanup(false); }
                else if (e.key === 'Enter') {
                    if (shouldLetEnterPass(e.target)) return;
                    e.stopPropagation();
                    e.preventDefault();
                    cleanup(true);
                }
            };
            document.addEventListener('keydown', onKey, true);
            cancelBtn.addEventListener('click', () => cleanup(false));
            okBtn.addEventListener('click', () => cleanup(true));
            overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(false); });
            setTimeout(() => okBtn.focus(), 0);
        });
    }

    // 부분 복원 범위 선택 다이얼로그.
    //   resolve {sessions, overrides, runs} | null (취소).
    //   counts 파라미터 (선택): { sessions, runs, overrides } 표시용.
    function twChooseRestoreScope({ slot, counts = null } = {}) {
        return new Promise((resolve) => {
            const overlay = document.createElement('div');
            overlay.className = 'tw-confirm-overlay';
            const dialog = document.createElement('div');
            dialog.className = 'tw-confirm-dialog tw-confirm-danger';
            const titleEl = document.createElement('div');
            titleEl.className = 'tw-confirm-title';
            titleEl.textContent = `slot ${slot} 부분 복원`;
            const msgEl = document.createElement('div');
            msgEl.className = 'tw-confirm-message';
            const cs = counts ? ` (세션 ${counts.sessions ?? '?'} · run ${counts.runs ?? '?'} · override ${counts.overrides ?? '?'})` : '';
            msgEl.innerHTML = `복원할 항목을 선택하세요${escapeHtml(cs)}.<br><br>
                <label style="display:block;margin:4px 0;"><input type="checkbox" class="tw-rs-sessions" checked> 세션 (sessions)</label>
                <label style="display:block;margin:4px 0;"><input type="checkbox" class="tw-rs-runs" checked> Batch Run (batchRuns)</label>
                <label style="display:block;margin:4px 0;"><input type="checkbox" class="tw-rs-overrides" checked> Override (reviewOverrides)</label>
                <div style="margin-top:8px;color:var(--tw-muted);font-size:11px;">선택한 항목만 LS에 덮어쓰며, 비선택 항목은 그대로 유지됩니다.</div>`;
            const btns = document.createElement('div');
            btns.className = 'tw-confirm-buttons';
            const cancelBtn = document.createElement('button');
            cancelBtn.className = 'tw-btn tw-btn-ghost tw-confirm-cancel';
            cancelBtn.textContent = '취소';
            const okBtn = document.createElement('button');
            okBtn.className = 'tw-btn tw-btn-danger tw-confirm-ok';
            okBtn.textContent = '복원';
            btns.append(cancelBtn, okBtn);
            dialog.append(titleEl, msgEl, btns);
            overlay.appendChild(dialog);
            document.body.appendChild(overlay);
            const cleanup = (val) => {
                document.removeEventListener('keydown', onKey, true);
                overlay.remove();
                resolve(val);
            };
            const onKey = (e) => {
                if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); cleanup(null); }
            };
            document.addEventListener('keydown', onKey, true);
            cancelBtn.addEventListener('click', () => cleanup(null));
            okBtn.addEventListener('click', () => {
                const scope = {
                    sessions: !!dialog.querySelector('.tw-rs-sessions')?.checked,
                    runs: !!dialog.querySelector('.tw-rs-runs')?.checked,
                    overrides: !!dialog.querySelector('.tw-rs-overrides')?.checked,
                };
                if (!scope.sessions && !scope.runs && !scope.overrides) {
                    try { toast('복원할 항목을 하나 이상 선택하세요.', 'warn'); } catch {}
                    return;
                }
                cleanup(scope);
            });
            overlay.addEventListener('click', (e) => { if (e.target === overlay) cleanup(null); });
            setTimeout(() => okBtn.focus(), 0);
        });
    }

    // ========================================================================
    // §4  API 래퍼
    // ========================================================================
    async function apiJson(url, options = {}) {
        const csrf = getCsrfToken();
        const res = await fetch(url, {
            credentials: 'same-origin',
            ...options,
            headers: {
                'Content-Type': 'application/json',
                'X-CSRFToken': csrf,
                'X-Requested-With': 'XMLHttpRequest',
                ...(options.headers || {}),
            },
        });

        // 컨텐츠 타입 먼저 검사. HTML 에러페이지/로그인 리다이렉트는 res.json()에서
        // SyntaxError로 터져 원인 파악이 어렵다. 명시적 메시지로 교체.
        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        const isJson = contentType.includes('application/json') || contentType.includes('+json');
        if (!isJson) {
            const text = await res.text().catch(() => '');
            // 응답 본문은 maskSensitive로 요약하고 verbose 모드에서만 원문을 노출한다.
            const looksLikeLogin = /<form[^>]*login|<title[^>]*\bsign\s*in|csrf|\u767b\u5f55|\ub85c\uadf8\uc778/i.test(text);
            const hint = looksLikeLogin ? ' (로그인 세션 만료 가능성)' : '';
            const summary = maskSensitive(text);
            throw new Error(`API 응답이 JSON이 아닙니다 [${res.status}] content-type=${contentType || 'none'}${hint}: ${summary}`);
        }

        let data;
        try {
            data = await res.json();
        } catch (error) {
            // 파서 에러 메시지는 길이를 제한해 로그와 토스트 노출을 줄인다.
            throw new Error(`API JSON 파싱 실패 [${res.status}]: ${maskSensitive(error.message, { headChars: 120 })}`);
        }
        if (!res.ok || data.result === false) {
            // 서버 메시지에는 ID/path가 섞일 수 있어 마스킹한다.
            const rawMsg = data && (data.message || data.error || data.detail);
            const msgPart = rawMsg ? ` ${maskSensitive(String(rawMsg), { headChars: 160 })}` : '';
            throw new Error(`API 오류: ${res.status}${msgPart}`);
        }
        return data;
    }

    async function fetchSegmentDetail(stringId) {
        // API 계약 문서와 맞춰 URL/DOM에서 온 ID를 모두 엄격 검증한다.
        //   parseInt 단독 사용은 "123abc"를 123으로 통과시키므로 API 호출 전에 차단.
        const params = getUrlParams();
        const requestStringId = parseRequiredInt(stringId, 'stringId');
        const projectId = parseRequiredInt(params.projectId, 'projectId');
        const fileId = parseRequiredInt(params.fileId, 'fileId');
        const languageId = parseRequiredInt(params.languageId, 'languageId');
        const url = `/api/translate/strings/?id=${requestStringId}&project=${projectId}&target_language=${languageId}&file=${fileId}`;
        const data = await apiJson(url);
        const seg = data.data?.[0] || null;
        // 서버 응답이 요청한 stringId와 다른 세그먼트면 폐기.
        //   nonce echo 가 없는 환경에서 stale/cross response 의 1차 방어선.
        const segId = seg?.id ?? seg?.string_id ?? seg?.stringId;
        if (segId != null && String(segId) !== String(requestStringId)) {
            dwarn('fetchSegmentDetail: id 불일치 — 응답 폐기', { requested: requestStringId, got: segId });
            return null;
        }
        return seg;
    }

    async function callPrefixPromptTran(projectId, stringId, prefixPrompt, model) {
        const projectNum = parseRequiredInt(projectId, 'projectId');
        const stringNum = parseRequiredInt(stringId, 'stringId');
        const languageId = parseRequiredInt(getUrlParams().languageId, 'languageId');
        const data = await apiJson(
            `/api/translate/projects/${projectNum}/prefix_prompt_tran/`,
            {
                method: 'POST',
                body: JSON.stringify({
                    language_id_list: [languageId],
                    string_id_list: [stringNum],
                    prefix_prompt: prefixPrompt,
                    is_associated: true,
                    model,
                }),
            }
        );
        return data.data.task_id;
    }

    // task_results.result 필드는 이중 인코딩된 JSON 문자열. {TOTAL, SUCCESS, FAILURE, PROCESS} 구조.
    // PROCESS는 실시간 완료 카운터(2026-04-23 레퍼런스 확정). STARTED 시점에도 그값이 채워져 온다.
    function parseTaskProgress(rawResult) {
        if (!rawResult || typeof rawResult !== 'string') return null;
        try {
            const parsed = JSON.parse(rawResult);
            if (parsed == null || typeof parsed !== 'object') return null;
            const total = Number(parsed.TOTAL);
            const processed = Number(parsed.PROCESS);
            if (!Number.isFinite(total) || total <= 0) return null;
            const safeProcessed = Number.isFinite(processed) ? Math.max(0, processed) : 0;
            const percent = Math.min(100, Math.round((safeProcessed / total) * 100));
            return {
                processed: safeProcessed,
                total,
                percent,
                success: Number.isFinite(Number(parsed.SUCCESS)) ? Number(parsed.SUCCESS) : null,
                failure: Number.isFinite(Number(parsed.FAILURE)) ? Number(parsed.FAILURE) : null,
            };
        } catch (_e) {
            return null;
        }
    }

    function formatTaskProgress(progress) {
        if (!progress) return '';
        return `${progress.processed}/${progress.total} (${progress.percent}%)`;
    }

    function formatTaskFailureTraceback(traceback) {
        const text = traceback == null ? '' : String(traceback);
        if (!text.trim()) return '알 수 없음';
        return maskSensitive(text, { headChars: 0, force: true });
    }

    async function pollTask(taskId, { maxAttempts = 20, interval = 5000, onProgress } = {}) {
        for (let i = 0; i < maxAttempts; i++) {
            await sleep(interval);
            const data = await apiJson(`/api/translate/task_results/${taskId}/`);
            const status = data.data.status;
            const progress = parseTaskProgress(data.data.result);
            if (onProgress) onProgress(i + 1, status, progress);
            if (status === 'SUCCESS') return data.data;
            if (status === 'FAILURE') {
                if (data.data.traceback) dverbose('pollTask FAILURE traceback raw', { taskId, traceback: data.data.traceback });
                throw new Error(`작업 실패: ${formatTaskFailureTraceback(data.data.traceback)}`);
            }
        }
        const totalSec = Math.round((maxAttempts * interval) / 1000);
        throw new Error(`폴링 시간 초과 (${totalSec}초, ${maxAttempts}회 시도)`);
    }

    async function fetchActiveResult(stringId) {
        const snapshot = await fetchActiveResultSnapshot(stringId);
        return snapshot.result;
    }

    async function fetchActiveResultSnapshot(stringId) {
        const seg = await fetchSegmentDetail(stringId);
        if (!seg) return { fetchOk: false, result: '' };
        return { fetchOk: true, result: seg?.active_result?.result || '' };
    }

    // chat 단건 결과 보수적 사니타이즈.
    // 실측된 LLM 오염 패턴 (레퍼런스 주의사항 #1):
    //   - 코드펜스 감싸기: \`\`\`...\`\`\` 또는 \`\`\`lang\n...\n\`\`\`
    //   - 양끝 따옴표: " " “ ” ‘ ’ 「 」
    //   - 양끝 마크다운 볼드/이탈릭: ** ... **, * ... *, _ ... _
    //   - 첨머의 "번역:", "번역 결과:" 같은 라벨 한 줄
    // batch 결과(JSON 원본 등)에는 적용하지 않음. chat 단일 세그먼트 경로에서만 호출.
    function sanitizeChatTranslation(raw) {
        if (typeof raw !== 'string') return '';
        let s = raw.trim();
        if (!s) return s;
        // 1) 코드펜스 풀기 (양끝에 있을 때만)
        const fence = s.match(/^```(?:[\w-]+)?\s*\n?([\s\S]*?)\n?```$/);
        if (fence) s = fence[1].trim();
        // 2) 앞의 "번역(문|결과)?\s*[:：]\s*" 라벨 한 줄 제거 (레이블 뒤가 비었으면 다음 줄로 넓혀)
        s = s.replace(/^\s*번역(?:문|결과)?\s*[:：]\s*\n?/, '').trim();
        // 3) 양끝 마크다운 볼드/이탈릭/밑줄 (양쪽이 짝이 맞을 때만)
        const wraps = [
            ['**', '**'], ['*', '*'], ['__', '__'], ['_', '_'],
        ];
        for (let pass = 0; pass < 2; pass++) {
            for (const [open, close] of wraps) {
                if (s.length > open.length + close.length
                    && s.startsWith(open) && s.endsWith(close)) {
                    const inner = s.slice(open.length, -close.length);
                    // 내부에 같은 마커가 또 있으면 의미 있는 마크일 가능성 — 풀지 않음
                    if (!inner.includes(open)) s = inner.trim();
                }
            }
        }
        // 4) 양끝 따옴표 한 겨어만 제거 (짝 맞는 경우)
        const quotePairs = [
            ['"', '"'], ["'", "'"], ['“', '”'], ['‘', '’'], ['「', '」'], ['『', '』'],
        ];
        for (const [open, close] of quotePairs) {
            if (s.length > 1 && s.startsWith(open) && s.endsWith(close)) {
                const inner = s.slice(open.length, -close.length);
                if (!inner.includes(open) && !inner.includes(close)) s = inner.trim();
            }
        }
        return s;
    }

    // ========================================================================
    // §5  Batch compact workflow helpers
    // ========================================================================
    function normalizeSegmentListResponse(listData) {
        const payload = listData?.data;

        if (Array.isArray(payload)) {
            return {
                segments: payload,
                meta: { shape: 'data[]', count: payload.length },
            };
        }

        if (payload && typeof payload === 'object') {
            const items = Array.isArray(payload.items)
                ? payload.items
                : Array.isArray(payload.results)
                    ? payload.results
                    : [];
            return {
                segments: items,
                meta: {
                    shape: Array.isArray(payload.items)
                        ? 'data.items[]'
                        : Array.isArray(payload.results)
                            ? 'data.results[]'
                            : 'data{}',
                    count: payload.count ?? items.length,
                    page: payload.page,
                    totalPage: payload.total_page,
                },
            };
        }

        return {
            segments: [],
            meta: { shape: typeof payload, count: 0 },
        };
    }

    function normalizeId(id) {
        if (id == null) return '';
        const n = Number(id);
        if (Number.isFinite(n)) return n;
        return String(id ?? '').trim();
    }

    function analyzeIdCoverage(expectedIds, actualIds) {
        const expected = expectedIds.map(normalizeId);
        const actual = actualIds.map(normalizeId);
        const expectedSet = new Set(expected);
        const actualSet = new Set(actual);
        const seen = new Set();
        const duplicates = [];

        for (const id of actual) {
            if (seen.has(id) && !duplicates.includes(id)) duplicates.push(id);
            seen.add(id);
        }

        return {
            ok: expected.length === actual.length &&
                expected.every(id => actualSet.has(id)) &&
                actual.every(id => expectedSet.has(id)) &&
                duplicates.length === 0,
            missing: expected.filter(id => !actualSet.has(id)),
            extra: actual.filter(id => !expectedSet.has(id)),
            duplicates,
            expectedCount: expected.length,
            actualCount: actual.length,
        };
    }

    function getExtraOnlyRepairThreshold(expectedCount) {
        const n = Number(expectedCount);
        const base = Number.isFinite(n) && n > 0 ? n : 0;
        return Math.max(3, Math.ceil(base * 0.02));
    }

    function hasItems(value) {
        return Array.isArray(value) && value.length > 0;
    }

    function hasBlockingRepairIssues(phaseTag, validation) {
        if (phaseTag === PHASE_TAGS.PHASE1) {
            return hasItems(validation?.invalidGroups) ||
                (Number.isFinite(Number(validation?.groupsCount)) && Number(validation.groupsCount) <= 0) ||
                (Number.isFinite(Number(validation?.knownCategoryIdsCount)) && Number(validation.knownCategoryIdsCount) <= 0);
        }
        if (phaseTag === PHASE_TAGS.PHASE2) {
            return hasItems(validation?.wrongGroups) ||
                hasItems(validation?.invalidTranslationType) ||
                hasItems(validation?.emptyTranslations) ||
                hasItems(validation?.missingPlaceholders) ||
                hasItems(validation?.extraPlaceholders) ||
                hasItems(validation?.hanjaLike);
        }
        if (phaseTag === PHASE_TAGS.PHASE3) {
            return hasItems(validation?.wrongGroups) ||
                hasItems(validation?.missingTField) ||
                hasItems(validation?.invalidTType) ||
                hasItems(validation?.invalidReasons) ||
                hasItems(validation?.emptyFinals) ||
                hasItems(validation?.missingPlaceholders) ||
                hasItems(validation?.extraPlaceholders) ||
                hasItems(validation?.hanjaLike);
        }
        return true;
    }

    function classifyCoverageRepair(phaseTag, parsed, validation, expectedIds) {
        const coverage = validation?.coverage;
        const extra = Array.isArray(coverage?.extra) ? coverage.extra.map(normalizeId) : [];
        const missing = Array.isArray(coverage?.missing) ? coverage.missing : [];
        const duplicates = Array.isArray(coverage?.duplicates) ? coverage.duplicates : [];
        const expectedCount = Number.isFinite(Number(coverage?.expectedCount))
            ? Number(coverage.expectedCount)
            : (Array.isArray(expectedIds) ? expectedIds.length : 0);
        const threshold = getExtraOnlyRepairThreshold(expectedCount);
        const phaseMatches = parsed?.phase === phaseTag;
        const actualCount = Number(coverage?.actualCount);
        const actualDeltaOk = !Number.isFinite(actualCount) || actualCount === expectedCount + extra.length;

        if (validation?.ok) return { repairable: false, reason: 'already_ok', extra, threshold };
        if (!phaseMatches) return { repairable: false, reason: 'phase_mismatch', extra, threshold };
        if (!extra.length) return { repairable: false, reason: 'no_extra_ids', extra, threshold };
        if (missing.length || duplicates.length) return { repairable: false, reason: 'not_extra_only', extra, threshold };
        if (extra.length > threshold) return { repairable: false, reason: 'too_many_extra_ids', extra, threshold };
        if (!actualDeltaOk) return { repairable: false, reason: 'coverage_count_mismatch', extra, threshold };
        if (hasBlockingRepairIssues(phaseTag, validation)) return { repairable: false, reason: 'other_validation_failures', extra, threshold };
        return { repairable: true, reason: 'coverage_extra_only', extra, threshold };
    }

    function clonePlainJson(value) {
        return JSON.parse(JSON.stringify(value));
    }

    function repairPhase1ExtraIds(parsed, allowedIds) {
        const allowed = new Set((allowedIds || []).map(id => String(normalizeId(id))));
        const next = clonePlainJson(parsed);
        const removedIds = [];
        const removedGroups = [];
        next.groups = (Array.isArray(next.groups) ? next.groups : []).map(group => {
            const before = Array.isArray(group.ids) ? group.ids : [];
            const kept = before.filter(id => {
                const keep = allowed.has(String(normalizeId(id)));
                if (!keep) removedIds.push(normalizeId(id));
                return keep;
            });
            return { ...group, ids: kept };
        }).filter(group => {
            if (group.ids.length) return true;
            removedGroups.push(group.gid || null);
            return false;
        });
        return { parsed: next, removedIds, removedGroups };
    }

    function repairPhase2ExtraIds(parsed, allowedIds) {
        const allowed = new Set((allowedIds || []).map(id => String(normalizeId(id))));
        const next = clonePlainJson(parsed);
        const removedIds = [];
        next.translations = (Array.isArray(next.translations) ? next.translations : []).filter(item => {
            const keep = allowed.has(String(normalizeId(item?.id)));
            if (!keep) removedIds.push(normalizeId(item?.id));
            return keep;
        });
        return { parsed: next, removedIds, removedGroups: [] };
    }

    function repairPhase3ExtraIds(parsed, allowedIds) {
        const allowed = new Set((allowedIds || []).map(id => String(normalizeId(id))));
        const next = clonePlainJson(parsed);
        const removedIds = [];
        next.revisions = (Array.isArray(next.revisions) ? next.revisions : []).filter(item => {
            const keep = allowed.has(String(normalizeId(item?.id)));
            if (!keep) removedIds.push(normalizeId(item?.id));
            return keep;
        });
        return { parsed: next, removedIds, removedGroups: [] };
    }

    function repairParsedPhaseExtraIds(phaseTag, parsed, validation, allowedIds) {
        const classification = classifyCoverageRepair(phaseTag, parsed, validation, allowedIds);
        if (!classification.repairable) {
            return { applied: false, reason: classification.reason, threshold: classification.threshold };
        }

        const result = phaseTag === PHASE_TAGS.PHASE1
            ? repairPhase1ExtraIds(parsed, allowedIds)
            : phaseTag === PHASE_TAGS.PHASE2
                ? repairPhase2ExtraIds(parsed, allowedIds)
                : repairPhase3ExtraIds(parsed, allowedIds);
        const removedIds = Array.from(new Set(result.removedIds.map(normalizeId)));
        return {
            applied: removedIds.length > 0,
            parsed: result.parsed,
            metadata: {
                applied: true,
                kind: 'coverage_extra_only',
                removedIds,
                removedGroups: result.removedGroups.filter(gid => gid != null),
                revalidated: false,
                threshold: classification.threshold,
                repairedAt: new Date().toISOString(),
            },
        };
    }

    // === SHARED TOKEN PATTERN ===
    // 동일한 union을 cat-tool-shortcuts.user.js / cat-tool-tb.user.js와 공유한다.
    // 세 스크립트 중 하나라도 수정하면 나머지 두 곳도 함께 갱신한다.
    // 커버:
    //   - {value1}, {0}, {한글}, {value-1}, {user.name} 등 중괄호 플레이스홀더
    //   - %1$s, %2$d, %1$@, %1$i, %1$f 등 위치적 printf
    //   - %@, %s, %d, %i, %f, %05d, %3.2f 등 단순 printf + width spec
    //   - %u, %x, %X, %o, %c, %p, %g, %e 등 추가 printf 타입
    //   - %ld, %lld, %lu, %llu 등 long/longlong 수식
    //   - \n, \r, \t 이스케이프 시퀀스
    //   - <br>, <color=...>, <b>, <size=N>, <sprite=N> 등 임의 HTML/Unity rich text 태그
    //   - [color=#...], [b], [url=...], [sprite] 등 임의 BBCode 태그
    const TOKEN_PATTERN_PARTS = Object.freeze({
        bracePlaceholder: '\\{[^{}]+\\}',                 // 중괄호 플레이스홀더
        positionalPrintf: '%\\d+\\$[sdifuxXocpge@]',       // 위치적 printf
        longPrintf: '%[0-9]*(?:\\.[0-9]+)?l{1,2}[diouxX]', // %ld %lld %lu %llu
        simplePrintf: '%[0-9]*(?:\\.[0-9]+)?[sdifuxXocpge@]', // 단순 printf + width/precision
        escapedControl: '\\\\[nrt]',                       // \n \r \t 리터럴
        richTextTag: '</?[a-zA-Z][^>]*>',                   // 임의 HTML/Unity rich text
        bbcodeTag: '\\[/?[a-zA-Z][^\\]]*\\]',              // 임의 BBCode
    });

    function buildTokenPattern(parts = TOKEN_PATTERN_PARTS) {
        const source = Array.isArray(parts) ? parts.join('|') : Object.values(parts).join('|');
        return new RegExp(source, 'g');
    }

    const TOKEN_PATTERN = buildTokenPattern();
    const ESCAPED_MARKUP_TAG_PATTERN = /&lt;\/?[a-zA-Z][^<>]*?&gt;/g;
    const URL_PATTERN = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;
    const NUMBER_SEQUENCE_PATTERN = /[+-]?\d[\d,]*(?:\.\d+)?(?:[-/]\d[\d,]*(?:\.\d+)?)*%?/g;

    function listEscapedMarkupTags(text) {
        return String(text || '').match(ESCAPED_MARKUP_TAG_PATTERN) || [];
    }

    function countChar(text, ch) {
        return Array.from(String(text || '')).filter(c => c === ch).length;
    }

    function trimUrlToken(token) {
        let out = String(token || '').replace(/[.,;:!?，。！？、]+$/g, '');
        const closingPairs = { ')': '(', ']': '[', '}': '{' };
        while (out) {
            const close = out[out.length - 1];
            const open = closingPairs[close];
            if (!open) break;
            if (countChar(out, close) <= countChar(out, open)) break;
            out = out.slice(0, -1);
        }
        return out;
    }

    function listUrls(text) {
        return (String(text || '').match(URL_PATTERN) || [])
            .map(trimUrlToken)
            .filter(Boolean);
    }

    function stripNumberPreservationNoise(text) {
        return String(text || '')
            .replace(TOKEN_PATTERN, ' ')
            .replace(ESCAPED_MARKUP_TAG_PATTERN, ' ')
            .replace(URL_PATTERN, ' ');
    }

    function listNumberSequences(text) {
        return stripNumberPreservationNoise(text).match(NUMBER_SEQUENCE_PATTERN) || [];
    }

    function buildOrderedPreservationMismatch(id, expected, actual, kind) {
        if (!expected.length && !actual.length) return null;
        if (expected.length === actual.length && expected.every((token, index) => token === actual[index])) return null;
        return { id, expected, actual, kind };
    }

    // 순서 있는 플레이스홀더 리스트 (중복 보존).
    //   extractPlaceholders는 Set 으로 중복을 떨구어 `%s %s` 순서 검사에는 쓰면 안 된다.
    function listPlaceholders(text) {
        return String(text || '').match(TOKEN_PATTERN) || [];
    }

    // hanja-like 검사 전 protected token을 제거한다.
    //   <color=...>, [color=#...] 같은 BBCode/HTML 태그 속 속성명이
    //   한자로 오인되는 경우가 있어 false positive가 발생했다.
    function stripProtectedTokens(text) {
        return String(text || '').replace(TOKEN_PATTERN, '');
    }

    function containsCjkIdeograph(text) {
        return /\p{Script=Han}/u.test(stripProtectedTokens(text));
    }

    function extractPlaceholders(text) {
        // presence(존재 여부) 검사용 — 중복 제거된 토큰 집합
        return Array.from(new Set(String(text || '').match(TOKEN_PATTERN) || []));
    }

    // 중복 플레이스홀더(`%s %s`)도 정확히 비교하기 위한 카운트 맵.
    // src/dst 토큰 카운트 차이를 비교하여 누락/초과 토큰을 토큰별 갯수까지 잡아낸다.
    function countPlaceholders(text) {
        const counts = new Map();
        for (const m of String(text || '').match(TOKEN_PATTERN) || []) {
            counts.set(m, (counts.get(m) || 0) + 1);
        }
        return counts;
    }

    // 토큰 카운트 기반 missing 검사. src 카운트 > dst 카운트인 토큰만 반환.
    // 반환 형식: [{ token, expected, actual }] — Phase 2/3 검증의 missingPlaceholders로 그대로 쓸 수 있음.
    function diffPlaceholderCounts(srcText, dstText) {
        const src = countPlaceholders(srcText);
        const dst = countPlaceholders(dstText);
        const out = [];
        for (const [token, n] of src) {
            const m = dst.get(token) || 0;
            if (m < n) out.push({ token, expected: n, actual: m });
        }
        return out;
    }

    // 토큰 카운트 기반 extra 검사. dst 카운트 > src 카운트인 토큰만 반환.
    // 원문에 없던 `{0}`가 번역에 끼어들거나, `%s`가 1→2로 늘어난 경우를 잡는다.
    // 반환 형식: [{ token, expected, actual }] (expected < actual)
    function diffPlaceholderExtras(srcText, dstText) {
        const src = countPlaceholders(srcText);
        const dst = countPlaceholders(dstText);
        const out = [];
        for (const [token, m] of dst) {
            const n = src.get(token) || 0;
            if (m > n) out.push({ token, expected: n, actual: m });
        }
        return out;
    }

    function countLiteralToken(text, token) {
        if (!token) return 0;
        return String(text || '').split(token).length - 1;
    }

    function normalizeEscapedControlTokensForSource(sourceText, targetText) {
        let text = String(targetText ?? '');
        const original = text;
        const src = String(sourceText || '');
        const replacements = { '\\n': 0, '\\r': 0, '\\t': 0 };

        if (src.includes('\\r') && src.includes('\\n')) {
            const before = text;
            text = text.replace(/\r\n/g, '\\r\\n');
            replacements['\\r'] += countLiteralToken(text, '\\r') - countLiteralToken(before, '\\r');
            replacements['\\n'] += countLiteralToken(text, '\\n') - countLiteralToken(before, '\\n');
        } else if (src.includes('\\n')) {
            const before = text;
            text = text.replace(/\r\n/g, '\\n').replace(/\n/g, '\\n');
            replacements['\\n'] += countLiteralToken(text, '\\n') - countLiteralToken(before, '\\n');
        } else if (src.includes('\\r')) {
            const before = text;
            text = text.replace(/\r\n/g, '\\r').replace(/\r/g, '\\r');
            replacements['\\r'] += countLiteralToken(text, '\\r') - countLiteralToken(before, '\\r');
        }

        if (src.includes('\\t')) {
            const before = text;
            text = text.replace(/\t/g, '\\t');
            replacements['\\t'] += countLiteralToken(text, '\\t') - countLiteralToken(before, '\\t');
        }

        return { text, changed: text !== original, replacements };
    }

    function repairParsedEscapedControlTokens(phaseTag, parsed, segmentSource) {
        const sourceById = new Map((segmentSource || []).map(seg => [normalizeId(seg.id), seg]));
        const listKey = phaseTag === PHASE_TAGS.PHASE2 ? 'translations' : phaseTag === PHASE_TAGS.PHASE3 ? 'revisions' : null;
        if (!listKey || !Array.isArray(parsed?.[listKey])) {
            return { applied: false, parsed, metadata: null };
        }

        let changedParsed = null;
        const changedIds = [];
        const totals = { '\\n': 0, '\\r': 0, '\\t': 0 };

        parsed[listKey].forEach((item, index) => {
            if (typeof item?.t !== 'string') return;
            const id = normalizeId(item.id);
            const src = sourceById.get(id)?.origin_string || '';
            const normalized = normalizeEscapedControlTokensForSource(src, item.t);
            if (!normalized.changed) return;

            if (!changedParsed) {
                changedParsed = { ...parsed, [listKey]: parsed[listKey].map(entry => ({ ...entry })) };
            }
            changedParsed[listKey][index].t = normalized.text;
            changedIds.push(id);
            totals['\\n'] += normalized.replacements['\\n'] || 0;
            totals['\\r'] += normalized.replacements['\\r'] || 0;
            totals['\\t'] += normalized.replacements['\\t'] || 0;
        });

        if (!changedParsed) return { applied: false, parsed, metadata: null };
        return {
            applied: true,
            parsed: changedParsed,
            metadata: {
                kind: 'escaped_control_tokens',
                changedCount: changedIds.length,
                changedIds,
                replacements: totals,
            },
        };
    }

    function stripCodeFence(text) {
        // 모든 ```json/``` 펜스를 제거. LLM이 두 개 블록을 붙이거나 닫는 펜스를
        // 빠뜨려도 안전하게 본문을 노출시키기 위해 글로벌 치환을 사용.
        return String(text || '')
            .trim()
            .replace(/```(?:json)?\s*/gi, '')
            .replace(/```/g, '')
            .trim();
    }

    // 텍스트에서 첫 번째 균형 잡힌 JSON 객체/배열 substring을 추출.
    // 문자열 리터럴과 이스케이프를 인지하므로 본문 뒤에 자연어/추가 블록이
    // 붙어 있어도 첫 완전 객체만 반환한다. 못 찾으면 null.
    // 앞쪽 닫히지 않은 `{` (예: "예: {")이 있으면 다음 후보에서 계속 탐색.
    //   이전에는 첫 시작점이 닫히지 않으면 바로 null 반환해서 뒤 정상 JSON을 놓쳐다.
    // extractAllJsonCandidates에 위임해 첫 후보만 반환한다.
    function extractFirstJsonValue(text) {
        const all = extractAllJsonCandidates(text);
        return all.length ? all[0] : null;
    }

    // 본문에서 모든 균형 잡힌 JSON 후보를 순서대로 추출.
    //   앞쪽 "닫힌 엉뚱한 JSON"(예: `{"example":true}`)이 있어도 뒤의 진짜 JSON을
    //   parseWorkflowJson이 expectedPhase로 골라낼 수 있도록 다중 후보를 제공.
    //   닫히지 않은 시작점은 건너뛴다.
    function extractAllJsonCandidates(text) {
        const src = String(text || '');
        const out = [];
        for (let i = 0; i < src.length; i++) {
            const ch = src[i];
            if (ch !== '{' && ch !== '[') continue;
            const open = ch;
            const close = ch === '{' ? '}' : ']';
            let depth = 0;
            let inString = false;
            let escape = false;
            let closedAt = -1;
            for (let j = i; j < src.length; j++) {
                const c = src[j];
                if (escape) { escape = false; continue; }
                if (inString) {
                    if (c === '\\') escape = true;
                    else if (c === '"') inString = false;
                    continue;
                }
                if (c === '"') { inString = true; continue; }
                if (c === open) depth++;
                else if (c === close) {
                    depth--;
                    if (depth === 0) { closedAt = j; break; }
                }
            }
            if (closedAt >= 0) {
                out.push(src.slice(i, closedAt + 1));
                i = closedAt; // 닫힌 괄호 이후에서 다음 후보 탐색
            }
            // 닫히지 않은 시작점은 버리고 i++로 다음 시작점 탐색
        }
        return out;
    }

    function parseWorkflowJson(rawText, expectedPhase) {
        const cleaned = stripCodeFence(rawText);
        // 1) 통째 파싱 시도
        let parsed = null;
        let firstError = null;
        try {
            parsed = JSON.parse(cleaned);
        } catch (e) {
            firstError = e;
        }
        // 2) 통째 파싱 성공 + phase 일치(또는 expectedPhase 미지정) → 그대로 반환
        if (parsed !== null && (!expectedPhase || parsed.phase === expectedPhase)) {
            return parsed;
        }
        // 3) 모든 JSON 후보를 순회하며 expectedPhase 일치 후보 탐색
        const candidates = extractAllJsonCandidates(cleaned);
        let firstParsed = parsed; // 통째 파싱이 성공했다면 이미 가진 값
        for (const cand of candidates) {
            if (cand === cleaned) continue; // 이미 위에서 시도함
            let p;
            try { p = JSON.parse(cand); } catch { continue; }
            if (firstParsed === null) firstParsed = p;
            if (!expectedPhase || p.phase === expectedPhase) return p;
        }
        // 4) phase 일치 후보 없음. 파싱은 되지만 phase가 다르면 명시적으로 알린다.
        if (firstParsed !== null) {
            if (expectedPhase && firstParsed.phase !== expectedPhase) {
                throw new Error(`phase 불일치: 기대=${expectedPhase}, 실제=${firstParsed.phase}`);
            }
            return firstParsed;
        }
        throw firstError || new Error('JSON 파싱 실패 — 유효한 후보 없음');
    }

    function stripTsvCodeFence(text) {
        return String(text || '')
            .trim()
            .replace(/^```(?:tsv|text)?\s*/i, '')
            .replace(/```\s*$/i, '')
            .trim();
    }

    function parseSimpleTsvRows(rawText) {
        const text = stripTsvCodeFence(rawText);
        if (/^NO_CHANGES\s*$/i.test(text)) {
            return { rows: [], noChanges: true, malformedRows: [] };
        }

        const entries = text
            .split(/\r?\n/)
            .map((line, index) => ({ text: line.trimEnd(), lineNumber: index + 1 }))
            .filter(entry => entry.text.trim())
            .filter(entry => !entry.text.trimStart().startsWith('#'));
        if (!entries.length) return { rows: [], noChanges: false, malformedRows: [] };

        const first = entries[0].text.split('\t').map(cell => cell.trim().toLowerCase());
        const hasHeader = first.includes('id') && first.includes('t');
        const header = hasHeader ? first : ['id', 't', 'r'];
        const body = hasHeader ? entries.slice(1) : entries;
        const idIndex = header.indexOf('id');
        const tIndex = header.indexOf('t');
        const rIndex = header.indexOf('r');
        const rows = [];
        const malformedRows = [];

        for (const entry of body) {
            const cols = entry.text.split('\t');
            const requiredMax = Math.max(idIndex, tIndex);
            if (idIndex < 0 || tIndex < 0 || cols.length <= requiredMax) {
                malformedRows.push({ line: entry.lineNumber, text: limitDiagnosticText(entry.text, 120) });
                continue;
            }
            const rawId = String(cols[idIndex] ?? '').trim();
            const id = normalizeId(rawId);
            if (rawId === '' || id === '') {
                malformedRows.push({ line: entry.lineNumber, text: limitDiagnosticText(entry.text, 120) });
                continue;
            }
            rows.push({
                id,
                t: String(cols[tIndex] ?? ''),
                r: rIndex >= 0 && cols.length > rIndex ? String(cols[rIndex] ?? '') : '',
            });
        }

        return { rows, noChanges: false, malformedRows };
    }

    function buildPhase1GroupById(phase1) {
        const out = new Map();
        for (const group of (phase1?.groups || [])) {
            for (const id of (group?.ids || [])) {
                out.set(normalizeId(id), String(group?.gid ?? ''));
            }
        }
        return out;
    }

    function buildPhase2TranslationById(phase2) {
        return new Map((phase2?.translations || []).map(item => [normalizeId(item?.id), item]));
    }

    function getPhase1Ids(phase1) {
        const out = [];
        for (const group of (phase1?.groups || [])) {
            for (const id of (group?.ids || [])) out.push(normalizeId(id));
        }
        return out;
    }

    function getPhase2Ids(phase2) {
        return (phase2?.translations || []).map(item => normalizeId(item?.id));
    }

    function getBatchPhaseExpectedIds(phaseTag, context = {}) {
        const explicit = Array.isArray(context.expectedIds) ? context.expectedIds.map(normalizeId) : [];
        if (explicit.length) return explicit;
        if (phaseTag === PHASE_TAGS.PHASE2) return getPhase1Ids(context.phase1);
        if (phaseTag === PHASE_TAGS.PHASE3) return getPhase2Ids(context.phase2);
        return [];
    }

    function parseReasonCodes(raw) {
        return String(raw || '')
            .split(',')
            .map(part => part.trim())
            .filter(Boolean);
    }

    function buildBatchPhaseOutputDiagnostics(rowIds, expectedIds, malformedRows, opts = {}) {
        const ids = (rowIds || []).map(normalizeId);
        const expected = (expectedIds || []).map(normalizeId);
        const coverage = analyzeIdCoverage(expected, ids);
        return {
            rowsCount: ids.length,
            extraIds: coverage.extra,
            duplicateIds: coverage.duplicates,
            missingIds: opts.allowOmissions ? [] : coverage.missing,
            malformedRows: malformedRows || [],
        };
    }

    function getParsedBatchPhaseRowIds(phaseTag, parsed) {
        if (phaseTag === PHASE_TAGS.PHASE2) return (parsed?.translations || []).map(item => normalizeId(item?.id));
        if (phaseTag === PHASE_TAGS.PHASE3) return (parsed?.revisions || []).map(item => normalizeId(item?.id));
        return [];
    }

    function wrapPhase2TsvOutput(rawText, context = {}) {
        const parsedTsv = parseSimpleTsvRows(rawText);
        const expectedIds = getBatchPhaseExpectedIds(PHASE_TAGS.PHASE2, context);
        const groupById = buildPhase1GroupById(context.phase1);
        const translations = parsedTsv.rows.map(row => ({
            id: row.id,
            gid: groupById.get(row.id) || '',
            t: row.t,
        }));
        return {
            parsed: {
                attempt_id: String(context.attemptId ?? context.attempt_id ?? ''),
                phase: PHASE_TAGS.PHASE2,
                translations,
            },
            sourceFormat: 'tsv',
            diagnostics: buildBatchPhaseOutputDiagnostics(
                parsedTsv.rows.map(row => row.id),
                expectedIds,
                parsedTsv.malformedRows
            ),
        };
    }

    function buildPhase2RevisionFromRow(row, phase2ById) {
        const original = phase2ById.get(row.id);
        return {
            id: row.id,
            gid: String(original?.gid ?? ''),
            t: row.t,
            r: parseReasonCodes(row.r),
        };
    }

    function wrapPhase3TsvOutput(rawText, context = {}) {
        const parsedTsv = parseSimpleTsvRows(rawText);
        const expectedIds = getBatchPhaseExpectedIds(PHASE_TAGS.PHASE3, context);
        const phase2ById = buildPhase2TranslationById(context.phase2);
        const rowsById = new Map();
        for (const row of parsedTsv.rows) {
            const list = rowsById.get(row.id) || [];
            list.push(row);
            rowsById.set(row.id, list);
        }

        const consumed = new Map();
        const revisions = expectedIds.map(id => {
            const rows = rowsById.get(id) || [];
            if (rows.length) {
                consumed.set(id, 1);
                return buildPhase2RevisionFromRow(rows[0], phase2ById);
            }
            const original = phase2ById.get(id);
            return {
                id,
                gid: String(original?.gid ?? ''),
                t: null,
                r: [],
            };
        });

        for (const row of parsedTsv.rows) {
            const used = consumed.get(row.id) || 0;
            if (used > 0) {
                consumed.set(row.id, used - 1);
                continue;
            }
            revisions.push(buildPhase2RevisionFromRow(row, phase2ById));
        }

        return {
            parsed: {
                attempt_id: String(context.attemptId ?? context.attempt_id ?? ''),
                phase: PHASE_TAGS.PHASE3,
                revisions,
            },
            sourceFormat: 'tsv',
            diagnostics: buildBatchPhaseOutputDiagnostics(
                parsedTsv.rows.map(row => row.id),
                expectedIds,
                parsedTsv.malformedRows,
                { allowOmissions: true }
            ),
        };
    }

    function parseBatchPhaseOutput(rawText, phaseTag, context = {}) {
        try {
            const parsed = parseWorkflowJson(rawText, phaseTag);
            const expectedIds = getBatchPhaseExpectedIds(phaseTag, context);
            return {
                parsed,
                sourceFormat: 'json',
                diagnostics: buildBatchPhaseOutputDiagnostics(
                    getParsedBatchPhaseRowIds(phaseTag, parsed),
                    expectedIds,
                    []
                ),
            };
        } catch (jsonError) {
            if (phaseTag === PHASE_TAGS.PHASE2) return wrapPhase2TsvOutput(rawText, context);
            if (phaseTag === PHASE_TAGS.PHASE3) return wrapPhase3TsvOutput(rawText, context);
            throw jsonError;
        }
    }

    function getJsonErrorContext(text, error) {
        const message = error?.message || '';
        const match = message.match(/position\s+(\d+)/i);
        if (!match) {
            return { message, position: null, before: '', after: '' };
        }

        const position = Number(match[1]);
        return {
            message,
            position,
            before: text.slice(Math.max(0, position - 140), position),
            after: text.slice(position, position + 140),
        };
    }

    function inspectSavedJson(rawText, expectedPhase) {
        // parseWorkflowJson이 내부에서 stripCodeFence를 다시 수행하므로 raw를 그대로 전달.
        // (이전 구현은 cleaned를 또 cleaning하는 중복이 있었다.)
        const cleaned = stripCodeFence(rawText);
        try {
            const parsed = parseWorkflowJson(rawText, expectedPhase);
            return { ok: true, cleaned, parsed };
        } catch (error) {
            return {
                ok: false,
                cleaned,
                error,
                context: getJsonErrorContext(cleaned, error),
            };
        }
    }

    function getSavedResultTopLevelType(parsed, parseError) {
        if (Array.isArray(parsed)) return 'array';
        if (parsed && typeof parsed === 'object') return 'object';
        if (parsed === null && parseError) return 'text';
        if (parsed === null) return 'null';
        return typeof parsed;
    }

    function parseFirstJsonCandidate(candidates) {
        for (const candidate of candidates) {
            try {
                return JSON.parse(candidate);
            } catch (_) {}
        }
        return null;
    }

    function limitDiagnosticText(value, max = 80) {
        const text = String(value ?? '');
        return text.length > max ? `${text.slice(0, max)}...` : text;
    }

    function summarizeSavedResultShape(rawText, expectedPhase) {
        const text = String(rawText || '');
        const cleaned = stripCodeFence(text);
        const candidates = extractAllJsonCandidates(cleaned);
        let parsed = null;
        let parseError = null;

        try {
            parsed = parseWorkflowJson(text, expectedPhase);
        } catch (error) {
            parseError = error;
            parsed = parseFirstJsonCandidate(candidates);
        }

        const topLevelType = getSavedResultTopLevelType(parsed, parseError);
        const keys = topLevelType === 'object'
            ? Object.keys(parsed).slice(0, 12).map(key => limitDiagnosticText(key, 40))
            : [];

        return {
            expectedPhase: expectedPhase || null,
            topLevelType,
            candidateCount: candidates.length,
            keys,
            phase: topLevelType === 'object' && parsed.phase != null ? limitDiagnosticText(parsed.phase, 20) : null,
            attemptId: topLevelType === 'object' ? limitDiagnosticText(parsed.attempt_id || parsed.attemptId || '', 80) || null : null,
            groupsCount: Array.isArray(parsed?.groups) ? parsed.groups.length : null,
            translationsCount: Array.isArray(parsed?.translations) ? parsed.translations.length : null,
            revisionsCount: Array.isArray(parsed?.revisions) ? parsed.revisions.length : null,
            matchesExpectedPhase: !!(expectedPhase && parsed?.phase === expectedPhase),
            parseError: parseError ? limitDiagnosticText(parseError.message || parseError, 120) : null,
        };
    }

    function formatSavedResultShapeSummary(summary) {
        if (!summary) return 'json=unknown';
        const parts = [
            `json=${summary.topLevelType || 'unknown'}`,
            `keys=${summary.keys?.length ? summary.keys.join('|') : '-'}`,
            `phase=${summary.phase || '없음'}`,
            `attempt=${summary.attemptId || '없음'}`,
        ];
        if (summary.groupsCount != null) parts.push(`groups=${summary.groupsCount}`);
        if (summary.translationsCount != null) parts.push(`translations=${summary.translationsCount}`);
        if (summary.revisionsCount != null) parts.push(`revisions=${summary.revisionsCount}`);
        parts.push(`candidates=${summary.candidateCount || 0}`);
        if (summary.parseError) parts.push(`parse=${summary.parseError}`);
        return parts.join(', ');
    }

    function classifySavedResultShapeIssue(summary, opts = {}) {
        if (!summary) return null;
        const details = [];
        const topLevelType = summary.topLevelType || 'unknown';
        const expectedPhase = summary.expectedPhase || '';
        const requireAttemptId = !!opts.requireAttemptId;

        if (topLevelType !== 'object') {
            details.push(`json=${topLevelType}`);
        }
        if (expectedPhase && !summary.phase) {
            details.push('phase 없음');
        } else if (expectedPhase && !summary.matchesExpectedPhase) {
            details.push(`phase 불일치: 기대=${expectedPhase}, 실제=${summary.phase || '없음'}`);
        }
        if (requireAttemptId && !summary.attemptId) {
            details.push('attempt 없음');
        }
        if (topLevelType === 'text' && summary.parseError) {
            details.push(`parse=${summary.parseError}`);
        }

        if (!details.length) return null;

        const messageParts = [];
        if (topLevelType !== 'object') messageParts.push('JSON 객체가 아닙니다');
        if (expectedPhase && !summary.phase) messageParts.push('phase 필드가 없습니다');
        else if (expectedPhase && !summary.matchesExpectedPhase) messageParts.push('phase가 기대값과 다릅니다');
        if (requireAttemptId && !summary.attemptId) messageParts.push('attempt_id가 없습니다');
        if (!messageParts.length && summary.parseError) messageParts.push('JSON 해석에 실패했습니다');

        return {
            type: 'SAVED_RESULT_SHAPE_ERROR',
            expectedPhase,
            details,
            message: messageParts.join(', '),
            recommendation: '저장본 구조가 Phase 출력 계약과 맞지 않습니다. 같은 Phase를 재실행하거나 큰 배치라면 더 작은 범위로 나누어 재시도하세요.',
        };
    }

    function classifySavedResult(rawText) {
        const text = String(rawText || '');
        if (/Read timeout/i.test(text) && /bedrock-runtime/i.test(text)) {
            return {
                type: 'BEDROCK_READ_TIMEOUT',
                message: 'Bedrock 모델 호출이 TMS 백엔드의 대기 시간 안에 끝나지 않았습니다.',
            };
        }
        if (/endpoint URL/i.test(text) && /invoke/i.test(text)) {
            return {
                type: 'MODEL_ENDPOINT_ERROR',
                message: '모델 엔드포인트 호출 오류 문자열이 결과 칸에 저장되었습니다.',
            };
        }
        return null;
    }

    function makeWorkflowError(message, code, meta = null) {
        const error = new Error(message);
        error.workflowCode = code;
        if (meta && typeof meta === 'object') {
            Object.assign(error, meta);
        }
        return error;
    }

    function collectPhase1CategoryIds(Phase1Compact) {
        const out = [];
        if (Array.isArray(Phase1Compact?.cats)) {
            out.push(...Phase1Compact.cats);
        }
        const groups = Array.isArray(Phase1Compact?.groups) ? Phase1Compact.groups : [];
        for (const group of groups) {
            if (Array.isArray(group?.cats)) out.push(...group.cats);
        }
        return out;
    }

    function collectKnownPhase1CategoryIds(categoryIds) {
        const out = [];
        if (Array.isArray(categoryIds)) {
            for (const value of categoryIds) {
                const id = (typeof value === 'object' && value) ? Number(value.id) : Number(value);
                if (Number.isInteger(id) && CATEGORY_ID_SET.has(id)) out.push(id);
            }
        }
        return out;
    }

    function validatePhase1Compact(Phase1Compact, segmentSource) {
        const expectedIds = segmentSource.map(seg => normalizeId(seg.id));
        const groups = Array.isArray(Phase1Compact?.groups) ? Phase1Compact.groups : [];
        const groupedIds = groups.flatMap(group => Array.isArray(group.ids) ? group.ids.map(normalizeId) : []);
        const coverage = analyzeIdCoverage(expectedIds, groupedIds);
        const categoryIds = collectPhase1CategoryIds(Phase1Compact);
        const knownCategoryIds = collectKnownPhase1CategoryIds(categoryIds);
        const hasTopLevelCats = Array.isArray(Phase1Compact?.cats);
        const groupsMissingCats = groups
            .map((group, index) => ({ group, index }))
            .filter(({ group }) => !Array.isArray(group?.cats))
            .map(({ group, index }) => ({ index, gid: group.gid || null }));
        const categoryContractOk = knownCategoryIds.length > 0;
        const invalidGroups = groups
            .map((group, index) => ({ group, index }))
            .filter(({ group }) =>
                !group.gid ||
                !Array.isArray(group.ids) ||
                !Array.isArray(group.rules)
            )
            .map(({ group, index }) => ({ index, gid: group.gid || null }));

        return {
            ok: Phase1Compact?.phase === PHASE_TAGS.PHASE1 &&
                groups.length > 0 &&
                coverage.ok &&
                categoryContractOk &&
                invalidGroups.length === 0,
            coverage,
            invalidGroups,
            categoryIdsCount: categoryIds.length,
            knownCategoryIdsCount: knownCategoryIds.length,
            hasTopLevelCats,
            groupsMissingCats,
            groupsCount: groups.length,
        };
    }

    function buildExpectedGroupMap(Phase1Compact) {
        const expectedGroupById = new Map();
        for (const group of (Phase1Compact?.groups || [])) {
            for (const id of (group.ids || [])) {
                expectedGroupById.set(normalizeId(id), group.gid);
            }
        }
        return expectedGroupById;
    }

    function expandTbTargetTerms(dstTerms) {
        const out = [];
        for (const raw of (Array.isArray(dstTerms) ? dstTerms : [])) {
            const parts = String(raw || '').split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean);
            for (const part of parts) {
                if (!out.includes(part)) out.push(part);
            }
        }
        return out;
    }

    // warn-only 추가 검증 (char 길이, placeholder 순서, TB term 미사용)
    // - charLimitOver: segment.char_limit이 있을 때 final 길이가 limit 초과 (없으면 origin_string 길이 * 2.5 + 30 임시 cap)
    // - placeholderOrderMismatch: source/target placeholder 출현 순서가 다름
    // - tbTermsMissed: tbTerms Map에 source가 있지만 final이 target을 포함하지 않음
    // - escapedTagMismatch/urlMismatch/numberSequenceMismatch: 프롬프트 계약상 보존 토큰 drift
    function computeTranslationWarnings(items, sourceById, tbTerms, opts = {}) {
        const charLimitOver = [];
        const placeholderOrderMismatch = [];
        const tbTermsMissed = [];
        const escapedTagMismatch = [];
        const urlMismatch = [];
        const numberSequenceMismatch = [];
        const tb = tbTerms instanceof Map ? tbTerms : null;
        // TB 매칭 옵션. 기본값은 기존 동작 유지 (case-sensitive, minLen=1).
        const tbCaseSensitive = opts.tbCaseSensitive !== false;
        const tbMinLen = Number.isFinite(opts.tbMinLen) && opts.tbMinLen > 0 ? opts.tbMinLen : 1;

        for (const item of items) {
            if (typeof item.t !== 'string' || !item.t) continue;
            const id = normalizeId(item.id);
            const seg = sourceById.get(id);
            const src = seg?.origin_string || '';
            const finalText = item.t;

            // char limit
            const explicitLimit = Number(seg?.char_limit) || 0;
            const finalLen = Array.from(finalText).length;
            if (explicitLimit > 0) {
                if (finalLen > explicitLimit) charLimitOver.push({ id, length: finalLen, limit: explicitLimit, source: 'segment.char_limit' });
            } else if (src) {
                const srcLen = Array.from(src).length;
                const softLimit = Math.max(30, Math.ceil(srcLen * 2.5));
                if (finalLen > softLimit) charLimitOver.push({ id, length: finalLen, limit: softLimit, source: 'soft(2.5x+30)' });
            }

            // placeholder order
            // extractPlaceholders는 Set이라 `%s %s` 같은 중복 토큰의 순서가 사라진다.
            //   순서 검사에는 listPlaceholders(중복 보존)을 써야 D5 검증과 일관된다.
            const srcPh = listPlaceholders(src);
            if (srcPh.length >= 2) {
                const finalPh = listPlaceholders(finalText);
                const srcSeq = srcPh.filter(p => finalPh.includes(p));
                const finalSeq = finalPh.filter(p => srcPh.includes(p));
                const minLen = Math.min(srcSeq.length, finalSeq.length);
                let mismatched = false;
                for (let i = 0; i < minLen; i += 1) {
                    if (srcSeq[i] !== finalSeq[i]) { mismatched = true; break; }
                }
                if (mismatched) placeholderOrderMismatch.push({ id, expected: srcSeq, actual: finalSeq });
            }

            // 중복 토큰 카운트 부족도 warn-only로 잡기
            const phCountDiff = diffPlaceholderCounts(src, finalText);
            if (phCountDiff.length) {
                placeholderOrderMismatch.push({
                    id,
                    expected: phCountDiff.map(d => `${d.token}×${d.expected}`),
                    actual: phCountDiff.map(d => `${d.token}×${d.actual}`),
                    kind: 'count',
                });
            }

            const escapedTagWarning = buildOrderedPreservationMismatch(
                id,
                listEscapedMarkupTags(src),
                listEscapedMarkupTags(finalText),
                'escaped-tag'
            );
            if (escapedTagWarning) escapedTagMismatch.push(escapedTagWarning);

            const urlWarning = buildOrderedPreservationMismatch(
                id,
                listUrls(src),
                listUrls(finalText),
                'url'
            );
            if (urlWarning) urlMismatch.push(urlWarning);

            const numberWarning = buildOrderedPreservationMismatch(
                id,
                listNumberSequences(src),
                listNumberSequences(finalText),
                'number-sequence'
            );
            if (numberWarning) numberSequenceMismatch.push(numberWarning);

            // tb terms
            // caseSensitive/minLen 옵션 적용. 기본은 기존 동작.
            // tb는 Map<src, target[]>라 다수 target 중 하나라도
            //   dst에 들어있으면 통과.
            if (tb && tb.size && src) {
                const haystackSrc = tbCaseSensitive ? src : src.toLowerCase();
                const haystackDst = tbCaseSensitive ? finalText : finalText.toLowerCase();
                const missed = [];
                for (const [srcTerm, dstTerms] of tb) {
                    if (!srcTerm || !Array.isArray(dstTerms) || dstTerms.length === 0) continue;
                    if (srcTerm.length < tbMinLen) continue;
                    const needleSrc = tbCaseSensitive ? srcTerm : srcTerm.toLowerCase();
                    if (!haystackSrc.includes(needleSrc)) continue;
                    const targetAlternatives = expandTbTargetTerms(dstTerms);
                    const matched = targetAlternatives.some(dstTerm => {
                        if (!dstTerm) return false;
                        const needleDst = tbCaseSensitive ? dstTerm : dstTerm.toLowerCase();
                        return haystackDst.includes(needleDst);
                    });
                    if (!matched) {
                        missed.push({ src: srcTerm, expected: targetAlternatives.join(' / ') });
                    }
                }
                if (missed.length) tbTermsMissed.push({ id, terms: missed });
            }
        }
        return { charLimitOver, placeholderOrderMismatch, tbTermsMissed, escapedTagMismatch, urlMismatch, numberSequenceMismatch };
    }

    function validatePhase2Compact(Phase1Compact, Phase2Compact, segmentSource, options = {}) {
        const expectedIds = segmentSource.map(seg => normalizeId(seg.id));
        const expectedGroupById = buildExpectedGroupMap(Phase1Compact);
        const translations = Array.isArray(Phase2Compact?.translations) ? Phase2Compact.translations : [];
        const actualIds = translations.map(item => normalizeId(item.id));
        const coverage = analyzeIdCoverage(expectedIds, actualIds);

        const wrongGroups = translations
            .filter(item => expectedGroupById.get(normalizeId(item.id)) !== item.gid)
            .map(item => ({
                id: normalizeId(item.id),
                expected: expectedGroupById.get(normalizeId(item.id)),
                actual: item.gid,
            }));

        const sourceById = new Map(segmentSource.map(seg => [normalizeId(seg.id), seg]));
        const invalidTranslationType = translations
            .filter(item => typeof item.t !== 'string')
            .map(item => normalizeId(item.id));

        const emptyTranslations = translations
            .filter(item => typeof item.t === 'string' && !item.t.trim())
            .map(item => normalizeId(item.id));

        const missingPlaceholders = [];
        const extraPlaceholders = [];
        for (const item of translations) {
            const id = normalizeId(item.id);
            const src = sourceById.get(id)?.origin_string || '';
            const translated = typeof item.t === 'string' ? item.t : '';
            // 토큰 카운트 비교로 중복 누락(`%s %s` → `%s`)도 잡는다.
            const diff = diffPlaceholderCounts(src, translated);
            if (diff.length) {
                missingPlaceholders.push({
                    id,
                    missing: diff.map(d => d.expected > 1 ? `${d.token}(×${d.actual}/${d.expected})` : d.token),
                });
            }
            // src에 없거나 더 적은 토큰이 dst에 추가된 경우도 게이트로 잡는다.
            const extras = diffPlaceholderExtras(src, translated);
            if (extras.length) {
                extraPlaceholders.push({
                    id,
                    extra: extras.map(d => d.expected > 0 ? `${d.token}(×${d.actual}/${d.expected})` : `${d.token}(×${d.actual})`),
                });
            }
        }

        // \p{Script=Han}/u로 CJK Extensions A-G까지 감지한다.
        // protected token (BBCode/HTML 태그 속성명)을 제거한 뒤 검사한다.
        const hanjaLike = translations
            .filter(item => typeof item.t === 'string' && containsCjkIdeograph(stripProtectedTokens(item.t)))
            .map(item => normalizeId(item.id));

        // warn-only 추가 검증 (ok에 영향 없음)
        const warnings = computeTranslationWarnings(translations, sourceById, options.tbTerms, options.tbMatch);

        return {
            ok: Phase2Compact?.phase === PHASE_TAGS.PHASE2 &&
                coverage.ok &&
                wrongGroups.length === 0 &&
                invalidTranslationType.length === 0 &&
                emptyTranslations.length === 0 &&
                missingPlaceholders.length === 0 &&
                extraPlaceholders.length === 0 &&
                hanjaLike.length === 0,
            coverage,
            wrongGroups,
            invalidTranslationType,
            emptyTranslations,
            missingPlaceholders,
            extraPlaceholders,
            hanjaLike,
            // TB 누락 요약은 warn-only 공개이며 ok에는 영향 없음.
            tbMissing: warnings.tbTermsMissed || [],
            warnings,
        };
    }

    function validatePhase3Compact(Phase2Compact, Phase3Compact, segmentSource, options = {}) {
        const translations = Array.isArray(Phase2Compact?.translations) ? Phase2Compact.translations : [];
        const expectedIds = translations.map(item => normalizeId(item.id));
        const Phase2ById = new Map(translations.map(item => [normalizeId(item.id), item]));
        const revisions = Array.isArray(Phase3Compact?.revisions) ? Phase3Compact.revisions : [];
        const actualIds = revisions.map(item => normalizeId(item.id));
        const coverage = analyzeIdCoverage(expectedIds, actualIds);

        const wrongGroups = revisions
            .filter(item => Phase2ById.get(normalizeId(item.id))?.gid !== item.gid)
            .map(item => ({
                id: normalizeId(item.id),
                expected: Phase2ById.get(normalizeId(item.id))?.gid,
                actual: item.gid,
            }));

        const missingTField = revisions
            .filter(item => !Object.prototype.hasOwnProperty.call(item, 't'))
            .map(item => normalizeId(item.id));

        const invalidTType = revisions
            .filter(item => Object.prototype.hasOwnProperty.call(item, 't') && item.t !== null && typeof item.t !== 'string')
            .map(item => normalizeId(item.id));

        // Phase2와 동일한 텍스트가 들어온 revision은 사실상 no-op으로 간주 → reason 요구에서 제외
        const effectiveNoOpIds = new Set(
            revisions
                .filter(item => typeof item.t === 'string' && item.t === (Phase2ById.get(normalizeId(item.id))?.t ?? null))
                .map(item => normalizeId(item.id))
        );

        const invalidReasons = revisions
            .filter(item => {
                if (!Array.isArray(item.r)) return true;
                if (typeof item.t === 'string' && item.r.length === 0 && !effectiveNoOpIds.has(normalizeId(item.id))) return true;
                return false;
            })
            .map(item => normalizeId(item.id));

        const finalTextById = new Map();
        const emptyFinals = [];
        for (const item of revisions) {
            const id = normalizeId(item.id);
            const phase2Text = Phase2ById.get(id)?.t || '';
            const finalText = item.t === null ? phase2Text : (typeof item.t === 'string' ? item.t : '');
            finalTextById.set(id, finalText);
            if (!finalText.trim()) emptyFinals.push(id);
        }

        const sourceById = new Map(segmentSource.map(seg => [normalizeId(seg.id), seg]));
        const missingPlaceholders = [];
        const extraPlaceholders = [];
        for (const item of revisions) {
            const id = normalizeId(item.id);
            const src = sourceById.get(id)?.origin_string || '';
            const finalText = finalTextById.get(id) || '';
            // 토큰 카운트 비교로 중복 누락도 잡는다.
            const diff = diffPlaceholderCounts(src, finalText);
            if (diff.length) {
                missingPlaceholders.push({
                    id,
                    missing: diff.map(d => d.expected > 1 ? `${d.token}(×${d.actual}/${d.expected})` : d.token),
                });
            }
            // final 텍스트에 src보다 많은(또는 src에 없던) 토큰이 끼어든 경우도 게이트.
            const extras = diffPlaceholderExtras(src, finalText);
            if (extras.length) {
                extraPlaceholders.push({
                    id,
                    extra: extras.map(d => d.expected > 0 ? `${d.token}(×${d.actual}/${d.expected})` : `${d.token}(×${d.actual})`),
                });
            }
        }

        // \p{Script=Han}/u로 CJK Extensions A-G까지 감지한다.
        // protected token 제거 후 검사한다.
        const hanjaLike = revisions
            .filter(item => containsCjkIdeograph(stripProtectedTokens(finalTextById.get(normalizeId(item.id)) || '')))
            .map(item => normalizeId(item.id));

        // \uc0ac\uc2e4\uc0c1 no-op\uc744 \uc81c\uc678\ud55c \uc2e4\uc81c \ubcc0\uacbd \uac74\uc218
        const changedCount = revisions.filter(item => item.t !== null && !effectiveNoOpIds.has(normalizeId(item.id))).length;

        // warn-only 추가 검증 (final 텍스트 기준)
        const warnInputs = revisions.map(item => ({ id: normalizeId(item.id), gid: item.gid, t: finalTextById.get(normalizeId(item.id)) || '' }));
        const warnings = computeTranslationWarnings(warnInputs, sourceById, options.tbTerms, options.tbMatch);

        return {
            ok: Phase3Compact?.phase === PHASE_TAGS.PHASE3 &&
                coverage.ok &&
                wrongGroups.length === 0 &&
                missingTField.length === 0 &&
                invalidTType.length === 0 &&
                invalidReasons.length === 0 &&
                emptyFinals.length === 0 &&
                missingPlaceholders.length === 0 &&
                extraPlaceholders.length === 0 &&
                hanjaLike.length === 0,
            coverage,
            wrongGroups,
            missingTField,
            invalidTType,
            invalidReasons,
            emptyFinals,
            missingPlaceholders,
            extraPlaceholders,
            hanjaLike,
            // TB 누락 요약은 warn-only로 공개한다.
            tbMissing: warnings.tbTermsMissed || [],
            changedCount,
            warnings,
        };
    }

    function normalizeTbTermRow(source, target) {
        const s = String(source || '').trim();
        const t = String(target || '').trim();
        return s && t ? { source: s, target: t } : null;
    }

    function extractVisibleTbTerms() {
        const terms = [];
        const spans = document.querySelectorAll('div.origin_string[data-type="origin_string"] span.vb[data-tooltip]');
        for (const span of spans) {
            const row = normalizeTbTermRow(span.textContent, span.getAttribute('data-tooltip'));
            if (row) terms.push(row);
        }
        return terms;
    }

    function extractBatchApiTerms(segments) {
        const terms = [];
        for (const seg of (segments || [])) {
            for (const term of (seg.match_terms || [])) {
                const row = normalizeTbTermRow(term.trans?.['zh-Hans'] || term.trans?.zh, term.trans?.ko);
                if (row) terms.push(row);
            }
        }
        return terms;
    }

    function buildBatchTbSummary(segments) {
        // D5 검증과 정합 — 같은 source의 다중 target을 모두 보존.
        //   기존 Map<src, target>는 last-write-wins라 두 번째 target만 살아남고, 이후
        //   validateParsedPhase의 _addTb가 단일 entry만 받아 alternate 표기가 누락됐다.
        //   Map<src, target[]>로 누적한 뒤, formatBatchTbSummary가 그대로 쓸 수 있게
        //   같은 source당 (source, target) 행을 여러 개 펼쳐서 반환한다.
        const merged = new Map();
        function _push(source, target) {
            if (!source || !target) return;
            const arr = merged.get(source);
            if (arr) {
                if (!arr.includes(target)) arr.push(target);
            } else {
                merged.set(source, [target]);
            }
        }
        for (const term of extractBatchApiTerms(segments)) _push(term?.source, term?.target);
        for (const term of extractVisibleTbTerms()) _push(term?.source, term?.target);
        return Array.from(merged.entries())
            .sort((a, b) => a[0].localeCompare(b[0], 'zh-Hans'))
            .flatMap(([source, targets]) => targets.map(target => ({ source, target })));
    }

    function formatBatchTbSummary(tbSummary) {
        if (!tbSummary?.length) return '';
        const rows = ['src\tko'];
        for (const term of tbSummary) {
            rows.push([
                normalizePromptTableCell(term?.source),
                normalizePromptTableCell(term?.target),
            ].join('\t'));
        }
        return [
            '# BATCH_TB_TSV',
            'Columns: src, ko',
            '아래 용어는 현재 배치에서 동일하게 적용하세요.',
            rows.join('\n'),
        ].join('\n');
    }

    function normalizePromptTableCell(value) {
        const text = String(value ?? '').trim();
        if (!text) return '-';
        return text
            .replace(/\t/g, ' ')
            .replace(/\r?\n/g, '\\n')
            .replace(/[ ]{2,}/g, ' ');
    }

    function formatPhase1ResultTsv(parsed) {
        const rows = [
            `cats\t${normalizePromptTableCell((parsed?.cats || []).join(','))}`,
            `global_rules\t${normalizePromptTableCell((parsed?.global_rules || []).join(','))}`,
            '',
            'gid\tids\tcats\ttone\trules',
        ];
        for (const group of (parsed?.groups || [])) {
            rows.push([
                normalizePromptTableCell(group?.gid),
                normalizePromptTableCell((group?.ids || []).join(',')),
                normalizePromptTableCell((group?.cats || []).join(',')),
                normalizePromptTableCell(group?.tone),
                normalizePromptTableCell((group?.rules || []).join(',')),
            ].join('\t'));
        }
        return [
            '# PHASE1_GROUPS_TSV',
            'Columns: gid, ids, cats, tone, rules',
            rows.join('\n'),
        ].join('\n');
    }

    function formatPhase2ResultTsv(parsed) {
        const rows = ['id\tgid\tt'];
        for (const item of (parsed?.translations || [])) {
            rows.push([
                normalizePromptTableCell(item?.id),
                normalizePromptTableCell(item?.gid),
                normalizePromptTableCell(item?.t),
            ].join('\t'));
        }
        return [
            '# PHASE2_TRANSLATIONS_TSV',
            'Columns: id, gid, t',
            rows.join('\n'),
        ].join('\n');
    }

    // ========================================================================
    // §6  번역 입력창 탐색 & 값 주입 (SPA가 변경을 감지하도록)
    // ========================================================================

    // 현재 활성 세그먼트의 번역 입력 textarea 찾기
    // TMS Naive UI 구조에 맞춘 string-item 탐색.
    function findStringItemByStringId(stringId) {
        const targetId = normalizeId(stringId);
        return $$('.string-item')
            .find(item => normalizeId(extractStringIdFromItem(item)) === targetId) || null;
    }

    const TRANSLATION_TEXTAREA_SELECTORS = Object.freeze([
        'textarea[data-tms-lang-input]',
        'textarea[data-tms-translation-input]',
        'textarea[data-role="translation"]',
        'textarea[aria-label*="译文"]',
        'textarea[aria-label*="translation" i]',
        'textarea[placeholder*="译文"]',
        'textarea[placeholder*="translation" i]',
        'textarea.translation-input',
    ]);

    function isWritableTranslationTextarea(textarea) {
        return !!(textarea
            && textarea.tagName === 'TEXTAREA'
            && !textarea.readOnly
            && !textarea.disabled
            && !modalEl?.contains(textarea));
    }

    function getElementDepthWithin(root, el) {
        if (!root || !el) return Number.MAX_SAFE_INTEGER;
        let depth = 0;
        let cur = el;
        while (cur && cur !== root) {
            depth += 1;
            cur = cur.parentElement;
        }
        return cur === root ? depth : Number.MAX_SAFE_INTEGER;
    }

    function findPreferredTranslationTextarea(item) {
        if (!item) return null;
        const candidates = [...item.querySelectorAll('textarea')]
            .filter(isWritableTranslationTextarea);
        if (!candidates.length) return null;

        const score = (textarea, index) => {
            const selectorRank = TRANSLATION_TEXTAREA_SELECTORS.findIndex(selector => {
                try { return textarea.matches(selector); }
                catch (_) { return false; }
            });
            return {
                textarea,
                selectorRank: selectorRank >= 0 ? selectorRank : TRANSLATION_TEXTAREA_SELECTORS.length,
                depth: getElementDepthWithin(item, textarea),
                index,
            };
        };
        return candidates
            .map(score)
            .sort((a, b) => (
                a.selectorRank - b.selectorRank
                || a.depth - b.depth
                || a.index - b.index
            ))[0]?.textarea || null;
    }

    function findTranslationTextareaInItem(item) {
        return findPreferredTranslationTextarea(item);
    }

    function findTranslationTextareaForStringId(stringId) {
        const item = findStringItemByStringId(stringId);
        return findTranslationTextareaInItem(item);
    }

    function findTranslationTextarea(stringId) {
        if (stringId) {
            const explicitTextarea = findTranslationTextareaForStringId(stringId);
            if (explicitTextarea) {
                dverbose(`#${stringId} string-item에서 번역 textarea 발견`);
                return explicitTextarea;
            }
        }

        // 1순위: 활성 string-item 내부의 번역 textarea
        const activeItem = findActiveStringItem();
        if (activeItem) {
            // .info-row 안의 번역 textarea (우측 번역 패널)
            const ta = findTranslationTextareaInItem(activeItem);
            if (ta) {
                dverbose('활성 string-item에서 번역 textarea 발견');
                return ta;
            }
        }

        // 2순위: 현재 포커스된 textarea (사용자가 방금 클릭한 것)
        const focused = document.activeElement;
        if (focused && focused.tagName === 'TEXTAREA' &&
            !modalEl?.contains(focused) && !focused.readOnly && !focused.disabled) {
            dverbose('포커스된 textarea 사용');
            return focused;
        }

        dwarn('활성 번역 textarea를 찾지 못함');
        return null;
    }

    // 엄격 탐색: stringId에 정확히 속한 textarea만 허용한다.
    //   active item / focused fallback은 쓰지 않아 채팅 apply / adopt 같은 쓰기 경로에서
    //   사용자가 세그먼트를 바꾼 뒤 다른 칸에 잘못 쓰는 사고를 차단한다.
    function findTranslationTextareaStrict(stringId) {
        if (!stringId) return null;
        return findTranslationTextareaForStringId(stringId);
    }

    // textarea에 값 주입 + Vue/React가 변경 감지하도록 이벤트 디스패치
    function injectTextareaValue(textarea, value) {
        // React/Vue 공통: 네이티브 setter를 우회해서 값 주입
        const nativeSetter = Object.getOwnPropertyDescriptor(
            window.HTMLTextAreaElement.prototype, 'value'
        ).set;
        nativeSetter.call(textarea, value);

        // 변경 이벤트 연쇄 발생 (프레임워크가 반응하도록)
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.dispatchEvent(new Event('change', { bubbles: true }));

        // Vue Naive UI를 위한 추가 처리: 해당 textarea를 감싸는 wrapper에도 이벤트
        const wrapper = textarea.closest('.n-input');
        if (wrapper) {
            wrapper.dispatchEvent(new Event('input', { bubbles: true }));
        }

        // 포커스 이동 (사용자가 바로 편집할 수 있도록)
        textarea.focus();

        return true;
    }

    // ========================================================================
    // §7  세션 관리 (TTL 기반 자동 정리 + 수동 관리)
    // ========================================================================
    function loadSessions() {
        const v = lsGet(LS_KEYS.SESSIONS, {});
        // 손상된 세션 구조면 기본값으로 폴백한다.
        if (v && typeof v === 'object' && !Array.isArray(v)) return v;
        warnStorageFallback(LS_KEYS.SESSIONS, 'sessions 구조가 객체가 아님', {
            type: Array.isArray(v) ? 'array' : typeof v,
        });
        return {};
    }
    function saveSessions(sessions) {
        // 저장 성공/실패를 호출부에 전파한다.
        return lsSet(LS_KEYS.SESSIONS, sessions);
    }
    function getSession(stringId) {
        const sessions = loadSessions();
        return sessions[stringId] || { messages: [], system: null, source: 'manual', importedFromRunId: null, importedAt: null, updated: Date.now() };
    }
    function setSession(stringId, session) {
        const sessions = loadSessions();
        session.updated = Date.now(); // 마지막 업데이트 시각 기록
        sessions[stringId] = session;
        const ok = saveSessions(sessions);
        // 세션 쓰기 누적 카운터는 N회마다 IDB 백업을 트리거한다.
        if (ok) {
            try { _bumpSessionWriteCounter(); } catch (e) { dwarn('session backup counter bump 실패', e); }
        }
        return ok;
    }
    function clearSession(stringId) {
        const sessions = loadSessions();
        delete sessions[stringId];
        saveSessions(sessions);
    }

    // TTL 기반 자동 정리 (모달 열 때 호출)
    function pruneExpiredSessions() {
        const sessions = loadSessions();
        const now = Date.now();
        const ttlDays = getStorageTuningValue('sessionTtlDays');
        const ttlMs = ttlDays * 24 * 60 * 60 * 1000;
        let removed = 0;
        for (const [id, session] of Object.entries(sessions)) {
            const updated = session.updated || 0;
            const age = now - updated;
            if (age < 0) continue;
            if (age > ttlMs) {
                delete sessions[id];
                removed++;
            }
        }
        if (removed > 0) {
            saveSessions(sessions);
            dinfo(`${ttlDays}일 이상 된 세션 ${removed}개 자동 정리됨`);
        }
        return removed;
    }

    // 세션 통계 (설정 패널용)
    function getSessionStats() {
        const sessions = loadSessions();
        const ids = Object.keys(sessions);
        const json = JSON.stringify(sessions);
        const sizeKb = (new Blob([json]).size / 1024).toFixed(1);
        let oldestAge = 0;
        const now = Date.now();
        for (const s of Object.values(sessions)) {
            const age = now - (s.updated || 0);
            if (age < 0) continue;
            if (age > oldestAge) oldestAge = age;
        }
        const oldestDays = Math.floor(oldestAge / (24 * 60 * 60 * 1000));
        return {
            count: ids.length,
            sizeKb,
            oldestDays,
        };
    }

    // 모든 세션 삭제 (프롬프트는 유지)
    function clearAllSessions() {
        saveSessions({});
    }

    // 워크스페이스 전체 통계 (sessions + prompts + runs + overrides + IDB slots + LS approx)
    // 설정 패널 "📊 저장 현황" 카드와 관리 섹션이 공유.
    function getWorkspaceStats() {
        const errors = [];
        const safeRead = (source, read, fallback) => {
            try {
                return read();
            } catch (e) {
                errors.push({
                    source,
                    message: e && e.message ? e.message : String(e),
                });
                return fallback;
            }
        };
        const sessions = safeRead('sessions', () => loadSessions(), {});
        const prompts = safeRead('prompts', () => loadPrompts(), []);
        const runs = safeRead('batchRuns', () => loadBatchRuns(), {});
        const overrides = safeRead('reviewOverrides', () => loadReviewOverrides(), {});

        const sessionCount = Object.keys(sessions).length;
        const promptCount = Array.isArray(prompts) ? prompts.length : 0;
        const runCount = Object.keys(runs).length;

        // override count + orphan
        let overrideCount = 0;
        let orphanOverrideRunCount = 0;
        let orphanOverrideEntryCount = 0;
        for (const [runId, bucket] of Object.entries(overrides)) {
            const n = Object.keys(bucket || {}).length;
            overrideCount += n;
            if (!runs[runId]) {
                orphanOverrideRunCount++;
                orphanOverrideEntryCount += n;
            }
        }

        // LS approx size (우리가 쓰는 키만)
        let lsBytes = 0;
        try {
            for (const k of Object.values(LS_KEYS)) {
                const v = localStorage.getItem(k);
                if (v != null) lsBytes += k.length + v.length;
            }
        } catch (e) {
            errors.push({
                source: 'localStorage',
                message: e && e.message ? e.message : String(e),
            });
        }
        const lsKb = (lsBytes / 1024).toFixed(1);

        return {
            sessionCount, promptCount, runCount,
            overrideCount, orphanOverrideRunCount, orphanOverrideEntryCount,
            lsBytes, lsKb,
            errors,
            hasErrors: errors.length > 0,
        };
    }

    // override 관리 (수동 정리)
    function clearOverridesForRun(runId) {
        if (!runId) return 0;
        const all = loadReviewOverrides();
        const bucket = all[runId];
        const n = bucket ? Object.keys(bucket).length : 0;
        if (n > 0) {
            delete all[runId];
            saveReviewOverrides(all);
        }
        return n;
    }
    function pruneOrphanOverrides() {
        const all = loadReviewOverrides();
        const runs = loadBatchRuns();
        let removedRuns = 0, removedEntries = 0;
        for (const runId of Object.keys(all)) {
            if (!runs[runId]) {
                removedEntries += Object.keys(all[runId] || {}).length;
                delete all[runId];
                removedRuns++;
            }
        }
        if (removedRuns > 0) saveReviewOverrides(all);
        return { removedRuns, removedEntries };
    }

    function cleanupPrunedBatchRunReferences(runId) {
        const out = { removedOverrideRuns: 0, nullifiedSessions: 0, removedAppliedEntries: 0 };
        try {
            const n = clearOverridesForRun(runId);
            if (n > 0) out.removedOverrideRuns = 1;
        } catch (e) { dwarn(`pruneOldRuns override cleanup 실패 ${runId}`, e); }
        try {
            out.nullifiedSessions += nullifyDanglingImportedFromRunId(runId) || 0;
        } catch (e) { dwarn(`pruneOldRuns importedFromRunId cleanup 실패 ${runId}`, e); }
        try {
            out.removedAppliedEntries += clearAppliedFromBatchByRunId(runId) || 0;
        } catch (e) { dwarn(`pruneOldRuns appliedFromBatch cleanup 실패 ${runId}`, e); }
        return out;
    }

    // run GC 정책 = (가장 최근 keepRecent개는 무조건 유지) AND (활성 run 보호) AND (보호 상태 보호) AND (maxAgeDays 초과만 삭제 후보).
    // dryRun=true면 candidates만 반환. dryRun=false면 실제 삭제 저장 성공 후 짝 override + dangling import + applied 기록 정리.
    function pruneOldRuns(opts = {}) {
        const {
            keepRecent = getBatchRunRetentionPolicy().keepRecent,
            maxAgeDays = getBatchRunRetentionPolicy().maxAgeDays,
            protectActive = true,
            protectStatuses = ['running', 'phase3_ready'],
            dryRun = true,
        } = opts;
        const runs = loadBatchRuns();
        const activeId = (() => { try { return getActiveBatchRunId && getActiveBatchRunId(); } catch { return null; } })();
        const protectSet = new Set(protectStatuses);
        const ageMs = Math.max(0, maxAgeDays) * 24 * 60 * 60 * 1000;
        const now = Date.now();
        const ts = (r) => {
            const v = r.updatedAt || r.createdAt || '';
            const t = Date.parse(v);
            return Number.isFinite(t) ? t : 0;
        };
        const sorted = Object.entries(runs).sort((a, b) => ts(b[1]) - ts(a[1]));
        const protectedByRecent = new Set(sorted.slice(0, Math.max(0, keepRecent)).map(([id]) => id));
        const candidates = [];
        for (const [id, r] of sorted) {
            if (protectedByRecent.has(id)) continue;
            if (protectActive && id === activeId) continue;
            if (protectSet.has(String(r.status || ''))) continue;
            const t = ts(r);
            if (t === 0) continue; // timestamp 미상은 보수적으로 보호
            if (now - t < ageMs) continue;
            candidates.push({
                id,
                status: String(r.status || '?'),
                ageDays: Math.floor((now - t) / (24 * 60 * 60 * 1000)),
            });
        }
        if (dryRun) {
            return {
                candidates,
                removed: 0,
                removedOverrideRuns: 0,
                nullifiedSessions: 0,
                removedAppliedEntries: 0,
                saveFailed: false,
            };
        }
        let removedOverrideRuns = 0;
        let nullifiedSessions = 0;
        let removedAppliedEntries = 0;
        const remaining = { ...runs };
        for (const c of candidates) {
            delete remaining[c.id];
        }
        if (candidates.length > 0) {
            const saved = saveBatchRuns(remaining, { skipGc: true });
            if (!saved) {
                return {
                    candidates,
                    removed: 0,
                    removedOverrideRuns: 0,
                    nullifiedSessions: 0,
                    removedAppliedEntries: 0,
                    saveFailed: true,
                };
            }
        }
        for (const c of candidates) {
            const cleanup = cleanupPrunedBatchRunReferences(c.id);
            removedOverrideRuns += cleanup.removedOverrideRuns;
            nullifiedSessions += cleanup.nullifiedSessions;
            removedAppliedEntries += cleanup.removedAppliedEntries;
        }
        return {
            candidates,
            removed: candidates.length,
            removedOverrideRuns,
            nullifiedSessions,
            removedAppliedEntries,
            saveFailed: false,
        };
    }

    // import diff/preview. 백업 JSON과 현재 LS를 비교해 신규/덮어쓸/동일 카운트를 카테고리별로 계산.
    // sessions/batchRuns/overrides는 id-keyed 객체, prompts는 array(name keyed)로 가정.
    function diffImportPreview(data) {
        const out = {
            sessions: null, prompts: null, batchRuns: null, overrides: null,
        };
        const stableStringify = (v) => {
            try { return JSON.stringify(v); } catch { return String(v); }
        };
        const diffObj = (incoming, current) => {
            let added = 0, overwrite = 0, same = 0;
            const inc = incoming || {};
            const cur = current || {};
            for (const k of Object.keys(inc)) {
                if (!(k in cur)) { added++; continue; }
                if (stableStringify(inc[k]) === stableStringify(cur[k])) same++;
                else overwrite++;
            }
            return { added, overwrite, same, incoming: Object.keys(inc).length };
        };
        if (data && data.sessions) {
            try { out.sessions = diffObj(data.sessions, loadSessions()); }
            catch { out.sessions = diffObj(data.sessions, {}); }
        }
        if (data && data.batchRuns) {
            try { out.batchRuns = diffObj(data.batchRuns, loadBatchRuns()); }
            catch { out.batchRuns = diffObj(data.batchRuns, {}); }
        }
        if (data && data.overrides) {
            // override는 runId 단위가 아니라 stringId entry 단위로 카운트하는 게 의미가 있음
            const incoming = data.overrides || {};
            const current = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
            let added = 0, overwrite = 0, same = 0, total = 0;
            for (const runId of Object.keys(incoming)) {
                const incBucket = incoming[runId] || {};
                const curBucket = current[runId] || {};
                for (const stringId of Object.keys(incBucket)) {
                    total++;
                    if (!(stringId in curBucket)) { added++; continue; }
                    if (stableStringify(incBucket[stringId]) === stableStringify(curBucket[stringId])) same++;
                    else overwrite++;
                }
            }
            out.overrides = { added, overwrite, same, incoming: total };
        }
        if (data && Array.isArray(data.prompts)) {
            const cur = (() => { try { return loadPrompts(); } catch { return []; } })();
            const curMap = new Map((cur || []).map(p => [p && p.name, p]));
            let added = 0, overwrite = 0, same = 0;
            for (const p of data.prompts) {
                const name = p && p.name;
                if (!curMap.has(name)) { added++; continue; }
                if (stableStringify(p) === stableStringify(curMap.get(name))) same++;
                else overwrite++;
            }
            out.prompts = { added, overwrite, same, incoming: data.prompts.length };
        }
        return out;
    }

    // run → 그 run으로 만들어진 chat 세션 역방향 조회.
    // 반환: [{stringId, updated, importedAt, msgCount, lastMsgPreview}], updated 내림차순.
    function findSessionsForRun(runId) {
        if (!runId) return [];
        const sessions = loadSessions();
        const out = [];
        for (const [stringId, s] of Object.entries(sessions || {})) {
            if (!s || s.importedFromRunId !== runId) continue;
            const msgs = Array.isArray(s.messages) ? s.messages : [];
            const last = msgs[msgs.length - 1];
            const preview = last && typeof last.content === 'string'
                ? last.content.slice(0, 80).replace(/\s+/g, ' ').trim()
                : '';
            out.push({
                stringId,
                updated: s.updated || 0,
                importedAt: s.importedAt || null,
                msgCount: msgs.length,
                lastMsgPreview: preview,
            });
        }
        out.sort((a, b) => (b.updated || 0) - (a.updated || 0));
        return out;
    }

    // Factory Reset. 모든 LS 워크스페이스 키와 IDB 백업을 비운다.
    // - 안전망: 호출 직전에 자동 1회 IDB 백업 (caller가 별도 호출). 본 함수는 LS만 정리.
    // - prompts는 옵션 (기본은 보존: 사용자가 손수 만든 시스템 프롬프트는 잘 보존되어야 함).
    // - 반환: { clearedKeys: [...], promptsCleared: bool }
    function factoryResetWorkspace(opts = {}) {
        const { includePrompts = false } = opts;
        const clearedKeys = [];
        const targetKeys = [
            LS_KEYS.SESSIONS,
            LS_KEYS.BATCH_RUNS,
            LS_KEYS.ACTIVE_BATCH_RUN,
            LS_KEYS.APPLIED_FROM_BATCH,
            LS_KEYS.REVIEW_OVERRIDES,
            LS_KEYS.OVERRIDE_WRITE_COUNTER,
            LS_KEYS.SESSION_WRITE_COUNTER,
            LS_KEYS.BACKUP_NEXT_SLOT,
            LS_KEYS.COMPACT_MODE,
        ];
        if (includePrompts) {
            targetKeys.push(LS_KEYS.SYSTEM_PROMPTS);
            targetKeys.push(LS_KEYS.ACTIVE_PROMPT_ID);
            // 제거된 legacy LS 키도 잔여 흔적 정리 대상에 포함.
            targetKeys.push('tms_workflow_chat_active_prompt_v1');
            targetKeys.push('tms_workflow_batch_active_prompt_v1');
            targetKeys.push('tms_workflow_prompt_lock_v1');
        }
        for (const k of targetKeys) {
            try {
                if (localStorage.getItem(k) != null) {
                    localStorage.removeItem(k);
                    clearedKeys.push(k);
                }
            } catch (e) { try { console.warn(LOG_TAG, 'reset key 실패', k, e); } catch {} }
        }
        return { clearedKeys, promptsCleared: !!includePrompts };
    }

    // 위험 작업 직전 안전망 백업. triggerBackupAsync('pre-action') wrapper.
    // - 호출 후 짧게 sleep해서 IDB 쓰기가 시작되도록.
    async function preActionBackup(actionLabel) {
        // IDB write 완료를 실제로 기다린다 (기존 200ms sleep 제거).
        //   IDB blocked/quota로 실패하면 false 반환 → 호출부가 reset/위험 액션을 중단.
        try {
            if (typeof createBackupNow === 'function') {
                await createBackupNow('pre-action');
                logActivity('backup', `pre-action 백업 (${actionLabel || 'unknown'})`);
                return true;
            }
        } catch (e) {
            try { console.warn(LOG_TAG, 'pre-action backup 실패', e); } catch {}
            try { logActivity('error', `pre-action 백업 실패 (${actionLabel || 'unknown'}): ${e?.message || e}`); } catch {}
        }
        return false;
    }

    // BATCH_RUNS GC 시 SESSIONS의 dangling importedFromRunId nullify.
    // - 세션 자체는 유지 (대화 이력 손실 방지). importedFromRunId만 null로 설정.
    // - source는 'batch_import' 그대로 둔다 (히스토리 흔적 보존).
    // 반환: nullify된 세션 개수
    function nullifyDanglingImportedFromRunId(runId) {
        if (!runId) return 0;
        const sessions = loadSessions();
        let count = 0;
        for (const id of Object.keys(sessions)) {
            const s = sessions[id];
            if (s && s.importedFromRunId === runId) {
                s.importedFromRunId = null;
                count++;
            }
        }
        if (count > 0) saveSessions(sessions);
        return count;
    }

    // 프롬프트 redact 헬퍼.
    //   includePrompts: true로 export할 때, 기본은 content를 {redacted:true,length,hash}로 마스킹.
    //   prompt 원문이 백업 파일/공유 채널로 새는 걸 막는다. 사용자가 raw가 필요하면 명시적으로 redactPromptContent:false 지정.
    function _redactPromptContent(prompts) {
        if (!Array.isArray(prompts)) return prompts;
        return prompts.map((p) => {
            if (!p || typeof p !== 'object') return p;
            const content = typeof p.content === 'string' ? p.content : '';
            const len = content.length;
            let h = 5381;
            for (let i = 0; i < len; i++) h = ((h << 5) + h + content.charCodeAt(i)) | 0;
            const hex = (h >>> 0).toString(16).padStart(8, '0');
            const { content: _omit, ...rest } = p;
            return { ...rest, content: { redacted: true, length: len, hash: hex } };
        });
    }

    // Export: 세션만 / 프롬프트만 / 전체 선택 가능
    // includeBatchRuns / includeOverrides 옵션으로 워크스페이스 통째로 백업 가능.
    // includePrompts: true일 때 redactPromptContent 기본 true.
    function exportSessionsJson(opts = {}) {
        const {
            includeSessions = true,
            includePrompts = false,
            includeBatchRuns = false,
            includeOverrides = false,
            includeCategoryGuidelines = false, // 카테고리 가이드라인 22개 슬롯 백업
            stripRawSegments = true, // batch run의 무거운 raw 섹션 기본 제거
            redactPromptContent = true, // 기본 redact, 명시적으로 false 줄 때만 raw
        } = opts;
        const data = {
            version: 3, // workspace 필드 포함 export 형식
            exported: new Date().toISOString(),
            schemaVersion: typeof CURRENT_SCHEMA_VERSION !== 'undefined' ? CURRENT_SCHEMA_VERSION : 1,
        };
        if (includeSessions) data.sessions = loadSessions();
        if (includePrompts) {
            const raw = loadPrompts();
            data.prompts = redactPromptContent ? _redactPromptContent(raw) : raw;
            data.promptsRedacted = !!redactPromptContent;
        }
        if (includeOverrides) {
            try { data.overrides = loadReviewOverrides(); } catch { data.overrides = {}; }
        }
        if (includeBatchRuns) {
            try {
                const raw = loadBatchRuns();
                if (stripRawSegments && typeof _stripRunForBackup === 'function') {
                    const stripped = {};
                    for (const [id, r] of Object.entries(raw)) stripped[id] = _stripRunForBackup(r);
                    data.batchRuns = stripped;
                } else {
                    data.batchRuns = raw;
                }
            } catch { data.batchRuns = {}; }
        }
        // 카테고리 가이드라인 (원본 그대로 명시적 포함 시에만).
        if (includeCategoryGuidelines) {
            try { data.categoryGuidelines = loadCategoryGuidelines(); } catch { data.categoryGuidelines = {}; }
            try { data.categoryGuidelinesEnabled = loadCategoryGuidelinesEnabled(); } catch { data.categoryGuidelinesEnabled = true; }
        }
        return JSON.stringify(data, null, 2);
    }

    // Import: 세션과 프롬프트를 선택적으로 복원
    // 반환: { sessionsCount, promptsCount, overridesCount, batchRunsCount, hasSessions, hasPrompts, hasOverrides, hasBatchRuns }
    function importSessionsJson(jsonStr, opts = {}) {
        const {
            restoreSessions = true,
            restorePrompts = false,
            restoreOverrides = false,
            restoreBatchRuns = false,
            restoreCategoryGuidelines = false,
            mergeSessions = false, // true면 기존 세션에 병합, false면 덮어쓰기
            mergeOverrides = false,
            mergeBatchRuns = false,
        } = opts;

        const data = JSON.parse(jsonStr);
        const hasSessions = !!data.sessions;
        const hasPrompts = !!data.prompts;
        const hasOverrides = !!data.overrides;
        const hasBatchRuns = !!data.batchRuns;
        const hasCategoryGuidelines = data.categoryGuidelines !== undefined;
        if (!hasSessions && !hasPrompts && !hasOverrides && !hasBatchRuns && !hasCategoryGuidelines) {
            throw new Error('잘못된 형식: sessions/prompts/overrides/batchRuns/categoryGuidelines 중 하나도 없습니다.');
        }

        // pre-validation — 저장 전에 포맷 검증을 한 번 끝낸 다음 저장 시작.
        //   기존엔 prompts 단계에서 redacted/형식 오류를 throw했는데, 그 시점엔 이미 sessions가 저장되어
        //   _rollbackImport 호출 없이 부분 적용 상태로 남을 수 있었다. 저장 이전에 한 번에 검증한다.
        let _validatedPromptList = null;
        // 페이로드 타입 검증을 prompts 검증과 같은 단계에서 같이 처리.
        //   sessions/overrides/batchRuns는 plain object, prompts는 array여야 한다.
        //   잘못된 타입(문자열·배열 혼동·null)이 그대로 LS에 들어가면 이후 load 함수의
        //   defensive 가드 fallback에 의존하게 되어 백업 시점의 원본 데이터를 잃을 수 있다.
        function _isPlainObject(v) {
            return !!v && typeof v === 'object' && !Array.isArray(v);
        }
        if (restoreSessions && hasSessions && !_isPlainObject(data.sessions)) {
            throw new Error('sessions 페이로드가 객체 형태가 아닙니다 (import 중단).');
        }
        if (restoreOverrides && hasOverrides && !_isPlainObject(data.overrides)) {
            throw new Error('overrides 페이로드가 객체 형태가 아닙니다 (import 중단).');
        }
        if (restoreBatchRuns && hasBatchRuns && !_isPlainObject(data.batchRuns)) {
            throw new Error('batchRuns 페이로드가 객체 형태가 아닙니다 (import 중단).');
        }
        if (restorePrompts && hasPrompts && !Array.isArray(data.prompts)) {
            throw new Error('prompts 페이로드가 배열 형태가 아닙니다 (import 중단).');
        }
        if (restorePrompts && hasPrompts) {
            if (data.promptsRedacted) {
                throw new Error('이 백업의 프롬프트 내용은 redacted 상태라 복원할 수 없습니다. 원문 포함 백업을 사용하세요 (export 시 redactPromptContent: false).');
            }
            const safe = (data.prompts || []).filter(p => p && typeof p.content === 'string');
            if (safe.length !== (data.prompts || []).length) {
                throw new Error(`프롬프트 ${(data.prompts || []).length - safe.length}개가 잘못된 형식(content가 string이 아님)으로 복원 중단.`);
            }
            _validatedPromptList = safe;
        }

        let categoryGuidelinesCount = 0;
        let sessionsCount = 0;
        let promptsCount = 0;
        let overridesCount = 0;
        let batchRunsCount = 0;

        // import 원자성 강화.
        //   기존엔 saveSessions/savePrompts/saveReviewOverrides 반환값을 무시해
        //   sessions 저장은 실패했지만 overrides/runs는 그대로 쓰이는 일이 있을 수 있었다.
        //   import 시작 전 LS 스냅을 떨어 실패 시 rollback하고, 모든 save 반환값을 검사한다.
        const _priorSnapshot = {
            sessions: restoreSessions && hasSessions ? loadSessions() : null,
            prompts: restorePrompts && hasPrompts ? loadPrompts() : null,
            overrides: restoreOverrides && hasOverrides ? loadReviewOverrides() : null,
            batchRuns: restoreBatchRuns && hasBatchRuns ? loadBatchRuns() : null,
        };
        function _rollbackImport(reason) {
            try {
                if (_priorSnapshot.sessions !== null) saveSessions(_priorSnapshot.sessions);
                if (_priorSnapshot.prompts !== null) savePrompts(_priorSnapshot.prompts);
                if (_priorSnapshot.overrides !== null) saveReviewOverrides(_priorSnapshot.overrides);
                if (_priorSnapshot.batchRuns !== null) saveBatchRuns(_priorSnapshot.batchRuns, { skipGc: true });
                try { logActivity('warn', `import rollback: ${reason}`); } catch (_) {}
            } catch (e) {
                try { logActivity('error', `import rollback 자체 실패: ${e.message}`); } catch (_) {}
            }
        }

        if (restoreSessions && hasSessions) {
            const payload = mergeSessions ? { ...loadSessions(), ...data.sessions } : data.sessions;
            const ok = saveSessions(payload);
            if (!ok) {
                _rollbackImport('saveSessions 실패');
                throw new Error('sessions 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
            }
            sessionsCount = Object.keys(data.sessions).length;
        }

        if (restorePrompts && hasPrompts) {
            // pre-validation으로 이미 redacted/형식 검증 완료.
            //   여기서는 저장 및 rollback만 담당.
            const safe = _validatedPromptList || [];
            const promptsOk = savePrompts(safe);
            if (!promptsOk) {
                _rollbackImport('savePrompts 실패');
                throw new Error('prompts 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
            }
            promptsCount = safe.length;
        }

        if (restoreOverrides && hasOverrides) {
            let payload;
            if (mergeOverrides) {
                const existing = loadReviewOverrides();
                const merged = { ...existing };
                for (const [runId, bucket] of Object.entries(data.overrides)) {
                    merged[runId] = { ...(merged[runId] || {}), ...bucket };
                }
                payload = merged;
            } else {
                payload = data.overrides;
            }
            // saveReviewOverrides 실패 전파.
            const ok = saveReviewOverrides(payload);
            if (!ok) {
                _rollbackImport('saveReviewOverrides 실패');
                throw new Error('overrides 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
            }
            overridesCount = Object.values(data.overrides).reduce((sum, b) => sum + Object.keys(b || {}).length, 0);
        }

        if (restoreBatchRuns && hasBatchRuns) {
            // import 시에도 10건 자동 잘림 방지를 위해 skipGc 사용.
            // JSON export 기본값이 stripRawSegments=true라 import된 run도 segments 없음 → 백업 복원과 동일 표시.
            // 저장 실패를 throw로 호출부에 전파한다.
            const incoming = _markRunsAsRestored({ ...data.batchRuns });
            const ok = mergeBatchRuns
                ? saveBatchRuns({ ...loadBatchRuns(), ...incoming }, { skipGc: true })
                : saveBatchRuns(incoming, { skipGc: true });
            if (!ok) {
                try { logActivity('error', `import: batch run 저장 실패 (LS quota?)`, { count: Object.keys(incoming).length }); } catch (_) {}
                _rollbackImport('saveBatchRuns 실패');
                throw new Error('batch run 저장 실패 — LS 용량 초과 가능성. 워크스페이스 탭에서 오래된 run 정리 후 다시 시도하세요. 변경 사항은 롤백되었습니다.');
            }
            // overwrite import는 기존 runs 집합을 통째로 교체하므로
            //   사라진 runId를 가리키던 applied-from-batch 기록을 같이 정리.
            //   merge import는 기존 runs를 보존하므로 orphan이 생기지 않는다.
            if (!mergeBatchRuns) {
                try { pruneAppliedFromBatchOrphans(new Set(Object.keys(incoming))); } catch (e) { dwarn('import: applied orphan 정리 실패', e); }
            }
            batchRunsCount = Object.keys(data.batchRuns).length;
        }

        // 카테고리 가이드라인 복원 (항상 overwrite). enabled 스위치도 같이 적용.
        if (restoreCategoryGuidelines && hasCategoryGuidelines) {
            const incoming = (data.categoryGuidelines && typeof data.categoryGuidelines === 'object' && !Array.isArray(data.categoryGuidelines))
                ? data.categoryGuidelines : {};
            const cgOk = saveCategoryGuidelines(incoming);
            if (!cgOk) {
                _rollbackImport('saveCategoryGuidelines 실패');
                throw new Error('categoryGuidelines 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
            }
            if (typeof data.categoryGuidelinesEnabled === 'boolean') {
                try { saveCategoryGuidelinesEnabled(data.categoryGuidelinesEnabled); } catch (_) {}
            }
            categoryGuidelinesCount = Object.keys(incoming).length;
        }

        return {
            sessionsCount, promptsCount, overridesCount, batchRunsCount, categoryGuidelinesCount,
            hasSessions, hasPrompts, hasOverrides, hasBatchRuns, hasCategoryGuidelines,
        };
    }

    // ========================================================================
    // §8  IndexedDB ring 백업
    // - 5 slot ring buffer. nextSlot은 LS에 보관(IDB 실패 시에도 진행).
    // - snapshot 내용: sessions(전체) + overrides(전체) + runs(메타+parsed only, raw 제외)
    // - trigger: override 누적 N회, 또는 Phase3 완료, 또는 수동.
    // - restore: LS의 sessions/runs/overrides가 모두 비어 있을 때만 prompt.
    // ========================================================================
    let _backupDbPromise = null;
    function openBackupDb() {
        if (_backupDbPromise) return _backupDbPromise;
        if (typeof indexedDB === 'undefined') {
            return Promise.reject(new Error('IndexedDB unavailable'));
        }
        const openPromise = new Promise((resolve, reject) => {
            let req;
            try { req = indexedDB.open(BACKUP_DB_NAME, BACKUP_DB_VERSION); }
            catch (e) { reject(e); return; }
            req.onupgradeneeded = (ev) => {
                const db = ev.target.result;
                if (!db.objectStoreNames.contains(BACKUP_STORE)) {
                    db.createObjectStore(BACKUP_STORE, { keyPath: 'slot' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error('IDB open failed'));
            req.onblocked = () => reject(new Error('IDB open blocked'));
        });
        _backupDbPromise = openPromise;
        // 실패한 open promise는 캐시에 남기지 않는다.
        // 브라우저/사이트 상태가 회복된 뒤 다음 백업/복원 호출에서 다시 열 수 있게 한다.
        openPromise.catch(() => {
            if (_backupDbPromise === openPromise) _backupDbPromise = null;
        });
        return openPromise;
    }

    function settleIdbOnce(resolve, reject, timerRef) {
        let settled = false;
        return (ok, value) => {
            if (settled) return;
            settled = true;
            if (timerRef && timerRef.id) clearTimeout(timerRef.id);
            if (ok) resolve(value);
            else reject(value);
        };
    }

    function _idbReq(req, { label = 'IDB request', timeoutMs = IDB_REQUEST_TIMEOUT_MS } = {}) {
        return new Promise((resolve, reject) => {
            const timerRef = { id: null };
            const settle = settleIdbOnce(resolve, reject, timerRef);
            timerRef.id = setTimeout(() => {
                settle(false, new Error(`${label} timed out after ${timeoutMs}ms`));
            }, timeoutMs);
            try {
                req.onsuccess = () => settle(true, req.result);
                req.onerror = () => settle(false, req.error || new Error(`${label} failed`));
            } catch (e) {
                settle(false, e);
            }
        });
    }

    async function writeBackupSlot(snapshot) {
        const db = await openBackupDb();
        return new Promise((resolve, reject) => {
            const timerRef = { id: null };
            const settle = settleIdbOnce(resolve, reject, timerRef);
            timerRef.id = setTimeout(() => {
                settle(false, new Error(`IDB backup transaction timed out after ${IDB_TRANSACTION_TIMEOUT_MS}ms`));
            }, IDB_TRANSACTION_TIMEOUT_MS);
            try {
                const tx = db.transaction(BACKUP_STORE, 'readwrite');
                tx.oncomplete = () => settle(true, snapshot.slot);
                tx.onerror = () => settle(false, tx.error || new Error('IDB backup transaction failed'));
                tx.onabort = () => settle(false, tx.error || new Error('IDB backup transaction aborted'));
                const putReq = tx.objectStore(BACKUP_STORE).put(snapshot);
                putReq.onerror = () => settle(false, putReq.error || tx.error || new Error('IDB backup put failed'));
            } catch (e) {
                settle(false, e);
            }
        });
    }

    async function readAllBackupSlots() {
        const db = await openBackupDb();
        let req;
        try {
            const tx = db.transaction(BACKUP_STORE, 'readonly');
            req = tx.objectStore(BACKUP_STORE).getAll();
        } catch (e) {
            throw e;
        }
        const all = await _idbReq(req, { label: 'IDB backup getAll' });
        return Array.isArray(all) ? all : [];
    }

    function parseBackupSavedAt(snapshot) {
        const t = Date.parse(snapshot && snapshot.savedAt || '');
        return Number.isFinite(t) ? t : 0;
    }

    async function getLatestBackupSnapshot() {
        const all = await readAllBackupSlots().catch(() => []);
        if (!all.length) return null;
        all.sort((a, b) => parseBackupSavedAt(b) - parseBackupSavedAt(a)
            || Number(b && b.slot || 0) - Number(a && a.slot || 0));
        return all[0];
    }

    function _stripRunForBackup(run, { includeRaw = false } = {}) {
        if (!run || typeof run !== 'object') return run;
        const out = { ...run };
        if (includeRaw) return out;
        // raw segments: 무겁고 서버에서 다시 받을 수 있음 — 백업 제외
        delete out.segments;
        // verbose prompt 로그는 디버깅 전용이므로 백업에서 제외.
        delete out.promptLog;
        // phase raw text도 제외 (parsed 만 보존)
        for (const k of ['phase1', 'phase2', 'phase3']) {
            if (out[k] && typeof out[k] === 'object') {
                const phase = { ...out[k] };
                delete phase.raw;
                out[k] = phase;
            }
        }
        return out;
    }

    function buildBackupSnapshot(trigger = 'manual', options = {}) {
        const sessions = (() => { try { return loadSessions(); } catch { return {}; } })();
        const overrides = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
        const runsRaw = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
        const runs = {};
        for (const [id, r] of Object.entries(runsRaw)) {
            runs[id] = _stripRunForBackup(r, options);
        }
        return {
            // slot은 호출부에서 결정
            savedAt: new Date().toISOString(),
            schemaVersion: CURRENT_SCHEMA_VERSION,
            trigger: String(trigger),
            sessions,
            overrides,
            runs,
        };
    }

    function _nextBackupSlot() {
        const cur = Number(lsGet(LS_KEYS.BACKUP_NEXT_SLOT, 0)) || 0;
        const slot = ((cur % BACKUP_SLOT_COUNT) + BACKUP_SLOT_COUNT) % BACKUP_SLOT_COUNT;
        lsSet(LS_KEYS.BACKUP_NEXT_SLOT, (slot + 1) % BACKUP_SLOT_COUNT);
        return slot;
    }

    // fire-and-forget. 실패해도 운영에는 영향 없음 (LS가 source of truth).
    // backup 완료 근거가 필요한 경로는 await 가능한
    //   버전을 쓰도록 분리. 내부 IDB write Promise를 돌려준다.
    //   실패 시 호출부에서 reset/위험 액션을 중단할 수 있도록 throw.
    async function createBackupNow(trigger = 'manual') {
        const snap = buildBackupSnapshot(trigger);
        snap.slot = _nextBackupSlot();
        await writeBackupSlot(snap);
        return snap.slot;
    }

    function triggerBackupAsync(trigger = 'manual') {
        try {
            const snap = buildBackupSnapshot(trigger);
            snap.slot = _nextBackupSlot();
            // fire-and-forget 경로. await가 필요하면 createBackupNow 사용.
            return writeBackupSlot(snap)
                .then(() => { dverbose(`backup slot ${snap.slot} 작성 (${trigger})`); return snap.slot; })
                .catch((e) => { dwarn('IDB backup 실패', e); throw e; });
        } catch (e) {
            dwarn('backup snapshot 빌드 실패', e);
            return Promise.reject(e);
        }
    }

    function _bumpOverrideWriteCounter() {
        const cur = Number(lsGet(LS_KEYS.OVERRIDE_WRITE_COUNTER, 0)) || 0;
        const next = cur + 1;
        if (next >= OVERRIDE_BACKUP_THRESHOLD) {
            lsSet(LS_KEYS.OVERRIDE_WRITE_COUNTER, 0);
            triggerBackupAsync('override-batch');
        } else {
            lsSet(LS_KEYS.OVERRIDE_WRITE_COUNTER, next);
        }
    }

    // 세션 쓰기 N회마다 백업 trigger.
    //   원래 override 변경만 카운트해서 chat-only 워크플로우에서는 백업이 안 돌았음.
    function _bumpSessionWriteCounter() {
        const cur = Number(lsGet(LS_KEYS.SESSION_WRITE_COUNTER, 0)) || 0;
        const next = cur + 1;
        const threshold = getStorageTuningValue('sessionBackupThreshold');
        if (next >= threshold) {
            lsSet(LS_KEYS.SESSION_WRITE_COUNTER, 0);
            triggerBackupAsync('session-batch');
        } else {
            lsSet(LS_KEYS.SESSION_WRITE_COUNTER, next);
        }
    }

    // 복원된 run은 segments가 빠져 있어 재실행 가드로 막힌다.
    //   사용자에게 "이 run은 복원본 — 결과 보관용"이라고 한 눈에 보이게 run에 플래그 주입.
    //   header 칩은 renderBatchRunHeader에서 렌더링.
    function _markRunsAsRestored(runs) {
        if (!runs || typeof runs !== 'object') return runs;
        const stamp = new Date().toISOString();
        for (const id of Object.keys(runs)) {
            const r = runs[id];
            if (!r || typeof r !== 'object') continue;
            if (!Array.isArray(r.segments) || !r.segments.length) {
                r.restoredFromBackup = true;
                r.restoredAt = stamp;
            }
        }
        return runs;
    }

    // 특정 슬롯에서 강제 복원 (수동 트리거). 호출부에서 confirm 책임.
    // mode: 'overwrite' (기본 — LS 통째 교체) | 'merge' (슬롯이 가진 키만 덮어씀)
    // scope 인자로 부분 복원 지원. 기본값은 전체 true (기존 동작 호환).
    async function restoreFromBackupSlot(slot, mode = 'overwrite', scope = { sessions: true, overrides: true, runs: true }) {
        const sc = {
            sessions: scope?.sessions !== false,
            overrides: scope?.overrides !== false,
            runs: scope?.runs !== false,
        };
        if (!sc.sessions && !sc.overrides && !sc.runs) {
            throw new Error('복원할 항목을 하나 이상 선택하세요.');
        }
        const all = await readAllBackupSlots();
        const snap = all.find(s => s && s.slot === slot);
        if (!snap) throw new Error(`slot ${slot} 비어 있음`);
        // 복원 시 전체 보존. segments 누락 run에는 플래그를 붙인다.
        const restoredRuns = _markRunsAsRestored({ ...(snap.runs || {}) });
        // _priorSnapshot pattern.
        //   기존엔 첫 save 실패 후 throw만 했고, 두 번째/세 번째 save 실패는 throw 시점에
        //   이미 LS가 부분 변경된 상태였다. 사전 스냅 후 어떤 단계 실패든 prior로 되돌린다.
        const _priorSnapshot = {
            sessions: sc.sessions ? loadSessions() : null,
            overrides: sc.overrides ? loadReviewOverrides() : null,
            batchRuns: sc.runs ? loadBatchRuns() : null,
        };
        function _rollbackRestore(reason) {
            try {
                if (_priorSnapshot.sessions !== null) saveSessions(_priorSnapshot.sessions);
                if (_priorSnapshot.overrides !== null) saveReviewOverrides(_priorSnapshot.overrides);
                if (_priorSnapshot.batchRuns !== null) saveBatchRuns(_priorSnapshot.batchRuns, { skipGc: true });
                try { logActivity('warn', `IDB restore rollback: ${reason}`); } catch (_) {}
            } catch (e) {
                try { logActivity('error', `IDB restore rollback 자체 실패: ${e.message}`); } catch (_) {}
            }
        }
        // 저장 실패 감지 — skipGc로 11건+ 복원 시 quota 가능성 ↑. 실패 시 throw로 호출부에 알림.
        // 부분 복원/부분 손실 방지 — 가장 큰 batchRuns를 먼저 저장해
        //   quota 실패 시 sessions/overrides가 이미 덮이는 일 없이 롤백. 단,
        //   merge 모드에서 snap.runs가 없으면 batchRuns step을 건너뛴다.
        let runsOk = true;
        if (mode === 'overwrite') {
            if (sc.runs) {
                runsOk = saveBatchRuns(restoredRuns, { skipGc: true });
                if (!runsOk) {
                    try { logActivity('error', `IDB 복원(overwrite): batch run 저장 실패 — sessions/overrides 복원 중단 slot=${slot}`, { runs: Object.keys(restoredRuns).length }); } catch (_) {}
                    _rollbackRestore('saveBatchRuns 실패 (overwrite)');
                    throw new Error('batch run 저장 실패 — 변경 사항은 롤백되었습니다. 오래된 run 정리 후 다시 시도하세요.');
                }
                // overwrite는 기존 runs 집합을 통째로 교체하므로
                //   사라진 runId를 가리키던 applied-from-batch 기록을 같이 정리.
                try { pruneAppliedFromBatchOrphans(new Set(Object.keys(restoredRuns))); } catch (e) { dwarn('IDB 복원(overwrite): applied orphan 정리 실패', e); }
            }
            const sOk = sc.sessions ? saveSessions(snap.sessions || {}) : true;
            const oOk = sc.overrides ? saveReviewOverrides(snap.overrides || {}) : true;
            if (!sOk || !oOk) {
                try { logActivity('error', `IDB 복원(overwrite): sessions/overrides 저장 실패 slot=${slot}`, { sOk, oOk }); } catch (_) {}
                _rollbackRestore('saveSessions/saveReviewOverrides 실패 (overwrite)');
                throw new Error('sessions/overrides 저장 실패 — 변경 사항은 롤백되었습니다.');
            }
        } else {
            // merge: 슬롯이 가진 키만 덮어씀
            if (sc.runs && snap.runs) {
                runsOk = saveBatchRuns({ ...loadBatchRuns(), ...restoredRuns }, { skipGc: true });
                if (!runsOk) {
                    try { logActivity('error', `IDB 복원(merge): batch run 저장 실패 — sessions/overrides merge 중단 slot=${slot}`, { runs: Object.keys(restoredRuns).length }); } catch (_) {}
                    _rollbackRestore('saveBatchRuns 실패 (merge)');
                    throw new Error('batch run 저장 실패 — 변경 사항은 롤백되었습니다. 오래된 run 정리 후 다시 시도하세요.');
                }
            }
            if (sc.sessions && snap.sessions) {
                const ok = saveSessions({ ...loadSessions(), ...snap.sessions });
                if (!ok) {
                    try { logActivity('error', `IDB 복원(merge): sessions 저장 실패 slot=${slot}`); } catch (_) {}
                    _rollbackRestore('saveSessions 실패 (merge)');
                    throw new Error('sessions 저장 실패 — 변경 사항은 롤백되었습니다.');
                }
            }
            if (sc.overrides && snap.overrides) {
                const cur = loadReviewOverrides();
                const merged = { ...cur };
                for (const [rid, b] of Object.entries(snap.overrides)) {
                    merged[rid] = { ...(merged[rid] || {}), ...b };
                }
                const ok = saveReviewOverrides(merged);
                if (!ok) {
                    try { logActivity('error', `IDB 복원(merge): overrides 저장 실패 slot=${slot}`); } catch (_) {}
                    _rollbackRestore('saveReviewOverrides 실패 (merge)');
                    throw new Error('overrides 저장 실패 — 변경 사항은 롤백되었습니다.');
                }
            }
        }
        return {
            sessions: sc.sessions ? Object.keys(snap.sessions || {}).length : 0,
            overrides: sc.overrides ? Object.values(snap.overrides || {}).reduce((s, b) => s + Object.keys(b || {}).length, 0) : 0,
            runs: sc.runs ? Object.keys(snap.runs || {}).length : 0,
            scope: sc,
        };
    }

    // 모달 진입 시 호출. LS가 비어 있고 IDB에 백업이 있을 때만 사용자에게 복원 prompt.
    async function maybeRestoreFromBackup() {
        let sessions = {}, overrides = {}, runs = {};
        try { sessions = loadSessions(); } catch {}
        try { overrides = loadReviewOverrides(); } catch {}
        try { runs = loadBatchRuns(); } catch {}
        const lsEmpty = !Object.keys(sessions).length
            && !Object.keys(overrides).length
            && !Object.keys(runs).length;
        if (!lsEmpty) return false;
        const snap = await getLatestBackupSnapshot().catch(() => null);
        if (!snap) return false;
        const sCount = snap.sessions ? Object.keys(snap.sessions).length : 0;
        const oCount = snap.overrides ? Object.keys(snap.overrides).length : 0;
        const rCount = snap.runs ? Object.keys(snap.runs).length : 0;
        if (sCount + oCount + rCount === 0) return false;
        const ok = await twConfirm({
            title: 'IDB 백업 복원',
            message: `로컬 저장소가 비어 있는데 IDB에 백업이 남아 있습니다 (${snap.savedAt?.slice(0, 19) || '?'}, trigger=${snap.trigger}).\n`
                + `복원: 세션 ${sCount}개 / override ${oCount}개 / run ${rCount}개\n\n`
                + '복원하시겠습니까? (취소하면 빈 상태로 진행)',
        });
        if (!ok) return false;
        // _priorSnapshot pattern.
        //   사전 조건상 LS는 비어 있지만, 호출 사이의 race로 다른 탭/스크립트가 채웠을 수 있다.
        //   안전하게 prior 캡처 후 어떤 단계 실패든 복원한다.
        const _priorSnapshot = {
            sessions: loadSessions(),
            overrides: loadReviewOverrides(),
            batchRuns: loadBatchRuns(),
        };
        function _rollbackAutoRestore(reason) {
            try {
                saveSessions(_priorSnapshot.sessions);
                saveReviewOverrides(_priorSnapshot.overrides);
                saveBatchRuns(_priorSnapshot.batchRuns, { skipGc: true });
                try { logActivity('warn', `IDB auto-restore rollback: ${reason}`); } catch (_) {}
            } catch (e) {
                try { logActivity('error', `IDB auto-restore rollback 자체 실패: ${e.message}`); } catch (_) {}
            }
        }
        try {
            // 자동 복원도 sessions/overrides save 반환값 점검.
            if (snap.sessions) {
                const sOk = saveSessions(snap.sessions);
                if (!sOk) { _rollbackAutoRestore('saveSessions 실패'); throw new Error('sessions 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.'); }
            }
            if (snap.overrides) {
                const oOk = saveReviewOverrides(snap.overrides);
                if (!oOk) { _rollbackAutoRestore('saveReviewOverrides 실패'); throw new Error('overrides 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.'); }
            }
            // 복원본 run에 플래그 + 전체 보존 (최근 10개 잘림 방지).
            // 저장 실패 감지.
            if (snap.runs) {
                const runsOk = saveBatchRuns(_markRunsAsRestored({ ...snap.runs }), { skipGc: true });
                if (!runsOk) {
                    try { logActivity('error', `IDB auto-restore: batch run 저장 실패 (LS quota?)`, { runs: rCount }); } catch (_) {}
                    _rollbackAutoRestore('saveBatchRuns 실패');
                    throw new Error('batch run 저장 실패 — LS 용량 초과 가능성. 변경 사항은 롤백되었습니다.');
                }
                // auto-restore도 overwrite와 동일하게 orphan applied 정리.
                //   사전 LS empty 가드는 sessions/overrides/runs만 보고 applied-from-batch는 안 본다.
                try { pruneAppliedFromBatchOrphans(new Set(Object.keys(snap.runs))); } catch (e) { dwarn('IDB auto-restore: applied orphan 정리 실패', e); }
            }
            toast(`IDB 백업 복원: 세션 ${sCount} / override ${oCount} / run ${rCount}`, 'success');
            return true;
        } catch (e) {
            derror('IDB 복원 실패', e);
            toast(`복원 실패: ${e.message}`, 'error');
            return false;
        }
    }

    // ========================================================================
    // §9  시스템 프롬프트 관리
    // ========================================================================
    function loadPrompts() {
        const prompts = lsGet(LS_KEYS.SYSTEM_PROMPTS, null);
        // 저장된 prompt 목록은 배열만 유효하다. 객체/손상된 값이면 기본값으로 폴백한다.
        if (!Array.isArray(prompts) || prompts.length === 0) {
            if (prompts != null) {
                warnStorageFallback(LS_KEYS.SYSTEM_PROMPTS, 'prompt 목록이 비어 있거나 배열이 아님', {
                    type: Array.isArray(prompts) ? 'array' : typeof prompts,
                    length: Array.isArray(prompts) ? prompts.length : undefined,
                });
            }
            lsSet(LS_KEYS.SYSTEM_PROMPTS, [DEFAULT_PROMPT]);
            return [DEFAULT_PROMPT];
        }
        return prompts;
    }
    function savePrompts(prompts) {
        // 저장 결과를 그대로 반환해 호출부가 실패를 감지하게 한다.
        return lsSet(LS_KEYS.SYSTEM_PROMPTS, prompts);
    }

    // 카테고리별 세부 가이드라인 LS 저장소.
    //   구조: { [id:number]: { name:string, content:string } }
    //   id가 CATEGORY_ID_SET에 없으면 무시. content가 비어있으면 주입 단계에서 skip.
    function loadCategoryGuidelines() {
        const v = lsGet(LS_KEYS.CATEGORY_GUIDELINES, {});
        if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
        const out = {};
        for (const [k, val] of Object.entries(v)) {
            const id = Number(k);
            if (!Number.isInteger(id) || !CATEGORY_ID_SET.has(id)) continue;
            if (!val || typeof val !== 'object') continue;
            out[id] = {
                name: typeof val.name === 'string' ? val.name : getCategoryName(id),
                content: typeof val.content === 'string' ? val.content : '',
            };
        }
        return out;
    }
    function saveCategoryGuidelines(map) {
        return lsSet(LS_KEYS.CATEGORY_GUIDELINES, map || {});
    }
    function getCategoryGuidelineContent(id) {
        const map = loadCategoryGuidelines();
        const v = map[id];
        return (v && typeof v.content === 'string') ? v.content : '';
    }
    // 카테고리 가이드라인 전역 주입 스위치. 저장되지 않았으면 true로 간주한다.
    function loadCategoryGuidelinesEnabled() {
        const v = lsGet(LS_KEYS.CATEGORY_GUIDELINES_ENABLED, true);
        if (typeof v === 'boolean') return v;
        warnStorageFallback(LS_KEYS.CATEGORY_GUIDELINES_ENABLED, 'boolean이 아닌 활성값', {
            type: typeof v,
            value: String(v).slice(0, 80),
        });
        return typeof v === 'boolean' ? v : true;
    }
    function saveCategoryGuidelinesEnabled(enabled) {
        return lsSet(LS_KEYS.CATEGORY_GUIDELINES_ENABLED, enabled === true);
    }
    // verbose prompt 로깅 토글 (테스트/디버깅 전용). default false.
    //   ON 시 phase 실행마다 LLM에게 보낸 prompt 본문 + 메타를 run.promptLog 에 push.
    function loadVerbosePromptLogEnabled() {
        return !!lsGet(LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED, false);
    }
    function saveVerbosePromptLogEnabled(enabled) {
        return lsSet(LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED, !!enabled);
    }
    // Phase별 프롬프트 슬롯. 내부 키 set은 phase1/phase2/phase3로 고정.
    //   - 각 슬롯이 비어있거나 미설정이면 BATCH_PHASE_PROMPT_CONFIG의 default seed로 폴백.
    const BATCH_PHASE_SLOT_KEYS = ['phase1', 'phase2', 'phase3'];
    const BATCH_PHASE_SLOT_LABELS = {
        phase1: 'Phase 1 — 분석',
        phase2: 'Phase 2 — 번역',
        phase3: 'Phase 3 — 검수',
    };
    // 모든 Phase 슬롯 위에 자동 prepend되는 frame의 안전 fallback.
    //   실제 런타임 값은 LS_KEYS.BATCH_PHASE_PROMPT_CONFIG에서 정규화해 읽는다.
    //   역할 1줄 + 하드 출력 규칙(5 safety guarantees). 실제 출력 형식은 Phase별 output contract가 정한다.
    const BATCH_PHASE_FRAME_FALLBACK = [
        '# 역할',
        '너는 중국어(zh-Hans) → 한국어(ko) 게임 번역 전문가다. 아래 단계 지시에 따라 작업한다.',
        '',
        '# 하드 출력 규칙 (모든 응답에 항상 적용)',
        '1. 현재 Phase의 output contract에 지정된 형식만 출력한다. JSON/TSV/NO_CHANGES 중 contract가 허용한 형식만 사용한다.',
        '2. 모든 id는 입력 "Allowed IDs" 안의 값과 정확히 일치해야 한다. 누락·추가·추정 ID 금지.',
        '3. placeholder, HTML/XML 태그, 변수 토큰, 숫자, URL은 원문을 1:1 보존한다.',
        '4. markdown 헤더, 설명문, 코드펜스, summary, notes, warnings, next_step 등 contract 밖의 자유 서술은 금지.',
        '5. 줄바꿈이 필요한 번역문은 실제 줄바꿈 대신 리터럴 \\n으로 쓴다.',
    ].join('\n');
    // 디폴트 시드 fallback: 사용자가 슬롯을 비워두고 config도 없으면 이 본문이 사용된다.
    //   Frame과 builder의 extraBlocks(스키마/Allowed IDs/직전 raw)와 결합되어 최종 프롬프트가 된다.
    //   기존 monolith(~9.4k chars)와 달리 phase별로만 필요한 지시만 담는다.
    const BATCH_PHASE_PROMPT_DEFAULT_FALLBACKS = Object.freeze({
        phase1: [
            '# Phase 1 — 세그먼트 분석 및 그룹화',
            '',
            '## 목표',
            '- 각 세그먼트의 도메인 카테고리를 0~21 범위에서 1~3개 선정한다.',
            '- 같은 톤/카테고리/규칙 묶음을 갖는 세그먼트들을 group으로 묶는다.',
            '- 이 단계에서는 분석/그룹화만 수행. 번역, 검수, 자유 서술은 금지.',
            '',
            '## 카테고리 가이드',
            '- 0번은 공통(항상 활성)이며, 1~21번은 도메인별(UI/시스템, NPC 대사, 아이템명, 스킬 설명, 미션, 도움말, 약관 등).',
            '- 활성 카테고리는 Phase 2/3 단계에서 본문이 자동 주입된다. 여기서는 cats 배열로 id만 선정.',
            '',
            '## 그룹화 규칙',
            '- 같은 화면/창(UI area), 같은 화자, 같은 출력 매체끼리 묶는다.',
            '- group마다 tone(formal_mail / colloquial / system_terse / lore_narrative / button_label 등), rules("preserve_placeholders", "use_tb_terms" 등)를 명시한다.',
            '- 备注(col8/col9)에 placeholder 매핑이 있으면 group rules에 "preserve_placeholders" 추가.',
            '- 모든 Allowed IDs는 정확히 하나의 group.ids에 속해야 한다.',
        ].join('\n'),
        phase2: [
            '# Phase 2 — 한국어 번역',
            '',
            '## 목표',
            '- Phase 1 그룹 전략과 활성 카테고리 가이드라인을 따라 한국어 번역을 생성한다.',
            '- 카테고리 분류, 그룹 구조는 Phase 1 결과를 그대로 사용. 새로 분석하지 마라.',
            '',
            '## 우선순위',
            '1. TB 사전 용어가 있으면 그대로 사용 (대소문자/공백/구두점 정확히).',
            '2. placeholder({0}, %s, %d, <color>, <br>, &lt;...&gt;, 숫자, URL 등)는 원문 위치/형태/개수 1:1 보존.',
            '3. 글자수 제한이 지정된 세그먼트는 한국어 결과도 한도 내로.',
            '4. 그룹 tone과 활성 카테고리 가이드라인을 적용.',
            '5. 의역은 의미·뉘앙스 보존 한도에서만 허용.',
            '',
            '## 금지',
            '- 설명문, 주석, 영어 번역 혼입.',
            '- placeholder 임의 생성/제거/순서 변경.',
            '- 카테고리 재분류 또는 그룹 재구성.',
            '- 한 세그먼트에 여러 번역 후보 나열 (단일 t만 출력).',
        ].join('\n'),
        phase3: [
            '# Phase 3 — 번역 검수',
            '',
            '## 목표',
            '- Phase 2 번역을 점검해 필요할 때만 수정한다. 처음부터 다시 번역하지 마라.',
            '- 수정이 필요한 ID만 TSV에 출력한다. 문제 없으면 NO_CHANGES만 출력한다.',
            '',
            '## 점검 항목 (체크리스트)',
            '- term: TB 사전 용어 일치 / 누락된 사전 용어 적용',
            '- placeholder: 토큰 위치·개수·형태가 원문과 동일',
            '- style: 그룹 tone, 활성 카테고리 가이드라인 충족',
            '- char_limit: 글자수 한도 초과 여부',
            '- grammar: 한국어 어법, 띄어쓰기, 종결어미 일관성',
            '',
            '## 출력 규칙',
            '- r은 위 5개 코드만 사용 (term / placeholder / style / char_limit / grammar). 자유 서술 금지.',
            '- t는 한국어 번역만. 설명, 영어 표기, 메타 정보 혼입 금지.',
            '- placeholder/숫자/URL은 Phase 2 결과의 원문 토큰을 그대로 유지.',
        ].join('\n'),
    });
    const BATCH_PHASE_PROMPT_CONFIG_VERSION = 2;
    const BATCH_PHASE_PROMPT_CONFIG_DEFAULT = Object.freeze({
        version: BATCH_PHASE_PROMPT_CONFIG_VERSION,
        frame: BATCH_PHASE_FRAME_FALLBACK,
        defaults: BATCH_PHASE_PROMPT_DEFAULT_FALLBACKS,
    });
    function isLegacyJsonOnlyPhaseFrame(value) {
        return /출력은 단일 JSON 한 개만 허용|attempt_id를 응답 JSON 최상위/.test(String(value || ''));
    }
    function isLegacyJsonOnlyPhaseDefault(slot, value) {
        const text = String(value || '');
        if (!text.trim()) return true;
        if (slot === 'phase2') {
            return /compact JSON|translations\[\]|JSON phase 필드|응답 JSON/.test(text);
        }
        if (slot === 'phase3') {
            return /revisions\[\]|\{"t": null, "r": \[\]\}|JSON/.test(text);
        }
        return false;
    }
    function isLegacyJsonOnlyBatchPhasePrompt(slot, value) {
        const text = String(value || '');
        if (!text.trim()) return false;
        if (slot === 'phase2') {
            return /compact JSON|translations\[\]|JSON phase 필드|응답 JSON|attempt_id/.test(text);
        }
        if (slot === 'phase3') {
            return /compact JSON|revisions\[\]|\{"t": null, "r": \[\]\}|응답 JSON|attempt_id/.test(text);
        }
        return false;
    }
    function normalizeBatchPhasePromptConfig(raw) {
        const src = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? raw : {};
        const version = Number(src.version) || 0;
        const rawDefaults = (src.defaults && typeof src.defaults === 'object' && !Array.isArray(src.defaults))
            ? src.defaults
            : {};
        const defaults = {};
        for (const slot of BATCH_PHASE_SLOT_KEYS) {
            const value = rawDefaults[slot];
            const shouldUseStored = (typeof value === 'string')
                && !(version < BATCH_PHASE_PROMPT_CONFIG_VERSION && isLegacyJsonOnlyPhaseDefault(slot, value));
            defaults[slot] = shouldUseStored
                ? value
                : (BATCH_PHASE_PROMPT_CONFIG_DEFAULT.defaults[slot] || '');
        }
        const frame = (typeof src.frame === 'string' && src.frame.trim() && !isLegacyJsonOnlyPhaseFrame(src.frame))
            ? src.frame
            : BATCH_PHASE_PROMPT_CONFIG_DEFAULT.frame;
        return {
            version: BATCH_PHASE_PROMPT_CONFIG_VERSION,
            frame,
            defaults,
        };
    }
    function loadBatchPhasePromptConfig() {
        return normalizeBatchPhasePromptConfig(lsGet(LS_KEYS.BATCH_PHASE_PROMPT_CONFIG, null));
    }
    function saveBatchPhasePromptConfig(config) {
        return lsSet(LS_KEYS.BATCH_PHASE_PROMPT_CONFIG, normalizeBatchPhasePromptConfig(config));
    }
    function migrateBatchPhasePromptConfigStorage() {
        return saveBatchPhasePromptConfig(lsGet(LS_KEYS.BATCH_PHASE_PROMPT_CONFIG, null));
    }
    function resetBatchPhasePromptConfig() {
        return saveBatchPhasePromptConfig(BATCH_PHASE_PROMPT_CONFIG_DEFAULT);
    }
    function getBatchPhaseFrame() {
        return loadBatchPhasePromptConfig().frame;
    }
    function getBatchPhasePromptDefault(slot) {
        const k = _normalizeBatchPhasePromptSlot(slot);
        if (!k) return '';
        return loadBatchPhasePromptConfig().defaults[k] || '';
    }
    function _normalizeBatchPhasePromptSlot(slot) {
        return BATCH_PHASE_SLOT_KEYS.includes(slot) ? slot : null;
    }
    function loadBatchPhasePrompts() {
        const v = lsGet(LS_KEYS.BATCH_PHASE_PROMPTS, {});
        if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
        const out = {};
        for (const k of BATCH_PHASE_SLOT_KEYS) {
            if (typeof v[k] === 'string' && !isLegacyJsonOnlyBatchPhasePrompt(k, v[k])) out[k] = v[k];
        }
        return out;
    }
    function saveBatchPhasePrompts(map) {
        const out = {};
        for (const k of BATCH_PHASE_SLOT_KEYS) {
            if (map && typeof map[k] === 'string' && !isLegacyJsonOnlyBatchPhasePrompt(k, map[k])) out[k] = map[k];
        }
        return lsSet(LS_KEYS.BATCH_PHASE_PROMPTS, out);
    }
    function getBatchPhasePrompt(slot) {
        const k = _normalizeBatchPhasePromptSlot(slot);
        if (!k) return '';
        const map = loadBatchPhasePrompts();
        if (typeof map[k] === 'string') return map[k];
        return getBatchPhasePromptDefault(k);
    }
    function setBatchPhasePrompt(slot, content) {
        const k = _normalizeBatchPhasePromptSlot(slot);
        if (!k) return false;
        const map = loadBatchPhasePrompts();
        map[k] = String(content == null ? '' : content);
        return saveBatchPhasePrompts(map);
    }
    function resetBatchPhasePrompt(slot) {
        const k = _normalizeBatchPhasePromptSlot(slot);
        if (!k) return false;
        const map = loadBatchPhasePrompts();
        delete map[k];
        return saveBatchPhasePrompts(map);
    }
    // phaseTag(phase1/phase2/phase3) → slot key.
    function phaseTagToSlot(phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return 'phase1';
        if (phaseTag === PHASE_TAGS.PHASE2) return 'phase2';
        if (phaseTag === PHASE_TAGS.PHASE3) return 'phase3';
        return null;
    }
    // phase당 최근 N건만 보관 + 총 크기 cap. 둘 다 넘으면 오래된 항목부터 prompt 본문을 [redacted]로 치환.
    const PROMPT_LOG_PER_PHASE_KEEP = 3;
    const PROMPT_LOG_TOTAL_BYTE_CAP = 1_000_000; // 1MB
    function _gcPromptLog(promptLog) {
        if (!Array.isArray(promptLog) || !promptLog.length) return promptLog;
        // 1) phase별 최근 N건 초과는 prompt 본문 redact (메타는 보존).
        const byPhase = {};
        for (let i = promptLog.length - 1; i >= 0; i--) {
            const e = promptLog[i];
            const k = e.phase || 'unknown';
            (byPhase[k] ||= []).push(i);
        }
        for (const idxs of Object.values(byPhase)) {
            // idxs는 최신→오래된 순. KEEP 이후를 redact.
            for (let j = PROMPT_LOG_PER_PHASE_KEEP; j < idxs.length; j++) {
                const e = promptLog[idxs[j]];
                if (e && typeof e.prompt === 'string') {
                    e.promptRedacted = true;
                    e.promptLength = e.prompt.length;
                    e.prompt = `[redacted: phase ${e.phase}당 최근 ${PROMPT_LOG_PER_PHASE_KEEP}건만 본문 보존]`;
                }
            }
        }
        // 2) 총 byte cap 초과면 가장 오래된 항목부터 redact.
        let totalBytes = promptLog.reduce((s, e) => s + (typeof e.prompt === 'string' ? e.prompt.length : 0), 0);
        for (let i = 0; i < promptLog.length && totalBytes > PROMPT_LOG_TOTAL_BYTE_CAP; i++) {
            const e = promptLog[i];
            if (e && typeof e.prompt === 'string' && !e.promptRedacted) {
                totalBytes -= e.prompt.length;
                e.promptRedacted = true;
                e.promptLength = e.prompt.length;
                e.prompt = `[redacted: 전체 prompt log가 ${PROMPT_LOG_TOTAL_BYTE_CAP}byte cap 초과]`;
            }
        }
        return promptLog;
    }
    function appendPromptLog(run, entry) {
        if (!run) return;
        if (!Array.isArray(run.promptLog)) run.promptLog = [];
        run.promptLog.push(entry);
        _gcPromptLog(run.promptLog);
    }
    function createCategorySnapshotMeta(droppedIds) {
        const cleanDropped = Array.from(new Set((Array.isArray(droppedIds) ? droppedIds : [])
            .map(Number)
            .filter(id => Number.isInteger(id))))
            .sort((a, b) => a - b);
        return {
            catalogVersion: CATEGORY_CATALOG_VERSION,
            droppedIds: cleanDropped,
        };
    }
    // Phase 1 compact 결과의 cats 배열을 정규화.
    //   숫자 또는 {id:number}만 받고 카탈로그에 있는 것만 유지 + 중복 제거 + 0번은 항상 포함.
    //   0번 슬롯이 비어있어도 활성 표시는 한다 (사용자가 채워두면 자동 주입).
    //   알 수 없는 미래 ID는 droppedIds 메타로 남겨 silent drop을 피한다.
    function normalizeActiveCategoryIdsWithMeta(rawIds) {
        const out = new Set([0]); // 0번은 항상 활성
        const dropped = [];
        if (Array.isArray(rawIds)) {
            for (const v of rawIds) {
                const id = (typeof v === 'object' && v) ? Number(v.id) : Number(v);
                if (!Number.isInteger(id)) continue;
                if (CATEGORY_ID_SET.has(id)) out.add(id);
                else dropped.push(id);
            }
        }
        return {
            ids: [...out].sort((a, b) => a - b),
            meta: createCategorySnapshotMeta(dropped),
        };
    }
    function normalizeActiveCategoryIds(rawIds) {
        return normalizeActiveCategoryIdsWithMeta(rawIds).ids;
    }
    // Phase 2/3 프롬프트에 끼울 카테고리 가이드라인 블록 빌드.
    //   activeIds 중 content가 채워진 것만 포함. 모두 비어있으면 빈 문자열.
    //   전역 주입 스위치가 false면 조기 반환.
    //   opts.checklistOnly=true면 각 카테고리 본문에서 "### ✅ ... 체크리스트" 섹션만 추출한다 (Phase 3 검수용).
    function buildActiveCategoryGuidelinesBlock(activeIds, opts) {
        if (!loadCategoryGuidelinesEnabled()) return '';
        const checklistOnly = !!(opts && opts.checklistOnly);
        const ids = Array.isArray(activeIds) ? activeIds : [];
        const map = loadCategoryGuidelines();
        const sections = [];
        for (const id of ids) {
            const rawContent = (map[id]?.content || '').trim();
            if (!rawContent) continue;
            const content = checklistOnly ? extractCategoryChecklist(rawContent) : rawContent;
            if (!content.trim()) continue;
            sections.push(`## [카테고리 ${id}] ${getCategoryName(id)}\n${content}`);
        }
        if (!sections.length) return '';
        const header = checklistOnly
            ? [
                '# 활성 카테고리별 검수 체크리스트',
                '아래 항목은 활성 카테고리 가이드라인의 "✅ 최종 점검 체크리스트"만 추출한 것입니다.',
                '검수 시 각 bullet을 위반 여부 판정에 활용하세요.',
            ]
            : [
                '# 활성 카테고리별 세부 가이드라인',
                '아래 가이드라인은 Phase 1 분석에서 활성화된 카테고리에 해당합니다.',
                '번역/검수 시 시스템 프롬프트와 함께 반드시 준수하세요.',
            ];
        return [
            ...header,
            '',
            ...sections,
        ].join('\n\n');
    }

    // 카테고리 본문에서 "### ✅ ... 체크리스트" 섹션만 추출.
    //   모든 카테고리 가이드라인이 동일한 구조를 따르므로 (### ✅ ... ~ 다음 ### 또는 "---" 또는 EOF) 안전하게 추출 가능.
    //   섹션을 찾지 못하면 원본 그대로 반환 (안전 폴백).
    function extractCategoryChecklist(content) {
        if (typeof content !== 'string' || !content) return '';
        const lines = content.split(/\r?\n/);
        let startIdx = -1;
        for (let i = 0; i < lines.length; i++) {
            // "### ✅ " 시작 또는 "### ✅ ... 체크리스트" 패턴을 허용.
            if (/^###\s+✅/.test(lines[i])) { startIdx = i; break; }
        }
        if (startIdx < 0) return content; // 섹션 미발견 → 원본 폴백.
        let endIdx = lines.length;
        for (let j = startIdx + 1; j < lines.length; j++) {
            const ln = lines[j];
            if (/^###?\s+/.test(ln) || /^---\s*$/.test(ln)) { endIdx = j; break; }
        }
        return lines.slice(startIdx, endIdx).join('\n').trim();
    }

    // ----- 활성 프롬프트 ID (채팅 단일 ID로 유지) -----
    // workflow(Phase 실행) 경로는 더 이상 이 프롬프트를 읽지 않는다 (Phase 슬롯 + Frame 사용).
    // 활성 프롬프트는 채팅 탭에서만 쓰인다.
    function getActivePromptId() {
        return lsGet(LS_KEYS.ACTIVE_PROMPT_ID, 'default');
    }
    function setActivePromptId(id) {
        lsSet(LS_KEYS.ACTIVE_PROMPT_ID, id);
    }
    function getActivePrompt() {
        const prompts = loadPrompts();
        const id = getActivePromptId();
        return prompts.find(p => p.id === id) || prompts[0];
    }

    function getSelectedModel() {
        return $('.tw-model-select', modalEl)?.value || lsGet(LS_KEYS.MODEL, MODELS[0]);
    }

    // ========================================================================
    // §10 활성 세그먼트 식별 (TMS Naive UI 기반, API Logger 독립)
    // ========================================================================
    function getVisibleStringItemCandidates(items) {
        const vw = window.innerWidth || document.documentElement.clientWidth || 0;
        const vh = window.innerHeight || document.documentElement.clientHeight || 0;
        return [...(items || [])]
            .map((item, index) => ({ item, index, rect: item.getBoundingClientRect() }))
            .filter(({ rect }) => (
                rect.bottom >= 0
                && rect.top <= vh
                && rect.right >= 0
                && rect.left <= vw
            ))
            .sort((a, b) => {
                const topA = a.rect.top >= 0 ? a.rect.top : vh + Math.abs(a.rect.top);
                const topB = b.rect.top >= 0 ? b.rect.top : vh + Math.abs(b.rect.top);
                const leftA = a.rect.left >= 0 ? a.rect.left : vw + Math.abs(a.rect.left);
                const leftB = b.rect.left >= 0 ? b.rect.left : vw + Math.abs(b.rect.left);
                return topA - topB || leftA - leftB || a.index - b.index;
            });
    }

    function findActiveStringItem() {
        // 1순위: .string-item.active (포커스된 세그먼트)
        const active = document.querySelector('.string-item.active');
        if (active) return active;

        // 2순위: 포커스된 textarea의 조상 .string-item
        const focused = document.activeElement;
        if (focused && focused.tagName === 'TEXTAREA' && !modalEl?.contains(focused)) {
            const item = focused.closest('.string-item');
            if (item) return item;
        }

        // 3순위: 화면에 보이는 .string-item 중 위쪽, 왼쪽 순서 우선 (grid layout fallback)
        const items = document.querySelectorAll('.string-item');
        const visible = getVisibleStringItemCandidates(items);
        if (visible.length) return visible[0].item;

        return null;
    }

    // string-item의 data-key 에서 API string_id 추출
    // 패턴: "{prefix}stringItem{string_id}" — 끝의 숫자가 API ID
    function extractStringIdFromItem(item) {
        if (!item) return null;
        const key = item.dataset?.key || '';
        // "stringItem" 토큰 뒤의 숫자 추출
        const m = key.match(/stringItem(\d+)/);
        if (m) return parseInt(m[1], 10);
        return null;
    }

    // ========================================================================
    // §10b 현재 세그먼트 ID 추출 (DOM만 사용, API Logger 불필요)
    // ========================================================================
    // 폴링으로 자주 호출되므로 로그는 verbose=false일 때 생략
    function getCurrentStringId(verbose = false) {
        const activeItem = findActiveStringItem();
        if (!activeItem) {
            if (verbose) dwarn('활성 .string-item을 찾지 못함');
            return null;
        }

        const stringId = extractStringIdFromItem(activeItem);
        if (stringId) {
            if (verbose) {
                dverbose(`활성 세그먼트 string_id: ${stringId} (DOM row#${activeItem.id})`);
            }
            return stringId;
        }

        if (verbose) {
            dwarn('data-key에서 string_id 추출 실패:', activeItem.dataset?.key);
        }
        return null;
    }

    // ========================================================================
    // §10c 세그먼트 통합 상태 (채팅·배치 합쳐서 조회)
    // ========================================================================
    /**
     * 세그먼트 하나에 대해 채팅 세션과 배치 실행 결과를 통합 조회.
     * 읽기 전용. UI 표시 및 추후 크로스 액션의 기반.
     *
     * @param {number|string} stringId
     * @returns {{
     *   id: number|string,
     *   chat: {
     *     hasSession: boolean,
     *     messageCount: number,
     *     lastTranslation: string|null,
     *     updatedAt: number|null
     *   },
     *   batch: {
     *     runId: string|null,
     *     hasPhase2: boolean,
     *     phase2Text: string|null,
     *     groupId: string|null,
     *     hasRevision: boolean,
     *     revisionText: string|null,
     *     changed: boolean,
     *     reasons: string[]
     *   },
     *   finalCandidate: string|null,
     *   finalCandidateStatus: 'phase3_revision'|'phase3_keep'|'phase2'|'chat'|'none',
     *   finalCandidateSource: 'phase3'|'phase2'|'chat'|'none',
     *   status: 'fresh'|'chat_only'|'batch_only'|'both'
     * }}
     */
    function resolveFinalCandidate({ chat = {}, batch = {} } = {}) {
        if (batch.revisionText) {
            return { text: batch.revisionText, status: 'phase3_revision', source: 'phase3' };
        }
        if (batch.hasRevision && batch.hasPhase2 && batch.phase2Text) {
            return { text: batch.phase2Text, status: 'phase3_keep', source: 'phase2' };
        }
        if (batch.hasPhase2 && batch.phase2Text) {
            return { text: batch.phase2Text, status: 'phase2', source: 'phase2' };
        }
        if (chat.lastTranslation) {
            return { text: chat.lastTranslation, status: 'chat', source: 'chat' };
        }
        return { text: null, status: 'none', source: 'none' };
    }

    function getSegmentWorkState(stringId) {
        const id = normalizeId(stringId);

        // 채팅 세션 측
        const sessions = loadSessions();
        const session = sessions[id] || sessions[String(id)] || null;
        const messages = (session && Array.isArray(session.messages)) ? session.messages : [];
        const lastAi = [...messages].reverse().find(m => m.role === 'ai') || null;
        const chat = {
            hasSession: messages.length > 0,
            messageCount: messages.length,
            lastTranslation: lastAi?.content || null,
            updatedAt: session?.updated || null,
        };

        // 배치 측 (활성 런만 참조 — 일관성 유지)
        const run = batchRun || restoreActiveBatchRun();
        const phase2Item = run?.phase2?.parsed?.translations
            ?.find(t => normalizeId(t.id) === id) || null;
        const revisionItem = run?.phase3?.parsed?.revisions
            ?.find(r => normalizeId(r.id) === id) || null;

        const batch = {
            runId: run?.runId || null,
            hasPhase2: !!phase2Item,
            phase2Text: phase2Item?.t || null,
            groupId: phase2Item?.gid || revisionItem?.gid || null,
            hasRevision: !!revisionItem,
            // revisionItem.t === null 의미: Phase 3 그대로 사용 (변경 없음)
            revisionText: (revisionItem && revisionItem.t !== null && typeof revisionItem.t === 'string')
                ? revisionItem.t
                : null,
            changed: !!(revisionItem && revisionItem.t !== null && revisionItem.t !== undefined),
            reasons: Array.isArray(revisionItem?.r) ? revisionItem.r : [],
        };

        // 최종 후보: revision 수정문 → Phase 3 keep(Phase 2 유지) → Phase 2 → 채팅 마지막 AI 답변 순
        const resolvedFinal = resolveFinalCandidate({ chat, batch });
        const finalCandidate = resolvedFinal.text;
        const finalCandidateStatus = resolvedFinal.status;
        const finalCandidateSource = resolvedFinal.source;

        let status = 'fresh';
        if (chat.hasSession && (batch.hasPhase2 || batch.hasRevision)) status = 'both';
        else if (chat.hasSession) status = 'chat_only';
        else if (batch.hasPhase2 || batch.hasRevision) status = 'batch_only';

        return { id, chat, batch, finalCandidate, finalCandidateStatus, finalCandidateSource, status };
    }

    // ========================================================================
    // §11 applied-from-batch 추적 (textarea가 배치 자동 적용분인지 식별)
    // ========================================================================
    // 짧은 동기 해시 (djb2 32-bit). crypto.subtle은 비동기·과대 — 여기선 변경 감지만 하므로 충돌 무시 가능.
    function hashTextShort(s) {
        const str = String(s ?? '');
        let h = 5381;
        for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
        return (h >>> 0).toString(36);
    }
    const APPLIED_FROM_BATCH_RECORD_VERSION = 2;
    function isPlainRecord(value) {
        return !!(value && typeof value === 'object' && !Array.isArray(value));
    }
    function normalizeAppliedTextLength(value, fallbackText) {
        const n = Number(value);
        if (Number.isFinite(n) && n >= 0) return Math.round(n);
        return typeof fallbackText === 'string' ? fallbackText.length : null;
    }
    function normalizeAppliedRunId(value) {
        const s = String(value == null ? '' : value).trim();
        return s ? s : null;
    }
    function normalizeAppliedFromBatchRecord(entry) {
        const migratedAt = new Date().toISOString();
        if (typeof entry === 'string') {
            return {
                record: {
                    schemaVersion: APPLIED_FROM_BATCH_RECORD_VERSION,
                    runId: null,
                    runIdMissingReason: 'legacy_text_record',
                    appliedAt: null,
                    phase: 'legacy',
                    hash: hashTextShort(entry),
                    textLength: entry.length,
                    migratedAt,
                },
                changed: true,
            };
        }
        if (!isPlainRecord(entry)) return { record: null, changed: true };

        const text = typeof entry.text === 'string' ? entry.text : null;
        const hash = (typeof entry.hash === 'string' && entry.hash)
            ? entry.hash
            : (text !== null ? hashTextShort(text) : '');
        const textLength = normalizeAppliedTextLength(entry.textLength, text);
        if (!hash || textLength === null) return { record: null, changed: true };

        const runId = normalizeAppliedRunId(entry.runId);
        const record = {
            schemaVersion: APPLIED_FROM_BATCH_RECORD_VERSION,
            runId,
            runIdMissingReason: runId ? null : String(entry.runIdMissingReason || 'legacy_or_missing').slice(0, 80),
            appliedAt: typeof entry.appliedAt === 'string' ? entry.appliedAt : null,
            phase: entry.phase ? String(entry.phase) : 'phase2',
            hash,
            textLength,
        };
        if (typeof entry.migratedAt === 'string') record.migratedAt = entry.migratedAt;
        else if (entry.schemaVersion !== APPLIED_FROM_BATCH_RECORD_VERSION || Object.prototype.hasOwnProperty.call(entry, 'text')) record.migratedAt = migratedAt;

        const changed = entry.schemaVersion !== record.schemaVersion ||
            entry.runId !== record.runId ||
            entry.runIdMissingReason !== record.runIdMissingReason ||
            entry.appliedAt !== record.appliedAt ||
            String(entry.phase || 'phase2') !== record.phase ||
            entry.hash !== record.hash ||
            Number(entry.textLength) !== record.textLength ||
            Object.prototype.hasOwnProperty.call(entry, 'text');
        return { record, changed };
    }
    function normalizeAppliedFromBatchMap(raw) {
        const source = isPlainRecord(raw) ? raw : {};
        let changed = source !== raw;
        const map = {};
        let migratedCount = 0;
        let droppedCount = 0;
        for (const [key, entry] of Object.entries(source)) {
            const id = normalizeId(key);
            if (!id) {
                changed = true;
                droppedCount++;
                continue;
            }
            const normalized = normalizeAppliedFromBatchRecord(entry);
            if (!normalized.record) {
                changed = true;
                droppedCount++;
                continue;
            }
            map[id] = normalized.record;
            if (String(id) !== String(key) || normalized.changed) {
                changed = true;
                migratedCount++;
            }
        }
        return { map, changed, migratedCount, droppedCount };
    }
    function migrateAppliedFromBatchStorage() {
        const raw = lsGet(LS_KEYS.APPLIED_FROM_BATCH, {});
        const result = normalizeAppliedFromBatchMap(raw);
        if (result.changed) {
            lsSet(LS_KEYS.APPLIED_FROM_BATCH, result.map);
            try {
                logActivity('cleanup', 'applied-from-batch 저장 구조 마이그레이션', {
                    migrated: result.migratedCount,
                    dropped: result.droppedCount,
                    version: APPLIED_FROM_BATCH_RECORD_VERSION,
                });
            } catch (_) {}
        }
        return result;
    }
    function loadAppliedFromBatch() {
        return migrateAppliedFromBatchStorage().map;
    }
    function saveAppliedFromBatch(map) {
        const normalized = normalizeAppliedFromBatchMap(map);
        lsSet(LS_KEYS.APPLIED_FROM_BATCH, normalized.map);
    }
    function buildAppliedFromBatchRecord(runId, phase, text) {
        const body = String(text ?? '');
        const rid = normalizeAppliedRunId(runId);
        return {
            schemaVersion: APPLIED_FROM_BATCH_RECORD_VERSION,
            runId: rid,
            runIdMissingReason: rid ? null : 'missing_at_write',
            appliedAt: new Date().toISOString(),
            phase: phase || 'phase2',
            hash: hashTextShort(body),
            textLength: body.length,
        };
    }
    function recordAppliedFromBatch(stringId, runId, phase, text) {
        const map = loadAppliedFromBatch();
        map[normalizeId(stringId)] = buildAppliedFromBatchRecord(runId, phase, text);
        saveAppliedFromBatch(map);
    }
    function clearAppliedFromBatch(stringId) {
        const map = loadAppliedFromBatch();
        if (map[normalizeId(stringId)] !== undefined) {
            delete map[normalizeId(stringId)];
            saveAppliedFromBatch(map);
        }
    }
    // runId가 사라지면(GC/삭제) 해당 run으로 적용된 applied 기록도
    //   같이 정리한다. 남겨두면 staleness 검사가 사라진 run을 참조하려다 false alarm.
    function clearAppliedFromBatchByRunId(runId) {
        if (!runId) return 0;
        const map = loadAppliedFromBatch();
        let removed = 0;
        for (const key of Object.keys(map)) {
            if (map[key] && map[key].runId === runId) {
                delete map[key];
                removed += 1;
            }
        }
        if (removed > 0) saveAppliedFromBatch(map);
        return removed;
    }
    // restore/import overwrite 후 orphan applied 기록 정리.
    //   skipGc:true 경로(restoreFromBackupSlot, importSessionsJson, maybeRestoreFromBackup)는
    //   saveBatchRuns 내부 GC가 돌지 않아 이전 runId를 참조하던 applied-from-batch 항목이
    //   orphan으로 남는다. 새 runs 키 집합만 살리고 나머지는 정리한다.
    function assertRunIdSet(allowedRunIds) {
        if (!(allowedRunIds instanceof Set)) {
            throw new TypeError('pruneAppliedFromBatchOrphans requires a Set of allowed runIds.');
        }
        return allowedRunIds;
    }
    function pruneAppliedFromBatchOrphans(allowedRunIds) {
        const allowed = assertRunIdSet(allowedRunIds);
        const map = loadAppliedFromBatch();
        let removed = 0;
        for (const key of Object.keys(map)) {
            const rid = map[key]?.runId;
            // runId가 비어있는 v2 항목은 reason만 남기고 보존한다 (어떤 run 소속인지 알 수 없음).
            if (rid && !allowed.has(rid)) {
                delete map[key];
                removed += 1;
            }
        }
        if (removed > 0) saveAppliedFromBatch(map);
        return removed;
    }
    function getAppliedFromBatch(stringId) {
        const map = loadAppliedFromBatch();
        return map[normalizeId(stringId)] || null;
    }
    function getAppliedFromBatchTextState(record, currentText) {
        if (!record) return 'unknown';
        const text = String(currentText ?? '');
        if (typeof record.text === 'string') {
            return text === record.text ? 'ok' : 'drifted';
        }
        if (typeof record.hash === 'string' && Number.isFinite(Number(record.textLength))) {
            return text.length === Number(record.textLength) && hashTextShort(text) === record.hash
                ? 'ok'
                : 'drifted';
        }
        return 'unknown';
    }

    // ========================================================================
    // §12 리뷰 탭 인라인 수정 override (run+id 키, phase 데이터는 불변 유지)
    // ========================================================================
    const REVIEW_OVERRIDE_ENTRY_VERSION = 2;
    function isReviewOverrideObject(value) {
        return !!(value && typeof value === 'object' && !Array.isArray(value));
    }
    function normalizeReviewOverrideEntry(entry) {
        const migratedAt = new Date().toISOString();
        if (typeof entry === 'string') {
            return {
                entry: {
                    schemaVersion: REVIEW_OVERRIDE_ENTRY_VERSION,
                    text: entry,
                    updatedAt: Date.now(),
                    migratedAt,
                },
                changed: true,
            };
        }
        if (!isReviewOverrideObject(entry) || typeof entry.text !== 'string') {
            return { entry: null, changed: true };
        }
        const updatedAt = Number(entry.updatedAt);
        const normalized = {
            schemaVersion: REVIEW_OVERRIDE_ENTRY_VERSION,
            text: entry.text,
            updatedAt: Number.isFinite(updatedAt) ? updatedAt : Date.now(),
        };
        if (typeof entry.migratedAt === 'string') normalized.migratedAt = entry.migratedAt;
        else if (entry.schemaVersion !== REVIEW_OVERRIDE_ENTRY_VERSION || !Number.isFinite(updatedAt)) normalized.migratedAt = migratedAt;

        const changed = entry.schemaVersion !== normalized.schemaVersion ||
            entry.text !== normalized.text ||
            Number(entry.updatedAt) !== normalized.updatedAt;
        return { entry: normalized, changed };
    }
    function normalizeReviewOverridesMap(raw) {
        const source = isReviewOverrideObject(raw) ? raw : {};
        let changed = source !== raw;
        const out = {};
        let migratedCount = 0;
        let droppedCount = 0;
        for (const [runId, bucket] of Object.entries(source)) {
            if (!isReviewOverrideObject(bucket)) {
                changed = true;
                droppedCount++;
                continue;
            }
            const nextBucket = {};
            for (const [stringId, entry] of Object.entries(bucket)) {
                const id = normalizeId(stringId);
                if (!id) {
                    changed = true;
                    droppedCount++;
                    continue;
                }
                const normalized = normalizeReviewOverrideEntry(entry);
                if (!normalized.entry) {
                    changed = true;
                    droppedCount++;
                    continue;
                }
                nextBucket[id] = normalized.entry;
                if (String(id) !== String(stringId) || normalized.changed) {
                    changed = true;
                    migratedCount++;
                }
            }
            if (Object.keys(nextBucket).length) out[runId] = nextBucket;
            else if (Object.keys(bucket).length) changed = true;
        }
        return { map: out, changed, migratedCount, droppedCount };
    }
    function migrateReviewOverridesStorage() {
        const raw = lsGet(LS_KEYS.REVIEW_OVERRIDES, {});
        const result = normalizeReviewOverridesMap(raw);
        if (result.changed) {
            lsSet(LS_KEYS.REVIEW_OVERRIDES, result.map);
            try {
                logActivity('cleanup', 'review override 저장 구조 마이그레이션', {
                    migrated: result.migratedCount,
                    dropped: result.droppedCount,
                    version: REVIEW_OVERRIDE_ENTRY_VERSION,
                });
            } catch (_) {}
        }
        return result;
    }
    function loadReviewOverrides() {
        // 객체 구조 가드와 레거시 string entry 승격을 통해 저장 형식을 안전하게 맞춘다.
        return migrateReviewOverridesStorage().map;
    }
    function saveReviewOverrides(map) {
        // 저장 성공/실패를 호출부에 전파해 UI가 실패를 성공처럼 처리하지 않게 한다.
        return lsSet(LS_KEYS.REVIEW_OVERRIDES, normalizeReviewOverridesMap(map).map);
    }
    function getReviewOverride(runId, stringId) {
        if (!runId) return null;
        const all = loadReviewOverrides();
        const bucket = all[runId];
        if (!bucket) return null;
        const v = bucket[normalizeId(stringId)];
        // migration — 과거에는 string, 이제는 { text, updatedAt }
        if (typeof v === 'string') return v;
        if (v && typeof v === 'object' && typeof v.text === 'string') return v.text;
        return null;
    }
    function setReviewOverride(runId, stringId, text) {
        if (!runId) return false;
        const all = loadReviewOverrides();
        const bucket = all[runId] || (all[runId] = {});
        bucket[normalizeId(stringId)] = {
            schemaVersion: REVIEW_OVERRIDE_ENTRY_VERSION,
            text: String(text ?? ''),
            updatedAt: Date.now(),
        };
        const ok = saveReviewOverrides(all);
        if (!ok) return false;
        try { _bumpOverrideWriteCounter(); } catch (e) { dwarn('backup counter bump 실패', e); }
        return true;
    }
    function clearReviewOverride(runId, stringId) {
        if (!runId) return false;
        const all = loadReviewOverrides();
        const bucket = all[runId];
        if (!bucket) return true;
        delete bucket[normalizeId(stringId)];
        if (!Object.keys(bucket).length) delete all[runId];
        const ok = saveReviewOverrides(all);
        if (!ok) return false;
        try { _bumpOverrideWriteCounter(); } catch (e) { dwarn('backup counter bump 실패', e); }
        return true;
    }
    // 활성 run의 override 개수 계산 (phase 재실행 가드용)
    function countReviewOverridesForRun(runId) {
        if (!runId) return 0;
        const bucket = loadReviewOverrides()[runId];
        return bucket ? Object.keys(bucket).length : 0;
    }

    function loadKnownRunsForReviewOverrideGc() {
        try {
            return (typeof loadBatchRuns === 'function') ? loadBatchRuns() : (lsGet(LS_KEYS.BATCH_RUNS, {}) || {});
        } catch (e) {
            try { dwarn('override GC: BATCH_RUNS 조회 실패', e); } catch (_) {}
            return {};
        }
    }
    function normalizeActiveRunIdForKnownRuns(knownRuns, activeRunId, options = {}) {
        const normalized = activeRunId && knownRuns[activeRunId] ? activeRunId : null;
        const staleActiveRunId = activeRunId && !normalized ? activeRunId : null;
        if (staleActiveRunId && options.clearStaleActive === true) {
            try { lsSet(LS_KEYS.ACTIVE_BATCH_RUN, null); } catch (_) {}
            try { logActivity('cleanup', 'stale active batch run id 정리', { runId: staleActiveRunId }); } catch (_) {}
        }
        return { activeRunId: normalized, staleActiveRunId };
    }
    function buildReviewOverrideGcIndex(options = {}) {
        const knownRuns = loadKnownRunsForReviewOverrideGc();
        const rawActiveRunId = lsGet(LS_KEYS.ACTIVE_BATCH_RUN, null);
        const active = normalizeActiveRunIdForKnownRuns(knownRuns, rawActiveRunId, options);
        return {
            knownRuns,
            knownRunIds: new Set(Object.keys(knownRuns)),
            activeRunId: active.activeRunId,
            staleActiveRunId: active.staleActiveRunId,
        };
    }

    // 고아 override 정리 — 알려진 batch run 또는 활성 run 외 버킷 + 활성 run 내 Phase2에 없는 ID 정리
    function gcOrphanReviewOverrides(options = {}) {
        const all = loadReviewOverrides();
        const allRunIds = Object.keys(all);
        if (!allRunIds.length) return { removedRunIds: [], removedItems: [], totalItemsRemoved: 0, runIdsKept: [], staleActiveRunId: null };

        const index = buildReviewOverrideGcIndex({ clearStaleActive: options.clearStaleActive !== false });
        const { knownRuns, knownRunIds, activeRunId, staleActiveRunId } = index;

        const removedRunIds = [];
        const removedItems = [];
        for (const runId of allRunIds) {
            const bucket = all[runId] || {};
            if (!knownRunIds.has(runId)) {
                removedRunIds.push(runId);
                for (const itemId of Object.keys(bucket)) removedItems.push({ runId, id: itemId });
                delete all[runId];
                continue;
            }
            // 활성 run의 경우 Phase2에 더 이상 존재하지 않는 ID도 정리
            if (options.pruneMissingIds !== false && runId === activeRunId) {
                const run = knownRuns[runId];
                const Phase2Ids = new Set((run?.phase2?.parsed?.translations || []).map(it => normalizeId(it.id)));
                if (Phase2Ids.size === 0) continue; // Phase2 없으면 정리 보류
                for (const itemId of Object.keys(bucket)) {
                    if (!Phase2Ids.has(normalizeId(itemId))) {
                        removedItems.push({ runId, id: itemId });
                        delete bucket[itemId];
                    }
                }
                if (!Object.keys(bucket).length) delete all[runId];
            }
        }
        if (removedRunIds.length || removedItems.length) saveReviewOverrides(all);
        return {
            removedRunIds,
            removedItems,
            totalItemsRemoved: removedItems.length,
            runIdsKept: Object.keys(all),
            staleActiveRunId,
        };
    }

    // 같은 project/file/language 컨텍스트의 직전 run 후보 목록.
    // - currentRun을 제외하고 updatedAt 내림차순 정렬.
    // - Phase2 결과가 있는 run만 비교 의미가 있으므로 그것만 노출.
    function findPriorRunsForCurrent(runs, currentRun) {
        if (!currentRun) return [];
        const list = Object.values(runs || {})
            .filter(r => r && r.runId && r.runId !== currentRun.runId)
            .filter(r =>
                String(r.projectId) === String(currentRun.projectId) &&
                String(r.fileId) === String(currentRun.fileId) &&
                String(r.languageId) === String(currentRun.languageId))
            .filter(r => Array.isArray(r.phase2?.parsed?.translations) && r.phase2.parsed.translations.length > 0)
            .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        return list;
    }

    // 두 run 사이의 Phase2/Phase3 final 텍스트 diff 행 빌드.
    // override는 의도적으로 무시 — "LLM 결과 자체"의 drift만 보기 위함.
    // includeOverrides=true는 override를 final에 덮어 실제 적용 결과 기준 drift를 비교하는 계약이다.
    function buildRunCompareRows(currentRun, priorRun, options = {}) {
        if (!currentRun || !priorRun) return [];
        const includeOverrides = !!options.includeOverrides;
        const overlay = (run, id) => {
            const Phase2 = (run.phase2?.parsed?.translations || []).find(t => normalizeId(t.id) === id);
            const rev = (run.phase3?.parsed?.revisions || []).find(r => normalizeId(r.id) === id);
            const Phase3Ok = !!run.phase3?.validation?.ok;
            let finalText = Phase2?.t || '';
            let overrideText = null;
            if (Phase3Ok && rev) {
                if (rev.t !== null && rev.t !== undefined) finalText = String(rev.t);
            }
            if (includeOverrides) {
                overrideText = getReviewOverride(run.runId, id);
                if (overrideText !== null && overrideText !== undefined) finalText = overrideText;
            }
            return {
                phase2Text: Phase2?.t || '',
                finalText,
                overrideText,
                src: Phase2?.src || '',
                gid: Phase2?.gid || '',
            };
        };
        const ids = new Set();
        (currentRun.phase2?.parsed?.translations || []).forEach(t => ids.add(normalizeId(t.id)));
        (priorRun.phase2?.parsed?.translations || []).forEach(t => ids.add(normalizeId(t.id)));
        const rows = [];
        for (const id of ids) {
            const cur = overlay(currentRun, id);
            const prev = overlay(priorRun, id);
            const sameFinal = cur.finalText === prev.finalText;
            const samePhase2 = cur.phase2Text === prev.phase2Text;
            rows.push({
                id,
                gid: cur.gid || prev.gid,
                src: cur.src || prev.src,
                priorPhase2: prev.phase2Text,
                priorFinal: prev.finalText,
                currentPhase2: cur.phase2Text,
                currentFinal: cur.finalText,
                priorOverride: prev.overrideText || null,
                currentOverride: cur.overrideText || null,
                sameFinal,
                samePhase2,
                onlyInCurrent: !prev.phase2Text && !!cur.phase2Text,
                onlyInPrior: !cur.phase2Text && !!prev.phase2Text,
            });
        }
        return rows.sort((a, b) => Number(a.id) - Number(b.id));
    }

    // run 한 개를 CSV로 직렬화. RFC 4180 호환 (CRLF 줄바꿈, 큰따옴표 이스케이프).
    function buildCsvFromRun(run) {
        if (!run) return '';
        const segById = new Map((run.segments || []).map(s => [normalizeId(s.id), s]));
        const Phase2ById = new Map((run.phase2?.parsed?.translations || []).map(t => [normalizeId(t.id), t]));
        const revById = new Map((run.phase3?.parsed?.revisions || []).map(r => [normalizeId(r.id), r]));
        const Phase3Ok = !!run.phase3?.validation?.ok;
        const overrides = lsGet(LS_KEYS.REVIEW_OVERRIDES, {})?.[run.runId] || {};
        const ids = new Set();
        for (const id of Phase2ById.keys()) ids.add(id);
        for (const id of segById.keys()) ids.add(id);
        const idList = Array.from(ids).sort((a, b) => Number(a) - Number(b));

        const headers = ['id', 'gid', 'origin', 'phase2', 'phase3_revision', 'phase3_reasons', 'override', 'final', 'has_override'];
        const esc = (v) => {
            const s = v == null ? '' : String(v);
            if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
            return s;
        };
        const lines = [headers.join(',')];
        for (const id of idList) {
            const seg = segById.get(id);
            const Phase2 = Phase2ById.get(id);
            const rev = revById.get(id);
            const overrideEntry = overrides[id];
            const overrideText = overrideEntry == null ? ''
                : (typeof overrideEntry === 'string' ? overrideEntry : (overrideEntry.text || ''));
            let finalText = Phase2?.t || '';
            if (Phase3Ok && rev && rev.t !== null && rev.t !== undefined) finalText = String(rev.t);
            if (overrideText) finalText = overrideText;
            lines.push([
                id,
                Phase2?.gid || '',
                seg?.origin_string || '',
                Phase2?.t || '',
                rev ? (rev.t === null ? '<keep>' : (rev.t || '')) : '',
                rev && Array.isArray(rev.r) ? rev.r.join('|') : '',
                overrideText,
                finalText,
                overrideText ? '1' : '0',
            ].map(esc).join(','));
        }
        return lines.join('\r\n') + '\r\n';
    }

    // run 직렬화 JSON — raw 필드는 용량을 키워 별도 토글로 포함.
    function buildJsonExportFromRun(run, options = {}) {
        if (!run) return '';
        const includeRaw = !!options.includeRaw;
        const cloned = JSON.parse(JSON.stringify(run));
        if (!includeRaw) {
            if (cloned.phase1) delete cloned.phase1.raw;
            if (cloned.phase2) delete cloned.phase2.raw;
            if (cloned.phase3) delete cloned.phase3.raw;
        }
        cloned.exportedAt = new Date().toISOString();
        cloned.exportedFromVersion = '0.6.9';
        return JSON.stringify(cloned, null, 2);
    }

    // 로그 행을 한 단위 객체로 정규화. type/level은 lower-case.
    function buildFilteredLogLines(logs, level, query) {
        const list = Array.isArray(logs) ? logs : [];
        const lvl = (level || 'all').toLowerCase();
        const q = (query || '').trim().toLowerCase();
        return list
            .filter(log => {
                const msg = phaseDisplayText(log.message || '');
                if (lvl !== 'all' && String(log.type || 'info').toLowerCase() !== lvl) return false;
                if (q && !msg.toLowerCase().includes(q)) return false;
                return true;
            })
            .map(log => `[${log.at}] ${String(log.type || 'info').toUpperCase()} ${phaseDisplayText(log.message || '')}`);
    }

    // 클라이언트 다운로드 헬퍼.
    function downloadTextFile(filename, mime, content) {
        const blob = new Blob([content], { type: mime + ';charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch {} }, 100);
    }

    // ========================================================================
    // §13 batch → chat 시드
    // ========================================================================
    // batch 결과를 chat 세션 system 메시지로 시드
    function importBatchResultToChat(stringId, run, options = {}) {
        const id = normalizeId(stringId);
        if (!run) throw new Error('활성 batch run이 없습니다.');
        const Phase3Ok = !!run.phase3?.validation?.ok;
        const requested = options.phase || 'auto';
        const allowFallback = options.allowFallback !== false;
        const phase = (requested === 'phase3' || (requested === 'auto' && Phase3Ok)) ? 'phase3' : 'phase2';

        const Phase2Item = (run.phase2?.parsed?.translations || []).find(t => normalizeId(t.id) === id);
        const revisionItem = (run.phase3?.parsed?.revisions || []).find(r => normalizeId(r.id) === id);
        const segItem = (run.segments || []).find(s => normalizeId(s.id) === id);

        let candidateText = '';
        let fallbackUsed = false;
        if (phase === 'phase3' && revisionItem && revisionItem.t !== null && revisionItem.t !== undefined) {
            candidateText = String(revisionItem.t);
        } else if (Phase2Item) {
            candidateText = String(Phase2Item.t || '');
        }
        if (!candidateText && allowFallback && typeof segItem?.active_result?.result === 'string') {
            candidateText = String(segItem.active_result.result || '');
            fallbackUsed = true;
        }
        if (!candidateText && !allowFallback) throw new Error(`#${id} 배치 결과에서 사용할 텍스트가 없습니다.`);

        const sysLines = [];
        sysLines.push(`이 세션은 batch run ${run.runId || '?'} 의 ${phase} 결과로 시드되었습니다.`);
        if (segItem?.origin_string) sysLines.push(`원문: ${segItem.origin_string}`);
        if (Phase2Item?.t) sysLines.push(`Phase 2 후보: ${Phase2Item.t}`);
        if (revisionItem) {
            if (revisionItem.t === null) {
                sysLines.push(`Phase 3: 유지 (Phase 2 그대로 사용)`);
            } else if (revisionItem.t !== undefined) {
                const reasons = Array.isArray(revisionItem.r) && revisionItem.r.length ? ` [근거: ${revisionItem.r.join(', ')}]` : '';
                sysLines.push(`Phase 3 수정안: ${revisionItem.t}${reasons}`);
            }
        }
        if (!candidateText && allowFallback) {
            sysLines.push('배치 결과 텍스트가 비어 있어 후보 없이 채팅 세션만 생성되었습니다.');
        }

        // 같은 gid의 다른 세그먼트 샘플 (톤/스타일 일관성 참고용, 최대 5개)
        if (Phase2Item?.gid) {
            const segById = new Map((run.segments || []).map(s => [normalizeId(s.id), s]));
            const revById = new Map(((run.phase3?.parsed?.revisions) || []).map(r => [normalizeId(r.id), r]));
            const siblings = (run.phase2?.parsed?.translations || [])
                .filter(it => it.gid === Phase2Item.gid && normalizeId(it.id) !== id)
                .slice(0, 5);
            if (siblings.length) {
                const lines = siblings.map(it => {
                    const sid = normalizeId(it.id);
                    const src = segById.get(sid)?.origin_string || '';
                    const rev = revById.get(sid);
                    const finalText = (rev && rev.t !== null && rev.t !== undefined) ? String(rev.t) : it.t;
                    return `- #${sid}: "${src}" → "${finalText}"`;
                });
                sysLines.push(`[같은 그룹 ${Phase2Item.gid} 샘플 ${siblings.length}개 (톤/스타일 참고)]\n${lines.join('\n')}`);
            }
        }

        // 세그먼트별 TB 용어 매핑 (segment.match_terms)
        if (Array.isArray(segItem?.match_terms) && segItem.match_terms.length) {
            const terms = segItem.match_terms
                .map(t => {
                    const src = t?.trans?.['zh-Hans'] || t?.trans?.zh || '';
                    const dst = t?.trans?.ko || '';
                    return (src && dst) ? `- ${src} → ${dst}` : null;
                })
                .filter(Boolean);
            if (terms.length) sysLines.push(`[적용 용어 (TB)]\n${terms.join('\n')}`);
        }

        // 글자수 제한
        if (segItem?.char_limit && segItem.char_limit > 0) {
            sysLines.push(`[글자수 제한] ${segItem.char_limit}자`);
        }

        sysLines.push(`이 후보를 출발점으로, 이후 사용자 요청에 따라 다듬으세요. 같은 그룹의 톤/용어를 일관되게 유지하세요.`);
        const systemText = sysLines.join('\n');

        const session = getSession(id);
        session.messages = candidateText ? [{ role: 'ai', content: candidateText }] : [];
        session.system = systemText;
        session.source = 'batch_import';
        session.importedFromRunId = run.runId || null;
        session.importedAt = new Date().toISOString();
        setSession(id, session);
        return { phase, text: candidateText, fallbackUsed };
    }

    // ========================================================================
    // §14a 컨텍스트 수집
    // ========================================================================
    function buildSegmentContext(segment) {
        if (!segment) return '';

        const parts = [];
        parts.push(`[원문]\n${segment.origin_string || ''}`);

        if (segment.char_limit && segment.char_limit > 0) {
            parts.push(`[글자수 제한] ${segment.char_limit}자`);
        }

        if (segment.match_terms && segment.match_terms.length > 0) {
            const terms = segment.match_terms
                .map(t => {
                    const src = t.trans?.['zh-Hans'] || t.trans?.zh || '';
                    const dst = t.trans?.ko || '';
                    return (src && dst) ? `- ${src} → ${dst}` : null;
                })
                .filter(Boolean);
            if (terms.length) {
                parts.push(`[용어집]\n${terms.join('\n')}`);
            }
        }

        if (segment.context) {
            parts.push(`[Context ID] ${segment.context}`);
        }

        return parts.join('\n\n');
    }

    // ========================================================================
    // §14b 프롬프트 조립
    // ========================================================================
    function buildPrefixPrompt(systemPrompt, segmentContext, history, userMessage, sessionSystem, options = {}) {
        const sections = [];

        if (systemPrompt && systemPrompt.trim()) {
            sections.push(`=== 시스템 지침 ===\n${systemPrompt.trim()}`);
        }

        // batch import 시드된 컬텍스트 (segment context 보다 먼저 표시)
        if (sessionSystem && String(sessionSystem).trim()) {
            sections.push(`=== 배치 컬텍스트 ===\n${String(sessionSystem).trim()}`);
        }

        if (segmentContext) {
            sections.push(`=== 세그먼트 정보 ===\n${segmentContext}`);
        }

        if (history && history.length > 0) {
            const historyText = history
                .map(m => `[${m.role === 'user' ? '사용자' : 'AI'}]\n${m.content}`)
                .join('\n\n');
            sections.push(`=== 이전 대화 ===\n${historyText}`);
        }

        sections.push(`=== 현재 요청 ===\n${userMessage}`);
        // 워크플로우 모드에서는 JSON 출력을 요구하는 시스템 프롬프트와 충돌하지 않도록 기본 OUTPUT_RULE을 생략한다.
        // 호출부의 명시 workflow-mode flag를 우선하고, 기존 substring 감지는 하위 호환 fallback으로 유지한다.
        const isWorkflowMode = options.isWorkflowMode === true || (systemPrompt && (
            systemPrompt.includes('[WORKFLOW_MODE]') ||
            systemPrompt.includes('CURRENT_PHASE')
        ));
        if (!isWorkflowMode) {
            sections.push(OUTPUT_RULE);
        }

        return sections.join('\n\n---\n\n');
    }

    // ========================================================================
    // §15 Batch workflow state + prompt builders
    // ========================================================================
    function loadBatchRuns() {
        const v = lsGet(LS_KEYS.BATCH_RUNS, {});
        // 저장소 값이 객체 맵이 아닐 때 빈 run 맵으로 안전하게 복구.
        return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
    }

    function normalizeSaveBatchRunsOptions(opts = {}) {
        const options = { skipGc: opts && opts.skipGc === true };
        if (opts && opts.skipGc != null && opts.skipGc !== true && opts.skipGc !== false) {
            try { dwarn('saveBatchRuns skipGc 값이 boolean이 아니어서 false로 처리', { skipGc: opts.skipGc }); } catch (_) {}
        }
        return options;
    }

    function saveBatchRuns(runs, opts = {}) {
        // GC: 최근 updatedAt 기준 BATCH_RUNS_LIMIT개만 보관. activeRunId는 무조건 포함.
        // restore/import 경로에서는 opts.skipGc=true로 전체 run 집합을 보존.
        //   그래야 백업에 run이 20개 있어도 복원 시 최근 10개로 조용히 잘리지 않음.
        // GC로 삭제되는 run 관련 dangling 데이터도 같이 정리.
        //   이전에는 GC는 runs[id]만 넘고 review override와 SESSIONS importedFromRunId가 남아
        //   review tab에서 존재하지 않는 run을 가리키는 dangling 레코드가 남았다.
        const options = normalizeSaveBatchRunsOptions(opts);
        const limit = getStorageTuningValue('batchRunsLimit');
        const ids = Object.keys(runs || {});
        const deletedIds = [];
        if (options.skipGc === true) {
            // 명시적 보존 경로: restore/import/rollback처럼 호출부가 전체 run 집합 보존을 책임지는 경우.
        } else if (ids.length > limit) {
            const activeId = getActiveBatchRunId();
            const sorted = ids
                .map(id => ({ id, ts: runs[id]?.updatedAt || runs[id]?.createdAt || '' }))
                .sort((a, b) => (b.ts || '').localeCompare(a.ts || ''));
            const keep = new Set(sorted.slice(0, limit).map(x => x.id));
            if (activeId) keep.add(activeId);
            for (const id of ids) {
                if (!keep.has(id)) {
                    delete runs[id];
                    deletedIds.push(id);
                }
            }
        }
        const ok = lsSet(LS_KEYS.BATCH_RUNS, runs);
        if (ok && deletedIds.length) {
            for (const id of deletedIds) {
                try { clearOverridesForRun(id); } catch (e) { dwarn(`GC override cleanup 실패 ${id}`, e); }
                try { nullifyDanglingImportedFromRunId(id); } catch (e) { dwarn(`GC importedFromRunId nullify 실패 ${id}`, e); }
                // GC된 run으로 적용된 applied 기록도 같이 정리.
                try { clearAppliedFromBatchByRunId(id); } catch (e) { dwarn(`GC appliedFromBatch cleanup 실패 ${id}`, e); }
            }
            try { logActivity('cleanup', `batchRuns GC: ${deletedIds.length}개 run 제거 및 dangling 참조 정리`); } catch (_) {}
        }
        return ok;
    }

    function getActiveBatchRunId() {
        return lsGet(LS_KEYS.ACTIVE_BATCH_RUN, null);
    }

    function setActiveBatchRunId(runId) {
        lsSet(LS_KEYS.ACTIVE_BATCH_RUN, runId);
    }

    function makeBatchRunId(params) {
        // 충돌 방지: 1초 안에 같은 파일에서 두 번 수집해도 고유 ID.
        //   yyyyMMddHHmmssMMM-pPID-fFID-lLID-RAND4
        // 과거 형식 (yyyyMMddHHmmss-fileFID) 도 LS에 그대로 호환 — 새로 생성되는 것만 신형식.
        const now = new Date();
        const stamp = now.toISOString().replace(/[-:T.Z]/g, '').slice(0, 14);
        const ms = String(now.getUTCMilliseconds()).padStart(3, '0');
        const rand = Math.random().toString(36).slice(2, 6).padEnd(4, '0').slice(0, 4);
        if (rand.length !== 4) {
            throw new Error('makeBatchRunId random suffix must be 4 characters.');
        }
        const pid = params.projectId || '?';
        const fid = params.fileId || '?';
        const lid = params.languageId || '?';
        return `${stamp}${ms}-p${pid}-f${fid}-l${lid}-${rand}`;
    }

    // attempt_id용 식별자 생성.
    //   Phase 1 JSON은 LLM echo로 stale을 확인하고, Phase 2/3 TSV는 readback 시
    //   스크립트가 canonical parsed 결과에 내부 부착한다.
    //   이전 실행의 결과가 storage에 그대로 남아있는 경우(LLM 미수신/타임아웃)에도
    //   `raw === previousRaw` 비교만으로는 구분 어려운 케이스를 보강한다.
    function makeAttemptId() {
        const ts = Date.now().toString(36);
        const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
        return `att_${ts}_${rand}`;
    }

    function batchRunMatchesCurrentUrl(run) {
        if (!run) return false;
        const params = getUrlParams();
        // page 키는 비교하지 않는다. 페이지 이동 후 돌아와도 활성 런을 잃지
        // 않게 하기 위함. (project/file/language가 같으면 재시작으로 본다.)
        return String(run.projectId) === String(params.projectId || '') &&
            String(run.fileId) === String(params.fileId || '') &&
            String(run.languageId) === String(params.languageId || '');
    }

    function persistBatchRun(run) {
        if (!run) return;
        // 이전 디바운스 예약이 있으면 모두 치우고 즉시 쓰기로 적용.
        if (_batchPersistTimer) {
            clearTimeout(_batchPersistTimer);
            _batchPersistTimer = null;
            _batchPersistPending = null;
        }
        const prevStatus = (() => { try { return loadBatchRuns()[run.runId]?.status; } catch { return null; } })();
        run.updatedAt = new Date().toISOString();
        const runs = loadBatchRuns();
        runs[run.runId] = run;
        // 저장 실패를 삼키지 않고 toast 경고 + activity log로 올린다.
        const ok = saveBatchRuns(runs);
        if (!ok) {
            try { logActivity('error', `batch run 저장 실패 (LS quota?) — ${run.runId}`, { runId: run.runId, status: run.status }); } catch (_) {}
            try { toast('⚠ batch run 저장 실패 — LS 용량 증가로 인한 가능성. 워크스페이스 탭에서 오래된 run 정리를 시도하세요.', 'error'); } catch (_) {}
            return;
        }
        // active run hijack 방지.
        //   다른 탭/사용자가 별도 run을 active로 둔 상태에서 background 완료가
        //   발생해도 active를 흔들지 않는다. active가 비었거나 자기 자신이면 reaffirm.
        const _activeNow = getActiveBatchRunId();
        if (!_activeNow || _activeNow === run.runId) {
            setActiveBatchRunId(run.runId);
        }
        // Phase 3 완료 전이(신규/재시도)에만 backup trigger.
        if (run.status === 'phase3_ready' && prevStatus !== 'phase3_ready') {
            try { triggerBackupAsync('run-complete'); } catch (e) { dwarn('run-complete backup 실패', e); }
        }
    }

    // appendBatchLog 같은 핫패스다. 다음 중요 이벤트(persistBatchRun 직호출)
    // 또는 BATCH_LOG_PERSIST_DEBOUNCE_MS 경과 시 플러시된다.
    let _batchPersistTimer = null;
    let _batchPersistPending = null;
    function persistBatchRunDebounced(run) {
        if (!run) return;
        _batchPersistPending = run;
        if (_batchPersistTimer) return;
        _batchPersistTimer = setTimeout(() => {
            const pending = _batchPersistPending;
            _batchPersistTimer = null;
            _batchPersistPending = null;
            if (pending) persistBatchRun(pending);
        }, BATCH_LOG_PERSIST_DEBOUNCE_MS);
    }
    // 페이지 숨김/닫힘 시 디바운스 대기중인 로그를 손실하지 않도록 즉시 플러시.
    window.addEventListener('pagehide', () => {
        if (_batchPersistPending) persistBatchRun(_batchPersistPending);
    });

    function clearActiveBatchRun() {
        const runId = batchRun?.runId || getActiveBatchRunId();
        if (runId) {
            const runs = loadBatchRuns();
            delete runs[runId];
            saveBatchRuns(runs);
            // 수동 초기화도 dangling override / session 참조 정리.
            try { clearOverridesForRun(runId); } catch (e) { dwarn(`clearActiveBatchRun override cleanup 실패 ${runId}`, e); }
            try { nullifyDanglingImportedFromRunId(runId); } catch (e) { dwarn(`clearActiveBatchRun importedFromRunId nullify 실패 ${runId}`, e); }
        }
        lsSet(LS_KEYS.ACTIVE_BATCH_RUN, null);
        batchRun = null;
        renderBatchRun();
    }

    function restoreActiveBatchRun() {
        const runId = getActiveBatchRunId();
        if (!runId) return null;
        const runs = loadBatchRuns();
        const run = runs[runId] || null;
        if (run && !batchRunMatchesCurrentUrl(run)) {
            lsSet(LS_KEYS.ACTIVE_BATCH_RUN, null);
            return null;
        }
        // stale 마킹은 idempotent해야 한다. 이미 stale로 설정된 run을 다시 불러도
        // 경고 로그가 중복 push되지 않는다.
        if (run && isBatchBusy(run.status)) {
            run.status = 'stale';
            run.lastError = '이전 실행이 진행 중 상태에서 중단되었습니다. 결과 다시 읽기 또는 Phase 재실행을 선택하세요.';
            run.logs = run.logs || [];
            run.logs.push({
                at: new Date().toISOString(),
                type: 'warn',
                message: run.lastError,
            });
            runs[runId] = run;
            saveBatchRuns(runs);
        }
        return run;
    }

    // LS를 단일 source-of-truth로 강제. 모달 재오픈/탭 변경 등 시점에서 호출하면
    // 메모리의 stale batchRun을 LS 상태에 맞게 재동기화한다.
    function syncBatchRunFromLs() {
        const runId = getActiveBatchRunId();
        if (!runId) {
            // LS에 활성 run이 없으면 메모리도 비워 다른 URL의 stale 런이 남지 않게.
            batchRun = null;
            return null;
        }
        const restored = restoreActiveBatchRun();
        batchRun = restored;
        return restored;
    }

    function createBatchRunBase() {
        const params = getUrlParams();
        const page = parseInt(params.page || '1', 10) || 1;
        const pageSize = parseInt(params.pageSize || String(BATCH_DEFAULT_PAGE_SIZE), 10) || BATCH_DEFAULT_PAGE_SIZE;
        const run = {
            runId: makeBatchRunId(params),
            projectId: parseRequiredInt(params.projectId, 'projectId'),
            fileId: parseRequiredInt(params.fileId, 'fileId'),
            languageId: parseRequiredInt(params.languageId, 'languageId'),
            page,
            pageSize,
            model: getSelectedModel(),
            scope: 'current_page',
            status: 'idle',
            segments: [],
            notesByStringId: {},
            storageStringId: null,
            initialStorageRaw: '',
            tbSummary: [],
            phase1: null,
            phase2: null,
            phase3: null,
            validations: {},
            logs: [],
            lastExpectedPhase: null,
            lastError: null,
            // Phase 1 분석으로 채워질 활성 카테고리 ID 배열.
            //   새 run 생성 시 빈 배열로 시작 → Phase 1 성공 직후 storePhaseResult가 채움.
            //   카탈로그 0번(공통 가이드)은 normalizeActiveCategoryIds가 항상 포함시킨다.
            activeCategoryIds: [],
            activeCategoryMeta: createCategorySnapshotMeta([]),
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };
        persistBatchRun(run);
        return run;
    }

    function ensureBatchRun() {
        if (!batchRun) {
            batchRun = restoreActiveBatchRun() || createBatchRunBase();
        }
        return batchRun;
    }

    function appendBatchLog(message, type = 'info') {
        const run = ensureBatchRun();
        run.logs.push({
            at: new Date().toISOString(),
            type,
            message,
        });
        if (run.logs.length > 300) run.logs = run.logs.slice(-300);
        // 핫패스 LS 쓰기를 디바운스. 중요 상태 변경(setBatchStatus,
        // phase 결과, error, clearActiveBatchRun 등)은 다른 경로에서 persistBatchRun으로
        // 즉시 플러시되므로 일관성이 유지된다.
        persistBatchRunDebounced(run);
        renderBatchRun();
    }

    function setBatchStatus(status) {
        const run = ensureBatchRun();
        run.status = status;
        persistBatchRun(run);
        renderBatchRun();
    }

    async function fetchCurrentPageSegments(run) {
        const url = `/api/translate/strings/?project=${run.projectId}&target_language=${run.languageId}&file=${run.fileId}&page=${run.page}&page_size=${run.pageSize}`;
        const data = await apiJson(url);
        return normalizeSegmentListResponse(data);
    }

    function normalizeBatchNotesChunkSize(value = BATCH_NOTES_CHUNK_SIZE) {
        const n = Number(value);
        if (!Number.isFinite(n)) return BATCH_NOTES_CHUNK_SIZE;
        return Math.min(BATCH_NOTES_CHUNK_SIZE, Math.max(BATCH_NOTES_CHUNK_MIN, Math.round(n)));
    }

    function isRetryableBatchNotesError(error) {
        const status = Number(error?.status ?? error?.response?.status ?? error?.data?.status);
        if ([414, 431, 502, 503, 504].includes(status)) return true;
        const msg = String(error?.message || '');
        return /\b(414|431|502|503|504)\b|URI Too Long|Request Header Fields Too Large|Bad Gateway|Gateway Timeout|Service Unavailable/i.test(msg);
    }

    async function fetchBatchNotesChunk(chunk) {
        const query = chunk.map(id => `strings=${encodeURIComponent(id)}`).join('&');
        return apiJson(`/api/translate/string_notes/?${query}`);
    }

    function mergeBatchNotes(notesByStringId, noteData, allowedIdSet = null) {
        const stats = { keptStringIds: 0, ignoredStringIds: 0 };
        const ignoredIds = new Set();
        for (const note of (noteData?.data || [])) {
            for (const sid of (note.strings || [])) {
                const id = normalizeId(sid);
                if (allowedIdSet && !allowedIdSet.has(String(id))) {
                    ignoredIds.add(String(id));
                    continue;
                }
                const bucket = (notesByStringId[id] ||= []);
                // 청크가 나뉘어도 동일 note.id가 여러 청크에 속한 세그먼트를 공유할 수 있으므로
                // (note.strings 배열이 청크 경계를 걸칠 때) note.id 기준 dedupe.
                if (note.id != null && bucket.some(n => n._id === note.id)) continue;
                bucket.push({ col: note.col, content: note.content, _id: note.id });
                stats.keptStringIds += 1;
            }
        }
        stats.ignoredStringIds = ignoredIds.size;
        Object.defineProperty(stats, 'ignoredIds', {
            value: Array.from(ignoredIds),
            enumerable: false,
            configurable: true,
        });
        return stats;
    }

    async function fetchBatchNotes(expectedIds, opts = {}) {
        if (!expectedIds.length) return {};
        // 레퍼런스 주의: string_notes 는 반복 파라미터 형식만 지원하며, URL 길이가 길면 서버가 502/무응답이 될 수 있다.
        // 기본 100개 청크로 시작하되 retryable 서버/URL 실패는 청크를 절반으로 줄여 같은 offset을 재시도한다.
        const uniqueIds = Array.from(new Set(expectedIds.map(id => String(id))));
        const allowedIdSet = new Set(uniqueIds);
        const notesByStringId = {};
        const stats = { keptStringIds: 0, ignoredStringIds: 0 };
        const ignoredIds = new Set();
        let chunkSize = normalizeBatchNotesChunkSize(opts.chunkSize);
        for (let i = 0; i < uniqueIds.length;) {
            const chunk = uniqueIds.slice(i, i + chunkSize);
            try {
                const noteData = await fetchBatchNotesChunk(chunk);
                const chunkStats = mergeBatchNotes(notesByStringId, noteData, allowedIdSet);
                stats.keptStringIds += chunkStats.keptStringIds;
                for (const ignoredId of (chunkStats.ignoredIds || [])) ignoredIds.add(ignoredId);
                stats.ignoredStringIds = ignoredIds.size;
                i += chunk.length;
            } catch (error) {
                if (isRetryableBatchNotesError(error) && chunkSize > BATCH_NOTES_CHUNK_MIN) {
                    const previousSize = chunkSize;
                    chunkSize = Math.max(BATCH_NOTES_CHUNK_MIN, Math.floor(chunkSize / 2));
                    appendBatchLog(`备注 조회 청크 ${previousSize}개 실패 — ${chunkSize}개로 줄여 재시도`, 'warn');
                    continue;
                }
                throw error;
            }
        }
        // 내부 _id 키는 소비측에 노출할 필요 없으므로 제거.
        for (const id of Object.keys(notesByStringId)) {
            notesByStringId[id] = notesByStringId[id].map(({ col, content }) => ({ col, content }));
        }
        Object.defineProperty(notesByStringId, '__stats', {
            value: stats,
            enumerable: false,
            configurable: true,
        });
        return notesByStringId;
    }

    async function fetchSavedResultSnapshot(storageStringId) {
        const seg = await fetchSegmentDetail(storageStringId);
        // seg=null(요청 stringId와 응답 mismatch / fetch 실패)을
        //   raw='' empty cell과 구분하기 위해 fetchOk 플래그 동봉. 호출부에서
        //   "비어있어서 OK" 판정과 "조회 자체 실패" 판정을 분리한다.
        return {
            raw: seg?.active_result?.result || '',
            segment: seg,
            fetchOk: seg !== null,
        };
    }

    function getWorkflowBasePrompt(phaseTag) {
        // Phase별 사용자 슬롯이 있으면 그 본문을 사용.
        // 슬롯 본문(또는 디폴트 시드) 위에 Phase frame을 항상 prepend.
        // frame/default seed는 BATCH_PHASE_PROMPT_CONFIG를 통해 읽는다.
        const slot = phaseTagToSlot(phaseTag);
        if (!slot) {
            throw new Error(`getWorkflowBasePrompt: 알 수 없는 phaseTag "${phaseTag}". phase1/phase2/phase3 중 하나여야 합니다.`);
        }
        const storedMap = loadBatchPhasePrompts();
        const stored = (storedMap[slot] || '').trim();
        const body = stored || (getBatchPhasePromptDefault(slot) || '').trim();
        if (!body) {
            throw new Error(`Phase 프롬프트 슬롯 [${slot}] 본문과 디폴트 시드가 모두 비어 있습니다. 설정 탭에서 프롬프트를 채워주세요.`);
        }
        return `${getBatchPhaseFrame()}\n\n${body}`;
    }

    function formatBatchSegmentList(run) {
        const rows = ['no\tid\tlimit\tsrc\ttb\tnotes'];
        (run.segments || []).forEach((seg, index) => {
            const id = normalizeId(seg.id);
            const notes = (run.notesByStringId?.[id] || [])
                .sort((a, b) => a.col - b.col)
                .map(note => `c${note.col}=${note.content}`)
                .join('; ');

            const terms = (seg.match_terms || [])
                .map(term => {
                    const src = term.trans?.['zh-Hans'] || term.trans?.zh || '';
                    const dst = term.trans?.ko || '';
                    return src && dst ? `${src}=>${dst}` : null;
                })
                .filter(Boolean)
                .join('; ');

            rows.push([
                index + 1,
                id,
                Number(seg.char_limit) > 0 ? seg.char_limit : '-',
                normalizePromptTableCell(seg.origin_string || ''),
                normalizePromptTableCell(terms),
                normalizePromptTableCell(notes),
            ].join('\t'));
        });
        return [
            '# SEGMENTS_TSV',
            'Columns: no, id, limit, src, tb, notes',
            rows.join('\n'),
        ].join('\n');
    }

    function buildBatchPhasePrompt(phaseTag, run, extraBlocks, finalInstruction, attemptId) {
        const tbSummaryBlock = formatBatchTbSummary(run.tbSummary || buildBatchTbSummary(run.segments));
        // Phase 1 JSON만 attempt_id echo로 stale을 확인한다.
        // Phase 2/3 TSV는 스크립트가 readback 시 attempt_id를 내부 부착한다.
        const shouldEchoAttemptId = phaseTag === PHASE_TAGS.PHASE1 && !!attemptId;
        const attemptBlock = shouldEchoAttemptId ? [
            '',
            `# attempt_id 강제: 응답 JSON 최상위에 "attempt_id":"${attemptId}"를 그대로 복사하세요.`,
        ] : [];
        // Phase 2/3에 한해 활성 카테고리 가이드라인을 주입.
        //   Phase 1은 카테고리 자체를 결정하는 단계라 주입하지 않는다.
        //   activeCategoryIds가 비어있거나 모든 슬롯이 비면 빈 문자열 → 블록 생략.
        //   Phase 3(검수)에서는 최소한의 체크리스트만 추출해 토큰 절감 (Phase 2 번역은 전체 본문 유지).
        const categoryBlocks = (phaseTag === PHASE_TAGS.PHASE2 || phaseTag === PHASE_TAGS.PHASE3)
            ? (function () {
                const checklistOnly = (phaseTag === PHASE_TAGS.PHASE3);
                const block = buildActiveCategoryGuidelinesBlock(run.activeCategoryIds || [], { checklistOnly });
                return block ? ['---', block] : [];
            })()
            : [];
        return [
            getWorkflowBasePrompt(phaseTag),
            '---',
            '# 파일 정보',
            `- 프로젝트 ID: ${run.projectId}`,
            `- 파일 ID: ${run.fileId}`,
            `- 처리 대상: 현재 페이지 ${run.segments.length}개 세그먼트`,
            '',
            ...(tbSummaryBlock ? [tbSummaryBlock, ''] : []),
            formatBatchSegmentList(run),
            '',
            ...(extraBlocks.length ? [...extraBlocks, ''] : []),
            ...(categoryBlocks.length ? [...categoryBlocks, ''] : []),
            '---',
            '',
            `[CURRENT_PHASE: ${phaseTag}]`,
            ...(shouldEchoAttemptId ? [`[ATTEMPT_ID: ${attemptId}]`] : []),
            '',
            finalInstruction,
            ...attemptBlock,
        ].join('\n');
    }

    function getBatchExpectedIds(run) {
        return (run.segments || []).map(seg => normalizeId(seg.id));
    }

    function isTsvBatchOutputPhase(phaseTag) {
        return phaseTag === PHASE_TAGS.PHASE2 || phaseTag === PHASE_TAGS.PHASE3;
    }

    function getBatchPhaseOutputExpectedIds(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE3) {
            return (run.phase2?.parsed?.translations || []).map(item => normalizeId(item.id));
        }
        return getBatchExpectedIds(run);
    }

    function getBatchPhaseOutputParseContext(run, phaseTag, attemptId = '') {
        return {
            attemptId,
            phase1: run.phase1?.parsed,
            phase2: run.phase2?.parsed,
            expectedIds: getBatchPhaseOutputExpectedIds(run, phaseTag),
        };
    }

    function formatBatchPhaseOutputDiagnosticsSummary(parseResult) {
        if (!parseResult) return 'output=unknown';
        const diagnostics = parseResult.diagnostics || {};
        const malformed = Array.isArray(diagnostics.malformedRows) ? diagnostics.malformedRows.length : 0;
        const extra = Array.isArray(diagnostics.extraIds) ? diagnostics.extraIds.length : 0;
        const missing = Array.isArray(diagnostics.missingIds) ? diagnostics.missingIds.length : 0;
        const duplicate = Array.isArray(diagnostics.duplicateIds) ? diagnostics.duplicateIds.length : 0;
        return [
            `output=${parseResult.sourceFormat || 'unknown'}`,
            `rows=${diagnostics.rowsCount ?? 0}`,
            `malformed=${malformed}`,
            `extra=${extra}`,
            `missing=${missing}`,
            `duplicates=${duplicate}`,
        ].join(', ');
    }

    function getTsvMalformedOnlyIssue(parseResult) {
        if (parseResult?.sourceFormat !== 'tsv') return null;
        const diagnostics = parseResult.diagnostics || {};
        const rowsCount = Number(diagnostics.rowsCount) || 0;
        const malformedRows = Array.isArray(diagnostics.malformedRows) ? diagnostics.malformedRows : [];
        if (!malformedRows.length || rowsCount > 0) return null;
        return {
            rowsCount,
            malformedCount: malformedRows.length,
            malformedRows,
        };
    }

    function formatTsvMalformedOnlyMessage(phaseLabel, issue) {
        return `${phaseLabel} TSV 해석 실패: malformed rows ${issue.malformedCount}, parsed rows ${issue.rowsCount}`;
    }

    function buildPhase1CompactPrompt(run, attemptId) {
        const expectedIds = getBatchExpectedIds(run);
        return buildBatchPhasePrompt(
            PHASE_TAGS.PHASE1,
            run,
            [
                '---',
                '# Compact JSON output contract',
                '이 UI 실행에서는 상세 Phase 1 출력 스키마를 사용하지 않습니다.',
                '아래 compact 스키마만 사용하세요. 문자열 설명은 짧게 쓰고, reason/next_step_proposal/긴 문장 필드는 만들지 마세요.',
                '',
                '# Allowed IDs',
                'groups[].ids에는 아래 id만 사용할 수 있습니다.',
                '목록에 없는 인접 id, 추정 id, 숨은 id를 절대 추가하지 마세요.',
                'ID가 3씩 증가해 보여도 누락된 중간/앞뒤 id를 생성하지 마세요.',
                JSON.stringify(expectedIds),
                '',
                '```json',
                '{',
                '  "phase": "phase1",',
                '  "cats": [13, 2],',
                '  "note_schema": {"col8": "placeholder_zh", "col9": "placeholder_en"},',
                '  "groups": [',
                '    {"gid": "G1", "ids": [5840062], "cats": [13], "tone": "formal_mail", "rules": ["preserve_placeholders", "use_tb_terms"]}',
                '  ],',
                '  "global_rules": ["preserve_value_tokens"]',
                '}',
                '```',
            ],
            [
                `${run.segments.length}개 전체 세그먼트에 대해 Phase 1 분석을 수행하세요.`,
                '출력은 compact JSON 한 개만 허용합니다.',
                '모든 Allowed IDs가 정확히 하나의 groups[].ids에 포함되어야 합니다.',
                'Allowed IDs 밖의 id는 하나도 출력하지 마세요.',
                '설명형 문장, 마크다운, 추가 필드는 출력하지 마세요.',
            ].join('\n'),
            attemptId
        );
    }

    function buildPhase2CompactPrompt(run, attemptId) {
        const expectedIds = getBatchExpectedIds(run);
        return buildBatchPhasePrompt(
            PHASE_TAGS.PHASE2,
            run,
            [
                '---',
                '# 확정된 Phase 1 compact 결과',
                '아래 TSV는 직전 단계의 확정 결과입니다. gid, ids, cats, tone, rules를 그대로 사용하세요.',
                formatPhase1ResultTsv(run.phase1.parsed),
                '',
                '# Phase 2 TSV output contract',
                '아래 TSV만 출력하세요. JSON, markdown, 설명문, summary, notes는 출력하지 마세요.',
                '첫 줄은 반드시 `id<TAB>t` 헤더를 사용하세요.',
                '번역문 t에 줄바꿈이 필요하면 실제 줄바꿈이 아니라 리터럴 \\n으로 쓰세요.',
                '',
                'id\tt',
                '5840062\t번역문',
                '',
                '# Allowed IDs',
                'id 열에는 아래 id만 사용할 수 있습니다.',
                JSON.stringify(expectedIds),
            ],
            [
                `${run.segments.length}개 전체 세그먼트에 대해 Phase 2 번역을 수행하세요.`,
                'Phase 1 compact 결과의 그룹 전략을 그대로 따르세요.',
                'TSV에는 모든 Allowed IDs가 정확히 한 번씩 포함되어야 합니다.',
                'Allowed IDs 밖의 id는 하나도 출력하지 마세요.',
                '번역문에는 한국어 번역만 넣고 설명을 섞지 마세요.',
                'placeholder와 value token은 원문 그대로 보존하세요.',
            ].join('\n'),
            attemptId
        );
    }

    function buildPhase3CompactPrompt(run, attemptId) {
        const expectedIds = getBatchExpectedIds(run);
        return buildBatchPhasePrompt(
            PHASE_TAGS.PHASE3,
            run,
            [
                '---',
                '# 확정된 Phase 1 compact 결과',
                '아래 TSV는 확정된 그룹 전략입니다. 새 분석을 만들지 말고 그대로 따르세요.',
                formatPhase1ResultTsv(run.phase1.parsed),
                '',
                '# 확정된 Phase 2 compact 결과',
                '아래 TSV의 t 열을 기준으로 검수하세요.',
                formatPhase2ResultTsv(run.phase2.parsed),
                '',
                '# Phase 3 TSV output contract',
                '수정이 필요한 행만 TSV로 출력하세요. 수정하지 않는 ID는 생략하세요.',
                '수정이 하나도 없으면 NO_CHANGES만 출력하세요.',
                '첫 줄은 `id<TAB>t<TAB>r` 헤더를 사용하세요.',
                'r은 짧은 reason code를 comma로 구분합니다. 예: term,placeholder,style,char_limit,grammar',
                '번역문 t에 줄바꿈이 필요하면 실제 줄바꿈이 아니라 리터럴 \\n으로 쓰세요.',
                '',
                'id\tt\tr',
                '5840062\t수정 번역문\tstyle',
                '',
                '# Allowed IDs',
                'id 열에는 아래 id만 사용할 수 있습니다.',
                JSON.stringify(expectedIds),
            ],
            [
                `${run.segments.length}개 전체 세그먼트에 대해 Phase 3 검수를 수행하세요.`,
                'Phase 2 번역을 기준으로 검수만 수행하고, 번역을 처음부터 다시 만들지 마세요.',
                '수정이 필요한 ID만 TSV에 출력하고, 생략한 ID는 Phase 2 번역을 유지하세요.',
                'Allowed IDs 밖의 id는 하나도 출력하지 마세요.',
                '문제 없으면 반드시 NO_CHANGES만 출력하세요.',
                '수정 번역문 t에는 한국어 최종 번역만 넣고 설명을 섞지 마세요.',
                'placeholder와 value token은 원문 그대로 보존하세요.',
            ].join('\n'),
            attemptId
        );
    }

    async function waitForExpectedBatchResult(run, expectedPhase, previousRaw, expectedAttemptId, opts = {}) {
        const maxAttempts = Math.max(1, Number(opts.maxAttempts) || BATCH_RESULT_RETRY_ATTEMPTS);
        const intervalMs = Math.max(0, Number(opts.intervalMs) || BATCH_RESULT_RETRY_INTERVAL_MS);
        const logLabel = opts.logLabel || '결과 조회';
        const expectedPhaseLabel = phaseDisplayLabel(expectedPhase);
        let lastRaw = '';
        let lastParsed = null;
        let lastInspection = null;
        let lastShapeSummary = '';
        let lastShapeIssue = null;
        let lastTsvMalformedIssue = null;
        // attempt_id mismatch 추적용. loop를 빠져나간 뒤
        //   "phase는 맞지만 attempt_id가 다른" 케이스를 STALE로 분류한다.
        let lastAttemptMismatch = null;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
            const snapshot = await fetchSavedResultSnapshot(run.storageStringId);
            // fetchOk 실패는 빈 셀로 간주하지 않고 fail-closed로 중단한다.
            if (!snapshot.fetchOk) {
                appendBatchLog(`${logLabel} ${attempt}차: storage cell snapshot 조회 실패 — 대기`, 'warn');
                if (attempt < maxAttempts) {
                    await sleep(intervalMs);
                    continue;
                }
                throw makeWorkflowError(`${expectedPhaseLabel} 결과 조회 중 storage cell snapshot 조회가 끝까지 실패했습니다. 페이지 새로고침 후 재시도하세요.`, 'SNAPSHOT_FAIL');
            }
            const raw = snapshot.raw;
            lastRaw = raw;
            let parsed = null;
            let parsedResult = null;
            try {
                if (expectedPhase === PHASE_TAGS.PHASE1) {
                    // expectedPhase를 넘겨 다중 JSON 후보 중 phase 일치 후보 우선 선택.
                    //   호출부가 expectedPhase를 넘겨야 phase 우선 분기가 실제로 동작한다.
                    parsed = parseWorkflowJson(raw, expectedPhase);
                    parsedResult = { parsed, sourceFormat: 'json', diagnostics: null };
                } else {
                    parsedResult = parseBatchPhaseOutput(raw, expectedPhase, getBatchPhaseOutputParseContext(run, expectedPhase, expectedAttemptId));
                    parsed = parsedResult.parsed;
                }
                lastParsed = parsed;
                lastInspection = { ok: true, parsed, sourceFormat: parsedResult.sourceFormat, diagnostics: parsedResult.diagnostics };
            } catch (error) {
                lastInspection = isTsvBatchOutputPhase(expectedPhase)
                    ? { ok: false, error, context: null }
                    : inspectSavedJson(raw, expectedPhase);
            }

            const changed = raw !== previousRaw;
            const savedIssue = parsed ? null : classifySavedResult(raw);
            const tsvMalformedIssue = getTsvMalformedOnlyIssue(parsedResult);
            const shape = parsedResult?.sourceFormat === 'tsv'
                ? null
                : summarizeSavedResultShape(raw, expectedPhase);
            const shapeSummary = parsedResult?.sourceFormat === 'tsv'
                ? formatBatchPhaseOutputDiagnosticsSummary(parsedResult)
                : formatSavedResultShapeSummary(shape);
            const shapeIssue = parsedResult?.sourceFormat === 'tsv'
                ? null
                : classifySavedResultShapeIssue(shape, { requireAttemptId: !!expectedAttemptId });
            lastShapeSummary = shapeSummary;
            lastShapeIssue = shapeIssue;
            lastTsvMalformedIssue = tsvMalformedIssue;
            appendBatchLog(`${logLabel} ${attempt}차: changed=${changed}, phase=${parsed?.phase ? phaseDisplayLabel(parsed.phase) : '미확인'}, length=${raw.length}, issue=${savedIssue?.type || '-'}, ${shapeSummary}`);

            if (savedIssue) {
                throw makeWorkflowError(`${expectedPhaseLabel} 저장 결과가 ${savedIssue.type}입니다. ${savedIssue.message}`, savedIssue.type);
            }

            if (changed && tsvMalformedIssue) {
                throw makeWorkflowError(
                    formatTsvMalformedOnlyMessage(expectedPhaseLabel, tsvMalformedIssue),
                    'PARSE_ERROR',
                    { expectedPhase, batchOutputDiagnostics: parsedResult.diagnostics }
                );
            }

            if (changed && shapeIssue) {
                throw makeWorkflowError(
                    `${expectedPhaseLabel} 저장본 구조 오류: ${shapeIssue.message} (${shapeSummary})`,
                    'SAVED_RESULT_SHAPE_ERROR',
                    {
                        expectedPhase,
                        savedResultShapeSummary: shapeSummary,
                        savedResultShapeIssue: shapeIssue,
                    }
                );
            }

            if (parsed?.phase === expectedPhase && changed) {
                // attempt_id echo 검증.
                //   응답에 attempt_id가 누락되었거나 expected와 다르면 다음 회차까지 대기.
                //   loop 종료까지도 일치 못 하면 아래에서 STALE_RESULT로 분류.
                if (expectedAttemptId && parsedResult.sourceFormat !== 'tsv') {
                    const got = parsed.attempt_id || parsed.attemptId || null;
                    if (got !== expectedAttemptId) {
                        lastAttemptMismatch = got;
                        appendBatchLog(`결과 ${attempt}차: phase 일치하나 attempt_id mismatch (expected=${expectedAttemptId}, got=${got || '없음'}) — 대기`, 'warn');
                        await sleep(intervalMs);
                        continue;
                    }
                }
                return { raw, parsed };
            }

            await sleep(intervalMs);
        }

        // phase는 맞지만 attempt_id가 끝까지 mismatch면 stale로 명시.
        if (expectedAttemptId && lastParsed?.phase === expectedPhase && lastAttemptMismatch !== null) {
            throw makeWorkflowError(`${expectedPhaseLabel} 응답의 attempt_id가 일치하지 않습니다 (expected=${expectedAttemptId}, got=${lastAttemptMismatch || '없음'}). 이전 실행 결과가 그대로 남아 있을 가능성이 큽니다.`, 'STALE_RESULT');
        }

        if (opts.acceptSameRawWhenAlreadyValid && lastParsed?.phase === expectedPhase && lastRaw === previousRaw) {
            return { raw: lastRaw, parsed: lastParsed, sameRaw: true };
        }

        if (lastParsed?.phase === expectedPhase) {
            throw makeWorkflowError(`${expectedPhaseLabel} 결과가 기존 저장본과 같아 새 결과 반영 여부를 확인할 수 없습니다. storage string을 정리하거나 결과 다시 읽기를 사용하세요.`, 'STALE_RESULT');
        }

        if (lastParsed?.phase && lastParsed.phase !== expectedPhase) {
            throw makeWorkflowError(`${expectedPhaseLabel} 대신 ${phaseDisplayLabel(lastParsed.phase)} 저장본이 확인되었습니다.`, 'STALE_RESULT');
        }

        if (lastRaw === previousRaw) {
            throw makeWorkflowError(`${expectedPhaseLabel} 결과가 저장본에 반영되지 않았습니다. storage string 기존 번역이 유지된 상태일 수 있습니다.`, 'STALE_RESULT');
        }

        if (lastTsvMalformedIssue) {
            throw makeWorkflowError(
                formatTsvMalformedOnlyMessage(expectedPhaseLabel, lastTsvMalformedIssue),
                'PARSE_ERROR',
                { expectedPhase, batchOutputDiagnostics: lastInspection?.diagnostics || null }
            );
        }

        if (lastShapeIssue) {
            throw makeWorkflowError(
                `${expectedPhaseLabel} 저장본 구조 오류: ${lastShapeIssue.message} (${lastShapeSummary})`,
                'SAVED_RESULT_SHAPE_ERROR',
                {
                    expectedPhase,
                    savedResultShapeSummary: lastShapeSummary,
                    savedResultShapeIssue: lastShapeIssue,
                }
            );
        }

        if (lastInspection && !lastInspection.ok) {
            const context = lastInspection.context?.position != null
                ? ` 위치=${lastInspection.context.position}`
                : '';
            const formatLabel = isTsvBatchOutputPhase(expectedPhase) ? 'TSV/JSON' : 'JSON';
            throw makeWorkflowError(`${expectedPhaseLabel} 결과 ${formatLabel} 파싱 실패:${context} ${lastInspection.error.message}`, 'PARSE_ERROR');
        }

        throw new Error(`${expectedPhaseLabel} 결과가 저장본에서 확인되지 않았습니다.`);
    }

    async function waitForExpectedBatchResultWithStaleConfirm(run, expectedPhase, previousRaw, expectedAttemptId, opts = {}) {
        try {
            return await waitForExpectedBatchResult(run, expectedPhase, previousRaw, expectedAttemptId, opts);
        } catch (error) {
            if (error?.workflowCode !== 'STALE_RESULT') throw error;
            appendBatchLog(`${phaseDisplayLabel(expectedPhase)} 결과가 stale로 분류되어 짧게 재확인합니다.`, 'warn');
            return waitForExpectedBatchResult(run, expectedPhase, previousRaw, expectedAttemptId, {
                ...opts,
                maxAttempts: BATCH_STALE_CONFIRM_ATTEMPTS,
                intervalMs: BATCH_STALE_CONFIRM_INTERVAL_MS,
                logLabel: 'stale 확인 조회',
            });
        }
    }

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

    function injectStyles() {
        if ($('#tms-workflow-styles')) return;
        const style = document.createElement('style');
        style.id = 'tms-workflow-styles';
        const sharedThemeVars = typeof buildTmsUiThemeVars === 'function'
            ? buildTmsUiThemeVars('#tms-workflow-modal')
            : '';
        style.textContent = `
${sharedThemeVars}
/* 디자인 토큰 — 색·간격을 한 곳에서 관리. 신규 컴포넌트는 var(--tw-*) 사용을 권장 */
#tms-workflow-modal {
    --tw-accent: var(--tms-ui-accent, #4ade80);
    --tw-accent-hover: var(--tms-ui-accent-hover, #22c55e);
    --tw-accent-soft: var(--tms-ui-accent-soft, rgba(74, 222, 128, 0.18));
    --tw-edit: var(--tms-ui-edit, #fbbf24);        /* 사용자 직접 수정 (✏️) */
    --tw-edit-soft: var(--tms-ui-edit-soft, rgba(251, 191, 36, 0.16));
    --tw-warn: var(--tms-ui-warn, #facc15);        /* 길이 등 경고 */
    --tw-warn-order: #93c5fd;  /* placeholder 순서 */
    --tw-warn-tb: #f9a8d4;     /* TB 용어 */
    --tw-danger: var(--tms-ui-danger, #e74c3c);
    --tw-info: var(--tms-ui-info, #3498db);
    --tw-success: var(--tms-ui-success, #27ae60);
    --tw-bg-1: var(--tms-ui-bg-1, #1e1e1e);
    --tw-bg-2: var(--tms-ui-bg-2, #252525);
    --tw-bg-3: var(--tms-ui-bg-3, #2a2a2a);
    --tw-input-bg: var(--tms-ui-input-bg, #1a1a1a);
    --tw-fg: var(--tms-ui-fg, #e0e0e0);
    --tw-muted: var(--tms-ui-muted, #888);
    --tw-border: var(--tms-ui-border, #3a3a3a);
    --tw-radius-control: var(--tms-ui-radius-control, 4px);
    --tw-radius-input: var(--tms-ui-radius-input, 6px);
    --tw-radius-panel: var(--tms-ui-radius-panel, 8px);
    --tw-radius-modal: var(--tms-ui-radius-modal, 10px);
    --tw-radius-pill: var(--tms-ui-radius-pill, 999px);
    --tw-shadow-modal: var(--tms-ui-shadow-modal, 0 20px 60px rgba(0,0,0,0.5));
    --tw-font-family: var(--tms-ui-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif);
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
    background: var(--tw-bg-1);
    color: var(--tw-fg);
    border: 1px solid var(--tw-border);
    border-radius: var(--tw-radius-modal);
    box-shadow: var(--tw-shadow-modal);
    z-index: 999999;
    display: flex;
    flex-direction: column;
    container-type: inline-size;
    font-family: var(--tw-font-family);
    font-size: 13px;
}
#tms-workflow-modal * { box-sizing: border-box; }
.tw-header {
    display: flex; align-items: center; padding: 12px 18px;
    background: var(--tw-bg-3); border-bottom: 1px solid var(--tw-border);
    border-radius: var(--tw-radius-modal) var(--tw-radius-modal) 0 0; cursor: move; user-select: none;
    flex-shrink: 0;
}
.tw-title { font-weight: 600; color: var(--tw-accent); margin-right: 12px; }
.tw-seg-info { flex: 1; color: var(--tw-muted); font-size: 12px; overflow: hidden;
    text-overflow: ellipsis; white-space: nowrap; }
.tw-header-right { display: flex; gap: 4px; }
.tw-main-tabs {
    display: flex; gap: 4px; padding: 10px 14px 0;
    background: var(--tw-bg-1); border-bottom: 1px solid var(--tw-border);
    flex-shrink: 0;
}
.tw-main-tab {
    background: transparent; color: #999; border: 1px solid transparent;
    border-bottom: none; padding: 8px 14px; border-radius: var(--tw-radius-input) var(--tw-radius-input) 0 0;
    cursor: pointer; font-size: 12px; transition: all 0.15s;
}
.tw-main-tab:hover { color: #ddd; background: var(--tw-bg-2); }
.tw-main-tab.active {
    background: var(--tw-bg-3); color: var(--tw-accent); border-color: var(--tw-border);
    font-weight: 600;
}
.tw-btn {
    cursor: pointer; border: none; border-radius: var(--tw-radius-control);
    padding: 6px 12px; font-size: 12px; transition: all 0.15s;
}
.tw-btn-ghost { background: transparent; color: #aaa; }
.tw-btn-ghost:hover { background: var(--tw-border); color: #fff; }
.tw-btn-primary { background: var(--tw-accent); color: #000; font-weight: 500; }
.tw-btn-primary:hover:not(:disabled) { background: var(--tw-accent-hover); }
.tw-btn-primary:disabled { background: var(--tw-border); color: #666; cursor: not-allowed; }
.tw-body { flex: 1; display: flex; overflow: hidden; }
.tw-tab-content { flex: 1; overflow: hidden; display: none; }
.tw-tab-content.active { display: flex; }
.tw-context-panel {
    width: 320px; flex-shrink: 0; padding: 16px;
    border-right: 1px solid var(--tw-border); overflow-y: auto;
    background: var(--tw-bg-2);
    display: flex; flex-direction: column; gap: 14px;
}
.tw-panel-title { font-weight: 600; color: var(--tw-accent); margin: 0 0 4px; font-size: 12px;
    padding-bottom: 8px; border-bottom: 1px solid var(--tw-border); }
.tw-context-content { font-size: 12px; line-height: 1.55; word-break: break-word; }
.tw-muted { color: var(--tw-muted); }
.tw-context-section { margin: 0 0 14px; display: flex; flex-direction: column; gap: 6px; }
.tw-context-section:last-child { margin-bottom: 0; }
.tw-context-label { color: var(--tw-accent); font-size: 10px; font-weight: 600;
    text-transform: uppercase; letter-spacing: 0.5px; margin: 0; }
.tw-context-value { background: var(--tw-input-bg); padding: 8px 10px; border-radius: var(--tw-radius-control); color: #ddd;
    white-space: pre-wrap; word-break: break-word; line-height: 1.5; }
.tw-chat-panel { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.tw-chat-messages { flex: 1; overflow-y: auto; padding: 18px; }
.tw-msg { margin-bottom: 16px; max-width: 90%; word-wrap: break-word; }
.tw-msg-user { margin-left: auto; }
.tw-msg-ai { margin-right: auto; }
.tw-msg-role { font-size: 11px; color: var(--tw-muted); margin-bottom: 4px; }
.tw-msg-user .tw-msg-role { text-align: right; }
.tw-msg-content { padding: 12px 16px; border-radius: var(--tw-radius-panel, 8px); white-space: pre-wrap;
    line-height: 1.55; }
.tw-msg-user .tw-msg-content { background: #2563eb; color: #fff; }
.tw-msg-ai .tw-msg-content { background: var(--tw-bg-3); color: var(--tw-fg); border: 1px solid var(--tw-border); }
.tw-msg-system .tw-msg-content { background: transparent; color: var(--tw-muted); font-style: italic;
    text-align: center; padding: 4px; font-size: 11px; }
.tw-msg-system { max-width: 100%; }
.tw-msg-progress { color: var(--tw-edit); }
.tw-msg-unsaved .tw-msg-content { border-color: #f59e0b; }
.tw-msg-unsaved-note { margin-top: 6px; color: #fbbf24; font-size: 11px; }
/* AI 메시지 인라인 액션 버튼 */
.tw-msg-actions { display: flex; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
.tw-msg-progress .tw-msg-actions { display: none; }
.tw-msg-action {
    background: transparent; color: #94a3b8; border: 1px solid var(--tw-border);
    border-radius: var(--tw-radius-control); padding: 3px 8px; font-size: 11px; cursor: pointer;
    transition: all 0.12s ease;
}
.tw-msg-action:hover { background: var(--tw-bg-3); color: var(--tw-fg); border-color: var(--tw-accent); }
.tw-msg-action-apply:hover { color: var(--tw-accent); }
/* chat seed 메시지의 (run xxx) 클릭 가능 태그 */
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
.tw-chat-runid-tag:hover { background: #344056; color: #cfe5ff; border-color: var(--tw-accent); }
.tw-chat-input-wrap { padding: 14px 16px; border-top: 1px solid var(--tw-border);
    background: var(--tw-bg-2); flex-shrink: 0; }
.tw-input-controls { display: flex; gap: 14px; margin-bottom: 10px; font-size: 12px; color: #aaa; }
.tw-ctrl { display: flex; align-items: center; gap: 6px; }
.tw-prompt-select, .tw-model-select {
    background: var(--tw-input-bg); color: var(--tw-fg); border: 1px solid var(--tw-border);
    padding: 5px 8px; border-radius: var(--tw-radius-control); font-size: 12px; min-width: 140px;
}
.tw-chat-input {
    width: 100%; min-height: 70px; max-height: 180px; resize: vertical;
    background: var(--tw-input-bg); color: var(--tw-fg); border: 1px solid var(--tw-border);
    border-radius: var(--tw-radius-input); padding: 10px 12px; font-size: 13px; font-family: inherit;
    line-height: 1.45;
}
.tw-chat-input:focus { outline: none; border-color: var(--tw-accent); }
.tw-chat-buttons { display: flex; gap: 8px; justify-content: flex-end;
    margin-top: 12px; align-items: center; }
.tw-btn-reset { margin-right: auto; }
.tw-review-panel, .tw-log-panel {
    flex-direction: column; padding: 14px; gap: 12px; background: var(--tw-bg-1);
}
.tw-batch-panel {
    flex-direction: row; padding: 0; gap: 0; background: var(--tw-bg-1); min-width: 0;
}
.tw-batch-sidebar {
    width: 320px; flex-shrink: 0; padding: 12px; border-right: 1px solid var(--tw-border);
    background: var(--tw-bg-2); overflow-y: auto; display: flex; flex-direction: column; gap: 12px;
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
    padding: 14px 16px; border-top: 1px solid var(--tw-border);
    background: var(--tw-bg-2); flex-shrink: 0;
}
.tw-batch-header-row { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
.tw-batch-heading { min-width: 0; flex: 1 1 auto; }
.tw-batch-heading .tw-panel-title { line-height: 1.25; }
.tw-batch-meta { margin-top: 3px; line-height: 1.35; }
.tw-batch-status {
    padding: 5px 10px; border: 1px solid var(--tw-border); border-radius: var(--tw-radius-pill);
    color: var(--tw-accent); background: var(--tw-input-bg); font-size: 12px; white-space: nowrap;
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
.tw-batch-validation-panel {
    border: 1px solid #7c5c11; border-radius: 6px; background: #2a2212;
    padding: 10px 12px; color: #fde68a; font-size: 11px; line-height: 1.5;
    display: grid; gap: 10px;
}
.tw-batch-validation-head { display: flex; flex-direction: column; gap: 3px; margin-bottom: 8px; }
.tw-batch-validation-title { color: #facc15; font-weight: 700; }
.tw-batch-validation-summary { color: #fef3c7; word-break: break-word; }
.tw-batch-validation-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.tw-batch-validation-actions .tw-btn { padding: 4px 8px; font-size: 11px; }
.tw-batch-validation-details { display: grid; gap: 8px; max-height: 220px; overflow: auto; }
.tw-batch-validation-section {
    border-top: 1px solid rgba(251,191,36,0.25); padding-top: 7px;
}
.tw-batch-validation-section-title { color: #fbbf24; font-weight: 600; margin-bottom: 3px; }
.tw-batch-validation-item { color: #fef3c7; word-break: break-word; }
.tw-batch-validation-note { color: #d6b45d; font-size: 10px; }
.tw-batch-validation-procedure {
    display: grid; gap: 5px; border-top: 1px solid rgba(251,191,36,0.25);
    margin-top: 8px; padding-top: 8px;
}
.tw-batch-validation-procedure-title { color: #fef08a; font-weight: 700; }
.tw-batch-validation-procedure-step { color: #fef3c7; word-break: break-word; }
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
/* .tw-batch-segments는 overlay-body 안에서만 사용됨 */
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
/* run.page와 현재 URL의 page가 다를 때 표시하는 경고 배지 */
.tw-batch-run-header .tw-run-page-mismatch {
    background: rgba(250,204,21,0.18); color: #facc15; border: 1px solid rgba(250,204,21,0.4);
    padding: 1px 6px; border-radius: 4px; font-size: 10px; white-space: nowrap; cursor: help;
}
/* IDB 백업에서 복원된 run 배지 — Phase 재실행 불가 안내 */
.tw-batch-run-header .tw-run-restored-badge {
    background: rgba(96,165,250,0.18); color: #60a5fa; border: 1px solid rgba(96,165,250,0.4);
    padding: 1px 6px; border-radius: 4px; font-size: 10px; white-space: nowrap; cursor: help;
}
/* currentStringId와 run.storageStringId가 다를 때 표시하는 쓰기 대상 배지 */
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
/* 실행 중 phase의 아이콘을 회전시켜 작업 중임을 시각적으로 표시 */
@keyframes tw-batch-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.tw-batch-step-icon-spin { display: inline-block; animation: tw-batch-spin 1.2s linear infinite; transform-origin: center; }
/* fail/warn step은 클릭 가능하며 로그 탭으로 점프한다 */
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
/* 결과 검토 요약을 칩으로 시각화 */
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
/* Phase 2 ↔ Phase 3 단어 단위 diff */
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
.tw-review-warn-chip.tw-review-warn-preserve { background: rgba(250, 204, 21, 0.14); color: #fde68a; border-color: rgba(250, 204, 21, 0.35); }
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
/* history 패널 — 같은 file의 과거 run 목록, 라벨, 비교 액션 */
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
/* history 패널 헤더 (데이터/override 운용 그룹) */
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
/* 비교 모드 banner (toolbar 외 상단에 고정 표시) */
.tw-compare-banner-bar {
    display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
    margin: 4px 0 6px; padding: 6px 10px; border-radius: 6px;
    background: var(--tw-accent-soft); border: 1px solid rgba(74, 222, 128, 0.35);
    font-size: 12px;
}
.tw-compare-banner-bar .tw-compare-banner-text { color: var(--tw-accent); font-weight: 600; }
.tw-compare-banner-bar .tw-review-filter-label { margin-left: auto; color: var(--tw-fg); }
.tw-compare-banner-bar .tw-btn { padding: 3px 10px; font-size: 12px; }
/* toolbar 그룹화 (입력 / 보기 / 운용) */
.tw-review-toolbar-group {
    display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap;
}
.tw-btn-review-history { margin-left: 0; }
@container (max-width: 760px) {
    .tw-header { flex-wrap: wrap; gap: 6px 8px; padding: 10px 12px; align-items: flex-start; }
    .tw-title { flex: 1 1 auto; min-width: 0; margin-right: 0; }
    .tw-header-right { margin-left: auto; flex-shrink: 0; }
    .tw-seg-info { order: 3; flex: 1 0 100%; white-space: normal; display: -webkit-box;
        -webkit-line-clamp: 2; -webkit-box-orient: vertical; max-height: 34px; }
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

/* 자체 confirm 모달 */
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

/* 검토 표 행 키보드 포커스 */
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
.tw-ws-tuning-grid {
    display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 8px; align-items: end;
}
.tw-ws-tuning-grid label {
    display: flex; flex-direction: column; gap: 4px;
    font-size: 11px; color: #aaa;
}
.tw-ws-tuning-grid input {
    height: 28px; padding: 4px 8px;
    background: #1a1a1a; border: 1px solid #333; border-radius: 4px;
    color: #e0e0e0; font-size: 12px;
}

/* 워크스페이스 관리 (run/override/IDB slot 표) */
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
/* action 컬럼 정렬 — 활성/세션 버튼은 고정폭으로 자리 유지 */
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
/* export 체크박스 매트릭스 + import diff */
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
/* Activity ring + Danger Zone */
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
/* run 행에서 세션으로 역방향 점프하는 버튼 */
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

/* 컴팩트 모드 — Phase stepper와 수집/검증 카드 접기 */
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

/* 좁은 모달 폭(<900px) 대응 — toolbar 압축 */
#tms-workflow-modal.tw-narrow .tw-review-toolbar { gap: 4px; row-gap: 4px; }
#tms-workflow-modal.tw-narrow .tw-review-toolbar .tw-btn { padding: 4px 7px; font-size: 11px; }
#tms-workflow-modal.tw-narrow .tw-review-toolbar-divider { display: none; }
#tms-workflow-modal.tw-narrow .tw-review-shortcut-hint { display: none; }
#tms-workflow-modal.tw-narrow .tw-review-filter-label { font-size: 11px; gap: 2px; }
#tms-workflow-modal.tw-narrow .tw-review-filter,
#tms-workflow-modal.tw-narrow .tw-review-sort { font-size: 11px; padding: 2px 4px; }
#tms-workflow-modal.tw-narrow .tw-review-toolbar-group { gap: 4px; }

/* 최종 후보 편집 모달 */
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

/* 카테고리 가이드라인 탭 — 최종 후보 편집 모달과 동일한 카드 스타일 */
/* 카드 그리드 + 인라인 확장 패널 구조 (4열 반응형). */
.tw-category-list {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    align-items: stretch;
}
@media (max-width: 1280px) { .tw-category-list { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 920px)  { .tw-category-list { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px)  { .tw-category-list { grid-template-columns: 1fr; } }
/* Phase 프롬프트 섹션 */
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
/* Phase 프롬프트 미리보기 영역 (Frame + 슬롯 본문 조합 결과). 기본 숨김. */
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
/* 카테고리 카드 (read-only 상태 표시 + 클릭으로 편집 패널 확장) */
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
/* 인라인 확장 편집 패널 (한 번에 하나만 열림, 카드 행 아래 풀폭으로 삽입) */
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

/* 카테고리 가이드라인 탭 toolbar + summary */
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
/* 카테고리 검색 박스 (이름 필터) */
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
/* Phase별 토큰/글자수 라이브 미터 */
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

    // 채팅 드롭다운 변경은 활성 ID만 저장하고 배치 동기화는 하지 않는다.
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

    // ========================================================================
    // §17 이벤트 핸들러
    // ========================================================================
    function toggleLsFlag(button, {
        storageKey,
        datasetKey = 'flag',
        onText,
        offText,
        readValue,
        writeValue,
        applyState,
        afterToggle,
    }) {
        if (!button) return;

        const readCurrent = () => (
            typeof readValue === 'function'
                ? !!readValue()
                : lsGet(storageKey) === '1'
        );
        const renderState = (on) => {
            const enabled = !!on;
            button.dataset[datasetKey] = enabled ? '1' : '0';
            button.textContent = enabled ? onText : offText;
            button.setAttribute('aria-pressed', enabled ? 'true' : 'false');
            if (typeof applyState === 'function') applyState(enabled);
        };
        const persistState = (on) => {
            if (typeof writeValue === 'function') return writeValue(!!on);
            return lsSet(storageKey, on ? '1' : '0');
        };

        renderState(readCurrent());
        button.addEventListener('click', () => {
            const next = button.dataset[datasetKey] !== '1';
            persistState(next);
            renderState(next);
            if (typeof afterToggle === 'function') afterToggle(next);
        });
    }

    function attachHandlers(el) {
        $$('.tw-main-tab', el).forEach(btn => {
            btn.addEventListener('click', () => setMainTab(btn.dataset.tab));
        });

        // 닫기
        $('.tw-btn-close', el).addEventListener('click', () => hideModal());

        // 드래그
        makeDraggable(el, $('.tw-header', el));

        // 리사이즈
        makeResizable(el, $('.tw-resize-handle', el));

        // 전송 버튼
        $('.tw-btn-send', el).addEventListener('click', onSend);

        // Ctrl+Enter 전송
        $('.tw-chat-input', el).addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                onSend();
            }
        });

        // 세션 초기화
        $('.tw-btn-reset', el).addEventListener('click', onResetSession);

        // 번역 채택
        $('.tw-btn-adopt', el).addEventListener('click', onAdoptTranslation);

        // AI 메시지 인라인 액션 (셀로 적용 / 복사)
        const messagesEl = $('.tw-chat-messages', el);
        if (messagesEl) messagesEl.addEventListener('click', onChatMessageAction);

        // 설정 버튼
        $('.tw-btn-settings', el).addEventListener('click', showSettingsPanel);

        $('.tw-btn-batch-collect', el).addEventListener('click', onBatchCollect);
        $('.tw-btn-phase1', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE1));
        $('.tw-btn-phase2', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE2));
        $('.tw-btn-phase3', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE3));
        $('.tw-btn-batch-refetch', el).addEventListener('click', onBatchRefetchResult);
        $('.tw-btn-batch-reset', el).addEventListener('click', onBatchReset);
        // 컴팩트 모드는 Phase stepper와 수집/검증 카드를 접어 좁은 화면의 밀도를 낮춘다.
        const compactBtn = $('.tw-btn-toggle-compact', el);
        const batchPanel = $('.tw-batch-panel', el);
        if (compactBtn && batchPanel) {
            toggleLsFlag(compactBtn, {
                storageKey: LS_KEYS.COMPACT_MODE,
                datasetKey: 'compact',
                onText: '컴팩트 ON',
                offText: '컴팩트',
                applyState: (on) => {
                    batchPanel.classList.toggle('tw-compact', !!on);
                },
            });
        }
        // prompt log는 테스트/디버깅용 원문 프롬프트 기록 노출을 토글한다.
        const promptLogBtn = $('.tw-btn-toggle-prompt-log', el);
        if (promptLogBtn) {
            toggleLsFlag(promptLogBtn, {
                storageKey: LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED,
                datasetKey: 'promptLog',
                onText: '로그 ON',
                offText: '로그 OFF',
                readValue: loadVerbosePromptLogEnabled,
                writeValue: saveVerbosePromptLogEnabled,
                afterToggle: (next) => {
                    if (next) {
                        toast('프롬프트 로그 ON — 다음 Phase 실행부터 LLM 입력이 로그 탭에 기록됩니다. (LS 평문 저장, 테스트 후 OFF 권장)', 'info', 6000);
                    } else {
                        toast('프롬프트 로그 OFF — 기존 항목은 보존되며 새 Phase는 메타만 남깁니다.', 'info', 4000);
                    }
                    renderLogOutput();
                },
            });
        }
        $('.tw-btn-log-copy', el).addEventListener('click', onCopyLogOutput);
        $('.tw-btn-review-apply-selected', el).addEventListener('click', () => applyBatchAndRender(getSelectedReviewIds));
        $('.tw-btn-review-apply-all', el).addEventListener('click', () => applyBatchAndRender(getReviewTranslationIds));
        // 수정만 입력
        $('.tw-btn-review-apply-edited', el).addEventListener('click', () => applyBatchAndRender(getEditedReviewIds));
        // 필터/정렬 변경 → 재렌더
        $('.tw-review-filter', el).addEventListener('change', (e) => { reviewView.filter = e.target.value || 'all'; renderReviewTable(); });
        $('.tw-review-sort', el).addEventListener('change', (e) => { reviewView.sort = e.target.value || 'id'; renderReviewTable(); });
        // 고아 override 정리
        $('.tw-btn-review-gc', el).addEventListener('click', onReviewOverrideGc);

        // 실패만 보기 토글 + 실패 ID 칩 클릭
        $('.tw-btn-review-failed-toggle', el).addEventListener('click', onToggleFailedOnly);
        $('.tw-review-failed-chips', el).addEventListener('click', onFailedChipClick);

        // 배치 패널 요약 카드 → review 탭 점프
        const batchCards = $('.tw-batch-summary-cards', el);
        if (batchCards) batchCards.addEventListener('click', onBatchSummaryCardClick);
        const validationPanel = $('.tw-batch-validation-panel', el);
        if (validationPanel) validationPanel.addEventListener('click', onBatchValidationPanelClick);

        // 세그먼트 보기 버튼 / 오버레이 닫기
        const segBtn = $('.tw-btn-show-segments', el);
        if (segBtn) segBtn.addEventListener('click', openSegmentsOverlay);
        const segCloseBtn = $('.tw-btn-close-segments', el);
        if (segCloseBtn) segCloseBtn.addEventListener('click', closeSegmentsOverlay);
        // ESC로 오버레이 닫기
        const segOverlay = $('.tw-batch-segments-overlay', el);
        if (segOverlay) {
            segOverlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeSegmentsOverlay(); });
        }

        // 비교 모드 select / 종료 버튼
        $('.tw-btn-review-compare-exit', el).addEventListener('click', onExitCompareMode);
        // override 포함 토글은 compare 모드에서만 노출된다.
        $('.tw-review-compare-overrides', el).addEventListener('change', (e) => {
            reviewView.compareIncludeOverrides = !!e.target.checked;
            renderReviewTable();
        });
        // export JSON/CSV
        $('.tw-btn-review-export-json', el).addEventListener('click', onExportRunJson);
        $('.tw-btn-review-export-csv', el).addEventListener('click', onExportRunCsv);
        // override export/import
        $('.tw-btn-review-export-overrides', el).addEventListener('click', onExportOverrides);
        $('.tw-btn-review-import-overrides', el).addEventListener('click', () => {
            $('.tw-review-import-overrides-file', el)?.click();
        });
        $('.tw-review-import-overrides-file', el).addEventListener('change', onImportOverridesFile);
        // history 패널 토글과 행 액션은 패널 컨테이너에서 위임 처리한다.
        $('.tw-btn-review-history', el).addEventListener('click', onToggleHistory);
        $('.tw-review-history-panel', el).addEventListener('click', (e) => {
            const act = e.target.closest('.tw-btn-history-activate');
            if (act) { onActivateRun(act.getAttribute('data-run-id')); return; }
            const cmp = e.target.closest('.tw-btn-history-compare');
            if (cmp) { onCompareWithRun(cmp.getAttribute('data-run-id')); return; }
            const cmpExit = e.target.closest('.tw-btn-history-compare-exit');
            if (cmpExit) { onExitCompareMode(); return; }
            const ren = e.target.closest('.tw-btn-history-rename');
            if (ren) { onRenameRun(ren.getAttribute('data-run-id')); return; }
            const del = e.target.closest('.tw-btn-history-delete');
            if (del) { onDeleteRun(del.getAttribute('data-run-id')); return; }
        });
        // 로그 필터/검색/다운로드
        $('.tw-log-level', el).addEventListener('change', onLogLevelChange);
        $('.tw-log-search', el).addEventListener('input', onLogSearchInput);
        $('.tw-btn-log-download', el).addEventListener('click', onDownloadLog);

        // 실패/경고 phase step 클릭 시 로그 탭으로 점프하고 phase 이름으로 필터링한다.
        const stepperEl = $('.tw-batch-stepper', el);
        if (stepperEl) {
            stepperEl.addEventListener('click', (e) => {
                const step = e.target.closest('.tw-batch-step.tw-step-actionable');
                if (!step) return;
                const key = step.getAttribute('data-phase-key');
                const PHASE_LOG_QUERY = { collect: '수집', phase1: phaseKeyDisplayLabel('phase1'), phase2: phaseKeyDisplayLabel('phase2'), phase3: phaseKeyDisplayLabel('phase3') };
                const q = PHASE_LOG_QUERY[key];
                if (!q) return;
                logView.query = q;
                setMainTab('logs');
                const searchInput = $('.tw-log-search', el);
                if (searchInput) searchInput.value = q;
                renderLogOutput();
                toast(`📜 로그 탭에서 "${q}" 항목으로 필터했어요`, 'info', 3000);
            });
        }

        attachReviewTableHandlers(el);
    }

    function updateReviewApplyStatus(message) {
        const el = $('.tw-review-apply-status', modalEl);
        if (el) el.textContent = message;
    }

    // 실패 ID 칩/토글 영역 갱신
    function refreshFailedChips() {
        if (!modalEl) return;
        const wrap = $('.tw-review-failed-chips', modalEl);
        const toggle = $('.tw-btn-review-failed-toggle', modalEl);
        if (!wrap || !toggle) return;
        const ids = reviewView.lastFailedIds || [];
        if (!ids.length) {
            wrap.classList.add('tw-hidden');
            toggle.classList.add('tw-hidden');
            toggle.classList.remove('tw-active');
            wrap.innerHTML = '';
            return;
        }
        wrap.classList.remove('tw-hidden');
        toggle.classList.remove('tw-hidden');
        toggle.textContent = `🔁 실패만 보기 (${ids.length})`;
        toggle.classList.toggle('tw-active', !!reviewView.showOnlyFailed);
        const preview = ids.slice(0, 12).map(id =>
            `<button type="button" class="tw-review-failed-chip" data-failed-id="${escapeHtml(String(id))}" title="#${escapeHtml(String(id))} 행으로 이동">#${escapeHtml(String(id))}</button>`
        ).join('');
        const more = ids.length > 12 ? `<span class="tw-muted" style="font-size:11px;">+${ids.length - 12}</span>` : '';
        wrap.innerHTML = preview + more;
    }

    // 특정 review row로 스크롤 + 짧은 하이라이트
    function attachReviewTableHandlers(el) {
        const table = $('.tw-review-table', el);
        if (!table) return;
        table.addEventListener('click', onReviewTableClick);
        table.addEventListener('keydown', onReviewTableKeydown);
        table.addEventListener('change', onReviewTableSelectionChange);
    }

    function findReviewRowById(root, id) {
        const escaped = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(String(id)) : String(id);
        return $(`.tw-review-row[data-row-id="${escaped}"]`, root || modalEl);
    }

    async function copyReviewFinalText(id, { emptyToast = false } = {}) {
        const text = getBatchFinalText(Number(id));
        if (!text) {
            if (emptyToast) toast(`#${id} 복사할 최종 후보가 없습니다.`, 'error');
            return false;
        }
        try {
            await navigator.clipboard.writeText(text);
            toast('최종 후보를 클립보드에 복사했습니다.', 'success');
            return true;
        } catch {
            toast('클립보드 복사에 실패했습니다.', 'error');
            return false;
        }
    }

    async function handleReviewRevertFinal(id) {
        const normalizedId = normalizeId(id);
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) return;
        const ok = await twConfirm({
            title: '직접 수정 되돌리기',
            message: `#${normalizedId} 직접 수정을 되돌리고 배치 결과로 복원하시겠습니까?`,
            danger: true,
        });
        if (!ok) return;
        if (!clearReviewOverride(run.runId, normalizedId)) {
            toast(`#${normalizedId} override 삭제 실패 — localStorage 용량 또는 권한을 확인하세요.`, 'error');
            appendBatchLog(`#${normalizedId} 직접 수정 되돌리기 실패`, 'error');
            return;
        }
        appendBatchLog(`#${normalizedId} 직접 수정 되돌림`, 'info');
        renderReviewTable();
    }

    function focusReviewRowFromClick(e) {
        const tag = (e.target.tagName || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'BUTTON' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        const row = e.target.closest('.tw-review-row[data-row-id]');
        if (row && document.activeElement !== row) row.focus();
    }

    function isReviewShortcutInput(target) {
        const tag = (target.tagName || '').toUpperCase();
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    }

    function moveReviewRowFocus(table, row, direction) {
        // 청크 렌더 중이면 동기 flush로 현재 DOM 행과 인덱스 일관성을 맞춘다.
        try { renderReviewTable._pendingFlush && renderReviewTable._pendingFlush(); } catch {}
        const rows = $$('.tw-review-row[data-row-id]', table);
        const idx = rows.indexOf(row);
        if (idx < 0) return;
        const nextIdx = direction === 'down'
            ? Math.min(rows.length - 1, idx + 1)
            : Math.max(0, idx - 1);
        const next = rows[nextIdx];
        if (next && next !== row) {
            next.focus();
            next.scrollIntoView({ block: 'nearest' });
        }
    }

    async function onReviewTableClick(e) {
        // warn chip 클릭 시 title에 담긴 위반 상세를 toast로 표시한다.
        // 이미 보이는 행을 다시 flash하기보다 상세 안내를 직접 보여준다.
        const warnChip = e.target.closest('.tw-review-warn-chip');
        if (warnChip) {
            const kind = warnChip.classList.contains('tw-review-warn-tb') ? 'TB 용어'
                : warnChip.classList.contains('tw-review-warn-order') ? 'placeholder 순서'
                : warnChip.classList.contains('tw-review-warn-charlimit') ? '길이'
                : warnChip.classList.contains('tw-review-warn-preserve') ? '보존 토큰'
                : '검증';
            const detail = warnChip.getAttribute('title') || '상세 없음';
            toast(`⚠ ${kind} — ${detail}`, 'warn', 6000);
            return;
        }

        const copyBtn = e.target.closest('.tw-btn-copy-final');
        if (copyBtn) {
            await copyReviewFinalText(copyBtn.dataset.id);
            return;
        }

        const applyBtn = e.target.closest('.tw-btn-apply-final');
        if (applyBtn) {
            await applyBatchAndRender([Number(applyBtn.dataset.id)]);
            return;
        }

        const refineBtn = e.target.closest('.tw-btn-chat-refine');
        if (refineBtn) {
            await onChatRefineFromReview(Number(refineBtn.dataset.id));
            return;
        }

        const editBtn = e.target.closest('.tw-btn-edit-final');
        if (editBtn) {
            openInlineFinalEditor(normalizeId(editBtn.dataset.id));
            return;
        }

        const saveBtn = e.target.closest('.tw-btn-edit-save');
        if (saveBtn) {
            commitInlineFinalEditor(normalizeId(saveBtn.dataset.id));
            return;
        }

        const cancelBtn = e.target.closest('.tw-btn-edit-cancel');
        if (cancelBtn) {
            renderReviewTable();
            return;
        }

        const revertBtn = e.target.closest('.tw-btn-revert-final');
        if (revertBtn) {
            await handleReviewRevertFinal(revertBtn.dataset.id);
            return;
        }

        focusReviewRowFromClick(e);
    }

    async function onReviewTableKeydown(e) {
        if (isReviewShortcutInput(e.target)) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;

        const row = e.target.closest('.tw-review-row[data-row-id]');
        if (!row) return;
        const id = row.dataset.rowId;

        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            moveReviewRowFocus(e.currentTarget || modalEl, row, e.key === 'ArrowDown' ? 'down' : 'up');
            return;
        }

        const k = e.key.toLowerCase();
        if (k === 'e') {
            e.preventDefault();
            openInlineFinalEditor(normalizeId(id));
            return;
        }
        if (k === 'a') {
            e.preventDefault();
            await applyBatchAndRender([Number(id)]);
            const restored = findReviewRowById(e.currentTarget || modalEl, id);
            if (restored) restored.focus();
            return;
        }
        if (k === 'c') {
            e.preventDefault();
            await copyReviewFinalText(id, { emptyToast: true });
        }
    }

    function onReviewTableSelectionChange(e) {
        if (e.target.classList.contains('tw-review-select-all')) {
            $$('.tw-review-select', e.currentTarget || modalEl).forEach(input => {
                input.checked = e.target.checked;
            });
        } else if (!e.target.classList.contains('tw-review-select')) {
            return;
        }
        const count = $$('.tw-review-select:checked', e.currentTarget || modalEl).length;
        updateReviewApplyStatus(`${count}개 선택됨`);
    }
    function scrollToReviewRow(id) {
        if (!modalEl) return false;
        const norm = normalizeId(id);
        const row = $(`.tw-review-row[data-row-id="${CSS && CSS.escape ? CSS.escape(String(norm)) : String(norm)}"]`, modalEl);
        if (!row) return false;
        row.scrollIntoView({ block: 'center', behavior: 'smooth' });
        row.classList.remove('tw-review-row-flash');
        // reflow trigger then re-add for animation restart
        void row.offsetWidth;
        row.classList.add('tw-review-row-flash');
        return true;
    }

    function onToggleFailedOnly() {
        if (!reviewView.lastFailedIds.length) return;
        reviewView.showOnlyFailed = !reviewView.showOnlyFailed;
        renderReviewTable();
    }

    function onFailedChipClick(e) {
        const btn = e.target.closest('.tw-review-failed-chip');
        if (!btn) return;
        const id = btn.getAttribute('data-failed-id');
        if (!id) return;
        if (reviewView.showOnlyFailed) {
            // 필터 켜진 상태면 그대로 스크롤
            if (!scrollToReviewRow(id)) toast(`#${id} 행을 찾지 못했습니다.`, 'info');
            return;
        }
        // 필터 꺼진 상태에서는 한 번 렌더 후 스크롤
        if (!scrollToReviewRow(id)) toast(`#${id} 행을 찾지 못했습니다.`, 'info');
    }

    function makeDraggable(modal, handle) {
        let startX, startY, startLeft, startTop;
        handle.addEventListener('mousedown', (e) => {
            if (e.target.tagName === 'BUTTON') return;
            const rect = modal.getBoundingClientRect();
            startX = e.clientX; startY = e.clientY;
            startLeft = rect.left; startTop = rect.top;
            // transform 제거하고 left/top 절대 좌표로
            modal.style.transform = 'none';
            modal.style.left = `${rect.left}px`;
            modal.style.top = `${rect.top}px`;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp, { once: true });
        });
        function onMove(e) {
            modal.style.left = `${startLeft + e.clientX - startX}px`;
            modal.style.top = `${startTop + e.clientY - startY}px`;
        }
        function onUp() {
            document.removeEventListener('mousemove', onMove);
            saveModalPosition(modal);
        }
    }

    function makeResizable(modal, handle) {
        let startX, startY, startW, startH;
        handle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            const rect = modal.getBoundingClientRect();
            startX = e.clientX; startY = e.clientY;
            startW = rect.width; startH = rect.height;
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp, { once: true });
        });
        function onMove(e) {
            modal.style.width = `${Math.max(600, startW + e.clientX - startX)}px`;
            modal.style.height = `${Math.max(400, startH + e.clientY - startY)}px`;
        }
        function onUp() {
            document.removeEventListener('mousemove', onMove);
            saveModalSize(modal);
        }
    }

    function saveModalPosition(el) {
        const r = el.getBoundingClientRect();
        lsSet(LS_KEYS.MODAL_POS, { left: r.left, top: r.top });
    }
    function saveModalSize(el) {
        lsSet(LS_KEYS.MODAL_SIZE, { width: el.offsetWidth, height: el.offsetHeight });
    }
    function restoreModalPosition(el) {
        const pos = lsGet(LS_KEYS.MODAL_POS);
        const size = lsGet(LS_KEYS.MODAL_SIZE);
        if (pos) {
            el.style.transform = 'none';
            el.style.left = `${pos.left}px`;
            el.style.top = `${pos.top}px`;
        }
        if (size) {
            el.style.width = `${size.width}px`;
            el.style.height = `${size.height}px`;
        }
    }

    function isReviewTabActive() {
        if (!modalEl || currentMainTab !== 'review') return false;
        const panel = $('.tw-tab-content[data-tab-content="review"]', modalEl);
        return !!panel?.classList.contains('active');
    }

    function requestReviewRender(reason = 'unknown') {
        reviewView.needsRender = true;
        reviewView.lastRenderRequest = reason;
        if (!isReviewTabActive()) return false;
        renderReviewTable();
        return true;
    }

    function setMainTab(tab) {
        currentMainTab = tab || 'chat';
        if (!modalEl) return;

        $$('.tw-main-tab', modalEl).forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === currentMainTab);
        });
        $$('.tw-tab-content', modalEl).forEach(panel => {
            panel.classList.toggle('active', panel.dataset.tabContent === currentMainTab);
        });

        if (currentMainTab === 'batch') {
            ensureBatchRun();
            renderBatchRun();
        } else if (currentMainTab === 'review') {
            requestReviewRender('tab-open');
        } else if (currentMainTab === 'logs') {
            renderLogOutput();
        }
    }

    function isBatchBusy(status) {
        // phase running 상태도 busy로 처리.
        //   기존엔 'collecting'만 busy로 봐서 Phase 실행 중에도 버튼이 안 막혀
        //   같은 storageStringId에 prefix_prompt_tran 동시 쓰기 race 가능성이 있었음.
        //   restoreActiveBatchRun의 stale 마킹도 같은 함수를 쓰므로 reload 후 stale
        //   처리도 함께 정상화된다.
        return status === 'collecting'
            || status === 'phase1_running'
            || status === 'phase2_running'
            || status === 'phase3_running';
    }

    // batch 작업 전역 mutex.
    //   confirm 구간, collect/reset/active 전환 중 race를 막는다. status 기반
    //   isBatchBusy는 confirm 이후에만 set되므로, 그 이전 구간에는 별도 lock 필요.
    // cross-tab lease.
    //   기존 _batchOpLock은 같은 IIFE 내 메모리 변수라 다른 탭/창에서 동시에
    //   onRunBatchPhase / onBatchCollect를 누르면 둘 다 통과돼 storage cell race가
    //   재발할 수 있었다. localStorage 기반 lease + heartbeat로 cross-tab 직렬화.
    //   TTL을 넘긴 stale lease는 takeover 허용해 죽은 탭이 영구히 lock을 잡지 않게 한다.
    const LS_KEY_BATCH_LEASE = 'tms_workflow_batch_op_lease_v1';
    const BATCH_LEASE_TTL_MS = 15000;
    const BATCH_LEASE_HEARTBEAT_MS = 5000;
    const _tabId = `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    let _batchOpLock = null; // 같은 탭 re-entry 빠른 차단용 in-memory 미러

    function _readBatchLease() {
        try {
            const raw = localStorage.getItem(LS_KEY_BATCH_LEASE);
            if (!raw) return null;
            const lease = JSON.parse(raw);
            return (lease && typeof lease === 'object') ? lease : null;
        } catch { return null; }
    }
    function _writeBatchLease(lease) {
        try { localStorage.setItem(LS_KEY_BATCH_LEASE, JSON.stringify(lease)); return true; }
        catch { return false; }
    }
    function _clearBatchLease(expectedTabId) {
        const cur = _readBatchLease();
        if (cur && cur.tabId !== expectedTabId) return; // 다른 탭이 takeover한 상태면 건드리지 않는다
        try { localStorage.removeItem(LS_KEY_BATCH_LEASE); } catch {}
    }
    function _isLeaseStale(lease) {
        if (!lease) return true;
        const last = lease.heartbeat || lease.at || 0;
        return Date.now() - last > BATCH_LEASE_TTL_MS;
    }

    async function withBatchLock(kind, fn) {
        const cur = _readBatchLease();
        if (cur && !_isLeaseStale(cur)) {
            const ageSec = Math.floor((Date.now() - (cur.at || Date.now())) / 1000);
            const where = cur.tabId === _tabId ? '이 탭' : '다른 탭';
            toast(`이미 batch 작업 중 (${where}): ${cur.kind} (${ageSec}s)`, 'warn');
            return;
        }
        const now = Date.now();
        const lease = { kind, tabId: _tabId, at: now, heartbeat: now };
        if (!_writeBatchLease(lease)) {
            toast('batch lock 획득 실패 (LS write 실패)', 'error');
            return;
        }
        _batchOpLock = { kind, at: now };
        const heartbeatTimer = setInterval(() => {
            const c = _readBatchLease();
            if (!c || c.tabId !== _tabId) {
                // 다른 탭이 takeover (TTL 초과로 우리 lease가 stale 판정 후 덮어쓰임)
                clearInterval(heartbeatTimer);
                return;
            }
            c.heartbeat = Date.now();
            _writeBatchLease(c);
        }, BATCH_LEASE_HEARTBEAT_MS);
        try {
            return await fn();
        } finally {
            clearInterval(heartbeatTimer);
            _clearBatchLease(_tabId);
            _batchOpLock = null;
        }
    }

    // 정상 종료(탭 닫기/새로고침/네비게이션) 시 lease를 즉시 해제.
    //   안 그러면 BATCH_LEASE_TTL_MS(15s) 동안 다른 탭이 "이미 batch 작업 중 (다른 탭)" 으로
    //   차단된다. unload 직전 finally가 안 도는 케이스(예: phase 실행 중 탭 닫기)도 같이 보호.
    try {
        window.addEventListener('beforeunload', () => {
            try { _clearBatchLease(_tabId); } catch (_) {}
        });
    } catch (_) {}

    // 검증 객체에서 실패 사유를 짧은 토큰 배열로 추출. 간단 표시용.
    function getPreservationWarningEntries(warnings) {
        if (!warnings) return [];
        const specs = [
            { key: 'escapedTagMismatch', label: 'escaped tag' },
            { key: 'urlMismatch', label: 'URL' },
            { key: 'numberSequenceMismatch', label: '숫자' },
        ];
        const entries = [];
        for (const spec of specs) {
            for (const item of (warnings[spec.key] || [])) {
                entries.push({ ...item, label: spec.label });
            }
        }
        return entries;
    }

    function collectPreservationWarningIds(warnings) {
        const ids = new Set();
        for (const item of getPreservationWarningEntries(warnings)) ids.add(normalizeId(item.id));
        return ids;
    }

    function formatPreservationWarningDetails(warnings, id) {
        const targetId = normalizeId(id);
        const parts = getPreservationWarningEntries(warnings)
            .filter(item => normalizeId(item.id) === targetId)
            .map(item => {
                const expected = (item.expected || []).join(' → ') || '없음';
                const actual = (item.actual || []).join(' → ') || '없음';
                return `${item.label} 예상: ${expected} / 실제: ${actual}`;
            });
        return parts.join(' | ') || '보존 토큰 차이';
    }

    function getBatchValidationPhaseMeta(phaseKey) {
        const key = String(phaseKey || '');
        return {
            phase1: { key: 'phase1', label: phaseKeyDisplayLabel('phase1'), listKey: 'groups' },
            phase2: { key: 'phase2', label: phaseKeyDisplayLabel('phase2'), listKey: 'translations' },
            phase3: { key: 'phase3', label: phaseKeyDisplayLabel('phase3'), listKey: 'revisions' },
        }[key] || { key, label: phaseKeyDisplayLabel(key), listKey: '' };
    }

    function phaseTagToValidationKey(phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return 'phase1';
        if (phaseTag === PHASE_TAGS.PHASE2) return 'phase2';
        if (phaseTag === PHASE_TAGS.PHASE3) return 'phase3';
        return '';
    }

    function getPhaseResultForValidationKey(run, phaseKey) {
        if (!run) return null;
        if (phaseKey === 'phase1') return run.phase1 || null;
        if (phaseKey === 'phase2') return run.phase2 || null;
        if (phaseKey === 'phase3') return run.phase3 || null;
        return null;
    }

    function collectPhaseIdLocations(phaseKey, parsed) {
        const locations = new Map();
        const add = (id, label) => {
            const key = String(normalizeId(id));
            if (!key) return;
            const bucket = locations.get(key) || [];
            bucket.push(label);
            locations.set(key, bucket);
        };

        if (phaseKey === 'phase1') {
            const groups = Array.isArray(parsed?.groups) ? parsed.groups : [];
            groups.forEach((group, groupIndex) => {
                const gid = String(group?.gid || `G${groupIndex + 1}`);
                (Array.isArray(group?.ids) ? group.ids : []).forEach((id, idIndex) => {
                    add(id, `${gid}#${idIndex + 1}`);
                });
            });
        } else if (phaseKey === 'phase2') {
            const rows = Array.isArray(parsed?.translations) ? parsed.translations : [];
            rows.forEach((item, index) => {
                const base = item?.gid ? String(item.gid) : 'row';
                add(item?.id, `${base}#${index + 1}`);
            });
        } else if (phaseKey === 'phase3') {
            const rows = Array.isArray(parsed?.revisions) ? parsed.revisions : [];
            rows.forEach((item, index) => {
                const base = item?.gid ? String(item.gid) : 'row';
                add(item?.id, `${base}#${index + 1}`);
            });
        }
        return locations;
    }

    function countValidationIds(ids) {
        const order = [];
        const counts = new Map();
        for (const raw of (Array.isArray(ids) ? ids : [])) {
            const id = normalizeId(raw);
            const key = String(id);
            if (!counts.has(key)) order.push(id);
            counts.set(key, (counts.get(key) || 0) + 1);
        }
        return { order, counts };
    }

    function buildCoverageDiagnosticItems(ids, locationMap, options = {}) {
        const { order, counts } = countValidationIds(ids);
        return order.map(id => {
            const locations = locationMap.get(String(normalizeId(id))) || [];
            const counted = counts.get(String(normalizeId(id))) || 1;
            return {
                id,
                count: options.countLocations && locations.length ? locations.length : counted,
                locations,
            };
        });
    }

    function pushDiagnosticSection(sections, key, title, items) {
        const clean = (items || []).filter(Boolean);
        if (!clean.length) return;
        sections.push({ key, title, items: clean });
    }

    function buildSchemaDiagnosticItems(validation) {
        const items = [];
        for (const group of (validation?.invalidGroups || [])) {
            items.push({ text: `그룹 스키마 오류: ${group.gid || `index ${group.index}`}` });
        }
        if (validation?.groupsCount === 0) items.push({ text: '그룹이 0개입니다.' });
        if (validation && validation.knownCategoryIdsCount === 0) items.push({ text: '유효한 활성 카테고리 ID가 없습니다.' });
        for (const item of (validation?.wrongGroups || [])) {
            items.push({ text: `그룹 ID 불일치: #${item.id} expected=${item.expected ?? '-'} actual=${item.actual ?? '-'}` });
        }
        for (const item of (validation?.invalidTranslationType || [])) {
            items.push({ text: `번역 타입 오류: #${item.id}` });
        }
        for (const item of (validation?.emptyTranslations || [])) {
            items.push({ text: `빈 번역: #${item.id}` });
        }
        for (const item of (validation?.missingPlaceholders || [])) {
            items.push({ text: `플레이스홀더 누락: #${item.id || '?'}` });
        }
        for (const item of (validation?.extraPlaceholders || [])) {
            items.push({ text: `플레이스홀더 추가: #${item.id || '?'}` });
        }
        for (const item of (validation?.hanjaLike || [])) {
            items.push({ text: `한자 잔존: #${item.id || item}` });
        }
        for (const item of (validation?.missingTField || [])) {
            items.push({ text: `t 필드 누락: #${item.id || '?'}` });
        }
        for (const item of (validation?.invalidTType || [])) {
            items.push({ text: `t 타입 오류: #${item.id || '?'}` });
        }
        for (const item of (validation?.invalidReasons || [])) {
            items.push({ text: `reason 오류: #${item.id || item}` });
        }
        for (const item of (validation?.emptyFinals || [])) {
            items.push({ text: `빈 최종안: #${item.id || item}` });
        }
        return items;
    }

    function buildBatchValidationDiagnostics(phaseKey, phaseResult) {
        const validation = phaseResult?.validation;
        if (!validation || validation.ok) return null;
        const meta = getBatchValidationPhaseMeta(phaseKey);
        const coverage = validation.coverage || null;
        const locations = collectPhaseIdLocations(meta.key, phaseResult?.parsed);
        const sections = [];

        if (coverage) {
            pushDiagnosticSection(
                sections,
                'missing',
                '누락 ID',
                buildCoverageDiagnosticItems(coverage.missing, locations)
            );
            pushDiagnosticSection(
                sections,
                'extra',
                '외부 ID',
                buildCoverageDiagnosticItems(coverage.extra, locations)
            );
            pushDiagnosticSection(
                sections,
                'duplicates',
                '중복 ID',
                buildCoverageDiagnosticItems(coverage.duplicates, locations, { countLocations: true })
            );
        }

        pushDiagnosticSection(sections, 'schema', '스키마 문제', buildSchemaDiagnosticItems(validation));

        const issues = summarizeValidationIssues(validation);
        const counts = coverage ? ` (${coverage.actualCount}/${coverage.expectedCount})` : '';
        return {
            ok: false,
            phaseKey: meta.key,
            label: meta.label,
            summary: `${meta.label} 검증 실패${counts}${issues.length ? ` - ${issues.join(', ')}` : ''}`,
            sections,
        };
    }

    function buildSavedResultShapeDiagnostic(run) {
        const issue = run?.lastPhaseIssue;
        if (!issue || issue.kind !== 'saved_result_shape') return null;
        const phaseKey = phaseTagToValidationKey(issue.phaseTag);
        if (!phaseKey) return null;
        const meta = getBatchValidationPhaseMeta(phaseKey);
        const sections = [];
        const structureItems = [];
        if (issue.message) structureItems.push({ text: issue.message });
        for (const detail of (issue.details || [])) {
            structureItems.push({ text: String(detail) });
        }
        if (issue.shapeSummary) structureItems.push({ text: `저장본 요약: ${issue.shapeSummary}` });
        pushDiagnosticSection(sections, 'structure', '저장본 구조', structureItems);
        pushDiagnosticSection(sections, 'next', '권장 조치', [
            { text: issue.recommendation || '같은 Phase를 재실행하고, 큰 배치라면 더 작은 범위로 나누어 재시도하세요.' },
        ]);
        return {
            ok: false,
            kind: 'saved_result_shape',
            phaseKey: meta.key,
            label: meta.label,
            summary: `${meta.label} 저장본 구조 오류${issue.details?.length ? ` - ${issue.details.join(', ')}` : ''}`,
            sections,
        };
    }

    function buildBatchValidationDiagnosticsForRun(run) {
        if (!run) return [];
        const validationDiagnostics = ['phase1', 'phase2', 'phase3']
            .map(key => buildBatchValidationDiagnostics(key, getPhaseResultForValidationKey(run, key)))
            .filter(Boolean);
        const shapeDiagnostic = buildSavedResultShapeDiagnostic(run);
        if (!shapeDiagnostic) return validationDiagnostics;
        return validationDiagnostics.some(item => item.phaseKey === shapeDiagnostic.phaseKey)
            ? validationDiagnostics
            : validationDiagnostics.concat(shapeDiagnostic);
    }

    function formatBatchValidationDiagnosticReport(diagnostic) {
        if (!diagnostic) return '';
        const lines = [`# ${diagnostic.summary || `${diagnostic.label || 'Phase'} 검증 실패`}`];
        for (const section of (diagnostic.sections || [])) {
            lines.push('', `## ${section.title}`);
            for (const item of (section.items || [])) {
                if (item.text) {
                    lines.push(`- ${item.text}`);
                    continue;
                }
                const count = Number(item.count) > 1 ? ` x${item.count}` : '';
                const loc = item.locations?.length ? ` @ ${item.locations.join(', ')}` : '';
                lines.push(`- ${item.id}${count}${loc}`);
            }
        }
        return lines.join('\n');
    }

    function summarizeValidationIssues(validation) {
        if (!validation) return [];
        const tokens = [];
        const c = validation.coverage;
        if (c && !c.ok) {
            if (c.missing?.length) tokens.push(`누락 ${c.missing.length}`);
            if (c.extra?.length) tokens.push(`추가 ${c.extra.length}`);
            if (c.duplicates?.length) tokens.push(`중복 ${c.duplicates.length}`);
        }
        // Phase 1 전용
        if (validation.invalidGroups?.length) {
            tokens.push(`그룹 스키마 ${validation.invalidGroups.length}`);
        }
        if (validation.groupsCount === 0) tokens.push('그룹 0');
        // Phase 2 / 3 공용
        if (validation.wrongGroups?.length) tokens.push(`그룹ID 불일치 ${validation.wrongGroups.length}`);
        if (validation.invalidTranslationType?.length) tokens.push(`번역타입 ${validation.invalidTranslationType.length}`);
        if (validation.emptyTranslations?.length) tokens.push(`빈 번역 ${validation.emptyTranslations.length}`);
        if (validation.missingPlaceholders?.length) tokens.push(`플레이스홀더 누락 ${validation.missingPlaceholders.length}`);
        // extra placeholder 게이트 사유도 요약에 노출해 경고 원인을 한눈에 확인한다.
        if (validation.extraPlaceholders?.length) tokens.push(`플레이스홀더 추가 ${validation.extraPlaceholders.length}`);
        if (validation.hanjaLike?.length) tokens.push(`한자 잔존 ${validation.hanjaLike.length}`);
        // TB 누락은 warn-only라 ok를 막지 않으므로 요약 칩으로 별도 노출한다.
        if (validation.tbMissing?.length) tokens.push(`TB 누락 ${validation.tbMissing.length}`);
        // Phase 3 전용
        if (validation.missingTField?.length) tokens.push(`t 필드 ${validation.missingTField.length}`);
        if (validation.invalidTType?.length) tokens.push(`t 타입 ${validation.invalidTType.length}`);
        if (validation.invalidReasons?.length) tokens.push(`reason ${validation.invalidReasons.length}`);
        if (validation.emptyFinals?.length) tokens.push(`빈 최종 ${validation.emptyFinals.length}`);
        return tokens;
    }

    function formatPhaseValidation(validation) {
        if (!validation) return '대기';
        const c = validation.coverage;
        if (validation.ok) {
            return c ? `OK (${c.actualCount}/${c.expectedCount})` : 'OK';
        }
        const issues = summarizeValidationIssues(validation);
        const issueStr = issues.length ? ` — ${issues.join(', ')}` : '';
        const counts = c ? ` (${c.actualCount}/${c.expectedCount})` : '';
        return `주의 필요${counts}${issueStr}`;
    }

    // 배치 패널 카드용 요약 통계 — 순수 함수, run만 보고 집계
    // 반환 구조:
    //   { segments, phase2:{state,actual,expected}, phase3:{state,changed,kept,total},
    //     warns:{charLimit,order,tb,total}, applied:{count,drifted,unknown}, lastError }
    function buildBatchSummaryStats(run) {
        if (!run) return null;
        const segments = (run.segments || []).length;
        // Phase2
        const phase2Validation = run.phase2?.validation;
        const phase2Summary = { state: 'pending', actual: 0, expected: 0 };
        if (phase2Validation) {
            const cov = phase2Validation.coverage || {};
            phase2Summary.actual = cov.actualCount || 0;
            phase2Summary.expected = cov.expectedCount || 0;
            phase2Summary.state = phase2Validation.ok ? 'ok' : 'fail';
        }
        // Phase3
        const phase3Validation = run.phase3?.validation;
        const revisions = run.phase3?.parsed?.revisions || [];
        const changed = revisions.filter(r => r.t !== null && r.t !== undefined).length;
        const kept = revisions.length - changed;
        const phase3Summary = {
            state: phase3Validation ? (phase3Validation.ok ? 'ok' : 'fail') : 'pending',
            changed, kept, total: revisions.length,
        };
        // warn-only (유효한 Phase3만 우선, 실패한 Phase3면 실제 렌더 기준인 Phase2 폴백)
        const warnSrc = (phase3Validation?.ok && phase3Validation?.warnings ? phase3Validation : (run.phase2?.validation || {})).warnings || {};
        const preserveWarningIds = collectPreservationWarningIds(warnSrc);
        const warns = {
            charLimit: (warnSrc.charLimitOver || []).length,
            order: (warnSrc.placeholderOrderMismatch || []).length,
            tb: (warnSrc.tbTermsMissed || []).length,
            preserve: preserveWarningIds.size,
        };
        warns.total = warns.charLimit + warns.order + warns.tb + warns.preserve;
        return { segments, phase2: phase2Summary, phase3: phase3Summary, warns, lastError: run.lastError || null };
    }

    function renderBatchRun() {
        if (!modalEl) return;
        const run = batchRun || restoreActiveBatchRun();
        if (run && !batchRun) batchRun = run;

        const statusEl = $('.tw-batch-status', modalEl);
        const warningEl = $('.tw-batch-warning', modalEl);
        const segmentsEl = $('.tw-batch-segments', modalEl); // overlay body
        const segmentsBtn = $('.tw-btn-show-segments', modalEl);
        if (!statusEl || !warningEl || !segmentsEl) return;

        if (!run) {
            statusEl.textContent = '대기 중';
            warningEl.textContent = '';
            segmentsEl.innerHTML = '<span class="tw-muted">현재 페이지 수집을 먼저 실행하세요.</span>';
            if (segmentsBtn) {
                segmentsBtn.disabled = true;
                segmentsBtn.textContent = '📋 수집 세그먼트 보기';
            }
            renderBatchRunHeader(null);
            renderBatchPhaseStepper(null);
            renderBatchSummaryCards(null);
            renderBatchValidationPanel(null);
            renderBatchConfigRow(null);
            updateBatchButtons(null);
            renderBatchTimeline(null);
            renderLogOutput();
            requestReviewRender('batch-run-render');
            return;
        }

        statusEl.textContent = BATCH_STATUS_LABELS[run.status] || run.status || '대기 중';

        renderBatchRunHeader(run);
        renderBatchPhaseStepper(run);
        renderBatchSummaryCards(run);
        renderBatchValidationPanel(run);
        renderBatchConfigRow(run);

        warningEl.textContent = run.storageStringId
            ? `주의: Phase 실행 결과는 storageStringId ${run.storageStringId}의 번역 칸에 저장됩니다. 테스트 후 수동 정리가 필요해요.`
            : '';

        const segCount = run.segments?.length || 0;
        if (segmentsBtn) {
            segmentsBtn.disabled = segCount === 0;
            segmentsBtn.textContent = segCount > 0
                ? `📋 수집 세그먼트 보기 (${segCount}개)`
                : '📋 수집 세그먼트 보기';
        }
        if (segCount) {
            const preview = run.segments.map(seg => {
                const text = String(seg.origin_string || '').replace(/\s+/g, ' ').slice(0, 200);
                return `<div><b>#${escapeHtml(seg.id)}</b> ${escapeHtml(text)}</div>`;
            }).join('');
            segmentsEl.innerHTML = preview;
        } else {
            segmentsEl.innerHTML = '<span class="tw-muted">현재 페이지 수집을 먼저 실행하세요.</span>';
        }

        updateBatchButtons(run);
        renderBatchTimeline(run);
        renderLogOutput();
        requestReviewRender('batch-run-render');
    }

    // 배치 run 설정 줄에 수집 시각을 짧게 표시한다.
    function formatBatchCollectedAt(value) {
        if (!value) return '';
        try {
            const date = new Date(value);
            if (Number.isNaN(date.getTime())) throw new Error('invalid date');
            return date.toLocaleTimeString('ko-KR', { hour12: false });
        } catch (_) {
            return String(value).slice(0, 19).replace('T', ' ');
        }
    }

    // 사용 모델 미니 표시. 배치 활성 프롬프트 대신 Phase 슬롯 기준만 보여준다.
    function renderBatchConfigRow(run) {
        const el = $('.tw-batch-config-row', modalEl);
        if (!el) return;
        const model = (run && run.model) || (typeof getSelectedModel === 'function' ? getSelectedModel() : '');
        const items = [];
        if (model) items.push({ k: '모델', v: String(model) });
        if (run) {
            items.push({ k: '파일', v: `proj ${run.projectId || '?'} / file ${run.fileId || '?'} / lang ${run.languageId || '?'}` });
            if (run.page || run.pageSize) items.push({ k: '페이지', v: `${run.page || '?'} / ${run.pageSize || '?'}` });
            if (run.createdAt) items.push({ k: '수집', v: formatBatchCollectedAt(run.createdAt) });
        }
        if (!items.length) { el.innerHTML = ''; return; }
        el.innerHTML = items.map(it => `
            <span class="tw-batch-config-item" title="${escapeHtml(it.k)}: ${escapeHtml(it.v)}">
                <span class="tw-batch-config-key">${escapeHtml(it.k)}</span>
                <span class="tw-batch-config-val">${escapeHtml(it.v)}</span>
            </span>
        `).join('');
    }

    function renderBatchValidationDetailsHtml(diagnostic) {
        if (!diagnostic?.sections?.length) {
            return '<div class="tw-batch-validation-note">상세 항목이 없습니다. JSON/로그 탭에서 원문 validation을 확인하세요.</div>';
        }
        return `<div class="tw-batch-validation-details">
            ${diagnostic.sections.map(section => `
                <div class="tw-batch-validation-section">
                    <div class="tw-batch-validation-section-title">${escapeHtml(section.title)}</div>
                    ${(section.items || []).map(item => {
                        if (item.text) {
                            return `<div class="tw-batch-validation-item">- ${escapeHtml(item.text)}</div>`;
                        }
                        const count = Number(item.count) > 1 ? ` x${item.count}` : '';
                        const loc = item.locations?.length ? ` @ ${item.locations.join(', ')}` : '';
                        return `<div class="tw-batch-validation-item">- ${escapeHtml(String(item.id))}${escapeHtml(count)}${escapeHtml(loc)}</div>`;
                    }).join('')}
                </div>
            `).join('')}
        </div>`;
    }

    function renderBatchValidationProcedureHtml(diagnostic) {
        const label = diagnostic?.label || 'Phase';
        const summary = diagnostic?.summary || `${label} 검증 실패`;
        if (diagnostic?.kind === 'saved_result_shape') {
            return `<div class="tw-batch-validation-procedure">
                <div class="tw-batch-validation-procedure-title">${escapeHtml(label)} 저장본 구조 확인 중</div>
                <div class="tw-batch-validation-procedure-step">1. 저장본이 Phase JSON 객체인지 확인합니다. 현재 진단: ${escapeHtml(summary)}</div>
                <div class="tw-batch-validation-procedure-step">2. JSON/로그 탭에서 같은 Phase의 결과 조회 로그와 저장본 구조 요약을 확인합니다.</div>
                <div class="tw-batch-validation-procedure-step">3. 큰 배치에서 JSON 계약이 깨졌다면 같은 Phase 재실행 또는 작은 배치 분할을 검토합니다.</div>
                <div class="tw-batch-validation-note">이 버튼은 자동 수정이나 LLM 재호출을 하지 않습니다. 구조 오류 확인 절차를 시작했다는 기록만 남깁니다.</div>
            </div>`;
        }
        return `<div class="tw-batch-validation-procedure">
            <div class="tw-batch-validation-procedure-title">${escapeHtml(label)} 검증 절차 진행 중</div>
            <div class="tw-batch-validation-procedure-step">1. 문제 ID와 위치를 확인합니다. 현재 진단: ${escapeHtml(summary)}</div>
            <div class="tw-batch-validation-procedure-step">2. JSON/로그 탭에서 같은 Phase의 결과 조회 로그와 저장본 구조를 확인합니다.</div>
            <div class="tw-batch-validation-procedure-step">3. 외부 ID, 중복 ID, 누락 ID가 모델 출력 문제인지 확인한 뒤 같은 Phase 재실행 또는 별도 검토로 처리합니다.</div>
            <div class="tw-batch-validation-note">이 버튼은 자동 수정이나 LLM 재호출을 하지 않습니다. 작업자가 확인 절차를 명시적으로 시작했다는 기록만 남깁니다.</div>
        </div>`;
    }

    function renderBatchValidationPanel(run) {
        if (!modalEl) return;
        const el = $('.tw-batch-validation-panel', modalEl);
        if (!el) return;
        const diagnostics = buildBatchValidationDiagnosticsForRun(run);
        if (!diagnostics.length) {
            el.classList.add('tw-hidden');
            el.innerHTML = '';
            batchValidationView.expanded = false;
            batchValidationView.procedurePhaseKey = '';
            return;
        }

        el.classList.remove('tw-hidden');
        const expanded = !!batchValidationView.expanded;
        el.innerHTML = diagnostics.map(diagnostic => {
            const procedureActive = batchValidationView.procedurePhaseKey === diagnostic.phaseKey;
            return `
            <div class="tw-batch-validation-card" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">
                <div class="tw-batch-validation-head">
                    <div class="tw-batch-validation-title">${escapeHtml(diagnostic.label)} 확인 필요</div>
                    <div class="tw-batch-validation-summary">${escapeHtml(diagnostic.summary)}</div>
                </div>
                <div class="tw-batch-validation-actions">
                    <button type="button" class="tw-btn tw-btn-primary tw-btn-validation-start" data-validation-action="start" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">${procedureActive ? '검증 절차 진행 중' : '검증 절차 시작'}</button>
                    <button type="button" class="tw-btn tw-btn-ghost tw-btn-validation-toggle" data-validation-action="toggle" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">${expanded ? '문제 ID 접기' : '문제 ID 보기'}</button>
                    <button type="button" class="tw-btn tw-btn-ghost tw-btn-validation-copy" data-validation-action="copy" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">검증 리포트 복사</button>
                    <button type="button" class="tw-btn tw-btn-ghost tw-btn-validation-log" data-validation-action="log" data-phase-key="${escapeHtml(diagnostic.phaseKey)}">로그에서 보기</button>
                </div>
                ${expanded ? renderBatchValidationDetailsHtml(diagnostic) : '<div class="tw-batch-validation-note">자동 수정하지 않습니다. 문제 ID를 확인한 뒤 재실행 또는 별도 검토로 처리하세요.</div>'}
                ${procedureActive ? renderBatchValidationProcedureHtml(diagnostic) : ''}
            </div>
        `;
        }).join('');
    }

    function getCurrentBatchValidationDiagnostic(phaseKey) {
        const key = String(phaseKey || '');
        const run = batchRun || restoreActiveBatchRun();
        return buildBatchValidationDiagnosticsForRun(run).find(item => item.phaseKey === key) || null;
    }

    async function copyTextToClipboard(text) {
        if (!navigator.clipboard?.writeText) throw new Error('clipboard API unavailable');
        await navigator.clipboard.writeText(text);
    }

    async function onBatchValidationPanelClick(e) {
        const btn = e.target.closest('[data-validation-action]');
        if (!btn) return;
        const action = btn.getAttribute('data-validation-action');
        const phaseKey = btn.getAttribute('data-phase-key') || '';

        if (action === 'toggle') {
            batchValidationView.expanded = !batchValidationView.expanded;
            renderBatchValidationPanel(batchRun || restoreActiveBatchRun());
            return;
        }

        const diagnostic = getCurrentBatchValidationDiagnostic(phaseKey);
        if (!diagnostic) {
            toast('확인할 검증 실패 정보가 없습니다.', 'info');
            return;
        }

        if (action === 'start') {
            batchValidationView.expanded = true;
            batchValidationView.procedurePhaseKey = phaseKey;
            appendBatchLog(`검증 절차 시작: ${diagnostic.summary}`, 'warn');
            renderBatchValidationPanel(batchRun || restoreActiveBatchRun());
            renderBatchTimeline(batchRun || restoreActiveBatchRun());
            renderLogOutput();
            toast(`${diagnostic.label} 검증 절차를 시작했어요. 문제 ID를 펼쳤습니다.`, 'info', 4000);
            return;
        }

        if (action === 'copy') {
            const report = formatBatchValidationDiagnosticReport(diagnostic);
            try {
                await copyTextToClipboard(report);
                toast(`검증 리포트 복사 완료 (${report.length.toLocaleString()}자)`, 'success');
            } catch (error) {
                derror('validation report copy 실패', error);
                toast('검증 리포트 복사 실패: ' + (error?.message || error), 'error');
            }
            return;
        }

        if (action === 'log') {
            const q = diagnostic.label || phaseKeyDisplayLabel(phaseKey);
            logView.level = 'all';
            logView.query = q;
            setMainTab('logs');
            const searchInput = $('.tw-log-search', modalEl);
            const levelSelect = $('.tw-log-level', modalEl);
            if (searchInput) searchInput.value = q;
            if (levelSelect) levelSelect.value = 'all';
            renderLogOutput();
            toast(`로그 탭에서 "${q}" 항목으로 필터했어요`, 'info', 3000);
        }
    }

    function openSegmentsOverlay() {
        if (!modalEl) return;
        const overlay = $('.tw-batch-segments-overlay', modalEl);
        if (overlay) overlay.classList.remove('tw-hidden');
    }
    function closeSegmentsOverlay() {
        if (!modalEl) return;
        const overlay = $('.tw-batch-segments-overlay', modalEl);
        if (overlay) overlay.classList.add('tw-hidden');
    }

    // 활성 run 헤더 카드
    function renderBatchRunHeader(run) {
        const el = $('.tw-batch-run-header', modalEl);
        const subtitleEl = $('.tw-batch-meta', modalEl);
        if (!el) return;
        if (!run) {
            el.classList.add('tw-hidden');
            el.innerHTML = '';
            if (subtitleEl) subtitleEl.classList.remove('tw-hidden');
            return;
        }
        el.classList.remove('tw-hidden');
        if (subtitleEl) subtitleEl.classList.add('tw-hidden'); // run 있으면 안내 문구 숨김
        const runIdShort = String(run.runId || '').slice(-12) || '?';
        const stamp = run.updatedAt ? String(run.updatedAt).slice(0, 19).replace('T', ' ') : '';
        const overrides = (function () {
            try {
                const all = loadReviewOverrides();
                return Object.keys(all[run.runId] || {}).length;
            } catch (_) { return 0; }
        })();
        // 현재 URL의 page와 run.page가 다르면 경고 배지로 적용 대상 혼동을 막는다.
        // batchRunMatchesCurrentUrl이 page를 의도적으로 무시하므로 사용자에게 명시.
        let pageBadge = '';
        try {
            const cur = getUrlParams();
            const curPage = String(cur.page || '');
            const runPage = String(run.page || '');
            if (runPage && curPage && runPage !== curPage) {
                pageBadge = `<span class="tw-run-page-mismatch" title="이 run은 page=${escapeHtml(runPage)}에서 수집됨. 현재 URL은 page=${escapeHtml(curPage)}. 같은 file/lang이라 활성 run으로 유지되지만, 적용 대상 세그먼트가 다를 수 있습니다.">⚠ run page=${escapeHtml(runPage)} · 현재 page=${escapeHtml(curPage)}</span>`;
            }
        } catch (_) { /* URL parse 실패 — 배지 생략 */ }
        // 백업에서 복원된 run은 segments가 없어 Phase 재실행 불가.
        //   사용자에게 "결과 보관용" 임을 시각적으로 명시.
        let restoredBadge = '';
        if (run.restoredFromBackup) {
            const ra = run.restoredAt ? String(run.restoredAt).slice(0, 19).replace('T', ' ') : '';
            restoredBadge = `<span class="tw-run-restored-badge" title="이 run은 IDB 백업에서 복원되었습니다 (${escapeHtml(ra)}). segments raw가 없어 Phase 재실행은 불가하며, 결과 검토/적용만 가능합니다.\n재실행이 필요하면 같은 file/lang에서 새로 수집을 시작하세요.">📦 백업 복원 · 재실행 불가</span>`;
        }
        // currentStringId가 run.storageStringId와 다르면 쓰기 대상 경고 칩을 표시한다.
        //   Phase 결과가 항상 storageStringId 세그먼트의 번역 칸에 써지므로
        //   사용자가 "현재 세그먼트 = 쓰기 대상"으로 오해하는 걸 막는다.
        let storageBadge = '';
        try {
            const ssid = run.storageStringId ? String(run.storageStringId) : '';
            const csid = currentStringId ? String(currentStringId) : '';
            if (ssid && csid && normalizeId(ssid) !== normalizeId(csid)) {
                storageBadge = `<span class="tw-run-storage-mismatch" title="Phase 재실행 결과는 storageStringId=${escapeHtml(ssid)} 세그먼트의 번역 칸에 써집니다. 현재 보고 있는 세그먼트(${escapeHtml(csid)})가 아닙니다.">📝 쓰기 대상: ${escapeHtml(ssid)}</span>`;
            }
        } catch (_) { /* normalizeId 실패 — 배지 생략 */ }
        // Phase 1이 결정한 활성 카테고리는 read-only 칩으로 표시한다.
        //   activeCategoryIds가 비어있으면 칩 자체를 숨김.
        let categoriesBadge = '';
        try {
            const ids = Array.isArray(run.activeCategoryIds) ? run.activeCategoryIds : [];
            if (ids.length) {
                const tooltip = ids.map(id => `[${id}] ${getCategoryName(id)}`).join('\n');
                const chips = ids.map(id => `#${id}`).join(' ');
                categoriesBadge = `<span class="tw-run-categories-badge" title="${escapeHtml(tooltip)}">활성 카테고리: ${escapeHtml(chips)}</span>`;
            }
        } catch (_) { /* 배지 생략 */ }
        el.innerHTML = `
            <div class="tw-batch-run-main">
                <span class="tw-batch-run-id" title="runId: ${escapeHtml(String(run.runId || ''))}${run.label ? `\n라벨: ${escapeHtml(String(run.label))}` : ''}">${escapeHtml(run.label || runIdShort)}</span>
                <span class="tw-batch-run-stamp">${escapeHtml(stamp)}</span>
            </div>
            <div class="tw-batch-run-meta-row">
                <span class="tw-batch-run-meta">project <b>${escapeHtml(String(run.projectId || '?'))}</b></span>
                <span class="tw-batch-run-meta">file <b>${escapeHtml(String(run.fileId || '?'))}</b></span>
                <span class="tw-batch-run-meta">lang <b>${escapeHtml(String(run.languageId || '?'))}</b></span>
                <span class="tw-batch-run-meta">override <b>${overrides}</b></span>
            </div>
            <div class="tw-batch-run-badges">
                ${pageBadge}
                ${restoredBadge}
                ${storageBadge}
                ${categoriesBadge}
            </div>
        `;
    }

    // Phase stepper — 단계별 상태 시각화
    function renderBatchPhaseStepper(run) {
        const el = $('.tw-batch-stepper', modalEl);
        if (!el) return;
        if (!run) { el.innerHTML = ''; return; }
        const busyStatus = run.status === 'collecting';
        const steps = [
            {
                key: 'collect', name: '수집',
                state: (run.segments && run.segments.length) ? 'done' : (busyStatus ? 'busy' : 'idle'),
                detail: run.segments?.length ? `${run.segments.length}개` : '',
            },
            {
                key: 'phase1', name: phaseKeyDisplayLabel('phase1'),
                state: phaseStateFor(run.phase1),
                detail: phaseStateDetail(run.phase1),
            },
            {
                key: 'phase2', name: phaseKeyDisplayLabel('phase2'),
                state: phaseStateFor(run.phase2),
                detail: phaseStateDetail(run.phase2),
            },
            {
                key: 'phase3', name: phaseKeyDisplayLabel('phase3'),
                state: phaseStateFor(run.phase3),
                detail: phaseStateDetail(run.phase3),
            },
        ];
        const ICON = { idle: '⭕', busy: '◐', done: '✅', warn: '⚠', fail: '❌' };
        // fail/warn step 클릭 시 로그 탭으로 이동하고 phase 이름으로 필터한다.
        const PHASE_LOG_QUERY = { collect: '수집', phase1: phaseKeyDisplayLabel('phase1'), phase2: phaseKeyDisplayLabel('phase2'), phase3: phaseKeyDisplayLabel('phase3') };
        // 현재 실행 중인 phase는 busy 상태로 표시해 중복 실행을 알아차리게 한다.
        const RUNNING_KEY_FOR_STATUS = {
            collecting: 'collect',
            phase1_running: 'phase1',
            phase2_running: 'phase2',
            phase3_running: 'phase3',
        };
        const runningKey = RUNNING_KEY_FOR_STATUS[run.status];
        el.innerHTML = steps.map(s => {
            // 현재 실행 중인 phase면 busy로 덮어쓰기 (단, 이미 done인 경우는 유지)
            if (runningKey === s.key && s.state !== 'done') {
                s.state = 'busy';
            }
            const cls = s.state === 'done' ? 'tw-step-done'
                : s.state === 'fail' ? 'tw-step-fail'
                : s.state === 'warn' ? 'tw-step-warn'
                : s.state === 'busy' ? 'tw-step-busy'
                : '';
            const actionable = (s.state === 'fail' || s.state === 'warn') && PHASE_LOG_QUERY[s.key];
            const dataAttr = actionable ? ` data-phase-key="${escapeHtml(s.key)}"` : '';
            const actionableCls = actionable ? ' tw-step-actionable' : '';
            const titleSuffix = actionable ? ' · 클릭 시 로그 탭에서 해당 phase 항목 필터' : '';
            const iconCls = s.state === 'busy' ? ' tw-batch-step-icon-spin' : '';
            return `<div class="tw-batch-step ${cls}${actionableCls}"${dataAttr} title="${escapeHtml(s.name)}: ${escapeHtml(s.state)}${titleSuffix}">
                <span class="tw-batch-step-icon${iconCls}">${ICON[s.state] || '⭕'}</span>
                <span class="tw-batch-step-name">${escapeHtml(s.name)}</span>
                ${s.detail ? `<span class="tw-batch-step-detail">${escapeHtml(s.detail)}</span>` : ''}
            </div>`;
        }).join('');
    }

    function phaseStateFor(phase) {
        if (!phase) return 'idle';
        if (phase.validation) return phase.validation.ok ? 'done' : 'fail';
        if (phase.parsed || phase.raw) return 'warn'; // 결과는 있는데 검증 미완
        return 'idle';
    }
    function phaseStateDetail(phase) {
        const c = phase?.validation?.coverage;
        if (!c) return '';
        const a = c.actualCount, e = c.expectedCount;
        if ((a == null) && (e == null)) return '';
        if (!a && !e) return ''; // 0/0은 숨김
        return `${a || 0}/${e || 0}`;
    }

    // 수집/검증 결과 카드 — 클릭 시 review 탭 필터 자동 적용
    function renderBatchSummaryCards(run) {
        const el = $('.tw-batch-summary-cards', modalEl);
        if (!el) return;
        if (!run) { el.innerHTML = ''; return; }
        const stats = buildBatchSummaryStats(run);
        if (!stats) { el.innerHTML = ''; return; }

        const cards = [];
        // 세그먼트 카드 (정보용, 클릭 비활성)
        cards.push({
            cls: 'tw-summary-info',
            label: '세그먼트',
            value: `${stats.segments}개`,
            sub: stats.segments ? '수집 OK' : '미수집',
        });
        // Phase 2
        if (stats.phase2.state !== 'pending') {
            const okCls = stats.phase2.state === 'ok' ? 'tw-summary-ok' : 'tw-summary-fail';
            cards.push({
                cls: okCls,
                label: phaseKeyDisplayLabel('phase2'),
                value: `${stats.phase2.actual}/${stats.phase2.expected}`,
                sub: stats.phase2.state === 'ok' ? '검증 통과' : '검증 실패',
            });
        }
        // Phase 3 — changed/kept 클릭 가능
        if (stats.phase3.state !== 'pending') {
            cards.push({
                cls: stats.phase3.state === 'ok' ? 'tw-summary-ok' : 'tw-summary-warn',
                label: `${phaseKeyDisplayLabel('phase3')} 변경`,
                value: `${stats.phase3.changed}`,
                sub: `유지 ${stats.phase3.kept} · 합 ${stats.phase3.total}`,
                clickFilter: 'edited',
            });
        }
        // Warn (있을 때만)
        if (stats.warns.total > 0) {
            const warnDetails = [];
            if (stats.warns.charLimit) warnDetails.push({ value: stats.warns.charLimit, label: '길이', filter: 'warn-charlimit' });
            if (stats.warns.order) warnDetails.push({ value: stats.warns.order, label: '순서', filter: 'warn-order' });
            if (stats.warns.tb) warnDetails.push({ value: stats.warns.tb, label: '용어', filter: 'warn-tb' });
            if (stats.warns.preserve) warnDetails.push({ value: stats.warns.preserve, label: '보존', filter: 'warn-preserve' });
            // 각 warn 종류별 카드
            for (const w of warnDetails) {
                cards.push({
                    cls: 'tw-summary-warn',
                    label: `Warn ${w.label}`,
                    value: `${w.value}`,
                    sub: '클릭 → 검토 필터',
                    clickFilter: w.filter,
                });
            }
        }
        // Applied / Drift
        const driftStats = computeAppliedStats(run);
        if (driftStats.count > 0) {
            cards.push({
                cls: driftStats.drifted > 0 ? 'tw-summary-warn' : 'tw-summary-ok',
                label: 'Applied',
                value: `${driftStats.count}`,
                sub: driftStats.drifted > 0
                    ? `drift ${driftStats.drifted} · 확인불가 ${driftStats.unknown}`
                    : `drift 0`,
                clickFilter: driftStats.drifted > 0 ? 'drifted' : 'applied',
            });
        }
        // 마지막 오류
        if (stats.lastError) {
            cards.push({
                cls: 'tw-summary-fail',
                label: '마지막 오류',
                value: '❌',
                sub: String(stats.lastError).slice(0, 80),
            });
        }
        el.innerHTML = cards.map(c => `
            <div class="tw-summary-card ${c.cls} ${c.clickFilter ? 'tw-summary-clickable' : ''}"
                 ${c.clickFilter ? `data-jump-filter="${escapeHtml(c.clickFilter)}"` : ''}
                 ${c.clickFilter ? `title="검토 탭으로 이동하고 필터 '${escapeHtml(c.clickFilter)}' 적용"` : ''}>
                <div class="tw-summary-label">${escapeHtml(c.label)}</div>
                <div class="tw-summary-value">${escapeHtml(c.value)}</div>
                ${c.sub ? `<div class="tw-summary-sub">${escapeHtml(c.sub)}</div>` : ''}
            </div>
        `).join('');
    }

    // 헬퍼: applied/drift 집계 (renderReviewTable의 로직 발췌, 카드용 경량 버전)
    function computeAppliedStats(run) {
        const out = { count: 0, drifted: 0, unknown: 0 };
        if (!run?.phase2?.parsed?.translations) return out;
        const segmentById = new Map((run.segments || []).map(seg => [normalizeId(seg.id), seg]));
        for (const tr of run.phase2.parsed.translations) {
            const id = normalizeId(tr.id);
            const a = getAppliedFromBatch(id);
            if (!a || (run.runId && a.runId && a.runId !== run.runId)) continue;
            out.count += 1;
            const ta = findTranslationTextareaForStringId(id);
            if (ta) {
                if (getAppliedFromBatchTextState(a, ta.value) === 'drifted') out.drifted += 1;
            } else {
                const seg = segmentById.get(id);
                const cur = seg?.active_result?.result;
                if (typeof cur === 'string') {
                    if (getAppliedFromBatchTextState(a, cur) === 'drifted') out.drifted += 1;
                } else {
                    out.unknown += 1;
                }
            }
        }
        return out;
    }

    // 카드 클릭 → review 탭으로 이동 + 필터 적용
    function onBatchSummaryCardClick(e) {
        const card = e.target.closest('.tw-summary-card.tw-summary-clickable');
        if (!card) return;
        const filter = card.getAttribute('data-jump-filter');
        if (!filter) return;
        // 비교 모드는 끄고 필터만 적용
        reviewView.compareMode = false;
        reviewView.compareRunId = null;
        reviewView.filter = filter;
        setMainTab('review');
    }

    function renderBatchTimeline(run) {
        if (!modalEl) return;
        const timelineEl = $('.tw-batch-timeline', modalEl);
        if (!timelineEl) return;

        if (!run) {
            timelineEl.innerHTML = `
<div class="tw-msg tw-msg-system tw-batch-event">
    <div class="tw-msg-content">현재 페이지 수집을 누르면 배치 작업 이벤트가 여기에 대화처럼 쌓입니다.</div>
</div>`;
            return;
        }

        const logs = run.logs || [];
        if (!logs.length) {
            timelineEl.innerHTML = `
<div class="tw-msg tw-msg-ai tw-batch-event tw-batch-event-info">
    <div class="tw-msg-role">배치 워크플로우</div>
    <div class="tw-msg-content">배치 세션이 준비되었습니다. 아래 프롬프트와 모델을 확인한 뒤 현재 페이지를 수집하세요.</div>
</div>`;
            return;
        }

        timelineEl.innerHTML = logs.map(log => {
            const type = ['success', 'warn', 'error'].includes(log.type) ? log.type : 'info';
            const time = log.at ? new Date(log.at).toLocaleTimeString('ko-KR', { hour12: false }) : '';
            const message = phaseDisplayText(log.message || '');
            return `
<div class="tw-msg tw-msg-ai tw-batch-event tw-batch-event-${type}">
    <div class="tw-msg-role">배치 이벤트${time ? ` · ${escapeHtml(time)}` : ''}</div>
    <div class="tw-msg-content">${escapeHtml(message)}</div>
</div>`;
        }).join('');
        timelineEl.scrollTop = timelineEl.scrollHeight;
    }

    function updateBatchButtons(run) {
        if (!modalEl) return;
        const busy = run ? isBatchBusy(run.status) : false;
        const collectBtn = $('.tw-btn-batch-collect', modalEl);
        const Phase1Btn = $('.tw-btn-phase1', modalEl);
        const Phase2Btn = $('.tw-btn-phase2', modalEl);
        const Phase3Btn = $('.tw-btn-phase3', modalEl);
        const refetchBtn = $('.tw-btn-batch-refetch', modalEl);

        if (collectBtn) collectBtn.disabled = busy;
        if (Phase1Btn) Phase1Btn.disabled = busy || !run?.segments?.length;
        if (Phase2Btn) Phase2Btn.disabled = busy || !run?.phase1?.validation?.ok;
        if (Phase3Btn) Phase3Btn.disabled = busy || !run?.phase2?.validation?.ok;
        if (refetchBtn) refetchBtn.disabled = busy || !run?.storageStringId || !run?.lastExpectedPhase;
    }

    async function onBatchReset() {
        return withBatchLock('reset', async () => {
        const run = batchRun || restoreActiveBatchRun();
        if (run && isBatchBusy(run.status)) {
            toast(`실행 중인 batch run (${run.status})은 완료 후 초기화해주세요.`, 'error');
            return;
        }
        if (run) {
            const ok = await twConfirm({
                title: '배치 실행 기록 초기화',
                message: '현재 배치 실행 기록(JSON/로그/검증 상태)을 초기화할까요?\n\n이미 TMS 번역 칸에 저장된 storageStringId 결과는 삭제되지 않습니다.',
                danger: true,
            });
            if (!ok) return;
        }
        clearActiveBatchRun();
        toast('배치 실행 기록을 초기화했습니다.', 'success');
        }); // withBatchLock
    }

    function renderLogOutput() {
        if (!modalEl) return;
        const output = $('.tw-log-output', modalEl);
        if (!output) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run) {
            output.textContent = '아직 로그가 없습니다.';
            return;
        }

        // 레벨 필터/검색 적용
        const logLines = buildFilteredLogLines(run.logs, logView.level, logView.query);
        const jsonBlocks = [];
        if (run.lastError) jsonBlocks.push(`\n\n=== Last error ===\n${run.lastError}`);
        if (run.validations && Object.keys(run.validations).length) {
            jsonBlocks.push(`\n\n=== Validation object ===\n${JSON.stringify(run.validations, null, 2)}`);
        }
        if (run.phase1?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase1')} raw ===\n${run.phase1.raw}`);
        if (run.phase2?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase2')} raw ===\n${run.phase2.raw}`);
        if (run.phase3?.raw) jsonBlocks.push(`\n\n=== ${phaseKeyDisplayLabel('phase3')} raw ===\n${run.phase3.raw}`);
        // verbose prompt log는 LLM에 전달한 prompt 본문 또는 redact 안내를 시간순으로 dump한다.
        const promptLog = Array.isArray(run.promptLog) ? run.promptLog : [];
        if (promptLog.length) {
            const totalBytes = promptLog.reduce((s, e) => s + (typeof e.prompt === 'string' ? e.prompt.length : 0), 0);
            jsonBlocks.push(`\n\n=== Prompt log (${promptLog.length}건, 본문 합 ${totalBytes}자) ===`);
            for (const e of promptLog) {
                const t = e.at ? new Date(e.at).toLocaleTimeString('ko-KR', { hour12: false }) : '';
                const head = `--- ${phaseDisplayLabel(e.phase)} · ${t} · model=${e.model || '-'} · attemptId=${e.attemptId || '-'} · len=${e.promptLength ?? (e.prompt || '').length}`
                    + (Array.isArray(e.activeCategoryIds) && e.activeCategoryIds.length ? ` · cats=[${e.activeCategoryIds.join(',')}]` : '')
                    + (e.promptRedacted ? ' · [redacted]' : '')
                    + ' ---';
                jsonBlocks.push(`\n\n${head}\n${e.prompt || ''}`);
            }
        }
        const totalLogs = (run.logs || []).length;
        const filterTag = (logView.level !== 'all' || logView.query)
            ? `[필터: 레벨=${logView.level}${logView.query ? `, q="${logView.query}"` : ''} → ${logLines.length}/${totalLogs}건]\n\n`
            : '';
        const body = logLines.length ? logLines.join('\n') : (totalLogs ? '(필터 결과 없음)' : '아직 로그가 없습니다.');
        output.textContent = filterTag + body + jsonBlocks.join('');
    }

    async function onCopyLogOutput() {
        if (!modalEl) return;
        const output = $('.tw-log-output', modalEl);
        const text = output?.textContent || '';
        if (!text || text === '아직 로그가 없습니다.') {
            toast('복사할 로그가 없습니다.', 'info');
            return;
        }
        try {
            await navigator.clipboard.writeText(text);
            toast(`JSON/로그 전체 복사 완료 (${text.length.toLocaleString()}자)`, 'success');
        } catch (error) {
            derror('log copy 실패', error);
            toast('클립보드 복사 실패: ' + error.message, 'error');
        }
    }

    // 로그 레벨/검색/다운로드 핸들러
    function onLogLevelChange(e) { logView.level = (e.target.value || 'all').toLowerCase(); renderLogOutput(); }
    function onLogSearchInput(e) { logView.query = String(e.target.value || ''); renderLogOutput(); }
    function onDownloadLog() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 batch run이 없어 다운로드할 로그가 없습니다.', 'info'); return; }
        const lines = buildFilteredLogLines(run.logs, logView.level, logView.query);
        if (!lines.length) { toast('필터 결과가 비어 있어 다운로드할 내용이 없습니다.', 'info'); return; }
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        const tag = logView.level === 'all' ? 'all' : logView.level;
        downloadTextFile(`tms-${run.runId || 'run'}-log-${tag}-${stamp}.txt`, 'text/plain', lines.join('\n') + '\n');
        toast(`로그 ${lines.length}건 다운로드 시작`, 'success');
    }

    // 비교 선택은 history 패널로 일원화되어, 이 함수는 compare banner와 컨트롤만 갱신한다.
    // compare 종료/override 포함 컨트롤은 toolbar 밖 상단 banner에서 관리한다.
    function refreshCompareSelect(currentRun) {
        if (!modalEl) return;
        const banner = $('.tw-compare-banner-bar', modalEl);
        if (banner) banner.classList.toggle('tw-hidden', !reviewView.compareMode);
        const ovrChk = $('.tw-review-compare-overrides', modalEl);
        if (ovrChk) ovrChk.checked = !!reviewView.compareIncludeOverrides;
        // history 패널이 열려있으면 active/comparing 표시를 함께 갱신한다.
        const panel = $('.tw-review-history-panel', modalEl);
        if (panel && !panel.classList.contains('tw-hidden')) renderHistoryPanel();
    }

    // 비교 select는 사라졌지만 history 패널의 '비교' 버튼용 프로그래마틱 입구는 유지한다.
    function onCompareSelectChange(/* legacy */) { /* no-op (kept for backward refs) */ }

    function onExitCompareMode() {
        reviewView.compareMode = false;
        reviewView.compareRunId = null;
        renderReviewTable();
        renderHistoryPanel();
    }

    // 비교 표 렌더 — current vs prior run, 같은 project/file/language
    function renderCompareTable(currentRun, summaryEl, tableEl) {
        const runs = lsGet(LS_KEYS.BATCH_RUNS, {}) || {};
        const prior = runs[reviewView.compareRunId];
        if (!prior) {
            summaryEl.classList.remove('tw-review-summary-chips');
            summaryEl.textContent = '비교 대상 run을 찾을 수 없습니다 (삭제되었을 수 있음).';
            tableEl.innerHTML = '';
            return;
        }
        const rows = buildRunCompareRows(currentRun, prior, { includeOverrides: !!reviewView.compareIncludeOverrides });
        const changed = rows.filter(r => !r.sameFinal && !r.onlyInCurrent && !r.onlyInPrior).length;
        const onlyCurrent = rows.filter(r => r.onlyInCurrent).length;
        const onlyPrior = rows.filter(r => r.onlyInPrior).length;
        const overrideTag = reviewView.compareIncludeOverrides
            ? ` · ✏️ override 반영 (현재 ${rows.filter(r => r.currentOverride).length} / 직전 ${rows.filter(r => r.priorOverride).length})`
            : '';
        summaryEl.classList.remove('tw-review-summary-chips');
        summaryEl.textContent = `비교: 현재 run ${currentRun.runId} ↔ 직전 run ${prior.runId} · 총 ${rows.length}개 · 최종 변경 ${changed}개 · 현재만 ${onlyCurrent}개 · 직전만 ${onlyPrior}개${overrideTag}`;
        const head = `<div class="tw-compare-row tw-compare-head">
            <div class="tw-compare-cell">ID</div>
            <div class="tw-compare-cell">원문</div>
            <div class="tw-compare-cell">직전 final</div>
            <div class="tw-compare-cell">현재 final</div>
            <div class="tw-compare-cell">상태</div>
        </div>`;
        const body = rows.map(r => {
            let cls = 'tw-compare-row';
            let status, statusCls;
            if (r.onlyInCurrent) { cls += ' tw-compare-only'; status = '현재만'; statusCls = 'tw-compare-status-only'; }
            else if (r.onlyInPrior) { cls += ' tw-compare-only'; status = '직전만'; statusCls = 'tw-compare-status-only'; }
            else if (r.sameFinal) { status = '동일'; statusCls = 'tw-compare-status-same'; }
            else { cls += ' tw-compare-changed'; status = '변경'; statusCls = 'tw-compare-status-changed'; }
            const diffHtml = (!r.sameFinal && r.priorFinal && r.currentFinal)
                ? renderDiffHtml(diffWords(r.priorFinal, r.currentFinal))
                : escapeHtml(r.currentFinal || '');
            return `<div class="${cls}">
                <div class="tw-compare-cell">#${escapeHtml(r.id)}<div class="tw-muted" style="font-size:10px;margin-top:2px">${escapeHtml(r.gid || '')}</div></div>
                <div class="tw-compare-cell">${escapeHtml(r.src || '')}</div>
                <div class="tw-compare-cell">${escapeHtml(r.priorFinal || '')}</div>
                <div class="tw-compare-cell">${diffHtml}</div>
                <div class="tw-compare-cell"><span class="tw-compare-status ${statusCls}">${status}</span></div>
            </div>`;
        }).join('');
        tableEl.innerHTML = `<div class="tw-compare-banner">⚖ 비교 모드 — 직전 run의 ${reviewView.compareIncludeOverrides ? '실제 적용 결과 (override 포함)' : 'LLM 결과'}와 비교. 종료하려면 우측 상단 ↩ 버튼.</div>
            <div class="tw-compare-table">${head}${body}</div>`;
    }

    // 현재 run을 JSON / CSV로 다운로드
    function onExportRunJson() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 batch run이 없어 내보낼 데이터가 없습니다.', 'info'); return; }
        const json = buildJsonExportFromRun(run, { includeRaw: false });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        downloadTextFile(`tms-${run.runId || 'run'}-${stamp}.json`, 'application/json', json);
        toast(`JSON 내보내기 완료 (${(json.length / 1024).toFixed(1)} KB)`, 'success');
        appendBatchLog('현재 run을 JSON으로 내보냄', 'info');
    }
    function onExportRunCsv() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 batch run이 없어 내보낼 데이터가 없습니다.', 'info'); return; }
        const csv = buildCsvFromRun(run);
        const lineCount = csv.split('\r\n').length - 2; // header + trailing blank
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        // CSV는 Excel/Numbers 호환을 위해 BOM 부착
        downloadTextFile(`tms-${run.runId || 'run'}-${stamp}.csv`, 'text/csv', '\uFEFF' + csv);
        toast(`CSV 내보내기 완료 (${lineCount}행)`, 'success');
        appendBatchLog(`현재 run을 CSV로 내보냄 (${lineCount}행)`, 'info');
    }

    // override export/import
    function onExportOverrides() {
        const all = loadReviewOverrides() || {};
        const runIds = Object.keys(all);
        const itemCount = runIds.reduce((sum, rid) => sum + Object.keys(all[rid] || {}).length, 0);
        if (!itemCount) { toast('내보낼 직접 수정(override)이 없습니다.', 'info'); return; }
        const payload = {
            schema: 'tms_workflow_review_overrides',
            schemaVersion: 1,
            exportedAt: new Date().toISOString(),
            scriptVersion: (typeof GM_info !== 'undefined' && GM_info?.script?.version) || null,
            runCount: runIds.length,
            itemCount,
            overrides: all,
        };
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
        downloadTextFile(`tms-overrides-${stamp}.json`, 'application/json', JSON.stringify(payload, null, 2));
        toast(`override 내보내기 완료 (run ${runIds.length}, 항목 ${itemCount})`, 'success');
    }
    function onImportOverridesFile(e) {
        const input = e.target;
        const file = input.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async () => {
            try {
                const text = String(reader.result || '');
                const parsed = JSON.parse(text);
                // override 가져오기는 다음 3가지 포맷을 모두 허용한다.
                //   1) wrapper: { schema, schemaVersion, overrides: {...} }
                //   2) raw bucket: { [runId]: { [stringId]: { text, updatedAt } | string } }
                //      (사용자가 localStorage에서 직접 복사한 경우)
                //   3) wrapper에 schemaVersion이 다르면 사용자 확인 후 강행
                let incoming = null;
                let schemaVersion = null;
                if (parsed && typeof parsed === 'object' && parsed.overrides && typeof parsed.overrides === 'object') {
                    incoming = parsed.overrides;
                    schemaVersion = parsed.schemaVersion ?? null;
                } else if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    // raw bucket: 각 값이 객체이고 그 안의 값이 string 또는 {text} 면 OK
                    const sample = Object.values(parsed)[0];
                    if (sample && typeof sample === 'object' && !Array.isArray(sample)) {
                        incoming = parsed;
                    }
                }
                if (!incoming) {
                    toast('파일 형식이 올바르지 않습니다 (overrides 데이터 없음).', 'error');
                    return;
                }
                if (schemaVersion !== null && schemaVersion !== 1) {
                    const okSchema = await twConfirm({
                        title: '알려지지 않은 schemaVersion',
                        message: `이 파일의 schemaVersion=${schemaVersion} 은 알려진 형식이 아닙니다.\n\n그래도 가져오시겠습니까? (호환성은 보장되지 않음)`,
                        danger: true,
                    });
                    if (!okSchema) {
                        return;
                    }
                }
                const runIds = Object.keys(incoming);
                const incomingCount = runIds.reduce((s, rid) => s + Object.keys(incoming[rid] || {}).length, 0);
                if (!incomingCount) { toast('파일에 복원할 항목이 없습니다.', 'info'); return; }

                // 사전 충돌 분석 — 신규/변경/동일을 미리 카운트해서 confirm 메시지에 포함
                const current = loadReviewOverrides() || {};
                let added = 0;
                let changed = 0;
                let same = 0;
                for (const rid of runIds) {
                    const bucket = incoming[rid] || {};
                    const targetExisting = current[rid] || {};
                    for (const sid of Object.keys(bucket)) {
                        const v = bucket[sid];
                        const incomingText = typeof v === 'string'
                            ? v
                            : (v && typeof v === 'object' && typeof v.text === 'string' ? v.text : null);
                        if (incomingText === null) continue;
                        const existing = targetExisting[sid];
                        const existingText = typeof existing === 'string'
                            ? existing
                            : (existing && typeof existing === 'object' ? existing.text : null);
                        if (existing == null) added += 1;
                        else if (existingText === incomingText) same += 1;
                        else changed += 1;
                    }
                }
                const detail = `신규 ${added} · 변경 ${changed} · 동일 ${same}`;
                const okImport = await twConfirm({
                    title: 'override 가져오기',
                    message: `파일: run ${runIds.length}개 / 항목 ${incomingCount}개\n비교: ${detail}\n\n진행하면 변경된 항목은 파일 값으로 덮어쓰기 됩니다.`,
                    confirmLabel: '진행',
                    cancelLabel: '중단',
                });
                if (!okImport) {
                    return;
                }

                let appliedAdded = 0;
                let appliedChanged = 0;
                for (const rid of runIds) {
                    const bucket = incoming[rid] || {};
                    const target = current[rid] || (current[rid] = {});
                    for (const sid of Object.keys(bucket)) {
                        const v = bucket[sid];
                        const norm = typeof v === 'string'
                            ? { text: v, updatedAt: Date.now() }
                            : (v && typeof v === 'object' && typeof v.text === 'string'
                                ? { text: v.text, updatedAt: v.updatedAt || Date.now() }
                                : null);
                        if (!norm) continue;
                        const existing = target[sid];
                        const existingText = typeof existing === 'string'
                            ? existing
                            : (existing && typeof existing === 'object' ? existing.text : null);
                        if (existing == null) appliedAdded += 1;
                        else if (existingText !== norm.text) appliedChanged += 1;
                        target[sid] = norm;
                    }
                }
                const saved = saveReviewOverrides(current);
                if (!saved) throw new Error('override 저장 실패 — localStorage 용량 또는 권한을 확인하세요.');
                toast(`override 가져오기 완료 — 신규 ${appliedAdded} / 덮어쓰기 ${appliedChanged} / 동일 ${same}`, 'success');
                appendBatchLog(`override 가져오기 (신규 ${appliedAdded}, 덮어쓰기 ${appliedChanged}, 동일 ${same}, schemaVersion=${schemaVersion ?? 'raw'})`, 'info');
                renderReviewTable();
            } catch (err) {
                derror('override import 실패:', err);
                toast('가져오기 실패: ' + err.message, 'error');
            } finally {
                input.value = '';
            }
        };
        reader.onerror = () => {
            toast('파일을 읽지 못했습니다.', 'error');
            input.value = '';
        };
        reader.readAsText(file);
    }

    // history 패널은 이 파일의 과거 batch run을 나열하고
    // 활성 전환 / 삭제할 수 있게 함. compare-select와 달리 현재 활성 run도 포함.
    function onToggleHistory() {
        const panel = $('.tw-review-history-panel', modalEl);
        if (!panel) return;
        // 토글을 먼저 적용한 뒤 렌더링해야 함.
        // (renderHistoryPanel은 panel이 hidden이면 early-return하므로 순서가 중요)
        panel.classList.toggle('tw-hidden');
        if (!panel.classList.contains('tw-hidden')) renderHistoryPanel();
    }
    function renderHistoryPanel() {
        const panel = $('.tw-review-history-panel', modalEl);
        if (!panel || panel.classList.contains('tw-hidden')) return;
        // 동적 리스트는 .tw-history-list에만 쓰고 패널 헤더는 보존한다. 이벤트 핸들러 보호용.
        const listEl = $('.tw-history-list', panel);
        if (!listEl) return;
        const runs = loadBatchRuns();
        const params = getUrlParams();
        const sameFile = Object.values(runs)
            .filter(r => r && r.runId &&
                String(r.projectId) === String(params.projectId || '') &&
                String(r.fileId) === String(params.fileId || '') &&
                String(r.languageId) === String(params.languageId || ''))
            .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        if (!sameFile.length) {
            listEl.innerHTML = '<div class="tw-history-empty">이 파일에는 저장된 run 기록이 없습니다.</div>';
            return;
        }
        const activeId = getActiveBatchRunId();
        const compareId = reviewView.compareMode ? reviewView.compareRunId : null;
        const head = `<div class="tw-history-row tw-history-head">
    <div>업데이트</div><div>이름 / Run ID</div><div>상태</div><div>항목</div><div>동작</div>
</div>`;
        const body = sameFile.map(r => {
            const stamp = (r.updatedAt || r.createdAt || '').slice(0, 19).replace('T', ' ');
            const itemCount = r.phase2?.parsed?.translations?.length || 0;
            const statusLabel = (typeof BATCH_STATUS_LABELS === 'object' && BATCH_STATUS_LABELS[r.status]) || r.status || '-';
            const isActive = r.runId === activeId;
            const isComparing = compareId && r.runId === compareId;
            const displayName = r.label || r.runId;
            const badges = [];
            if (isActive) badges.push('<span class="tw-history-badge">현재</span>');
            if (isComparing) badges.push('<span class="tw-history-badge tw-history-badge-compare">비교 중</span>');
            // 비교 버튼은 활성 row나 현재 비교 중인 row에서는 숨긴다.
            const compareBtn = (!isActive && !isComparing)
                ? `<button class="tw-btn tw-btn-ghost tw-btn-history-compare" data-run-id="${escapeHtml(r.runId)}" title="이 run을 활성 run과 비교 (LLM 결과 drift)">↔ 비교</button>`
                : (isComparing ? `<button class="tw-btn tw-btn-ghost tw-btn-history-compare-exit" title="비교 종료">⨯ 비교 종료</button>` : '');
            const activateBtn = isActive
                ? ''
                : `<button class="tw-btn tw-btn-ghost tw-btn-history-activate" data-run-id="${escapeHtml(r.runId)}" title="이 run을 활성으로 전환 (이후 review/log/compare가 이 run 기준이 됨)">✓ 활성화</button>`;
            const renameBtn = `<button class="tw-btn tw-btn-ghost tw-btn-history-rename" data-run-id="${escapeHtml(r.runId)}" title="이 run에 라벨 지정 / 변경 (runId는 유지)">✏ 이름</button>`;
            const deleteBtn = `<button class="tw-btn tw-btn-ghost tw-btn-history-delete" data-run-id="${escapeHtml(r.runId)}" title="이 run 삭제 (override는 별도 키이므로 보존됨)">🗑 삭제</button>`;
            const rowCls = (isActive ? ' tw-history-active' : '') + (isComparing ? ' tw-history-comparing' : '');
            return `<div class="tw-history-row${rowCls}">
    <div title="${escapeHtml(r.createdAt || '')}">${escapeHtml(stamp || '-')}</div>
    <div class="tw-history-name">
        <span class="tw-history-name-text" title="${escapeHtml(displayName)}">${escapeHtml(displayName)}${badges.join('')}</span>
        ${r.label ? `<span class="tw-history-runid" title="${escapeHtml(r.runId)}">${escapeHtml(r.runId)}</span>` : ''}
    </div>
    <div class="tw-history-status" title="${escapeHtml(statusLabel)}">${escapeHtml(statusLabel)}</div>
    <div>${itemCount}</div>
    <div class="tw-history-actions">${activateBtn}${compareBtn}${renameBtn}${deleteBtn}</div>
</div>`;
        }).join('');
        listEl.innerHTML = head + body;
    }
    // active 전환도 batch lock 안에서 처리한다. 다른 탭에서 phase 실행 중인데
    //   여기서 active를 다른 run으로 바꾸면 phase 결과가 새 active run에 잘못 반영될 수 있다.
    function onActivateRun(runId) {
        return withBatchLock(`activate ${runId}`, async () => {
            if (!runId) return;
            const runs = loadBatchRuns();
            if (!runs[runId]) { toast('run을 찾을 수 없습니다.', 'error'); return; }
            // 새로 활성화하는 run을 비교 대상으로 두면 안 되므로 자기 비교 충돌 시 비교 종료.
            if (reviewView.compareMode && reviewView.compareRunId === runId) {
                reviewView.compareMode = false;
                reviewView.compareRunId = null;
            }
            setActiveBatchRunId(runId);
            syncBatchRunFromLs();
            renderBatchRun();
            renderHistoryPanel();
            toast(`run ${runId} 활성화`, 'success');
        });
    }
    // 삭제도 batch lock 안에서 처리한다. phase 실행 중인 run을 다른 탭에서 지우면
    //   storePhaseResult가 사라진 run에 쓰려다 race가 발생.
    async function onDeleteRun(runId) {
        return withBatchLock(`delete ${runId}`, async () => {
        if (!runId) return;
        const isActive = runId === getActiveBatchRunId();
        const msg = (isActive ? '⚠ 현재 활성 run을 삭제합니다.\n\n' : '')
            + `run을 삭제합니다.\n\n${runId}\n\n계속하시겠습니까?`;
        const ok = await twConfirm({ title: 'run 삭제', message: msg, danger: true });
        if (!ok) return;
        const runs = loadBatchRuns();
        delete runs[runId];
        saveBatchRuns(runs);
        // dangling 정리: 이 run을 importedFromRunId로 가진 SESSIONS 항목에서 nullify.
        try {
            const danglingCount = nullifyDanglingImportedFromRunId(runId);
            if (danglingCount > 0) dverbose(`run ${runId} 삭제: dangling importedFromRunId ${danglingCount}건 nullify`);
        } catch (e) { dwarn('dangling importedFromRunId nullify 실패', e); }
        // 삭제된 run으로 적용된 applied 기록도 같이 정리해 review staleness 오탐을 막는다.
        try {
            const appliedRemoved = clearAppliedFromBatchByRunId(runId);
            if (appliedRemoved > 0) dverbose(`run ${runId} 삭제: applied-from-batch ${appliedRemoved}건 정리`);
        } catch (e) { dwarn('applied-from-batch cleanup 실패', e); }
        if (isActive) {
            lsSet(LS_KEYS.ACTIVE_BATCH_RUN, null);
            batchRun = null;
            renderBatchRun();
        }
        // 비교 대상이 삭제되면 비교 모드를 종료한다.
        if (reviewView.compareMode && reviewView.compareRunId === runId) {
            reviewView.compareMode = false;
            reviewView.compareRunId = null;
            renderBatchRun();
        }
        renderHistoryPanel();
        toast(`run ${runId} 삭제됨`, 'success');
        });
    }
    // 라벨 변경은 runId를 유지하고 사용자 친화적 이름만 추가/수정한다.
    function onRenameRun(runId) {
        if (!runId) return;
        const runs = loadBatchRuns();
        const run = runs[runId];
        if (!run) { toast('run을 찾을 수 없습니다.', 'error'); return; }
        const current = run.label || '';
        const next = prompt(`라벨 입력 (빈 값 + 확인 → 라벨 제거)\n\nrunId: ${runId}`, current);
        if (next === null) return; // cancel
        const trimmed = String(next || '').trim().slice(0, 80);
        if (trimmed) run.label = trimmed; else delete run.label;
        run.updatedAt = run.updatedAt || new Date().toISOString();
        runs[runId] = run;
        saveBatchRuns(runs);
        // 활성 run이면 메모리 사본도 동기화
        if (batchRun && batchRun.runId === runId) {
            if (trimmed) batchRun.label = trimmed; else delete batchRun.label;
            renderBatchRun();
        }
        renderHistoryPanel();
        toast(trimmed ? `라벨 변경: "${trimmed}"` : '라벨 제거됨', 'success');
    }
    // history 패널의 '비교' 버튼으로 활성 run과 비교 모드에 진입한다.
    function onCompareWithRun(runId) {
        if (!runId) return;
        const activeId = getActiveBatchRunId();
        if (!activeId) { toast('활성 run이 없어 비교할 수 없습니다.', 'warn'); return; }
        if (runId === activeId) { toast('활성 run은 자신과 비교할 수 없습니다.', 'warn'); return; }
        const runs = loadBatchRuns();
        if (!runs[runId]) { toast('run을 찾을 수 없습니다.', 'error'); return; }
        reviewView.compareMode = true;
        reviewView.compareRunId = runId;
        renderReviewTable();
        renderHistoryPanel();
        toast(`${runs[runId].label || runId} 와 비교 시작`, 'info');
    }
    function getBatchFinalText(id) {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase2?.parsed || !run.phase2.validation?.ok) return '';
        // 사용자 인라인 수정 override 우선
        const override = getReviewOverride(run.runId, id);
        if (typeof override === 'string') return override;
        const Phase2 = (run.phase2.parsed.translations || []).find(item => normalizeId(item.id) === normalizeId(id));
        const revision = run.phase3?.validation?.ok
            ? (run.phase3?.parsed?.revisions || []).find(item => normalizeId(item.id) === normalizeId(id))
            : null;
        if (!Phase2) return '';
        return revision && revision.t !== null ? String(revision.t || '') : String(Phase2.t || '');
    }

    // 최종 후보 직접 수정은 원문/검수 후보를 함께 보며 편집할 수 있게 모달에서 처리한다.
    //  - 좌측: 원문 / Phase 2 / Phase 3 (read-only)
    //  - 우측: 최종 후보 textarea (편집)
    // 단축키: Ctrl/Cmd+Enter 저장, Esc 취소
    function openInlineFinalEditor(stringId) {
        return openFinalEditModal(stringId);
    }

    function reportReviewOverrideSaveFailure(id, actionLabel) {
        const message = `#${id} override ${actionLabel} 실패 — localStorage 용량 또는 권한을 확인하세요.`;
        toast(message, 'error');
        appendBatchLog(message, 'error');
        return false;
    }

    function openFinalEditModal(stringId) {
        const id = normalizeId(stringId);
        if (!id) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) { toast('활성 batch run이 없어 편집할 수 없습니다.', 'error'); return; }
        // 동시에 두 개 띄우지 않음
        const existing = document.querySelector('.tw-final-edit-overlay');
        if (existing) existing.remove();

        const seg = (run.segments || []).find(s => normalizeId(s.id) === id);
        const Phase2 = (run.phase2?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase3?.validation?.ok
            ? (run.phase3?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const sourceText = String(seg?.origin_string || '');
        const phase2Text = String(Phase2?.t || '');
        const Phase3Text = revision && revision.t !== null ? String(revision.t || '') : '';
        const currentFinal = getBatchFinalText(id);
        const charLimit = Number(seg?.char_limit || 0) || 0;

        const overlay = document.createElement('div');
        overlay.className = 'tw-final-edit-overlay';
        overlay.innerHTML = `
<div class="tw-final-edit-dialog" role="dialog" aria-modal="true" aria-label="최종 후보 편집">
    <div class="tw-final-edit-header">
        <span class="tw-final-edit-title">✏ 최종 후보 편집 — #${escapeHtml(id)}${charLimit ? ` <span class="tw-final-edit-meta">(char_limit: ${charLimit})</span>` : ''}</span>
        <button type="button" class="tw-final-edit-close" title="닫기 (Esc)">✕</button>
    </div>
    <div class="tw-final-edit-body">
        <div class="tw-final-edit-col">
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">원문 (source)</span>
                <div class="tw-final-edit-section-body${sourceText ? '' : ' tw-empty'}">${sourceText ? escapeHtml(sourceText) : '(없음)'}</div>
            </div>
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">Phase 2 결과</span>
                <div class="tw-final-edit-section-body${phase2Text ? '' : ' tw-empty'}">${phase2Text ? escapeHtml(phase2Text) : '(없음)'}</div>
            </div>
            <div class="tw-final-edit-section">
                <span class="tw-final-edit-section-label">Phase 3 수정</span>
                <div class="tw-final-edit-section-body${Phase3Text ? '' : ' tw-empty'}">${Phase3Text ? escapeHtml(Phase3Text) : '(수정 없음 / Phase 3 미실행)'}</div>
            </div>
        </div>
        <div class="tw-final-edit-col">
            <div class="tw-final-edit-section" style="flex: 1 1 auto;">
                <span class="tw-final-edit-section-label">최종 후보 (편집)</span>
                <textarea class="tw-final-edit-textarea" data-id="${escapeHtml(id)}">${escapeHtml(currentFinal)}</textarea>
                <span class="tw-final-edit-meta tw-final-edit-counter">길이: ${currentFinal.length}자${charLimit ? ` / ${charLimit}` : ''}</span>
            </div>
        </div>
    </div>
    <div class="tw-final-edit-footer">
        <button type="button" class="tw-btn tw-btn-ghost tw-final-edit-cancel">취소</button>
        <button type="button" class="tw-btn tw-btn-primary tw-final-edit-save">💾 저장 (Ctrl+Enter)</button>
    </div>
</div>`;
        document.body.appendChild(overlay);

        const dialog = overlay.querySelector('.tw-final-edit-dialog');
        const ta = overlay.querySelector('.tw-final-edit-textarea');
        const counter = overlay.querySelector('.tw-final-edit-counter');
        const close = () => { overlay.remove(); };
        const updateCounter = () => {
            if (!counter || !ta) return;
            const len = ta.value.length;
            counter.textContent = `길이: ${len}자${charLimit ? ` / ${charLimit}` : ''}`;
            counter.style.color = (charLimit && len > charLimit) ? '#f87171' : '';
        };
        const save = () => {
            if (commitFinalEditModal(id, ta ? ta.value : '')) close();
        };
        overlay.addEventListener('click', (ev) => { if (ev.target === overlay) close(); });
        overlay.querySelector('.tw-final-edit-close').addEventListener('click', close);
        overlay.querySelector('.tw-final-edit-cancel').addEventListener('click', close);
        overlay.querySelector('.tw-final-edit-save').addEventListener('click', save);
        if (ta) {
            ta.addEventListener('input', updateCounter);
            ta.addEventListener('keydown', (ev) => {
                if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') { ev.preventDefault(); save(); }
                else if (ev.key === 'Escape') { ev.preventDefault(); close(); }
            });
            // 모달 외부에서도 Esc로 닫히도록
            dialog.addEventListener('keydown', (ev) => {
                if (ev.key === 'Escape') { ev.preventDefault(); close(); }
            });
            // 포커스 + 커서 끝
            setTimeout(() => {
                ta.focus();
                try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch {}
            }, 0);
        }
    }

    function commitFinalEditModal(stringId, newText) {
        const id = normalizeId(stringId);
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) {
            toast('활성 batch run이 없어 저장할 수 없습니다.', 'error');
            return false;
        }
        const text = String(newText == null ? '' : newText);
        const Phase2 = (run.phase2?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase3?.validation?.ok
            ? (run.phase3?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const original = revision && revision.t !== null ? String(revision.t || '') : String(Phase2?.t || '');
        const override = getReviewOverride(run.runId, id);
        if (text === original) {
            if (override !== null && !clearReviewOverride(run.runId, id)) {
                return reportReviewOverrideSaveFailure(id, '삭제');
            }
            appendBatchLog(`#${id} 직접 수정이 원본과 같아 override 제거`, 'info');
        } else {
            if (!setReviewOverride(run.runId, id, text)) {
                return reportReviewOverrideSaveFailure(id, '저장');
            }
            appendBatchLog(`#${id} 직접 수정 저장 (${text.length}자)`, 'success');
        }
        renderReviewTable();
        return true;
    }

    // 구버전 호환 — 직접 호출되는 일은 없지만 export 등 외부 참조 안전망
    function _legacy_openInlineFinalEditor_INLINE(stringId) {
        if (!modalEl) return;
        const id = normalizeId(stringId);
        const wrap = modalEl.querySelector(`.tw-review-final-wrap[data-final-id="${CSS.escape(String(id))}"]`);
        if (!wrap) return;
        const current = getBatchFinalText(id);
        wrap.innerHTML = `
<div class="tw-review-final-edit">
    <textarea class="tw-review-final-textarea" data-id="${escapeHtml(id)}">${escapeHtml(current)}</textarea>
    <div class="tw-review-edit-buttons">
        <button class="tw-btn tw-btn-primary tw-btn-edit-save" data-id="${escapeHtml(id)}">저장</button>
        <button class="tw-btn tw-btn-ghost tw-btn-edit-cancel" data-id="${escapeHtml(id)}">취소</button>
    </div>
</div>`;
        const ta = wrap.querySelector('textarea');
        if (ta) {
            ta.focus();
            ta.setSelectionRange(ta.value.length, ta.value.length);
            // Ctrl/Cmd+Enter 저장, Esc 취소 단축키
            ta.addEventListener('keydown', (ev) => {
                if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
                    ev.preventDefault();
                    commitInlineFinalEditor(id);
                } else if (ev.key === 'Escape') {
                    ev.preventDefault();
                    renderReviewTable();
                }
            });
        }
    }

    function commitInlineFinalEditor(stringId) {
        if (!modalEl) return;
        const id = normalizeId(stringId);
        const ta = modalEl.querySelector(`.tw-review-final-textarea[data-id="${CSS.escape(String(id))}"]`);
        if (!ta) return;
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.runId) {
            toast('활성 batch run이 없어 저장할 수 없습니다.', 'error');
            return false;
        }
        const newText = ta.value;
        // 배치 원본과 동일하면 override 제거 (의미 없는 빈 override 누적 방지)
        const override = getReviewOverride(run.runId, id);
        // 원본 텍스트 (override 무시 버전) 계산
        const Phase2 = (run.phase2?.parsed?.translations || []).find(it => normalizeId(it.id) === id);
        const revision = run.phase3?.validation?.ok
            ? (run.phase3?.parsed?.revisions || []).find(it => normalizeId(it.id) === id)
            : null;
        const original = revision && revision.t !== null ? String(revision.t || '') : String(Phase2?.t || '');
        if (newText === original) {
            if (override !== null && !clearReviewOverride(run.runId, id)) {
                return reportReviewOverrideSaveFailure(id, '삭제');
            }
            appendBatchLog(`#${id} 직접 수정이 원본과 같아 override 제거`, 'info');
        } else {
            if (!setReviewOverride(run.runId, id, newText)) {
                return reportReviewOverrideSaveFailure(id, '저장');
            }
            appendBatchLog(`#${id} 직접 수정 저장 (${newText.length}자)`, 'success');
        }
        renderReviewTable();
        return true;
    }

    function getReviewTranslationIds() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase2?.parsed || !run.phase2.validation?.ok) return [];
        return (run.phase2.parsed.translations || []).map(item => normalizeId(item.id));
    }

    function getSelectedReviewIds() {
        if (!modalEl) return [];
        return $$('.tw-review-select:checked', modalEl)
            .map(input => normalizeId(input.dataset.id))
            .filter(id => Number.isFinite(Number(id)));
    }

    // Phase 3에서 실제 수정이 일어났거나 직접 수정된 ID만 (no-op 유지는 제외)
    function getEditedReviewIds() {
        const run = batchRun || restoreActiveBatchRun();
        if (!run?.phase2?.parsed || !run.phase2.validation?.ok) return [];
        const Phase2Map = new Map((run.phase2.parsed.translations || []).map(it => [normalizeId(it.id), it]));
        const revisionMap = new Map(((run.phase3?.parsed?.revisions) || []).map(it => [normalizeId(it.id), it]));
        const ids = [];
        for (const [id, p3] of Phase2Map) {
            if (typeof getReviewOverride(run.runId, id) === 'string') { ids.push(id); continue; }
            const rev = revisionMap.get(id);
            if (rev && typeof rev.t === 'string' && rev.t !== p3.t) ids.push(id);
        }
        return ids;
    }

    // 단어 단위 diff (Korean/CJK 안전 — 공백/문장부호 분할 LCS)
    function tokenizeForDiff(text) {
        return String(text || '').split(/(\s+|[.,!?…·\-\/()\[\]{}'"`~:;])/).filter(t => t.length > 0);
    }
    function diffWords(oldText, newText) {
        const a = tokenizeForDiff(oldText);
        const b = tokenizeForDiff(newText);
        const n = a.length, m = b.length;
        // LCS DP
        const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
        for (let i = n - 1; i >= 0; i -= 1) {
            for (let j = m - 1; j >= 0; j -= 1) {
                dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
            }
        }
        const ops = []; // {type:'eq'|'add'|'del', text}
        let i = 0, j = 0;
        while (i < n && j < m) {
            if (a[i] === b[j]) { ops.push({ type: 'eq', text: a[i] }); i += 1; j += 1; }
            else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ type: 'del', text: a[i] }); i += 1; }
            else { ops.push({ type: 'add', text: b[j] }); j += 1; }
        }
        while (i < n) { ops.push({ type: 'del', text: a[i] }); i += 1; }
        while (j < m) { ops.push({ type: 'add', text: b[j] }); j += 1; }
        // 인접한 같은 type 병합
        const merged = [];
        for (const op of ops) {
            const last = merged[merged.length - 1];
            if (last && last.type === op.type) last.text += op.text;
            else merged.push({ ...op });
        }
        return merged;
    }
    function renderDiffHtml(ops) {
        return ops.map(op => {
            if (op.type === 'eq') return escapeHtml(op.text);
            if (op.type === 'add') return `<span class="tw-diff-add">${escapeHtml(op.text)}</span>`;
            return `<span class="tw-diff-del">${escapeHtml(op.text)}</span>`;
        }).join('');
    }

    async function applyBatchFinalToTextarea(id) {
        const text = getBatchFinalText(id);
        if (!text) throw new Error(`#${id} 최종 후보가 없습니다.`);

        const item = findStringItemByStringId(id);
        if (!item) {
            throw new Error(`#${id} 세그먼트가 현재 화면 DOM에 없습니다. 해당 세그먼트가 보이도록 스크롤한 뒤 다시 시도하세요.`);
        }

        item.scrollIntoView({ block: 'center', behavior: 'smooth' });
        item.click();
        await sleep(120);

        const textarea = findTranslationTextareaForStringId(id);
        if (!textarea) {
            throw new Error(`#${id} 번역 textarea를 찾지 못했습니다. 세그먼트를 펼친 뒤 다시 시도하세요.`);
        }

        injectTextareaValue(textarea, text);
        // 적용 성공 기록 (drift 감지 용)
        try {
            const run = batchRun || restoreActiveBatchRun();
            if (run?.runId) {
                const phase = run.phase3?.validation?.ok ? 'phase3' : 'phase2';
                recordAppliedFromBatch(id, run.runId, phase, text);
            }
        } catch (err) {
            dwarn('applied-from-batch 기록 실패', err);
        }
        return { id, ok: true };
    }

    async function applyBatchTranslationsByIds(ids) {
        const uniqueIds = Array.from(new Set((ids || []).map(normalizeId)));
        if (!uniqueIds.length) {
            toast('입력할 세그먼트를 선택하세요.', 'error');
            updateReviewApplyStatus('선택된 항목이 없습니다.');
            return;
        }

        let success = 0;
        const failures = [];
        const total = uniqueIds.length;
        updateReviewApplyStatus(`${total}개 입력 시작...`);
        // 일괄 입력 시작 토스트 (1개일 때는 생략)
        if (total > 1) toast(`${total}개 일괄 입력을 시작합니다.`, 'info', 2500);

        for (let i = 0; i < uniqueIds.length; i += 1) {
            const id = uniqueIds[i];
            try {
                await applyBatchFinalToTextarea(id);
                success += 1;
                appendBatchLog(`#${id} textarea 입력 완료`, 'success');
            } catch (error) {
                failures.push({ id, message: error.message });
                appendBatchLog(`#${id} textarea 입력 실패: ${error.message}`, 'warn');
            }
            // 5개마다 또는 마지막에 진행 상태 갱신 (UI 업데이트 비용 절감)
            if ((i + 1) % 5 === 0 || i === uniqueIds.length - 1) {
                updateReviewApplyStatus(`진행 ${i + 1}/${total} · 성공 ${success} · 실패 ${failures.length}`);
            }
        }

        let message = failures.length
            ? `입력 완료 ${success}개, 실패 ${failures.length}개`
            : `입력 완료 ${success}개`;
        if (failures.length) {
            const previewIds = failures.slice(0, 5).map(f => `#${f.id}`).join(', ');
            const more = failures.length > 5 ? ` 외 ${failures.length - 5}개` : '';
            message += ` (실패: ${previewIds}${more})`;
        }
        updateReviewApplyStatus(message);
        toast(message, failures.length ? 'info' : 'success', 4500);
        // 실패 ID를 reviewView에 보존하고 칩 영역을 갱신
        reviewView.lastFailedIds = failures.map(f => normalizeId(f.id));
        if (!reviewView.lastFailedIds.length) reviewView.showOnlyFailed = false;
        // 입력 후 applied 배지/필터 갱신
        if (success > 0 || failures.length > 0) renderReviewTable();
    }

    async function applyBatchAndRender(getIds) {
        const ids = typeof getIds === 'function' ? getIds() : getIds;
        await applyBatchTranslationsByIds(ids);
        renderBatchRun();
        renderReviewTable();
    }

    // 고아 override 정리 클릭 핸들러
    async function onReviewOverrideGc() {
        const all = loadReviewOverrides();
        const totalRuns = Object.keys(all).length;
        const totalItems = Object.values(all).reduce((sum, b) => sum + Object.keys(b || {}).length, 0);
        if (!totalItems) { toast('정리할 직접 수정 데이터가 없습니다.', 'info'); return; }
        const gcIndex = buildReviewOverrideGcIndex({ clearStaleActive: false });
        const { knownRuns, knownRunIds, activeRunId, staleActiveRunId } = gcIndex;
        const orphanRunIds = Object.keys(all).filter(rid => !knownRunIds.has(rid));
        const orphanItems = orphanRunIds.reduce((sum, rid) => sum + Object.keys(all[rid] || {}).length, 0);

        let prunedActive = 0;
        if (activeRunId && all[activeRunId]) {
            const Phase2Ids = new Set((knownRuns[activeRunId]?.phase2?.parsed?.translations || []).map(it => normalizeId(it.id)));
            if (Phase2Ids.size) {
                for (const itemId of Object.keys(all[activeRunId])) {
                    if (!Phase2Ids.has(normalizeId(itemId))) prunedActive += 1;
                }
            }
        }
        const removableItems = orphanItems + prunedActive;
        if (!removableItems) {
            toast(`정리할 고아 데이터가 없습니다. (전체 ${totalItems}개, run ${totalRuns}개 모두 활성/알려진 run 안에 있음)`, 'info', 3500);
            return;
        }
        const msg = `- 알려지지 않은 run: ${orphanRunIds.length}개 (항목 ${orphanItems}개)\n` +
            (prunedActive ? `- 활성 run 내 Phase2에 없는 항목: ${prunedActive}개\n` : '') +
            (staleActiveRunId ? `- stale activeRunId 정리: ${staleActiveRunId}\n` : '') +
            `\n총 ${removableItems}개 항목을 삭제합니다. 진행하시겠습니까?`;
        const ok = await twConfirm({ title: '직접 수정 데이터 정리', message: msg, danger: true });
        if (!ok) return;
        const result = gcOrphanReviewOverrides();
        const after = loadReviewOverrides();
        const remaining = Object.values(after).reduce((sum, b) => sum + Object.keys(b || {}).length, 0);
        appendBatchLog(`override GC: run ${result.removedRunIds.length}개, 항목 ${result.totalItemsRemoved}개 삭제, 남음 ${remaining}개`, 'info');
        toast(`정리 완료 — ${result.totalItemsRemoved}개 삭제, 남음 ${remaining}개`, 'success', 3500);
        renderReviewTable();
    }

    // review 행 → chat 탭 점프 (단일 세그먼트 다듬기 모드)
    async function onChatRefineFromReview(stringId) {
        const id = normalizeId(stringId);
        const run = batchRun || restoreActiveBatchRun();
        if (!run) { toast('활성 배치 실행이 없습니다.', 'error'); return; }
        if (!getBatchFinalText(id)) { toast(`#${id} 적용 가능한 배치 결과가 없습니다.`, 'error'); return; }

        // 페이지 DOM에 없으면 조용히 중단 (P1: segmentWatcher가 currentStringId를 되돌려서 채팅이 틀어지는 혀난함 방지)
        const item = findStringItemByStringId(id);
        if (!item) {
            toast(`#${id} 세그먼트가 현재 페이지 DOM에 없습니다. 해당 세그먼트가 보이도록 스크롤/클릭한 뒤 다시 시도하세요.`, 'error', 4000);
            return;
        }
        item.scrollIntoView({ block: 'center', behavior: 'smooth' });
        item.click();
        await sleep(120);

        // 기존 chat 메시지가 있으면 덮어쓰기 confirm
        const existing = getSession(id);
        if (existing.messages && existing.messages.length > 0) {
            const ok = await twConfirm({
                title: '기존 chat 메시지 덮어쓰기',
                message: `#${id}에 이미 ${existing.messages.length}개의 chat 메시지가 있습니다.\n배치 결과로 새로 시드하면 기존 대화는 사라집니다. 계속하시겠습니까?`,
                danger: true,
            });
            if (!ok) return;
        }

        try {
            importBatchResultToChat(id, run);
        } catch (err) {
            toast(`시드 실패: ${err.message}`, 'error');
            return;
        }

        currentStringId = id;
        try { await loadSegmentInfo(id); } catch (err) { dwarn('loadSegmentInfo 실패', err); }
        setMainTab('chat');
        renderChatHistory();
        appendBatchLog(`#${id} chat 다듬기 모드로 시드됨`, 'info');
        toast(`#${id} chat 다듬기 모드로 전환됨`, 'success');
    }

    function invalidateReviewTablePendingChunks() {
        renderReviewTable._token = (renderReviewTable._token || 0) + 1;
        renderReviewTable._pendingFlush = null;
        return renderReviewTable._token;
    }

    function renderReviewTable() {
        const myToken = invalidateReviewTablePendingChunks();
        if (!modalEl) return;
        reviewView.needsRender = false;
        reviewView.hasRendered = true;
        // 렌더 시작 시각 기록 (대량 run 감시용)
        renderReviewTable._t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        const summaryEl = $('.tw-review-summary', modalEl);
        const tableEl = $('.tw-review-table', modalEl);
        if (!summaryEl || !tableEl) return;
        const run = batchRun || restoreActiveBatchRun();

        // 비교 select 옵션 갱신 (run 변경/재렌더 시 동기화)
        refreshCompareSelect(run);
        // 일괄 입력 실패 ID 칩/토글 갱신
        refreshFailedChips();

        if (!run?.phase2?.parsed) {
            summaryEl.classList.remove('tw-review-summary-chips');
            summaryEl.textContent = '아직 Phase 2 결과가 없습니다.';
            tableEl.innerHTML = '';
            return;
        }
        if (!run.phase2.validation?.ok) {
            summaryEl.classList.remove('tw-review-summary-chips');
            summaryEl.textContent = 'Phase 2 검증이 실패해 결과 검토를 표시하지 않습니다. JSON/로그 탭에서 세부 오류를 확인하세요.';
            tableEl.innerHTML = '';
            return;
        }

        // 비교 모드 — 검토 표 자리에 비교 표를 렌더하고 종료
        if (reviewView.compareMode && reviewView.compareRunId) {
            renderCompareTable(run, summaryEl, tableEl);
            return;
        }

        const translations = run.phase2.parsed.translations || [];
        const usePhase3 = !!run.phase3?.validation?.ok;
        const revisions = usePhase3 ? (run.phase3?.parsed?.revisions || []) : [];
        const revisionById = new Map(revisions.map(item => [normalizeId(item.id), item]));
        const segmentById = new Map((run.segments || []).map(seg => [normalizeId(seg.id), seg]));
        const changedCount = revisions.filter(item => item.t !== null).length;

        // applied 기록 집계 (현 run에 속한 것만)
        let appliedCount = 0;
        let driftedCount = 0;
        let unknownCount = 0;
        for (const tr of translations) {
            const id = normalizeId(tr.id);
            const a = getAppliedFromBatch(id);
            if (!a || (run.runId && a.runId && a.runId !== run.runId)) continue;
            appliedCount += 1;
            const ta = findTranslationTextareaForStringId(id);
            if (ta) {
                if (getAppliedFromBatchTextState(a, ta.value) === 'drifted') driftedCount += 1;
            } else {
                const seg = segmentById.get(id);
                const cur = seg?.active_result?.result;
                if (typeof cur === 'string') {
                    if (getAppliedFromBatchTextState(a, cur) === 'drifted') driftedCount += 1;
                } else {
                    unknownCount += 1;
                }
            }
        }
        const appliedSummary = appliedCount
            ? `자동 적용 ${appliedCount}개 (수정 ${driftedCount}, 확인 불가 ${unknownCount})`
            : '자동 적용 없음';

        // 필터/정렬 컨트롤 동기화 + 분류 메타 사전 계산
        const filterSel = $('.tw-review-filter', modalEl);
        const sortSel = $('.tw-review-sort', modalEl);
        if (filterSel && filterSel.value !== reviewView.filter) filterSel.value = reviewView.filter;
        if (sortSel && sortSel.value !== reviewView.sort) sortSel.value = reviewView.sort;

        // Phase3 validation에서 placeholder/hanja 분류 가져오기
        const Phase3Validation = run.phase3?.validation || {};
        const missingPlaceholderIds = new Set((Phase3Validation.missingPlaceholders || []).map(item => normalizeId(item.id)));
        const hanjaIds = new Set((Phase3Validation.hanjaLike || []).map(id => normalizeId(id)));
        // warn-only 분류 (유효한 Phase3만 우선, 실패한 Phase3면 실제 렌더 기준인 Phase2로 폴백)
        const warnSource = (usePhase3 && Phase3Validation.warnings ? Phase3Validation : (run.phase2?.validation || {})).warnings || {};
        const warnCharLimitIds = new Set((warnSource.charLimitOver || []).map(w => normalizeId(w.id)));
        const warnOrderIds = new Set((warnSource.placeholderOrderMismatch || []).map(w => normalizeId(w.id)));
        const warnTbIds = new Set((warnSource.tbTermsMissed || []).map(w => normalizeId(w.id)));
        const warnPreserveIds = collectPreservationWarningIds(warnSource);

        const stateOrder = { override: 0, edit: 1, keep: 2, none: 3 };
        const descriptors = translations.map(item => {
            const id = normalizeId(item.id);
            const revision = revisionById.get(id);
            const isEffectiveKeep = revision && (revision.t === null || (typeof revision.t === 'string' && revision.t === item.t));
            const hasOverride = typeof getReviewOverride(run.runId, id) === 'string';
            let stateKey; // 'override' | 'edit' | 'keep' | 'none'
            if (hasOverride) stateKey = 'override';
            else if (revision && !isEffectiveKeep) stateKey = 'edit';
            else if (revision && isEffectiveKeep) stateKey = 'keep';
            else stateKey = 'none';
            const applied = getAppliedFromBatch(id);
            const appliedActive = !!(applied && (!run.runId || !applied.runId || applied.runId === run.runId));
            let appliedState = 'none';
            if (appliedActive) {
                const ta = findTranslationTextareaForStringId(id);
                if (ta) appliedState = getAppliedFromBatchTextState(applied, ta.value);
                else {
                    const seg = segmentById.get(id);
                    const cur = seg?.active_result?.result;
                    appliedState = typeof cur === 'string' ? getAppliedFromBatchTextState(applied, cur) : 'unknown';
                }
            }
            return {
                id, item, revision, isEffectiveKeep, hasOverride, stateKey,
                appliedActive, appliedState,
                hasMissingPlaceholder: missingPlaceholderIds.has(id),
                hasHanja: hanjaIds.has(id),
                warnCharLimit: warnCharLimitIds.has(id),
                warnOrder: warnOrderIds.has(id),
                warnTb: warnTbIds.has(id),
                warnPreserve: warnPreserveIds.has(id),
            };
        });

        // 필터 적용
        const failedSet = reviewView.showOnlyFailed && reviewView.lastFailedIds.length
            ? new Set(reviewView.lastFailedIds.map(normalizeId))
            : null;
        const filtered = descriptors.filter(d => {
            if (failedSet && !failedSet.has(normalizeId(d.id))) return false;
            switch (reviewView.filter) {
                case 'edited': return d.stateKey === 'edit';
                case 'kept': return d.stateKey === 'keep' || d.stateKey === 'none';
                case 'overridden': return d.stateKey === 'override';
                case 'placeholder': return d.hasMissingPlaceholder;
                case 'hanja': return d.hasHanja;
                case 'applied': return d.appliedActive;
                case 'drifted': return d.appliedState === 'drifted';
                case 'warn-charlimit': return d.warnCharLimit;
                case 'warn-order': return d.warnOrder;
                case 'warn-tb': return d.warnTb;
                case 'warn-preserve': return d.warnPreserve;
                case 'all':
                default: return true;
            }
        });

        // 정렬 적용
        filtered.sort((a, b) => {
            if (reviewView.sort === 'group') {
                const cmp = String(a.item.gid || '').localeCompare(String(b.item.gid || ''));
                return cmp !== 0 ? cmp : a.id - b.id;
            }
            if (reviewView.sort === 'state') {
                const cmp = stateOrder[a.stateKey] - stateOrder[b.stateKey];
                return cmp !== 0 ? cmp : a.id - b.id;
            }
            return a.id - b.id;
        });

        const totalCount = descriptors.length;
        const shownCount = filtered.length;
        // 요약은 칩으로 시각화해 번역/수정/경고/적용 상태를 같은 줄에서 비교한다.
        const chips = [];
        chips.push(`<span class="tw-summary-chip tw-summary-chip-info" title="Phase 2 번역 총 개수"><span class="tw-summary-chip-label">번역</span> <b>${translations.length}</b></span>`);
        if (usePhase3) {
            const Phase3Cls = changedCount > 0 ? 'tw-summary-chip-edit' : 'tw-summary-chip-ok';
            chips.push(`<span class="tw-summary-chip ${Phase3Cls}" title="Phase 3 검수에서 수정된 개수"><span class="tw-summary-chip-label">Phase 3</span> <b>수정 ${changedCount}</b></span>`);
        } else {
            chips.push(`<span class="tw-summary-chip tw-summary-chip-muted" title="Phase 3 미적용 또는 검증 실패"><span class="tw-summary-chip-label">Phase 3</span> <b>—</b></span>`);
        }
        if (appliedCount) {
            const appliedCls = driftedCount > 0 ? 'tw-summary-chip-warn' : 'tw-summary-chip-ok';
            const driftSuffix = driftedCount > 0 ? ` <span class="tw-summary-chip-label">· 수정 ${driftedCount}</span>` : '';
            const unknownSuffix = unknownCount > 0 ? ` <span class="tw-summary-chip-label">· 확인불가 ${unknownCount}</span>` : '';
            chips.push(`<span class="tw-summary-chip ${appliedCls}" title="자동 적용된 항목 수 (drift는 이후 사용자 수정 수)"><span class="tw-summary-chip-label">자동 적용</span> <b>${appliedCount}</b>${driftSuffix}${unknownSuffix}</span>`);
        } else {
            chips.push(`<span class="tw-summary-chip tw-summary-chip-muted" title="이 run에서 자동 적용된 항목 없음"><span class="tw-summary-chip-label">자동 적용</span> <b>0</b></span>`);
        }
        const warnTotals = {
            charLimit: warnCharLimitIds.size,
            order: warnOrderIds.size,
            tb: warnTbIds.size,
            preserve: warnPreserveIds.size,
        };
        const warnSum = warnTotals.charLimit + warnTotals.order + warnTotals.tb + warnTotals.preserve;
        if (warnSum > 0) {
            chips.push('<span class="tw-summary-divider"></span>');
            if (warnTotals.charLimit) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="길이 제한 초과"><span class="tw-summary-chip-label">⚠ 길이</span> <b>${warnTotals.charLimit}</b></span>`);
            if (warnTotals.order) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="placeholder 순서 불일치"><span class="tw-summary-chip-label">⚠ 순서</span> <b>${warnTotals.order}</b></span>`);
            if (warnTotals.tb) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="TB(용어집) 누락"><span class="tw-summary-chip-label">⚠ 용어</span> <b>${warnTotals.tb}</b></span>`);
            if (warnTotals.preserve) chips.push(`<span class="tw-summary-chip tw-summary-chip-warn" title="escaped tag, URL, 숫자 보존 차이"><span class="tw-summary-chip-label">⚠ 보존</span> <b>${warnTotals.preserve}</b></span>`);
        }
        if (reviewView.filter !== 'all') {
            chips.push('<span class="tw-summary-divider"></span>');
            chips.push(`<span class="tw-summary-chip tw-summary-chip-filter" title="현재 필터: ${escapeHtml(reviewView.filter)}"><span class="tw-summary-chip-label">필터</span> <b>${shownCount}/${totalCount}</b></span>`);
        }
        summaryEl.classList.add('tw-review-summary-chips');
        summaryEl.innerHTML = chips.join('');

        // chunked render: 50행 청크와 requestIdleCallback으로 긴 review table 렌더를 끊어 처리한다.
        const REVIEW_CHUNK_SIZE = 50;
        const buildRowHtml = (d) => {
            const item = d.item;
            const id = d.id;
            const seg = segmentById.get(id);
            const revision = d.revision;
            const finalText = getBatchFinalText(id);
            const isEffectiveKeep = d.isEffectiveKeep;
            const revisionText = revision && !isEffectiveKeep ? String(revision.t || '') : '';
            // flag chip (action 셀에서 분리, Phase 3 셀로 이동)
            let flagChipClass = 'tw-review-flag-chip';
            let flagChipText;
            if (revision) {
                if (isEffectiveKeep) { flagChipClass += ' tw-review-flag-keep'; flagChipText = '유지'; }
                else { flagChipClass += ' tw-review-flag-edit'; flagChipText = `수정: ${(revision.r || []).join(', ') || 'reason 없음'}`; }
            } else {
                flagChipText = 'Phase 2';
            }
            // override 적용 여부
            const hasOverride = d.hasOverride;
            const overrideChip = hasOverride
                ? `<span class="tw-review-flag-chip tw-review-flag-edit" title="사용자가 직접 수정한 최종 후보">✏️ 직접 수정</span>`
                : '';
            const workState = getSegmentWorkState(id);
            const chatBadge = workState.chat.hasSession
                ? `<span class="tw-review-chat-badge" title="채팅 세션 ${workState.chat.messageCount}개 메시지">💬</span>`
                : '';
            // applied-from-batch 배지
            let appliedBadge = '';
            if (d.appliedActive) {
                const applied = getAppliedFromBatch(id);
                const stateLabel = d.appliedState === 'drifted' ? ' — 이후 수정됨' : d.appliedState === 'unknown' ? ' — 현재 값 확인 불가 (DOM에 없음)' : '';
                const tip = `배치에서 자동 적용됨 (run ${applied.runId || '?'}, ${applied.phase})${stateLabel}`;
                const icon = d.appliedState === 'drifted' ? '🤖→✏️' : d.appliedState === 'unknown' ? '🤖❓' : '🤖';
                appliedBadge = ` <span class="tw-review-applied-badge" title="${escapeHtml(tip)}">${icon}</span>`;
            }
            // revisionText가 있으면 Phase 2 ↔ revision diff로 렌더
            const revisionHtml = revisionText
                ? `<div class="tw-review-text" title="Phase 2 대비 변경: 초록=추가, 빨강=삭제">${renderDiffHtml(diffWords(item.t || '', revisionText))}</div>`
                : '';
            // warn-only chip들 (final 셀에 부착)
            const warnChips = [];
            if (d.warnCharLimit) {
                const w = (warnSource.charLimitOver || []).find(x => normalizeId(x.id) === id);
                const tip = w ? `길이 ${w.length} / 한도 ${w.limit} (${w.source})` : '길이 초과';
                warnChips.push(`<span class="tw-review-warn-chip tw-review-warn-charlimit" title="${escapeHtml(tip)}">⚠ 길이</span>`);
            }
            if (d.warnOrder) {
                const w = (warnSource.placeholderOrderMismatch || []).find(x => normalizeId(x.id) === id);
                const tip = w ? `예상 순서: ${(w.expected || []).join(' → ')} / 실제: ${(w.actual || []).join(' → ')}` : 'placeholder 순서 다름';
                warnChips.push(`<span class="tw-review-warn-chip tw-review-warn-order" title="${escapeHtml(tip)}">⚠ 순서</span>`);
            }
            if (d.warnTb) {
                const w = (warnSource.tbTermsMissed || []).find(x => normalizeId(x.id) === id);
                const tip = w ? `누락된 용어: ${(w.terms || []).map(t => `${t.src}→${t.expected}`).join(', ')}` : 'TB 용어 누락';
                warnChips.push(`<span class="tw-review-warn-chip tw-review-warn-tb" title="${escapeHtml(tip)}">⚠ 용어</span>`);
            }
            if (d.warnPreserve) {
                const tip = formatPreservationWarningDetails(warnSource, id);
                warnChips.push(`<span class="tw-review-warn-chip tw-review-warn-preserve" title="${escapeHtml(tip)}">⚠ 보존</span>`);
            }
            const warnChipsHtml = warnChips.length ? `<div class="tw-review-warn-row">${warnChips.join('')}</div>` : '';
            return `
<div class="tw-review-row" data-row-id="${escapeHtml(id)}" data-has-override="${hasOverride ? '1' : '0'}" tabindex="0">
    <div class="tw-review-cell tw-review-check" data-label="선택"><input class="tw-review-select" type="checkbox" data-id="${escapeHtml(id)}"></div>
    <div class="tw-review-cell" data-label="ID">#${escapeHtml(id)}${chatBadge}${appliedBadge}</div>
    <div class="tw-review-cell" data-label="그룹">${escapeHtml(item.gid || '')}</div>
    <div class="tw-review-cell tw-review-source tw-review-text" data-label="원문">${escapeHtml(seg?.origin_string || '')}</div>
    <div class="tw-review-cell tw-review-text" data-label="Phase 2">${escapeHtml(item.t || '')}</div>
    <div class="tw-review-cell" data-label="Phase 3">${revisionHtml}<span class="${flagChipClass}">${escapeHtml(flagChipText)}</span></div>
    <div class="tw-review-cell" data-label="최종 후보"><div class="tw-review-final-wrap" data-final-id="${escapeHtml(id)}"><div class="tw-review-final-view tw-review-text">${escapeHtml(finalText)}</div>${overrideChip}${warnChipsHtml}</div></div>
    <div class="tw-review-cell tw-review-actions" data-label="동작"><button class="tw-btn tw-btn-primary tw-btn-apply-final" data-id="${escapeHtml(id)}" title="현재 textarea에 입력">입력</button><button class="tw-btn tw-btn-ghost tw-btn-edit-final" data-id="${escapeHtml(id)}" title="최종 후보를 직접 수정">✏️</button><button class="tw-btn tw-btn-ghost tw-btn-copy-final" data-id="${escapeHtml(id)}" title="최종 후보 복사">📋</button><button class="tw-btn tw-btn-ghost tw-btn-chat-refine" data-id="${escapeHtml(id)}" title="chat 탭에서 다듬기">💬</button>${hasOverride ? `<button class="tw-btn tw-btn-ghost tw-btn-revert-final" data-id="${escapeHtml(id)}" title="직접 수정 되돌리기">↺</button>` : ''}</div>
</div>`;
        };

        const headHtml = `
<div class="tw-review-row tw-review-head">
    <div><input class="tw-review-select-all" type="checkbox" title="전체 선택"></div><div>ID</div><div>그룹</div><div>원문</div><div>Phase 2</div><div>Phase 3</div><div>최종 후보</div><div>동작</div>
</div>`;

        // 첫 청크는 동기 렌더 (50행 또는 전체). token은 함수 시작에서 이미 갱신했다.
        const firstChunk = filtered.slice(0, REVIEW_CHUNK_SIZE).map(buildRowHtml).join('');
        tableEl.innerHTML = headHtml + firstChunk;

        // 남은 행은 청크 단위로 비동기 렌더
        if (filtered.length > REVIEW_CHUNK_SIZE) {
            let cursor = REVIEW_CHUNK_SIZE;
            const total = filtered.length;
            const renderNextChunk = (deadline) => {
                if (renderReviewTable._token !== myToken) return; // cancelled
                if (cursor >= total) {
                    renderReviewTable._pendingFlush = null;
                    return;
                }
                const end = Math.min(cursor + REVIEW_CHUNK_SIZE, total);
                const chunkHtml = filtered.slice(cursor, end).map(buildRowHtml).join('');
                tableEl.insertAdjacentHTML('beforeend', chunkHtml);
                cursor = end;
                if (cursor < total) {
                    scheduleNextChunk();
                } else {
                    renderReviewTable._pendingFlush = null;
                }
            };
            const scheduleNextChunk = () => {
                if (typeof requestIdleCallback === 'function') {
                    requestIdleCallback(renderNextChunk, { timeout: 200 });
                } else {
                    setTimeout(() => renderNextChunk({ timeRemaining: () => 0, didTimeout: true }), 0);
                }
            };
            // 동기 flush hook — 키보드 ↑↓ 점프 시 남은 행을 즉시 그려 인덱스 일관성 확보
            renderReviewTable._pendingFlush = () => {
                if (renderReviewTable._token !== myToken) return;
                if (cursor >= total) return;
                const restHtml = filtered.slice(cursor).map(buildRowHtml).join('');
                tableEl.insertAdjacentHTML('beforeend', restHtml);
                cursor = total;
                renderReviewTable._pendingFlush = null;
            };
            scheduleNextChunk();
        } else {
            renderReviewTable._pendingFlush = null;
        }

        updateReviewApplyStatus('입력은 textarea 값 주입까지만 수행합니다.');
        // 대용량 run 감시 (200+ 항목일 때 콘솔에 렌더 시간 기록)
        if (descriptors.length >= 200) {
            const dt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - (renderReviewTable._t0 || 0);
            dverbose(`renderReviewTable: ${descriptors.length}개 행 / ${dt.toFixed(1)}ms (filtered=${filtered.length})`);
        }
    }

    async function onBatchCollect() {
        return withBatchLock('collect', async () => {
        // 기존 실행 중 run을 메모리에서 갈아엎지 않도록 collect 진입에서도 자체 방어한다.
        const existing = batchRun || restoreActiveBatchRun();
        if (existing && isBatchBusy(existing.status)) {
            toast(`이미 실행 중인 batch run이 있습니다 (${existing.status}). 완료 후 수집하세요.`, 'error');
            return;
        }
        batchRun = createBatchRunBase();
        try {
            setBatchStatus('collecting');
            appendBatchLog('현재 페이지 세그먼트 수집 시작');

            const { segments, meta } = await fetchCurrentPageSegments(batchRun);
            if (!segments.length) throw new Error('현재 페이지에서 세그먼트를 찾지 못했습니다.');

            const expectedIds = segments.map(seg => normalizeId(seg.id));
            const storageStringId = currentStringId && expectedIds.includes(normalizeId(currentStringId))
                ? normalizeId(currentStringId)
                : expectedIds[0];

            appendBatchLog(`세그먼트 ${segments.length}개 수집 (${meta.shape}, count=${meta.count ?? segments.length})`);
            const notesByStringId = await fetchBatchNotes(expectedIds);
            const noteStats = notesByStringId.__stats || { ignoredStringIds: 0 };
            const ignoredNoteSuffix = noteStats.ignoredStringIds
                ? ` (외부 연결 ID ${noteStats.ignoredStringIds}개 무시)`
                : '';
            appendBatchLog(`备注 있는 현재 페이지 세그먼트 ${Object.keys(notesByStringId).length}개 수집${ignoredNoteSuffix}`);

            const storageSnapshot = await fetchSavedResultSnapshot(storageStringId);
            // 수집 단계에서도 fail-closed로 baseline 오염을 차단한다.
            //   fetchOk=false면 raw=''이 되어 initialStorageRaw가 빈 문자열로 고정 →
            //   이후 phase 실행에서 stale/false-positive 판단의 원인이 된다.
            if (!storageSnapshot.fetchOk) {
                throw new Error('storage cell snapshot 조회 실패 — segment id 불일치 또는 서버 오류. 페이지 새로고침 후 재시도하세요.');
            }
            const tbSummary = buildBatchTbSummary(segments);
            Object.assign(batchRun, {
                status: 'ready',
                segments,
                segmentMeta: meta,
                notesByStringId,
                storageStringId,
                initialStorageRaw: storageSnapshot.raw,
                tbSummary,
                phase1: null,
                phase2: null,
                phase3: null,
                validations: {},
                lastPhaseIssue: null,
                // 새 수집은 새 분석 사이클이므로 이전 활성 카테고리를 초기화한다.
                activeCategoryIds: [],
                activeCategoryMeta: createCategorySnapshotMeta([]),
            });
            appendBatchLog(`배치 TB 용어 ${tbSummary.length}개 준비`);
            if (storageSnapshot.raw) {
                appendBatchLog(`storageStringId 기존 결과 길이: ${storageSnapshot.raw.length}`, 'warn');
            }
            persistBatchRun(batchRun);
            renderBatchRun();
        } catch (error) {
            batchRun.status = 'failed';
            appendBatchLog(`수집 실패: ${error.message}`, 'error');
            persistBatchRun(batchRun);
            renderBatchRun();
            toast(error.message, 'error');
        }
        }); // withBatchLock
    }

    function getPreviousRawForPhase(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return run.initialStorageRaw || '';
        if (phaseTag === PHASE_TAGS.PHASE2) return run.phase1?.raw || '';
        if (phaseTag === PHASE_TAGS.PHASE3) return run.phase2?.raw || '';
        return '';
    }

    function getRawForPhase(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return run.phase1?.raw || '';
        if (phaseTag === PHASE_TAGS.PHASE2) return run.phase2?.raw || '';
        if (phaseTag === PHASE_TAGS.PHASE3) return run.phase3?.raw || '';
        return '';
    }

    function buildPromptForPhase(run, phaseTag, attemptId) {
        if (phaseTag === PHASE_TAGS.PHASE1) return buildPhase1CompactPrompt(run, attemptId);
        if (phaseTag === PHASE_TAGS.PHASE2) return buildPhase2CompactPrompt(run, attemptId);
        if (phaseTag === PHASE_TAGS.PHASE3) return buildPhase3CompactPrompt(run, attemptId);
        throw new Error(`알 수 없는 Phase: ${phaseTag}`);
    }

    function validateParsedPhase(run, phaseTag, parsed) {
        if (phaseTag === PHASE_TAGS.PHASE1) return validatePhase1Compact(parsed, run.segments);
        // warn-only TB 검증에는 run.tbSummary(API + visible 합본)를 우선 사용한다.
        // 수집 시점에 buildBatchTbSummary로 저장해 둔 전체 용어가 있으면 그걸 쓰고,
        // 비어 있으면(과거 run/마이그레이션) DOM의 visible terms로 폴백.
        // 동일 source의 다중 target을 보존한다. Map<src, target[]>.
        //   이전엔 Map.set으로 last-write-wins라 같은 source의 두 번째 target만 검사 기준이 됐다.
        const tbTerms = new Map();
        function _addTb(src, dst) {
            if (!src || !dst) return;
            const arr = tbTerms.get(src);
            if (arr) {
                if (!arr.includes(dst)) arr.push(dst);
            } else {
                tbTerms.set(src, [dst]);
            }
        }
        if (Array.isArray(run.tbSummary) && run.tbSummary.length) {
            for (const t of run.tbSummary) _addTb(t?.source, t?.target);
        } else {
            try {
                for (const t of extractVisibleTbTerms()) _addTb(t?.source, t?.target);
            } catch (_) { /* DOM 미준비 — 빈 Map로 진행 */ }
        }
        const opts = { tbTerms };
        if (phaseTag === PHASE_TAGS.PHASE2) return validatePhase2Compact(run.phase1.parsed, parsed, run.segments, opts);
        if (phaseTag === PHASE_TAGS.PHASE3) return validatePhase3Compact(run.phase2.parsed, parsed, run.segments, opts);
        throw new Error(`알 수 없는 Phase: ${phaseTag}`);
    }

    function getExpectedIdsForRepair(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE3) {
            return (run.phase2?.parsed?.translations || []).map(item => normalizeId(item.id));
        }
        return (run.segments || []).map(seg => normalizeId(seg.id));
    }

    function tryRepairParsedPhase(run, phaseTag, parsed, validation) {
        const expectedIds = getExpectedIdsForRepair(run, phaseTag);
        const repair = repairParsedPhaseExtraIds(phaseTag, parsed, validation, expectedIds);
        if (!repair.applied) return null;

        const repairedValidation = validateParsedPhase(run, phaseTag, repair.parsed);
        if (!repairedValidation.ok) {
            appendBatchLog(`${phaseDisplayLabel(phaseTag)} 검증 보정 실패: extra ID 제거 후에도 coverage 불일치 유지`, 'warn');
            return null;
        }

        repair.metadata.revalidated = true;
        const removedText = repair.metadata.removedIds.join(', ');
        appendBatchLog(`${phaseDisplayLabel(phaseTag)} 검증 보정: extra ID ${repair.metadata.removedIds.length}개 제거 후 통과 (${removedText})`, 'warn');
        return { parsed: repair.parsed, validation: repairedValidation, metadata: repair.metadata };
    }

    function tryNormalizeParsedEscapedControlTokens(run, phaseTag, parsed) {
        const repair = repairParsedEscapedControlTokens(phaseTag, parsed, run.segments);
        if (!repair.applied) return null;

        const replacements = Object.entries(repair.metadata.replacements || {})
            .filter(([, n]) => n > 0)
            .map(([token, n]) => `${token} ${n}개`)
            .join(', ');
        appendBatchLog(`${phaseDisplayLabel(phaseTag)} 보정: escaped control ${repair.metadata.changedCount}개 항목 정규화${replacements ? ` (${replacements})` : ''}`, 'warn');
        return repair;
    }

    function mergePhaseRepairMetadata(...repairs) {
        const list = repairs
            .map(repair => repair?.metadata || repair)
            .filter(Boolean);
        if (!list.length) return null;
        if (list.length === 1) return list[0];
        return { kind: 'combined', repairs: list };
    }

    function storePhaseResult(run, phaseTag, raw, parsed, validation, repair = null) {
        const phaseResult = { raw, parsed, validation, repair: repair?.metadata || null, updatedAt: new Date().toISOString() };
        // upstream phase 재실행 시 downstream phase 결과를 무효화한다.
        //   Phase 1 재실행 → Phase 2/3 stale, Phase 2 재실행 → Phase 3 stale.
        //   이전 코드는 상위 phase만 갈아끼우고 하위는 남겨둔 채로 renderReviewTable이
        //   `usePhase3 = !!run.phase3?.validation?.ok`로 오래된 Phase3 revision을 final 후보로
        //   쓰는 정합성 버그가 있었다.
        if (phaseTag === PHASE_TAGS.PHASE1) {
            run.phase1 = phaseResult;
            run.phase2 = null;
            run.phase3 = null;
            delete run.validations[PHASE_TAGS.PHASE2];
            delete run.validations[PHASE_TAGS.PHASE3];
            run.status = validation.ok ? 'phase1_ready' : 'failed';
            // Phase 1 성공 시점에 top-level/group-level category source를 함께 동기화한다.
            //   category source가 전혀 없으면 validation에서 실패 처리한다.
            if (validation.ok) {
                const rawCats = collectPhase1CategoryIds(parsed);
                const categoryMeta = normalizeActiveCategoryIdsWithMeta(rawCats);
                run.activeCategoryIds = categoryMeta.ids;
                run.activeCategoryMeta = categoryMeta.meta;
                if (categoryMeta.meta.droppedIds.length) {
                    appendBatchLog(`Phase 1 카테고리: 알 수 없는 ID ${categoryMeta.meta.droppedIds.join(', ')} 무시됨 (catalog v${categoryMeta.meta.catalogVersion})`, 'warn');
                }
            } else {
                const categoryMeta = normalizeActiveCategoryIdsWithMeta([]);
                run.activeCategoryIds = categoryMeta.ids;
                run.activeCategoryMeta = categoryMeta.meta;
            }
        } else if (phaseTag === PHASE_TAGS.PHASE2) {
            run.phase2 = phaseResult;
            run.phase3 = null;
            delete run.validations[PHASE_TAGS.PHASE3];
            run.status = validation.ok ? 'phase2_ready' : 'failed';
        } else if (phaseTag === PHASE_TAGS.PHASE3) {
            run.phase3 = phaseResult;
            run.status = validation.ok ? 'phase3_ready' : 'failed';
        }
        run.validations[phaseTag] = validation;
        run.lastPhaseIssue = null;
        if (validation.ok) run.lastError = null;
    }

    function validateBatchPhaseStart(run, phaseTag, phaseLabel) {
        // phase 진입 시 한 번 더 방어한다. UI 비활성화가 어긋났더라도
        //   동시 실행을 막아 storageStringId race를 차단.
        if (run && isBatchBusy(run.status)) {
            toast(`이미 실행 중입니다 (${run.status}). 완료 후 다시 시도하세요.`, 'error');
            return false;
        }
        if (!run.segments?.length) {
            toast('먼저 현재 페이지를 수집하세요.', 'error');
            return false;
        }
        if (phaseTag === PHASE_TAGS.PHASE2 && !run.phase1?.validation?.ok) {
            toast('Phase 1 검증 통과 후 실행할 수 있습니다.', 'error');
            return false;
        }
        if (phaseTag === PHASE_TAGS.PHASE3 && !run.phase2?.validation?.ok) {
            toast('Phase 2 검증 통과 후 실행할 수 있습니다.', 'error');
            return false;
        }
        return true;
    }

    function getPhaseResultForTag(run, phaseTag) {
        if (phaseTag === PHASE_TAGS.PHASE1) return run.phase1 || null;
        if (phaseTag === PHASE_TAGS.PHASE2) return run.phase2 || null;
        if (phaseTag === PHASE_TAGS.PHASE3) return run.phase3 || null;
        return null;
    }

    function isBatchPhaseCompleted(run, phaseTag) {
        return !!getPhaseResultForTag(run, phaseTag)?.validation?.ok;
    }

    function isWorkflowLikeBatchOutputForPhase(run, phaseTag, cellSnapshot) {
        const raw = cellSnapshot?.raw || '';
        if (!raw) return true;
        try {
            const parsed = parseWorkflowJson(raw);
            return Object.values(PHASE_TAGS).includes(parsed?.phase);
        } catch (_) { /* TSV fallback below */ }

        if (!isTsvBatchOutputPhase(phaseTag)) return false;
        try {
            const parsedOutput = parseBatchPhaseOutput(cellSnapshot.raw, phaseTag, getBatchPhaseOutputParseContext(run, phaseTag));
            if (parsedOutput.sourceFormat !== 'tsv') return Object.values(PHASE_TAGS).includes(parsedOutput.parsed?.phase);
            const diagnostics = parsedOutput.diagnostics || {};
            const malformed = Array.isArray(diagnostics.malformedRows) ? diagnostics.malformedRows.length : 0;
            const rows = Number(diagnostics.rowsCount) || 0;
            const noChanges = phaseTag === PHASE_TAGS.PHASE3 && /^NO_CHANGES\s*$/i.test(stripTsvCodeFence(raw));
            return malformed === 0 && (rows > 0 || noChanges);
        } catch (_) {
            return false;
        }
    }

    async function confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel) {
        if (!isBatchPhaseCompleted(run, phaseTag)) return true;
        return twConfirm({
            title: `${phaseLabel} 이미 완료됨`,
            message: `${phaseLabel}는 이미 검증을 통과했습니다.\n\n닫기를 누르면 기존 결과를 유지합니다. 재실행하면 같은 결과가 저장될 경우 변경 없음으로 판정될 수 있습니다.`,
            okText: '재실행',
            cancelText: '닫기',
            danger: false,
        });
    }

    async function confirmBatchStorageOverwrite(run, phaseTag, phaseLabel) {
        // storage cell 하드 덮어쓰기 보호.
        //   workflow 출력(JSON/TSV)이 아닌 일반 번역이 들어있으면 (사람이 넣었을 가능성) 명시 수락 요구.
        //   warn 로그만으로는 실수 덮어쓰기를 막기 부족하므로 hard confirm으로 막는다.
        // snapshot 조회 실패는 fail-closed.
        //   기존 catch는 dwarn만 하고 confirm을 생략한 채 진행해 사용자가
        //   storage cell 상태를 모르고 덮어쓸 수 있었다. fetchOk=false도
        //   동일하게 phase 실행 자체를 중단한다.
        try {
            const cellSnapshot = await fetchSavedResultSnapshot(run.storageStringId);
            if (!cellSnapshot.fetchOk) {
                appendBatchLog(`${phaseLabel} 실행 중단 — storage cell 조회 실패 (segment id 불일치 가능성). 페이지 새로고침 후 다시 시도하세요.`, 'error');
                toast(`storage cell 조회 실패로 ${phaseLabel} 실행 중단`, 'error', 5000);
                return false;
            }
            const looksWorkflowOutput = isWorkflowLikeBatchOutputForPhase(run, phaseTag, cellSnapshot);
            if (cellSnapshot.raw && !looksWorkflowOutput) {
                const ok = await twConfirm({
                    title: 'storageStringId 기존 번역 덮어쓰기',
                    message: `#${run.storageStringId} 칸에 워크플로우 출력이 아닌 기존 번역(${cellSnapshot.raw.length}자)이 있습니다.\n${phaseLabel} 실행 결과가 이 칸을 덮어씁니다.\n\n계속할까요?`,
                    danger: true,
                });
                if (!ok) {
                    appendBatchLog(`${phaseLabel} 실행 취소됨 — storage cell 덮어쓰기 거부`, 'info');
                    return false;
                }
                appendBatchLog(`${phaseLabel}: storage cell 덮어쓰기 수락 (기존 내용 ${cellSnapshot.raw.length}자)`, 'warn');
            }
            return true;
        } catch (e) {
            // snapshot 조회 자체 실패도 fail-closed.
            appendBatchLog(`${phaseLabel} 실행 중단 — storage cell snapshot 조회 실패: ${e.message}`, 'error');
            toast(`storage cell 조회 실패로 ${phaseLabel} 실행 중단: ${e.message}`, 'error', 5000);
            return false;
        }
    }

    function getOverridePreservationPromptMeta(run, phaseTag, phaseLabel) {
        if (!run?.runId) return null;
        // 직접 수정 override는 최종 후보 위에 덮이는 값이다.
        // 그래서 Phase 2 재실행(기준 번역 교체)과 Phase 3 재실행(검수 교체)처럼
        // 최종 후보를 바꾸는 phase에서만 확인한다. Phase 1은 후보 텍스트를 직접 만들지 않는다.
        if (phaseTag !== PHASE_TAGS.PHASE2 && phaseTag !== PHASE_TAGS.PHASE3) return null;
        const overrideCount = countReviewOverridesForRun(run.runId);
        if (overrideCount <= 0) return null;
        return {
            overrideCount,
            title: `${phaseLabel} 재실행 — 직접 수정 보존`,
            message: `이 run에 직접 수정한 최종 후보가 ${overrideCount}개 있습니다.\n` +
                `${phaseLabel}을(를) 다시 실행하면 새 결과가 표시되지만 직접 수정값은 유지되어 우선 적용됩니다.\n\n` +
                `계속하시겠습니까? (취소하면 실행이 중단됩니다)`,
        };
    }
    async function confirmBatchOverridePreservation(run, phaseTag, phaseLabel) {
        const meta = getOverridePreservationPromptMeta(run, phaseTag, phaseLabel);
        if (meta) {
            const ok = await twConfirm({
                title: meta.title,
                message: meta.message,
            });
            if (!ok) {
                appendBatchLog(`${phaseLabel} 재실행 취소됨 (직접 수정 ${meta.overrideCount}개 유지)`, 'info');
                return false;
            }
            appendBatchLog(`${phaseLabel} 재실행 — 직접 수정 ${meta.overrideCount}개는 유지됨`, 'warn');
        }
        return true;
    }

    function prepareBatchPhaseRun(run, phaseTag) {
        run.model = getSelectedModel() || run.model || MODELS[0];
        const statusMap = {
            [PHASE_TAGS.PHASE1]: 'phase1_running',
            [PHASE_TAGS.PHASE2]: 'phase2_running',
            [PHASE_TAGS.PHASE3]: 'phase3_running',
        };
        run.status = statusMap[phaseTag];
        run.lastExpectedPhase = phaseTag;
        run.lastError = null;
        run.lastPhaseIssue = null;
        persistBatchRun(run);
        renderBatchRun();
    }

    async function executeBatchPhaseTask(run, phaseTag, phaseLabel) {
        // attempt_id는 매 실행마다 새 식별자를 prompt에 주입해 응답 신선도를 확인한다.
        //   응답 JSON의 attempt_id가 echo되지 않거나 다르면 stale로 처리.
        const alreadyCompleted = isBatchPhaseCompleted(run, phaseTag);
        const attemptId = makeAttemptId();
        const prompt = buildPromptForPhase(run, phaseTag, attemptId);
        appendBatchLog(`${phaseLabel} 실행 시작, prompt length=${prompt.length}, attemptId=${attemptId}`);
        // verbose prompt 로깅 ON일 때만 LLM에 전달한 prompt 본문을 run.promptLog 에 누적.
        //   용량 cap과 phase당 건수 cap은 _gcPromptLog 가 처리.
        try {
            if (loadVerbosePromptLogEnabled()) {
                const activeIds = Array.isArray(run.activeCategoryIds) ? [...run.activeCategoryIds] : [];
                appendPromptLog(run, {
                    at: new Date().toISOString(),
                    phase: phaseTag,
                    attemptId,
                    model: run.model || '',
                    promptLength: prompt.length,
                    prompt,
                    activeCategoryIds: activeIds,
                });
            }
        } catch (e) { dwarn('promptLog 기록 실패', e); }

        // stale result 오판 차단을 위해 실행 직전 storage cell의
        //   실제 raw를 snapshot으로 잡는다. 기존 in-memory `run.phase1?.raw` 기반은
        //   storage에 아직 남아있는 동일 phase의 과거 결과를 새 결과로 오인할 수 있었음.
        // snapshot 조회 실패는 fail-closed.
        const beforeSnapshot = await fetchSavedResultSnapshot(run.storageStringId);
        if (!beforeSnapshot.fetchOk) {
            throw makeWorkflowError(`${phaseLabel} 실행 직전 storage cell snapshot 조회 실패 — segment id 불일치 가능성. 페이지 새로고침 후 재시도하세요.`, 'SNAPSHOT_FAIL');
        }
        const previousRaw = beforeSnapshot.raw;
        const taskId = await callPrefixPromptTran(run.projectId, run.storageStringId, prompt, run.model);
        appendBatchLog(`task 등록 완료: ${taskId}`);

        await pollTask(taskId, {
            maxAttempts: BATCH_MAX_POLL_ATTEMPTS,
            interval: BATCH_POLL_INTERVAL_MS,
            onProgress: (n, status, progress) => {
                const tail = progress ? ` (${formatTaskProgress(progress)})` : '';
                appendBatchLog(`${phaseLabel} 폴링 ${n}차: ${status}${tail}`);
            },
        });

        const { raw, parsed, sameRaw } = await waitForExpectedBatchResultWithStaleConfirm(run, phaseTag, previousRaw, attemptId, {
            acceptSameRawWhenAlreadyValid: alreadyCompleted,
        });
        let acceptedParsed = parsed;
        const escapedRepair = tryNormalizeParsedEscapedControlTokens(run, phaseTag, acceptedParsed);
        if (escapedRepair) acceptedParsed = escapedRepair.parsed;

        let validation = validateParsedPhase(run, phaseTag, acceptedParsed);
        let repair = null;
        if (!validation.ok) {
            const extraRepair = tryRepairParsedPhase(run, phaseTag, acceptedParsed, validation);
            if (extraRepair) {
                acceptedParsed = extraRepair.parsed;
                validation = extraRepair.validation;
                repair = extraRepair;
            }
        }
        if (escapedRepair) repair = { metadata: mergePhaseRepairMetadata(escapedRepair, repair) };
        return { raw, parsed: acceptedParsed, validation, repair, sameRaw };
    }

    function handleBatchPhaseSuccess(run, phaseTag, phaseLabel, execution) {
        const { raw, parsed, validation, repair } = execution;
        if (execution.sameRaw) {
            appendBatchLog(`${phaseLabel} 재실행 결과가 기존 저장본과 동일해 기존 결과를 유지합니다.`, 'warn');
        }
        storePhaseResult(run, phaseTag, raw, parsed, validation, repair);
        appendBatchLog(
            `${phaseLabel} 검증: ${formatPhaseValidation(validation)}`,
            validation.ok ? 'success' : 'warn'
        );
        persistBatchRun(run);
        renderBatchRun();
        if (validation.ok) toast(`${phaseLabel} 완료`, 'success');
    }

    function buildBatchPhaseFailureIssue(phaseTag, error) {
        if (!error) return null;
        if (error.workflowCode === 'SAVED_RESULT_SHAPE_ERROR') {
            const issue = error.savedResultShapeIssue || {};
            return {
                kind: 'saved_result_shape',
                phaseTag,
                message: issue.message || error.message,
                details: Array.isArray(issue.details) ? issue.details : [],
                shapeSummary: error.savedResultShapeSummary || '',
                recommendation: issue.recommendation || '저장본 구조가 Phase 출력 계약과 맞지 않습니다. 같은 Phase를 재실행하거나 큰 배치라면 더 작은 범위로 나누어 재시도하세요.',
                updatedAt: new Date().toISOString(),
            };
        }
        if (error.workflowCode === 'PARSE_ERROR') {
            return {
                kind: 'saved_result_shape',
                phaseTag,
                message: '저장본 JSON 파싱에 실패했습니다.',
                details: [error.message],
                shapeSummary: '',
                recommendation: 'JSON/로그 탭에서 저장본 구조를 확인한 뒤 같은 Phase를 재실행하세요.',
                updatedAt: new Date().toISOString(),
            };
        }
        return null;
    }

    function handleBatchPhaseFailure(run, phaseTag, phaseLabel, error) {
        const statusByCode = {
            STALE_RESULT: 'stale',
            BEDROCK_READ_TIMEOUT: 'bedrock_timeout',
            MODEL_ENDPOINT_ERROR: 'model_endpoint_error',
            SAVED_RESULT_SHAPE_ERROR: 'failed',
            PARSE_ERROR: 'failed',
        };
        run.status = statusByCode[error.workflowCode] || 'failed';
        run.lastError = error.message;
        run.lastPhaseIssue = buildBatchPhaseFailureIssue(phaseTag, error);
        appendBatchLog(`${phaseLabel} 실패: ${error.message}`, 'error');
        persistBatchRun(run);
        renderBatchRun();
        toast(error.message, 'error', 5000);
    }

    async function onRunBatchPhase(phaseTag) {
        return withBatchLock(`phase ${phaseTag}`, async () => {
            const run = ensureBatchRun();
            const phaseLabel = phaseDisplayLabel(phaseTag);
            if (!validateBatchPhaseStart(run, phaseTag, phaseLabel)) return;
            if (!await confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel)) return;
            if (!await confirmBatchStorageOverwrite(run, phaseTag, phaseLabel)) return;
            if (!await confirmBatchOverridePreservation(run, phaseTag, phaseLabel)) return;

            try {
                prepareBatchPhaseRun(run, phaseTag);
                const execution = await executeBatchPhaseTask(run, phaseTag, phaseLabel);
                handleBatchPhaseSuccess(run, phaseTag, phaseLabel, execution);
            } catch (error) {
                handleBatchPhaseFailure(run, phaseTag, phaseLabel, error);
            }
        }); // withBatchLock
    }

    // refetch도 batch lock 안에서 처리해 phase 실행/다른 탭 refetch와 storage cell race를 막는다.
    async function onBatchRefetchResult() {
        return withBatchLock('refetch', async () => {
        const run = ensureBatchRun();
        if (!run.storageStringId || !run.lastExpectedPhase) {
            toast('다시 읽을 Phase 결과가 없습니다.', 'error');
            return;
        }

        try {
            appendBatchLog(`storageStringId ${run.storageStringId} 결과 다시 읽기 시작`);
            // refetch도 fail-closed로 처리한다.
            //   segment id 불일치/서버 오류로 seg=null이면 raw=''이 되어
            //   stale 검사를 우회하고 staleCandidates가 잘못 잡힐 수 있다.
            const { raw, fetchOk } = await fetchSavedResultSnapshot(run.storageStringId);
            if (!fetchOk) {
                throw makeWorkflowError('storage cell snapshot 조회 실패 — segment id 불일치 또는 서버 오류. 페이지 새로고침 후 재시도하세요.', 'SNAPSHOT_FAIL');
            }
            const savedIssue = classifySavedResult(raw);
            if (savedIssue) {
                throw makeWorkflowError(savedIssue.message, savedIssue.type);
            }

            let parsed = null;
            let parsedResult = null;
            if (run.lastExpectedPhase === PHASE_TAGS.PHASE1) {
                parsed = parseWorkflowJson(raw, run.lastExpectedPhase);
            } else {
                parsedResult = parseBatchPhaseOutput(raw, run.lastExpectedPhase, getBatchPhaseOutputParseContext(run, run.lastExpectedPhase));
                const tsvMalformedIssue = getTsvMalformedOnlyIssue(parsedResult);
                if (tsvMalformedIssue) {
                    throw makeWorkflowError(
                        formatTsvMalformedOnlyMessage(phaseDisplayLabel(run.lastExpectedPhase), tsvMalformedIssue),
                        'PARSE_ERROR',
                        { expectedPhase: run.lastExpectedPhase, batchOutputDiagnostics: parsedResult.diagnostics }
                    );
                }
                parsed = parsedResult.parsed;
            }
            const staleCandidates = [
                getRawForPhase(run, run.lastExpectedPhase),
                run.initialStorageRaw || '',
            ].filter(Boolean);
            if (staleCandidates.some(staleRaw => raw === staleRaw)) {
                throw makeWorkflowError('저장본이 이미 알고 있는 같은 phase 결과와 동일합니다. 새 결과 반영 여부를 확인할 수 없어 stale로 처리합니다.', 'STALE_RESULT');
            }
            const escapedRepair = tryNormalizeParsedEscapedControlTokens(run, run.lastExpectedPhase, parsed);
            if (escapedRepair) parsed = escapedRepair.parsed;
            const validation = validateParsedPhase(run, run.lastExpectedPhase, parsed);
            storePhaseResult(run, run.lastExpectedPhase, raw, parsed, validation, escapedRepair);
            appendBatchLog(
                `결과 다시 읽기 검증: ${formatPhaseValidation(validation)}`,
                validation.ok ? 'success' : 'warn'
            );
            persistBatchRun(run);
            renderBatchRun();
            toast('저장 결과를 다시 읽었습니다.', validation.ok ? 'success' : 'info');
        } catch (error) {
            const statusByCode = {
                STALE_RESULT: 'stale',
                BEDROCK_READ_TIMEOUT: 'bedrock_timeout',
                MODEL_ENDPOINT_ERROR: 'model_endpoint_error',
            };
            run.status = statusByCode[error.workflowCode] || 'failed';
            run.lastError = error.message;
            appendBatchLog(`결과 다시 읽기 실패: ${error.message}`, 'error');
            persistBatchRun(run);
            renderBatchRun();
            toast(error.message, 'error', 5000);
        }
        }); // withBatchLock
    }

    // ========================================================================
    // §18 모달 Show/Hide + 세그먼트 로드 + 자동 감지 폴링
    // ========================================================================
    let segmentWatcherId = null;
    // race 가드: 이전 watcher의 in-flight loadSegmentInfo()가 다음 watcher가 시작된 뒤
    // 늦게 도착해서 stale render를 트리거하는 것을 막기 위한 epoch.
    let segmentWatcherEpoch = 0n;
    function nextSegmentLifecycleToken(current) {
        const base = typeof current === 'bigint'
            ? current
            : BigInt(Number.isSafeInteger(current) ? current : 0);
        return base + 1n;
    }
    function nextSegmentWatcherEpoch() {
        segmentWatcherEpoch = nextSegmentLifecycleToken(segmentWatcherEpoch);
        return segmentWatcherEpoch;
    }
    const modalOpenMaintenanceState = {
        schemaChecked: false,
        backupRestoreChecked: false,
        lastPruneAt: 0,
    };

    async function runModalOpenMaintenance(now = Date.now()) {
        if (!modalOpenMaintenanceState.schemaChecked) {
            try { ensureSchemaVersion(); }
            catch (e) { console.warn('schema version 가드 실패', e); }
            finally { modalOpenMaintenanceState.schemaChecked = true; }
        }

        const shouldRunDailyPrune = !modalOpenMaintenanceState.lastPruneAt
            || (now - modalOpenMaintenanceState.lastPruneAt) >= MODAL_MAINTENANCE_INTERVAL_MS;
        if (shouldRunDailyPrune) {
            try { pruneCorruptedStorageQuarantine(); }
            catch (e) { dwarn('LS 손상 격리 정리 실패', e); }
        }

        if (!modalOpenMaintenanceState.backupRestoreChecked) {
            modalOpenMaintenanceState.backupRestoreChecked = true;
            try { await maybeRestoreFromBackup(); }
            catch (e) { dwarn('IDB 백업 복원 체크 실패', e); }
        }

        if (shouldRunDailyPrune) {
            try { pruneExpiredSessions(); }
            catch (e) { console.warn('세션 정리 실패', e); }
            modalOpenMaintenanceState.lastPruneAt = now;
        }
    }

    // 모달 열린 동안 세그먼트 변경 자동 감지
    function startSegmentWatcher() {
        stopSegmentWatcher();
        const myEpoch = nextSegmentWatcherEpoch();
        segmentWatcherId = setInterval(async () => {
            // 세대가 바뀌면 (다른 watcher가 시작) 조용히 종료
            if (myEpoch !== segmentWatcherEpoch) return;
            if (!modalEl || modalEl.style.display === 'none') {
                stopSegmentWatcher();
                return;
            }
            const newId = getCurrentStringId();
            if (newId && newId !== currentStringId) {
                dverbose(`세그먼트 변경 감지: ${currentStringId} → ${newId}`);
                const targetId = newId;
                currentStringId = targetId;
                try {
                    await loadSegmentInfo(targetId);
                    // 로드 완료 시점에서 epoch나 대상 세그먼트가 바뀌었으면
                    // 이 render는 stale이므로 버린다.
                    if (myEpoch !== segmentWatcherEpoch) return;
                    if (currentStringId !== targetId) return;
                    renderChatHistory();
                } catch (e) {
                    console.error('[TMS-WF] 세그먼트 자동 갱신 실패:', e);
                }
            }
        }, getStorageTuningValue('segmentPollIntervalMs'));
    }
    function stopSegmentWatcher() {
        if (segmentWatcherId) {
            clearInterval(segmentWatcherId);
            segmentWatcherId = null;
        }
        // 변경 세대를 올려 남아 있는 in-flight tick이 스스로 종료하도록 유도
        nextSegmentWatcherEpoch();
    }

    async function showModal() {
        const stringId = getCurrentStringId(true); // verbose: 모달 열 때는 로그 남김
        if (!stringId) {
            toast('현재 선택된 세그먼트를 찾지 못했습니다. 세그먼트를 먼저 클릭하세요.', 'error');
            return;
        }

        await runModalOpenMaintenance();

        currentStringId = stringId;

        const el = createModal();
        el.classList.remove('tw-hidden');
        el.style.display = 'flex';

        // 세그먼트 로드
        await loadSegmentInfo(stringId);

        // 세션 복원 — LS를 단일 source-of-truth로 강제 (다른 URL 메모리의 stale run 방지)
        renderChatHistory();
        syncBatchRunFromLs();
        setMainTab(currentMainTab);

        // 자동 감지 폴링 시작
        startSegmentWatcher();

        // 입력창 포커스
        if (currentMainTab === 'chat') {
            setTimeout(() => $('.tw-chat-input', el).focus(), 100);
        }
    }

    function hideModal() {
        if (modalEl) modalEl.style.display = 'none';
        stopSegmentWatcher();
    }

    function renderContextSection(label, valueHtml) {
        return `
<div class="tw-context-section">
    <div class="tw-context-label">${escapeHtml(label)}</div>
    <div class="tw-context-value">${valueHtml}</div>
</div>`;
    }

    function renderSegmentContext(seg, stringId) {
        const contextSections = [];
        contextSections.push(renderContextSection('원문', escapeHtml(seg.origin_string || '')));
        if (seg.char_limit && seg.char_limit > 0) {
            contextSections.push(renderContextSection('글자수 제한', `${Number(seg.char_limit) || 0}자`));
        }
        if (Array.isArray(seg.match_terms) && seg.match_terms.length) {
            const terms = seg.match_terms.map(t => {
                const s = t.trans?.['zh-Hans'] || t.trans?.zh || '?';
                const d = t.trans?.ko || '?';
                return `${escapeHtml(s)} → ${escapeHtml(d)}`;
            }).join('<br>');
            contextSections.push(renderContextSection(`용어집 (${seg.match_terms.length})`, terms));
        }
        if (seg.active_result?.result) {
            contextSections.push(renderContextSection('현재 번역', escapeHtml(seg.active_result.result)));
        }
        if (seg.context) {
            contextSections.push(renderContextSection('Context ID', escapeHtml(seg.context)));
        }

        // 배치 정보 (있을 때만 표시)
        const workState = getSegmentWorkState(stringId);
        if (workState.batch.hasPhase2 || workState.batch.hasRevision) {
            const lines = [];
            if (workState.batch.groupId) {
                lines.push(`<div><b>그룹:</b> ${escapeHtml(workState.batch.groupId)}</div>`);
            }
            if (workState.batch.phase2Text) {
                lines.push(`<div><b>Phase 2:</b> ${escapeHtml(workState.batch.phase2Text)}</div>`);
            }
            if (workState.batch.hasRevision) {
                if (workState.batch.changed && workState.batch.revisionText) {
                    const reasons = workState.batch.reasons.length
                        ? ` <span class="tw-muted">(${escapeHtml(workState.batch.reasons.join(', '))})</span>`
                        : '';
                    lines.push(`<div><b>Phase 3:</b> ${escapeHtml(workState.batch.revisionText)}${reasons}</div>`);
                } else {
                    lines.push('<div><b>Phase 3:</b> <span class="tw-muted">유지 (Phase 2 그대로)</span></div>');
                }
            }
            contextSections.push(renderContextSection('📦 배치 결과', lines.join('')));
        }
        return contextSections.join('');
    }

    async function loadSegmentInfo(stringId) {
        // 빠른 세그먼트 전환 시 동시 로드 race 방지.
        //   token + stringId 둘 다 검증해야 같은 세그먼트로 빠르게 다시 들어왔을 때도 안전.
        // 진입 시 currentSegment를 즉시 비워 이전 세그먼트가 잘못 남는 걸 막는다.
        //   이전에는 fetchSegmentDetail 실패 시 currentSegment가 이전 값으로 유지되어
        //   onSend에서 (새 stringId + 이전 segment) 조합 snapshot이 생길 수 있었다.
        const token = nextSegmentLifecycleToken(loadSegmentInfo._token);
        loadSegmentInfo._token = token;
        currentSegment = null;
        const infoEl = $('.tw-seg-info', modalEl);
        const contentEl = $('.tw-context-content', modalEl);
        infoEl.textContent = `#${stringId} 정보 로딩 중…`;
        contentEl.innerHTML = '<span class="tw-muted">로딩 중…</span>';

        try {
            const seg = await fetchSegmentDetail(stringId);
            if (token !== loadSegmentInfo._token || stringId !== currentStringId) {
                dverbose('loadSegmentInfo stale 폐기', { stringId, current: currentStringId });
                return;
            }
            if (!seg) {
                contentEl.innerHTML = '<span class="tw-muted">세그먼트 정보를 불러오지 못했습니다.</span>';
                return;
            }
            currentSegment = seg;

            infoEl.textContent = `#${stringId} · ${seg.context || '—'} · ${seg.file_name || ''}`;

            contentEl.innerHTML = renderSegmentContext(seg, stringId);
        } catch (e) {
            if (token !== loadSegmentInfo._token) return;
            contentEl.innerHTML = `<span class="tw-muted">오류: ${escapeHtml(e.message)}</span>`;
        }
    }
    loadSegmentInfo._token = 0n;

    // ========================================================================
    // §19 채팅 흐름
    // ========================================================================
    function createChatRunIdTag(runId) {
        const tag = document.createElement('a');
        tag.className = 'tw-chat-runid-tag';
        tag.href = '#';
        tag.dataset.runId = String(runId);
        tag.title = 'review 탭에서 이 run을 활성화하고 해당 행으로 점프';
        tag.textContent = ` (run ${runId})`;
        return tag;
    }

    function appendBatchSeedMessage(runId) {
        const sysMsg = appendMessage('system', '');
        const contentEl = $('.tw-msg-content', sysMsg);
        if (!contentEl) return sysMsg;
        contentEl.textContent = '';
        contentEl.appendChild(document.createTextNode('📦 배치 결과로 시드됨'));
        if (runId) contentEl.appendChild(createChatRunIdTag(runId));
        contentEl.appendChild(document.createTextNode(' — 아래 후보를 출발점으로 요청을 입력하세요.'));
        return sysMsg;
    }

    function renderChatHistory() {
        const messagesEl = $('.tw-chat-messages', modalEl);
        const session = getSession(currentStringId);
        messagesEl.innerHTML = '';

        // batch import 시드 배지 노출
        // runId가 있으면 클릭 가능한 태그로 표시해 review 탭으로 점프할 수 있게 한다.
        if (session.system && session.source === 'batch_import') {
            const runId = session.importedFromRunId || '';
            appendBatchSeedMessage(runId);
        }

        if (!session.messages.length) {
            appendMessage('system', '새 세션입니다. 번역 요청을 입력하세요.');
        } else {
            session.messages.forEach(m => appendMessage(m.role, m.content));
        }

        updateAdoptButton(session);
    }

    function appendMessage(role, content) {
        const messagesEl = $('.tw-chat-messages', modalEl);
        const msg = document.createElement('div');
        msg.className = `tw-msg tw-msg-${role}`;
        const label = role === 'user' ? '나' : role === 'ai' ? 'AI' : '';
        // AI 메시지마다 인라인 적용/복사 액션 부착
        // "✓ override 굳히기"는 채팅 결과를 현재 run의 review override로 반영한다.
        const actions = role === 'ai'
            ? `<div class="tw-msg-actions">
    <button type="button" class="tw-msg-action tw-msg-action-apply" title="이 결과를 현재 세그먼트 textarea에 적용">✓ 셀로 적용</button>
    <button type="button" class="tw-msg-action tw-msg-action-override" title="이 결과를 현재 run의 최종 후보 override로 저장 (결과 검토에 반영)">✓ override 굳히기</button>
    <button type="button" class="tw-msg-action tw-msg-action-copy" title="이 결과를 클립보드로 복사">📋 복사</button>
</div>`
            : '';
        msg.innerHTML = `
${label ? `<div class="tw-msg-role">${label}</div>` : ''}
<div class="tw-msg-content">${escapeHtml(content)}</div>${actions}`;
        messagesEl.appendChild(msg);
        messagesEl.scrollTop = messagesEl.scrollHeight;
        return msg;
    }

    function isModalOwnedNode(node) {
        return !!(node && modalEl && typeof modalEl.contains === 'function' && modalEl.contains(node));
    }

    function isChatProgressMessageConnected(msgEl) {
        return isModalOwnedNode(msgEl);
    }

    function updateProgressMessage(msgEl, text) {
        if (!isChatProgressMessageConnected(msgEl)) return false;
        const content = $('.tw-msg-content', msgEl);
        if (!content) return false;
        content.textContent = text;
        return true;
    }

    function markChatResponseUnsaved(msgEl) {
        if (!isChatProgressMessageConnected(msgEl)) return false;
        msgEl.classList.add('tw-msg-unsaved');
        msgEl.dataset.unsaved = '1';
        msgEl.title = '대화 이력 저장 실패: 이 응답은 새로고침 후 사라질 수 있습니다. 복사하거나 다시 시도하세요.';
        if (!$('.tw-msg-unsaved-note', msgEl)) {
            const note = document.createElement('div');
            note.className = 'tw-msg-unsaved-note';
            note.textContent = '저장 실패 — 새로고침 전 복사하거나 다시 시도하세요.';
            const actions = $('.tw-msg-actions', msgEl);
            msgEl.insertBefore(note, actions || null);
        }
        return true;
    }

    function updateAdoptButton(session) {
        const btn = $('.tw-btn-adopt', modalEl);
        // 마지막 메시지가 AI이면 활성화
        const last = session.messages[session.messages.length - 1];
        btn.disabled = !(last && last.role === 'ai');
    }

    async function onSend() {
        const input = $('.tw-chat-input', modalEl);
        const userMessage = input.value.trim();
        if (!userMessage) return;
        if (!currentStringId || !currentSegment) {
            toast('세그먼트 정보가 없습니다.', 'error');
            return;
        }

        // 진입 시점의 stringId/segment를 즉시 snapshot으로 고정.
        //   currentStringId/currentSegment는 watcher(L6684)가 0.5s마다 갱신하므로
        //   await 경계를 넘으면 다른 세그먼트의 결과가 원래 세그먼트로 잘못 저장될 수 있다.
        //   이후 모든 in-flight 참조는 request* 만 사용한다.
        // currentSegment의 속 아이디와 currentStringId가 일치하는지 재확인.
        const requestStringId = currentStringId;
        const requestSegment = currentSegment;
        const segId = normalizeId(requestSegment?.id || requestSegment?.string_id);
        if (!segId) {
            toast('세그먼트 ID를 확인하지 못했습니다. 세그먼트를 다시 선택하세요.', 'error');
            return;
        }
        if (segId && segId !== normalizeId(requestStringId)) {
            toast('세그먼트 정보와 stringId가 일치하지 않습니다. 잠시 후 다시 시도하세요.', 'error');
            return;
        }

        const sendBtn = $('.tw-btn-send', modalEl);
        sendBtn.disabled = true;

        // 사용자 메시지 추가
        const session = getSession(requestStringId);
        session.messages.push({ role: 'user', content: userMessage });
        const userSessionSaved = setSession(requestStringId, session);
        if (!userSessionSaved) {
            toast('대화 이력 저장 실패 — 입력은 보존했습니다. localStorage 용량 또는 권한을 확인하세요.', 'error');
            if (isModalOwnedNode(sendBtn)) sendBtn.disabled = false;
            return;
        }
        appendMessage('user', userMessage);
        input.value = '';

        // AI 진행 메시지
        const progressMsg = appendMessage('ai', '⏳ 요청 전송 중…');
        progressMsg.classList.add('tw-msg-progress');

        try {
            // 프롬프트 조립
            const activePrompt = getActivePrompt();
            const systemPrompt = activePrompt?.content || '';
            const segmentCtx = buildSegmentContext(requestSegment);

            // 대화 이력은 방금 추가한 user를 제외하고 과거만
            const history = session.messages.slice(0, -1);
            const prefixPrompt = buildPrefixPrompt(systemPrompt, segmentCtx, history, userMessage, session.system || null, {
                isWorkflowMode: false,
            });

            // 운영 중 원문/대화/프롬프트가 콘솔에 그대로 남는 걸 막는다.
            //   verbose 레벨일 때만 전체 본문 출력, 그 외에는 길이/마스킹 요약만.
            // banner/log prompt 노출은 이 사이트의 원문 노출 가능 지점이라 LOG_RANK>=4 가드로 보호한다.
            if (LOG_RANK >= 4) {
                console.groupCollapsed('[TMS Workflow] prefix_prompt 전송');
                console.log(prefixPrompt);
                console.groupEnd();
            } else {
                dinfo('prefix_prompt 전송', maskSensitive(prefixPrompt));
            }

            // API 호출
            const { projectId } = getUrlParams();
            const model = getSelectedModel();

            updateProgressMessage(progressMsg, '⏳ 작업 등록 중…');
            const taskId = await callPrefixPromptTran(projectId, requestStringId, prefixPrompt, model);

            updateProgressMessage(progressMsg, '⏳ 처리 중… (5초 간격 폴링)');
            await pollTask(taskId, {
                onProgress: (n, status, progress) => {
                    const tail = progress ? ` — ${formatTaskProgress(progress)}` : '';
                    updateProgressMessage(progressMsg, `⏳ 처리 중… [${n}차] ${status}${tail}`);
                },
            });

            updateProgressMessage(progressMsg, '⏳ 결과 조회 중…');
            const resultSnapshot = await fetchActiveResultSnapshot(requestStringId);
            if (!resultSnapshot.fetchOk) {
                throw new Error(`결과 조회 실패: 세그먼트 ${requestStringId}를 API에서 확인하지 못했습니다.`);
            }
            const rawResult = resultSnapshot.result;
            const result = sanitizeChatTranslation(rawResult);
            if (rawResult && result !== rawResult) {
                dverbose('sanitize:', { before: rawResult, after: result });
            }

            if (!result) {
                updateProgressMessage(progressMsg, '⚠️ 결과가 비어있습니다. 세그먼트 상태를 확인하세요.');
                if (isChatProgressMessageConnected(progressMsg)) {
                    progressMsg.classList.remove('tw-msg-progress');
                }
                return;
            }

            // 결과 메시지로 교체
            if (isChatProgressMessageConnected(progressMsg)) {
                progressMsg.classList.remove('tw-msg-progress');
                $('.tw-msg-content', progressMsg).textContent = result;
            }

            // 세션을 재로딩해서 push — 그 사이에 사용자가
            //   같은 세그먼트에 새 메시지를 더 쌓았을 수 있으므로. (sendBtn은 한 번에 하나만
            //   돌아가지만, 외부 경로—batch chat seed/import—로 세션이 변경될 수 있음)
            const freshSession = getSession(requestStringId);
            freshSession.messages.push({ role: 'ai', content: result });
            const aiSessionSaved = setSession(requestStringId, freshSession);
            if (!aiSessionSaved) {
                markChatResponseUnsaved(progressMsg);
                toast('AI 응답은 받았지만 대화 이력 저장에 실패했습니다. 새로고침 전 복사하거나 다시 시도하세요.', 'warn');
            }

            // UI/segment 변경은 still 같은 세그먼트일 때만.
            //   세그먼트가 바뀐 경우는 저장만 하고 UI 갱신/segment mutation 생략.
            if (currentStringId === requestStringId) {
                requestSegment.active_result = { ...requestSegment.active_result, result };
                loadSegmentInfo(requestStringId);
                updateAdoptButton(freshSession);
            } else if (aiSessionSaved) {
                try { toast(`다른 세그먼트(${requestStringId})의 결과가 도착해 세션에 저장만 했습니다.`, 'info'); } catch (_) {}
                dinfo('onSend: segment changed during await — store only', { requested: requestStringId, current: currentStringId });
            } else {
                try { toast(`다른 세그먼트(${requestStringId})의 결과가 도착했지만 세션 저장에 실패했습니다.`, 'warn'); } catch (_) {}
                dwarn('onSend: segment changed during await and session save failed', { requested: requestStringId, current: currentStringId });
            }
        } catch (e) {
            if (isChatProgressMessageConnected(progressMsg)) {
                progressMsg.classList.remove('tw-msg-progress');
                $('.tw-msg-content', progressMsg).textContent = `❌ 오류: ${e.message}`;
            }
            console.error('[TMS Workflow]', e);
        } finally {
            if (isModalOwnedNode(sendBtn)) sendBtn.disabled = false;
        }
    }

    async function onResetSession() {
        if (!currentStringId) return;
        const ok = await twConfirm({
            title: '대화 이력 초기화',
            message: '현재 세그먼트의 대화 이력을 초기화하시겠습니까?\n(번역 자체는 삭제되지 않습니다)',
            danger: true,
        });
        if (!ok) return;
        clearSession(currentStringId);
        renderChatHistory();
        toast('세션 초기화됨', 'success');
    }

    // AI 메시지 인라인 액션 (셀로 적용 / 복사)
    function onChatMessageAction(e) {
        // runId 태그 클릭 → review 탭 점프
        const runTag = e.target.closest('.tw-chat-runid-tag');
        if (runTag) {
            e.preventDefault();
            const runId = runTag.dataset.runId;
            if (!runId) return;
            const runs = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
            if (!runs[runId]) {
                toast(`run ${runId} 가 더 이상 존재하지 않습니다 (삭제됨/만료)`, 'warn');
                return;
            }
            try {
                if (getActiveBatchRunId() !== runId) {
                    setActiveBatchRunId(runId);
                    syncBatchRunFromLs();
                }
                setMainTab('review');
                // 해당 행으로 스크롤 + flash
                const targetId = currentStringId;
                if (targetId) {
                    setTimeout(() => {
                        try { renderReviewTable._pendingFlush && renderReviewTable._pendingFlush(); } catch {}
                        const safe = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(String(targetId)) : String(targetId);
                        const row = $(`.tw-review-row[data-row-id="${safe}"]`, modalEl);
                        if (row) {
                            row.scrollIntoView({ block: 'center', behavior: 'smooth' });
                            row.classList.add('tw-review-row-flash');
                            setTimeout(() => row.classList.remove('tw-review-row-flash'), 1500);
                            row.focus();
                        }
                    }, 50);
                }
            } catch (err) {
                derror('runId 태그 점프 실패', err);
                toast('점프 실패: ' + err.message, 'error');
            }
            return;
        }

        const btn = e.target.closest('.tw-msg-action');
        if (!btn) return;
        const msgEl = btn.closest('.tw-msg');
        if (!msgEl || !msgEl.classList.contains('tw-msg-ai')) return;
        if (msgEl.classList.contains('tw-msg-progress')) return;
        const contentEl = $('.tw-msg-content', msgEl);
        const text = contentEl ? contentEl.textContent : '';
        if (!text) return;
        // 클릭 시점의 세그먼트 ID를 고정한다. 이후 watcher가 currentStringId를 바꿔도
        // 이 action은 사용자가 누른 메시지가 보이던 세그먼트 기준으로 처리한다.
        const actionStringId = currentStringId;

        if (btn.classList.contains('tw-msg-action-copy')) {
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(text).then(
                    () => toast('복사했습니다.', 'success'),
                    () => toast('클립보드 복사 실패', 'error'),
                );
            } else {
                toast('이 환경에서는 클립보드를 사용할 수 없습니다.', 'error');
            }
            return;
        }

        // override로 굳히기 — chat 결과를 review override에 영속 반영
        if (btn.classList.contains('tw-msg-action-override')) {
            if (!actionStringId) {
                toast('현재 세그먼트 ID를 알 수 없습니다.', 'error');
                return;
            }
            const session = getSession(actionStringId);
            // 우선순위: session.importedFromRunId (배치 시드된 경우) → 활성 batch run
            const runId = session.importedFromRunId || getActiveBatchRunId();
            if (!runId) {
                toast('현재 활성 batch run이 없어 override로 굳힐 수 없습니다.', 'warn');
                return;
            }
            // run에 해당 stringId가 실제로 존재하는지 검증.
            //   없으면 review 표에도 안 나타나고 후일 혼동의 원인이 됨.
            // translations는 배열이다. hasOwnProperty(array, '12345')는
            //   id가 배열 index와 우연히 일치할 때만 true라 실제 segment id(큰 숫자)는
            //   항상 false. 유효한 세그먼트이어도 거절되는 버그였다.
            //   배열을 순회하며 normalizeId로 비교해야 올바르다.
            try {
                const runs = loadBatchRuns();
                const run = runs[runId];
                const translations = run?.phase2?.parsed?.translations || [];
                const targetId = normalizeId(actionStringId);
                const has = Array.isArray(translations) && translations.some(it => normalizeId(it?.id) === targetId);
                if (!has) {
                    toast(`run ${runId}에 세그먼트 ${actionStringId}가 없어 override로 굳힐 수 없습니다.`, 'warn');
                    return;
                }
            } catch (e) { dwarn('override gate 검증 실패', e); }
            try {
                if (!setReviewOverride(runId, actionStringId, text)) {
                    throw new Error('localStorage 저장 실패 — 용량 또는 권한을 확인하세요.');
                }
                toast(`override로 굳혔습니다 (run ${runId})`, 'success');
                // review 탭이 열려 있으면 즉시 갱신
                if (currentMainTab === 'review') {
                    try { renderReviewTable(); } catch {}
                }
            } catch (err) {
                derror('override 굳히기 실패', err);
                toast('override 저장 실패: ' + err.message, 'error');
            }
            return;
        }

        if (btn.classList.contains('tw-msg-action-apply')) {
            if (!actionStringId) {
                toast('현재 세그먼트 ID를 알 수 없습니다.', 'error');
                return;
            }
            // apply 경로는 strict lookup — 활성 item / focused fallback 수용 안 함.
            const textarea = findTranslationTextareaStrict(actionStringId);
            if (!textarea) {
                toast('번역 입력창을 찾지 못했습니다. 세그먼트를 먼저 클릭하세요.', 'error');
                if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(text).then(
                        () => toast('대신 클립보드에 복사했습니다.', 'info'),
                    );
                }
                return;
            }
            try {
                injectTextareaValue(textarea, text);
                try { clearAppliedFromBatch(actionStringId); } catch (err) { /* noop */ }
                toast('이 결과를 셀에 적용했습니다.', 'success');
            } catch (err) {
                console.error('[TMS-WF] inline apply 실패:', err);
                toast('적용 실패: ' + err.message, 'error');
            }
        }
    }

    function onAdoptTranslation() {
        const requestStringId = currentStringId;
        if (!requestStringId) {
            toast('현재 세그먼트 ID를 알 수 없습니다.', 'error');
            return;
        }
        const session = getSession(requestStringId);
        const last = session.messages[session.messages.length - 1];
        if (!last || last.role !== 'ai') {
            toast('AI 응답이 없어 채택할 번역이 없습니다.', 'error');
            return;
        }

        const translation = last.content;

        // 번역 입력 textarea 찾기
        // adopt 경로도 strict lookup으로 일점 수행.
        const textarea = findTranslationTextareaStrict(requestStringId);
        if (!textarea) {
            // 원인: 사용자가 해당 세그먼트 UI를 열지 않은 상태
            toast('번역 입력창을 찾지 못했습니다. 세그먼트를 먼저 클릭하세요.', 'error');
            console.warn('[TMS-WF] 번역 입력창 탐색 실패. 시도한 전략:',
                TRANSLATION_TEXTAREA_HINTS);
            // 대안: 클립보드에 복사
            if (navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(translation).then(() => {
                    toast('대신 클립보드에 복사했습니다.', 'info');
                });
            }
            return;
        }

        // 값 주입
        try {
            injectTextareaValue(textarea, translation);
            // chat에서 채택한 순간 출처가 batch→chat으로 전환되므로 applied 기록 제거
            try { clearAppliedFromBatch(requestStringId); } catch (err) { console.warn('[TMS-WF] applied 기록 제거 실패', err); }
            toast('번역 입력창에 채웠습니다. 확인 후 저장하세요.', 'success');
            dverbose('textarea 주입 완료:', translation.slice(0, 50) + '...');
            hideModal();
        } catch (e) {
            console.error('[TMS-WF] textarea 주입 실패:', e);
            toast('번역 주입 실패: ' + e.message, 'error');
        }
    }

    // ========================================================================
    // §20 시스템 프롬프트 설정 패널
    // ========================================================================
    function attachSettingsTabHandlers(overlay, options) {
        const { tabButtons, promptsTab, categoriesTab, sessionsTab, refreshSessions, refreshCategories } = options;
        tabButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                tabButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                const tab = btn.dataset.tab;
                promptsTab.style.display = tab === 'prompts' ? 'flex' : 'none';
                if (categoriesTab) categoriesTab.style.display = tab === 'categories' ? 'flex' : 'none';
                sessionsTab.style.display = tab === 'sessions' ? 'flex' : 'none';
                if (tab === 'sessions') refreshSessions();
                if (tab === 'categories') refreshCategories();
            });
        });
    }

    function showSettingsPanel() {
        if ($('.tw-settings-overlay', modalEl)) return;

        const storageTuning = loadStorageTuning();
        const retentionPolicyTitle = `최근 ${storageTuning.batchRunsLimit}개를 제외하고 ${storageTuning.batchRunMaxAgeDays}일 초과된 완료 run을 정리 (활성/실행중 run은 보호)`;
        const overlay = document.createElement('div');
        overlay.className = 'tw-settings-overlay';
        overlay.innerHTML = `
<div class="tw-settings-panel">
    <div class="tw-settings-header">
        <span class="tw-settings-header-title">⚙️ 설정</span>
        <div class="tw-settings-tabs">
            <button class="tw-settings-tab active" data-tab="prompts">📝 시스템 프롬프트</button>
            <button class="tw-settings-tab" data-tab="categories">🎨 카테고리 가이드라인</button>
            <button class="tw-settings-tab" data-tab="sessions">🧰 워크스페이스</button>
        </div>
        <button class="tw-btn tw-btn-ghost tw-btn-settings-close">닫기</button>
    </div>
    <div class="tw-settings-content tw-settings-tab-prompts">
        <div class="tw-settings-prompt-body">
            <div class="tw-settings-list"></div>
            <div class="tw-settings-editor">
                <div class="tw-prompt-header-row">
                    <input type="text" class="tw-prompt-name" placeholder="프롬프트 이름">
                    <button class="tw-btn tw-btn-ghost tw-btn-settings-new">+ 새 프롬프트</button>
                </div>
                <textarea class="tw-prompt-content" placeholder="시스템 프롬프트 내용을 입력하세요 (예: v3.1 프롬프트)"></textarea>
                <div class="tw-settings-buttons">
                    <button class="tw-btn tw-btn-ghost tw-btn-settings-delete">🗑️ 삭제</button>
                    <button class="tw-btn tw-btn-primary tw-btn-settings-save" style="margin-left:auto">💾 저장</button>
                </div>
            </div>
        </div>
    </div>
    <div class="tw-settings-content tw-settings-tab-categories" style="display:none; flex-direction:column; gap:10px; overflow-y:auto; min-height:0; padding-right:6px;">
        <!-- Phase 프롬프트 슬롯 (3개). 비어 있으면 기존 chat 프롬프트로 폴백. -->
        <div class="tw-phase-prompts-section">
            <div class="tw-stat-title">📝 Phase 프롬프트 (3 슬롯)</div>
            <div class="tw-stat-hint" style="margin-bottom:6px;">
                💡 각 Phase에 보낼 시스템 프롬프트 본문입니다. 슬롯이 비어 있으면 기존 시스템 프롬프트 탭의 활성 프롬프트로 폴백합니다.<br>
                내부 데이터 키: <code>phase1 / phase2 / phase3</code>.
            </div>
            <div class="tw-phase-prompts-list"></div>
        </div>
        <div class="tw-phase-prompts-divider"></div>
        <div class="tw-stat-title">🏷️ 카테고리 가이드라인 (22 슬롯)</div>
        <div class="tw-category-toolbar">
            <label class="tw-category-master-toggle" title="끄면 Phase 2/3 프롬프트에 카테고리 가이드라인 블록이 주입되지 않습니다.">
                <input type="checkbox" class="tw-category-enable-toggle" checked>
                <span class="tw-category-enable-text">⚡ 카테고리 가이드라인 주입 활성</span>
            </label>
            <div class="tw-category-stats">
                <span class="tw-summary-chip tw-summary-chip-info tw-category-chip-filled">채워짐 0/22</span>
                <span class="tw-summary-chip tw-summary-chip-ok tw-category-chip-active">활성 0</span>
            </div>
            <div class="tw-category-actions">
                <input type="search" class="tw-category-search" placeholder="🔍 카테고리 이름 검색…" />
            </div>
        </div>
        <!-- Phase별 토큰/글자수 라이브 미터 (현재 활성 카테고리 + 슬롯 본문 + Frame 합산 추정치) -->
        <div class="tw-category-token-meter">
            <span class="tw-token-meter-label">📊 다음 호출 추정치 (자):</span>
            <span class="tw-token-meter-cell" data-phase="phase1">P1 <b class="tw-token-meter-val">–</b></span>
            <span class="tw-token-meter-cell" data-phase="phase2">P2 <b class="tw-token-meter-val">–</b></span>
            <span class="tw-token-meter-cell" data-phase="phase3">P3 <b class="tw-token-meter-val">–</b></span>
        </div>
        <div class="tw-stat-hint tw-category-disabled-banner" style="display:none;">
            ⚠ 카테고리 가이드라인 주입이 <b>꺼져 있습니다</b>. Phase 2/3 프롬프트에 본문이 추가되지 않습니다.
        </div>
        <div class="tw-stat-hint" style="margin-bottom:4px;">
            💡 Phase 1 분석에서 활성으로 분류된 카테고리는 <b>컬러 테두리</b>로 표시됩니다. 카드를 클릭하면 본문 편집 패널이 열립니다.<br>
            카테고리 0(공통)은 항상 활성으로 취급됩니다.
        </div>
        <div class="tw-category-list"></div>
    </div>
    <div class="tw-settings-content tw-settings-tab-sessions" style="display:none; flex-direction:column; gap:16px; overflow-y:auto; min-height:0; padding-right:6px;">
        <div class="tw-session-stats">
            <div class="tw-stat-title">📊 저장 현황</div>
            <div class="tw-stat-body"></div>
        </div>
        <div class="tw-session-actions">
            <div class="tw-stat-title">🧹 채팅 세션 관리</div>
            <div class="tw-session-buttons">
                <button class="tw-btn tw-btn-ghost tw-btn-session-prune">
                    🗓️ <span data-tuning-label="sessionTtlDays">${storageTuning.sessionTtlDays}</span>일 이상 된 세션 정리
                </button>
                <button class="tw-btn tw-btn-danger tw-btn-session-clear-all">
                    ⚠️ 모든 세션 삭제
                </button>
            </div>
            <div class="tw-stat-hint">💡 세션만 영향받고 시스템 프롬프트는 보존됩니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-runs-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">🧪 Batch Run 관리</div>
                <div class="tw-ws-section-head-actions">
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-runs-prune" title="${escapeHtml(retentionPolicyTitle)}">🧹 오래된 run 정리</button>
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-runs-refresh" title="목록 갱신">🔄</button>
                </div>
            </div>
            <div class="tw-ws-runs-body"></div>
            <div class="tw-stat-hint">💡 활성 run은 좌측에 초록 줄로 표시됩니다. 정리 시 짝 override + 고아 importedFromRunId가 함께 정리됩니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-overrides-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">✂ Override 관리</div>
                <div class="tw-ws-section-head-actions">
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-overrides-prune" title="고아 override (run이 없는 항목) 일괄 삭제">🧹 고아 override 정리</button>
                </div>
            </div>
            <div class="tw-ws-overrides-body"></div>
            <div class="tw-stat-hint">💡 override는 사용자가 review 패널에서 직접 수정한 최종 후보입니다. run이 삭제되면 자동 정리되지 않습니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-slots-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">💾 IDB 자동 백업 슬롯</div>
                <div class="tw-ws-section-head-actions">
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-slots-snapshot" title="지금 즉시 IDB에 백업 1회 강제 저장">📸 지금 백업</button>
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-slots-refresh" title="목록 갱신">🔄</button>
                </div>
            </div>
            <div class="tw-ws-slots-body"></div>
            <div class="tw-stat-hint">💡 ${BACKUP_SLOT_COUNT}칸 ring buffer. override ${OVERRIDE_BACKUP_THRESHOLD}회마다 / 세션 저장 ${storageTuning.sessionBackupThreshold}회마다 / Phase 3 완료 시 자동 저장됩니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-tuning-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">⚙️ 보관 · 성능 설정</div>
                <div class="tw-ws-section-head-actions">
                    <button class="tw-btn tw-btn-ghost tw-btn-storage-tuning-reset" title="기본값으로 되돌리기">↩ 기본값</button>
                    <button class="tw-btn tw-btn-primary tw-btn-storage-tuning-save" title="설정 저장">💾 저장</button>
                </div>
            </div>
            <div class="tw-ws-tuning-grid">
                <label>세션 TTL(일)<input type="number" min="1" max="365" step="1" data-tuning-key="sessionTtlDays" value="${storageTuning.sessionTtlDays}"></label>
                <label>보관 run 수<input type="number" min="3" max="100" step="1" data-tuning-key="batchRunsLimit" value="${storageTuning.batchRunsLimit}"></label>
                <label>오래된 run 기준(일)<input type="number" min="1" max="365" step="1" data-tuning-key="batchRunMaxAgeDays" value="${storageTuning.batchRunMaxAgeDays}"></label>
                <label>세그먼트 감지(ms)<input type="number" min="250" max="5000" step="50" data-tuning-key="segmentPollIntervalMs" value="${storageTuning.segmentPollIntervalMs}"></label>
                <label>세션 백업 주기<input type="number" min="5" max="500" step="1" data-tuning-key="sessionBackupThreshold" value="${storageTuning.sessionBackupThreshold}"></label>
            </div>
            <div class="tw-stat-hint">💡 저장 즉시 적용됩니다. 세그먼트 감지 간격은 값이 작을수록 빠르지만 페이지 부담이 커집니다.</div>
        </div>
        <div class="tw-session-actions">
            <div class="tw-stat-title">📦 백업 · 복원</div>
            <div class="tw-ws-export-matrix" data-role="export-matrix">
                <label><input type="checkbox" data-export-key="sessions" checked> 💬 세션 <span class="tw-ws-matrix-count" data-count="sessions"></span></label>
                <label><input type="checkbox" data-export-key="prompts"> 📝 프롬프트 (제목만) <span class="tw-ws-matrix-count" data-count="prompts"></span></label>
                <label title="프롬프트 본문까지 원본 포함. 공유/다른 기기로 이동 시 노출 주의."><input type="checkbox" data-export-key="promptContent"> ⚠ 프롬프트 본문 포함 (raw)</label>
                <label><input type="checkbox" data-export-key="categoryGuidelines"> 🎨 카테고리 가이드라인 <span class="tw-ws-matrix-count" data-count="categoryGuidelines"></span></label>
                <label><input type="checkbox" data-export-key="batchRuns"> 🧪 Batch Run <span class="tw-ws-matrix-count" data-count="batchRuns"></span></label>
                <label><input type="checkbox" data-export-key="overrides"> ✂ Override <span class="tw-ws-matrix-count" data-count="overrides"></span></label>
                <label title="batch run의 무거운 raw segment 제외 (권장)"><input type="checkbox" data-export-key="stripRaw" checked> raw segment 제외</label>
            </div>
            <div class="tw-session-buttons">
                <button class="tw-btn tw-btn-primary tw-btn-export-selected" title="위에서 체크된 항목만 한 파일로 백업">📤 선택 항목 백업</button>
                <button class="tw-btn tw-btn-ghost tw-btn-export-preset" data-preset="sessions">세션만</button>
                <button class="tw-btn tw-btn-ghost tw-btn-export-preset" data-preset="sessions+prompts">세션+프롬프트</button>
                <button class="tw-btn tw-btn-ghost tw-btn-export-preset" data-preset="workspace">워크스페이스 전체</button>
                <button class="tw-btn tw-btn-ghost tw-btn-session-import">📥 JSON에서 복원</button>
            </div>
            <div class="tw-stat-hint">💡 프리셋 버튼은 체크박스를 자동으로 맞추기만 하므로 다시 한 번 [📤 선택 항목 백업]을 눌러 다운로드하세요. 복원은 항목별 신규/덮어쓸/동일 카운트를 미리 보여줍니다.</div>
            <input type="file" class="tw-session-import-file" accept=".json,application/json" style="display:none">
        </div>
        <div class="tw-session-actions tw-ws-activity-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">📜 Activity / 감사 로그</div>
                <div class="tw-ws-section-head-actions">
                    <span class="tw-ws-log-controls" data-role="log-level-controls">
                        <span style="color:#777;font-size:11px;margin-right:4px">콘솔:</span>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="silent">silent</button>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="error">error</button>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="warn">warn</button>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="info">info</button>
                        <button type="button" class="tw-ws-log-btn tw-btn-ws-log-level" data-level="verbose">verbose</button>
                    </span>
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-activity-refresh" title="갱신">🔄</button>
                    <button class="tw-btn tw-btn-ghost tw-btn-ws-activity-clear" title="감사 로그 비우기">🗑 비우기</button>
                </div>
            </div>
            <div class="tw-ws-activity-body"></div>
            <div class="tw-stat-hint">💡 최근 ${ACTIVITY_RING_CAP}건의 워크스페이스 변경 이력 (백업·복원·정리·초기화). 콘솔 로그 레벨은 즉시 적용됩니다.</div>
        </div>
        <div class="tw-session-actions tw-ws-danger-section">
            <div class="tw-ws-section-head">
                <div class="tw-stat-title">🚨 위험 영역</div>
            </div>
            <div class="tw-ws-danger-buttons">
                <button class="tw-btn tw-btn-danger-zone tw-btn-ws-danger-reset" title="초기화 전 백업 성공 확인 후 진행">🚨 워크스페이스 초기화</button>
                <button class="tw-btn tw-btn-danger-zone tw-btn-ws-danger-reset-full" title="초기화 전 백업 성공 확인 후 진행">🚨 전체 초기화 (프롬프트 포함)</button>
            </div>
            <div class="tw-stat-hint">💡 초기화 전에 IDB 슬롯 백업을 먼저 만들고, 성공이 확인된 뒤에만 초기화를 진행합니다. 백업 슬롯 카드의 [♻ 복원] 으로 되돌릴 수 있습니다.</div>
        </div>
        <div class="tw-session-info">
            <div class="tw-stat-title">ℹ️ 자동 정리 정책</div>
            <div class="tw-session-info-body">
                • 마지막 대화로부터 <strong data-tuning-label="sessionTtlDays">${storageTuning.sessionTtlDays}</strong>일 이상 지난 세션은 모달 열 때 자동 삭제됩니다.<br>
                • 자동 정리는 <strong>세션에만 적용</strong>되며 시스템 프롬프트는 영향받지 않습니다.<br>
                • 데이터는 브라우저 localStorage에 저장됩니다 (쿠키 사용 안 함).
            </div>
        </div>
    </div>
</div>`;
        modalEl.appendChild(overlay);

        // ==== 탭 전환 ====
        const tabButtons = $$('.tw-settings-tab', overlay);
        const promptsTab = $('.tw-settings-tab-prompts', overlay);
        const categoriesTab = $('.tw-settings-tab-categories', overlay);
        const sessionsTab = $('.tw-settings-tab-sessions', overlay);
        attachSettingsTabHandlers(overlay, {
            tabButtons,
            promptsTab,
            categoriesTab,
            sessionsTab,
            refreshSessions: () => {
                if (typeof refreshWorkspaceUi === 'function') refreshWorkspaceUi();
                else refreshSessionStats();
            },
            refreshCategories: () => {
                if (typeof refreshCategoryGuidelines === 'function') {
                    refreshCategoryGuidelines();
                }
                if (typeof refreshPhasePromptSlots === 'function') {
                    refreshPhasePromptSlots();
                }
            },
        });

        // 카테고리 가이드라인 탭 렌더 + 저장.
        //   22개 카드를 그리고, 확장 편집 패널은 같은 행 아래에 하나만 연다.
        //   textarea blur 또는 입력 디바운스 시 LS 저장. 0번은 항상 활성이다.
        // 상단 toolbar는 전역 활성 토글, 통계 chip, 검색, 토큰 미터를 묶는다.
        // Phase 프롬프트 슬롯 3개도 같은 categoriesTab 안 상단 섹션에 배치한다.
        //   같은 categoriesTab 안 상단 섹션에 배치.
        function refreshPhasePromptSlots() {
            if (!categoriesTab) return;
            const listEl = $('.tw-phase-prompts-list', categoriesTab);
            if (!listEl) return;
            const stored = loadBatchPhasePrompts();
            listEl.innerHTML = BATCH_PHASE_SLOT_KEYS.map(slot => {
                const label = BATCH_PHASE_SLOT_LABELS[slot] || slot;
                const isCustom = typeof stored[slot] === 'string';
                const content = isCustom ? stored[slot] : getBatchPhasePromptDefault(slot);
                const len = content.length;
                const statusCls = isCustom ? 'is-custom' : 'is-fallback';
                const statusText = isCustom ? '사용자 편집' : '기본값(폴백)';
                return `
                    <div class="tw-phase-prompt-item" data-slot="${slot}">
                        <div class="tw-phase-prompt-head">
                            <span>${escapeHtml(label)}</span>
                            <span class="tw-phase-prompt-key">[${slot}]</span>
                            <span class="tw-phase-prompt-status ${statusCls}">${statusText}</span>
                            <span class="tw-phase-prompt-len">${len}자</span>
                        </div>
                        <textarea class="tw-phase-prompt-content" data-slot="${slot}"
                            placeholder="이 Phase에 보낼 시스템 프롬프트 본문을 입력하세요. 비워두면 기존 시스템 프롬프트로 폴백합니다."
                        >${escapeHtml(content)}</textarea>
                        <div class="tw-phase-prompt-actions">
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-phase-prompt-preview" data-slot="${slot}">👁️ 미리보기</button>
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-phase-prompt-reset" data-slot="${slot}">↺ 기본값으로 복원</button>
                        </div>
                        <pre class="tw-phase-prompt-preview" data-slot="${slot}" hidden></pre>
                    </div>
                `;
            }).join('');
            $$('.tw-phase-prompt-content', listEl).forEach(ta => {
                let saveTimer = null;
                const commit = () => {
                    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
                    unregisterSettingsCommit(commit);
                    const slot = ta.dataset.slot;
                    if (!BATCH_PHASE_SLOT_KEYS.includes(slot)) return;
                    setBatchPhasePrompt(slot, ta.value);
                    const item = ta.closest('.tw-phase-prompt-item');
                    if (item) {
                        const lenEl = item.querySelector('.tw-phase-prompt-len');
                        if (lenEl) lenEl.textContent = `${ta.value.length}자`;
                        const statusEl = item.querySelector('.tw-phase-prompt-status');
                        if (statusEl) {
                            statusEl.classList.remove('is-fallback');
                            statusEl.classList.add('is-custom');
                            statusEl.textContent = '사용자 편집';
                        }
                    }
                };
                ta.addEventListener('input', () => {
                    if (saveTimer) clearTimeout(saveTimer);
                    registerSettingsCommit(commit);
                    saveTimer = setTimeout(() => {
                        saveTimer = null;
                        commit();
                    }, 400);
                });
                ta.addEventListener('blur', () => {
                    commit();
                });
            });
            // 미리보기 버튼 — 클릭 시 getWorkflowBasePrompt(phaseTag) 결과를 인라인 패널에 토글 표시.
            //   슬롯 본문이 비어 있으면 디폴트 시드 또는 chat 폴백이 적용된 실제 결과를 그대로 보여준다.
            const _slotToPhaseTag = {
                phase1: PHASE_TAGS.PHASE1,
                phase2: PHASE_TAGS.PHASE2,
                phase3: PHASE_TAGS.PHASE3,
            };
            $$('.tw-btn-phase-prompt-preview', listEl).forEach(btn => {
                btn.addEventListener('click', () => {
                    const slot = btn.dataset.slot;
                    if (!BATCH_PHASE_SLOT_KEYS.includes(slot)) return;
                    const item = btn.closest('.tw-phase-prompt-item');
                    const pre = item && item.querySelector('.tw-phase-prompt-preview');
                    if (!pre) return;
                    const isOpen = pre.classList.contains('is-open');
                    if (isOpen) {
                        pre.classList.remove('is-open');
                        pre.hidden = true;
                        btn.textContent = '👁️ 미리보기';
                        return;
                    }
                    let body = '';
                    let source = 'unknown';
                    try {
                        body = getWorkflowBasePrompt(_slotToPhaseTag[slot]) || '';
                        const stored = loadBatchPhasePrompts();
                        if (typeof stored[slot] === 'string' && stored[slot].trim()) source = '사용자 슬롯 + Frame';
                        else source = '디폴트 시드 + Frame';
                    } catch (err) {
                        body = `[미리보기 실패] ${err && err.message || err}`;
                        source = 'error';
                    }
                    const meta = `<span class="tw-phase-prompt-preview-meta">출처: ${escapeHtml(source)} · ${body.length}자</span>\n`;
                    pre.innerHTML = meta + escapeHtml(body);
                    pre.classList.add('is-open');
                    pre.hidden = false;
                    btn.textContent = '🙈 미리보기 닫기';
                });
            });
            $$('.tw-btn-phase-prompt-reset', listEl).forEach(btn => {
                btn.addEventListener('click', () => {
                    const slot = btn.dataset.slot;
                    if (!BATCH_PHASE_SLOT_KEYS.includes(slot)) return;
                    if (!confirm(`${BATCH_PHASE_SLOT_LABELS[slot]} 슬롯을 비우고 기본값(폴백)으로 되돌립니다. 진행할까요?`)) return;
                    resetBatchPhasePrompt(slot);
                    if (typeof logActivity === 'function') {
                        logActivity('config', `Phase 프롬프트 슬롯 [${slot}] 기본값 복원`);
                    }
                    toast(`${BATCH_PHASE_SLOT_LABELS[slot]} 슬롯을 기본값으로 되돌렸습니다.`, 'info');
                    refreshPhasePromptSlots();
                });
            });
        }
        function refreshCategoryGuidelines() {
            if (!categoriesTab) return;
            const listEl = $('.tw-category-list', categoriesTab);
            if (!listEl) return;
            const map = loadCategoryGuidelines();
            const enabled = loadCategoryGuidelinesEnabled();
            const run = (typeof batchRun !== 'undefined' && batchRun) || null;
            const activeIdSet = new Set(Array.isArray(run?.activeCategoryIds) ? run.activeCategoryIds : []);
            activeIdSet.add(0); // 0번은 항상 활성 취급

            // ---- 상단 toolbar 상태 동기화 ----
            categoriesTab.classList.toggle('is-disabled', !enabled);
            const enableToggle = $('.tw-category-enable-toggle', categoriesTab);
            if (enableToggle && enableToggle.checked !== enabled) enableToggle.checked = enabled;
            const enableText = $('.tw-category-enable-text', categoriesTab);
            if (enableText) enableText.textContent = enabled ? '⚡ 카테고리 가이드라인 주입 활성' : '⚡ 카테고리 가이드라인 주입 비활성';
            const banner = $('.tw-category-disabled-banner', categoriesTab);
            if (banner) banner.style.display = enabled ? 'none' : '';

            const filledCount = CATEGORY_CATALOG.reduce((acc, cat) => {
                const c = (map[cat.id]?.content || '').trim();
                return acc + (c ? 1 : 0);
            }, 0);
            const filledChip = $('.tw-category-chip-filled', categoriesTab);
            if (filledChip) filledChip.textContent = `채워짐 ${filledCount}/${CATEGORY_CATALOG.length}`;
            const activeChip = $('.tw-category-chip-active', categoriesTab);
            if (activeChip) {
                const n = activeIdSet.size;
                activeChip.textContent = run?.runId ? `활성 ${n} (현재 run)` : `활성 ${n} (run 없음)`;
                activeChip.classList.toggle('tw-summary-chip-muted', !run?.runId);
            }

            // 검색 박스 + 단일 확장 패널 상태 (탭 인스턴스에 보존)
            const searchEl = $('.tw-category-search', categoriesTab);
            const searchTerm = (searchEl && searchEl.value || '').trim().toLowerCase();
            if (typeof categoriesTab._expandedCategoryId === 'undefined') {
                categoriesTab._expandedCategoryId = null;
            }
            const expandedId = categoriesTab._expandedCategoryId;

            // ---- 카드 렌더 ----
            listEl.innerHTML = CATEGORY_CATALOG.map(cat => {
                const v = map[cat.id] || { name: cat.name, content: '' };
                const content = v.content || '';
                const filled = content.trim().length > 0;
                const isActive = activeIdSet.has(cat.id);
                const isExpanded = (expandedId === cat.id);
                const matchesSearch = !searchTerm || cat.name.toLowerCase().includes(searchTerm) || String(cat.id).includes(searchTerm);
                const cardCls = [
                    'tw-category-card',
                    isActive ? 'is-active' : '',
                    !filled ? 'is-empty' : '',
                    isExpanded ? 'is-expanded' : '',
                    matchesSearch ? '' : 'is-hidden',
                ].filter(Boolean).join(' ');
                const statusLabel = isActive ? '⚡ ACTIVE' : '— idle —';
                return `
                    <button type="button" class="${cardCls}" data-id="${cat.id}" title="${escapeHtml(cat.name)} — 클릭하여 본문 편집">
                        <div class="tw-card-head">
                            <span class="tw-card-id">[${cat.id}]</span>
                            <span class="tw-card-name">${escapeHtml(cat.name)}</span>
                        </div>
                        <div class="tw-card-meta">
                            <span class="tw-card-len">${content.length}자</span>
                            <span class="tw-card-status">${statusLabel}</span>
                        </div>
                    </button>
                `;
            }).join('');

            // ---- 단일 확장 패널 (있으면 카드 행 끝에 삽입) ----
            const expandPanel = (expandedId !== null && CATEGORY_ID_SET.has(expandedId))
                ? renderCategoryExpandPanel(expandedId, map)
                : null;
            if (expandPanel) {
                listEl.appendChild(expandPanel);
                positionCategoryExpandPanel(listEl);
            }

            const expandedPanel = $('.tw-category-expand', listEl);
            attachCategoryGuidelineHandlers({ listEl, expandedPanel, filledChip });

            // ---- 토큰 미터 갱신 ----
            refreshCategoryTokenMeter();
        }

        function attachCategoryGuidelineHandlers({ listEl, expandedPanel, filledChip }) {
            attachCategoryCardHandlers(listEl);
            attachCategoryExpandPanelHandlers(expandedPanel, listEl, filledChip);
            attachCategoryToolbarHandlers();
        }

        function attachCategoryToolbarHandlers() {
            if (!categoriesTab || categoriesTab._toolbarBound) return;
            const enableToggle = $('.tw-category-enable-toggle', categoriesTab);
            const searchEl = $('.tw-category-search', categoriesTab);

            categoriesTab._toolbarBound = true;
            if (enableToggle) {
                enableToggle.addEventListener('change', () => onCategoryEnableToggleChange(enableToggle));
            }
            if (searchEl) {
                searchEl.addEventListener('input', onCategorySearchInput);
            }
            // 윈도우 리사이즈 시 확장 패널 위치 재계산 (반응형 열 수 변동 대응)
            window.addEventListener('resize', () => {
                if (categoriesTab._expandedCategoryId !== null) {
                    scheduleCategoryExpandPanelPosition();
                }
            });
        }

        function onCategoryEnableToggleChange(enableToggle) {
            const wanted = enableToggle.checked === true;
            const saved = saveCategoryGuidelinesEnabled(wanted);
            const persisted = loadCategoryGuidelinesEnabled();
            if (!saved || persisted !== wanted) {
                enableToggle.checked = persisted;
                if (typeof logActivity === 'function') {
                    logActivity('warn', '카테고리 가이드라인 토글 저장 재동기화', { wanted, persisted, saved });
                }
                toast('카테고리 가이드라인 설정 저장을 확인하지 못해 저장된 값으로 되돌렸습니다.', 'warn');
                refreshCategoryGuidelines();
                return;
            }
            if (typeof logActivity === 'function') {
                logActivity('config', `카테고리 가이드라인 주입 ${persisted ? '활성' : '비활성'}`);
            }
            toast(persisted ? '카테고리 가이드라인 주입을 활성화했습니다.' : '카테고리 가이드라인 주입을 비활성화했습니다. (Phase 2/3에 주입되지 않음)', 'info');
            refreshCategoryGuidelines();
        }

        function onCategorySearchInput() {
            refreshCategoryGuidelines();
        }

        function scheduleCategoryExpandPanelPosition() {
            const listEl = categoriesTab ? $('.tw-category-list', categoriesTab) : null;
            if (!listEl) return;
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => positionCategoryExpandPanel(listEl));
            } else {
                setTimeout(() => positionCategoryExpandPanel(listEl), 0);
            }
        }

        function attachCategoryCardHandlers(listEl) {
            $$('.tw-category-card', listEl).forEach(card => {
                card.addEventListener('click', () => onCategoryCardClick(card));
            });
        }

        function onCategoryCardClick(card) {
            if (!categoriesTab || categoriesTab._categoryExpandLock) return;
            categoriesTab._categoryExpandLock = true;
            try {
                const id = Number(card.dataset.id);
                if (!CATEGORY_ID_SET.has(id)) return;
                categoriesTab._expandedCategoryId = (categoriesTab._expandedCategoryId === id) ? null : id;
                refreshCategoryGuidelines();
            } finally {
                setTimeout(() => {
                    if (categoriesTab) categoriesTab._categoryExpandLock = false;
                }, 0);
            }
        }

        function attachCategoryExpandPanelHandlers(expandedPanel, listEl, filledChip) {
            if (!expandedPanel) return;
            const ta = $('.tw-category-content', expandedPanel);
            if (ta) {
                let saveTimer = null;
                const commit = () => {
                    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
                    unregisterSettingsCommit(commit);
                    commitCategoryGuidelineEdit(ta, expandedPanel, listEl, filledChip);
                };
                ta.addEventListener('input', () => {
                    if (saveTimer) clearTimeout(saveTimer);
                    registerSettingsCommit(commit);
                    saveTimer = setTimeout(() => {
                        saveTimer = null;
                        commit();
                    }, 400);
                });
                ta.addEventListener('blur', commit);
            }
            const closeBtn = $('.tw-btn-card-close', expandedPanel);
            if (closeBtn) closeBtn.addEventListener('click', onCategoryExpandCloseClick);
        }

        function commitCategoryGuidelineEdit(ta, expandedPanel, listEl, filledChip) {
            const id = Number(ta.dataset.id);
            if (!CATEGORY_ID_SET.has(id)) return;
            const cur = loadCategoryGuidelines();
            cur[id] = { name: getCategoryName(id), content: ta.value };
            saveCategoryGuidelines(cur);

            const card = $(`.tw-category-card[data-id="${id}"]`, listEl);
            if (card) {
                const lenEl = card.querySelector('.tw-card-len');
                if (lenEl) lenEl.textContent = `${ta.value.length}자`;
                const filled = (ta.value || '').trim().length > 0;
                card.classList.toggle('is-empty', !filled);
            }
            const lenInfo = $('.tw-expand-len', expandedPanel);
            if (lenInfo) lenInfo.textContent = `${ta.value.length}자`;

            const fillNow = CATEGORY_CATALOG.reduce((a, c) => a + ((loadCategoryGuidelines()[c.id]?.content || '').trim() ? 1 : 0), 0);
            if (filledChip) filledChip.textContent = `채워짐 ${fillNow}/${CATEGORY_CATALOG.length}`;
            refreshCategoryTokenMeter();
        }

        function onCategoryExpandCloseClick(ev) {
            ev.stopPropagation();
            if (!categoriesTab) return;
            categoriesTab._expandedCategoryId = null;
            refreshCategoryGuidelines();
        }

        // 카테고리 확장 편집 패널 DOM 생성.
        function renderCategoryExpandPanel(id, map) {
            const v = map[id] || { name: getCategoryName(id), content: '' };
            const content = v.content || '';
            const wrap = document.createElement('div');
            wrap.className = 'tw-category-expand';
            wrap.dataset.id = String(id);
            wrap.innerHTML = `
                <div class="tw-expand-head">
                    <span class="tw-expand-title">[${id}] ${escapeHtml(getCategoryName(id))}</span>
                    <span class="tw-expand-len">${content.length}자</span>
                    <button type="button" class="tw-btn-card-close" title="편집 패널 닫기">× 닫기</button>
                </div>
                <textarea class="tw-category-content" data-id="${id}"
                    placeholder="이 카테고리의 세부 가이드라인을 입력하세요. 비워 두면 주입되지 않습니다.">${escapeHtml(content)}</textarea>
            `;
            return wrap;
        }

        // 확장 패널을 클릭한 카드와 같은 행의 마지막 카드 뒤로 옮긴다.
        //   같은 offsetTop 클러스터로 행을 식별 → 다음 카드 앞에 삽입.
        function positionCategoryExpandPanel(listEl) {
            if (!listEl) return;
            const panel = listEl.querySelector('.tw-category-expand');
            if (!panel) return;
            const expandedId = panel.dataset.id;
            const cards = Array.from(listEl.querySelectorAll('.tw-category-card:not(.is-hidden)'));
            const expandedCard = cards.find(c => c.dataset.id === expandedId);
            if (!expandedCard) return;
            const rowTop = expandedCard.offsetTop;
            let lastInRow = expandedCard;
            for (const c of cards) {
                if (c.offsetTop === rowTop) lastInRow = c;
            }
            if (lastInRow.nextSibling !== panel) {
                listEl.insertBefore(panel, lastInRow.nextSibling);
            }
        }

        // Phase별 다음 호출 글자수 추정 (Frame + 슬롯 본문 + 활성 카테고리 가이드라인).
        //   카테고리 본문 변경 시 input 핸들러가 즉시 갱신.
        function refreshCategoryTokenMeter() {
            if (!categoriesTab) return;
            const meter = $('.tw-category-token-meter', categoriesTab);
            if (!meter) return;
            const run = (typeof batchRun !== 'undefined' && batchRun) || null;
            const activeIds = (Array.isArray(run?.activeCategoryIds) && run.activeCategoryIds.length)
                ? run.activeCategoryIds
                : [0];
            const cells = $$('.tw-token-meter-cell', meter);
            cells.forEach(cell => {
                const phaseTag = cell.dataset.phase;
                let total = 0;
                try {
                    const base = getWorkflowBasePrompt(phaseTag) || '';
                    total = base.length;
                    if (phaseTag === PHASE_TAGS.PHASE2 || phaseTag === PHASE_TAGS.PHASE3) {
                        const block = buildActiveCategoryGuidelinesBlock(activeIds, { checklistOnly: phaseTag === PHASE_TAGS.PHASE3 });
                        if (block) total += block.length + 5; // '\n\n---\n' 정도 여유
                    }
                } catch (err) {
                    total = 0;
                }
                const valEl = cell.querySelector('.tw-token-meter-val');
                if (valEl) valEl.textContent = total > 0 ? total.toLocaleString() : '–';
                cell.classList.toggle('is-warn', total > 30000 && total <= 60000);
                cell.classList.toggle('is-danger', total > 60000);
            });
        }

        // ==== 시스템 프롬프트 탭 ====
        // 채팅·배치 동기화 잠금 토글은 없고, 배치 경로는 Phase 슬롯을 사용한다.

        // 편집 진입 시 기본으로 보여줄 프롬프트: 활성 프롬프트 기준
        let currentEditingId = getActivePromptId();

        const listEl = $('.tw-settings-list', overlay);
        const nameInput = $('.tw-prompt-name', overlay);
        const contentTextarea = $('.tw-prompt-content', overlay);

        function refreshSystemPrompts() {
            const prompts = loadPrompts();
            const activeId = getActivePromptId();
            listEl.innerHTML = prompts.map(p => {
                const badgeHtml = p.id === activeId
                    ? '<span class="tw-prompt-badges"><span class="tw-prompt-badge tw-prompt-badge-chat" title="채팅 탭에서 활성">💬</span></span>'
                    : '';
                return `<div class="tw-settings-list-item ${p.id === currentEditingId ? 'active' : ''}"
                              data-id="${escapeHtml(String(p.id))}">
                          <span class="tw-prompt-list-name">${escapeHtml(p.name)}</span>
                          ${badgeHtml}
                        </div>`;
            }).join('');
            attachSystemPromptListHandlers(prompts);
            const p = prompts.find(x => x.id === currentEditingId) || prompts[0];
            currentEditingId = p.id;
            nameInput.value = p.name;
            contentTextarea.value = p.content;
        }

        function attachSystemPromptHandlers() {
            const closeBtn = $('.tw-btn-settings-close', overlay);
            const newBtn = $('.tw-btn-settings-new', overlay);
            const saveBtn = $('.tw-btn-settings-save', overlay);
            const deleteBtn = $('.tw-btn-settings-delete', overlay);

            if (closeBtn) closeBtn.addEventListener('click', onSettingsCloseClick);
            if (newBtn) newBtn.addEventListener('click', onSettingsNewPromptClick);
            if (saveBtn) saveBtn.addEventListener('click', onSettingsSavePromptClick);
            if (deleteBtn) deleteBtn.addEventListener('click', onSettingsDeletePromptClick);
        }

        function attachSystemPromptListHandlers(prompts) {
            $$('.tw-settings-list-item', listEl).forEach(item => {
                item.addEventListener('click', () => selectSystemPromptForEdit(item.dataset.id, prompts));
            });
        }

        function selectSystemPromptForEdit(id, prompts) {
            currentEditingId = id;
            const p = prompts.find(x => x.id === currentEditingId);
            if (!p) return;
            nameInput.value = p.name;
            contentTextarea.value = p.content;
            $$('.tw-settings-list-item', listEl).forEach(el => {
                el.classList.toggle('active', el.dataset.id === currentEditingId);
            });
        }

        function onSettingsCloseClick() {
            overlay.remove();
            renderAllPromptSelects(modalEl);
        }

        function onSettingsNewPromptClick() {
            const prompts = loadPrompts();
            const newId = `p_${Date.now()}`;
            prompts.push({ id: newId, name: '새 프롬프트', content: '' });
            savePrompts(prompts);
            currentEditingId = newId;
            refreshSystemPrompts();
            nameInput.focus();
        }

        function onSettingsSavePromptClick() {
            const name = nameInput.value.trim() || '이름 없음';
            const content = contentTextarea.value;
            const prompts = loadPrompts();
            const p = prompts.find(x => x.id === currentEditingId);
            if (p) {
                p.name = name;
                p.content = content;
                savePrompts(prompts);
                refreshSystemPrompts();
                toast('저장됨', 'success');
            }
        }

        async function onSettingsDeletePromptClick() {
            const prompts = loadPrompts();
            if (prompts.length <= 1) {
                toast('최소 1개의 프롬프트는 유지해야 합니다.', 'error');
                return;
            }

            // 활성 프롬프트는 단일이므로 채팅 활성 여부만 점검
            const isActive = getActivePromptId() === currentEditingId;

            const targetName = nameInput.value || '(이름 없음)';
            let confirmMsg = `'${targetName}' 프롬프트를 삭제하시겠습니까?`;
            if (isActive) {
                confirmMsg = `⚠️ '${targetName}' 프롬프트는 현재 채팅 탭에서 활성입니다.\n` +
                    `삭제하면 첫 번째 프롬프트로 자동 전환됩니다.\n\n` +
                    `계속 삭제하시겠습니까?`;
            }

            const okDeletePrompt = await twConfirm({
                title: '프롬프트 삭제',
                message: confirmMsg,
                danger: true,
            });
            if (!okDeletePrompt) return;

            const filtered = prompts.filter(x => x.id !== currentEditingId);
            savePrompts(filtered);
            // 활성 ID가 삭제 대상이면 첫 번째 프롬프트로 폴백
            if (getActivePromptId() === currentEditingId) {
                setActivePromptId(filtered[0].id);
            }
            currentEditingId = filtered[0].id;
            refreshSystemPrompts();
            // 폴백된 활성 ID가 메인 모달의 드롭다운에도 반영되도록
            renderAllPromptSelects(modalEl);
            toast(isActive ? '삭제됨. 활성 프롬프트가 변경되었습니다.' : '삭제됨', 'success');
        }

        refreshSystemPrompts();
        attachSystemPromptHandlers();

        // ==== 세션 관리 탭 ====
        let _workspaceStatsCache = null;
        function invalidateWorkspaceStatsCache(reason = 'manual') {
            _workspaceStatsCache = null;
            dverbose('workspace stats cache invalidated:', reason);
        }
        function getCachedWorkspaceStats(options = {}) {
            const force = options.force === true;
            if (!force && _workspaceStatsCache) return _workspaceStatsCache;
            const value = {
                ws: getWorkspaceStats(),
                sStats: getSessionStats(), // 가장 오래된 세션 정보용
                cachedAt: Date.now(),
                reason: String(options.reason || (force ? 'forced' : 'initial')),
            };
            _workspaceStatsCache = value;
            return value;
        }

        function refreshSessionStats(options = {}) {
            const { ws, sStats } = getCachedWorkspaceStats(options);
            const statBody = $('.tw-stat-body', overlay);
            // LS quota 추정 (브라우저별 5~10MB. 5MB 기준 게이지 표시)
            const lsQuotaBytes = 5 * 1024 * 1024;
            const pct = Math.min(100, Math.round((ws.lsBytes / lsQuotaBytes) * 100));
            const overrideCell = ws.orphanOverrideEntryCount > 0
                ? `${ws.overrideCount}개 <span class="tw-ws-warn-badge" title="${ws.orphanOverrideRunCount}개 run의 ${ws.orphanOverrideEntryCount}개 override가 고아">⚠ orphan ${ws.orphanOverrideEntryCount}</span>`
                : `${ws.overrideCount}개`;
            const statErrorTitle = ws.hasErrors
                ? (ws.errors || []).map(e => `${e.source}: ${e.message}`).join('\n')
                : '';
            const statErrorRow = ws.hasErrors
                ? `<div class="tw-stat-row"><span class="tw-stat-label">상태 경고</span><span class="tw-stat-value"><span class="tw-ws-warn-badge" title="${escapeHtml(statErrorTitle)}">부분 실패 ${Number((ws.errors || []).length) || 0}개</span></span></div>`
                : '';
            statBody.innerHTML = `
                <div class="tw-stat-row"><span class="tw-stat-label">💬 채팅 세션</span><span class="tw-stat-value">${ws.sessionCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">📝 시스템 프롬프트</span><span class="tw-stat-value">${ws.promptCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">🧪 Batch Run</span><span class="tw-stat-value">${ws.runCount}개</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">✂ Override</span><span class="tw-stat-value">${overrideCell}</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">가장 오래된 세션</span><span class="tw-stat-value">${sStats.oldestDays}일 전</span></div>
                <div class="tw-stat-row"><span class="tw-stat-label">로컬스토리지 사용량</span><span class="tw-stat-value">${ws.lsKb} KB <span style="color:#666">(~${pct}% / 5MB)</span></span></div>
                ${statErrorRow}
                <div class="tw-ws-quota-bar"><div class="tw-ws-quota-bar-fill" style="width:${pct}%"></div></div>
            `;
        }

        // Batch Run 표 렌더
        function refreshRunsTable() {
            const body = $('.tw-ws-runs-body', overlay);
            if (!body) return;
            const runs = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
            const overrides = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
            const activeId = getActiveBatchRunId();
            const ids = Object.keys(runs).sort((a, b) => {
                const ta = String(runs[a]?.updatedAt || runs[a]?.createdAt || '');
                const tb = String(runs[b]?.updatedAt || runs[b]?.createdAt || '');
                return tb.localeCompare(ta);
            });
            if (!ids.length) {
                body.innerHTML = `<div class="tw-ws-empty">배치 run이 없습니다.</div>`;
                return;
            }
            const rows = ids.map(id => {
                const r = runs[id] || {};
                const isActive = id === activeId;
                const created = String(r.createdAt || '').slice(0, 19).replace('T', ' ');
                const status = escapeHtml(String(r.status || '?'));
                const segCount = Array.isArray(r.segments) ? r.segments.length : (r.phase3?.parsed?.length || r.phase2?.parsed?.length || 0);
                const ovCount = overrides[id] ? Object.keys(overrides[id]).length : 0;
                const sessCount = (() => { try { return findSessionsForRun(id).length; } catch { return 0; } })();
                const sizeKb = (() => {
                    try { return (new Blob([JSON.stringify(r)]).size / 1024).toFixed(1); } catch { return '?'; }
                })();
                const labelHtml = r.label ? `<div style="color:#aaa;font-size:11px">${escapeHtml(String(r.label))}</div>` : '';
                return `
                <tr class="${isActive ? 'tw-ws-row-active' : ''}" data-run-id="${escapeHtml(id)}">
                    <td><div style="font-family:monospace;font-size:11px">${escapeHtml(id)}</div>${labelHtml}</td>
                    <td>${escapeHtml(created)}</td>
                    <td>${status}</td>
                    <td style="text-align:right">${segCount}</td>
                    <td style="text-align:right">${ovCount}</td>
                    <td style="text-align:right">${sizeKb} KB</td>
                    <td>
                        <div class="tw-ws-actions">
                            ${isActive ? '<button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-activate is-active" data-run-id="' + escapeHtml(id) + '" disabled title="이미 활성 run">✓ 활성</button>' : '<button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-activate" data-run-id="' + escapeHtml(id) + '">🔁 활성</button>'}
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-sessions" data-run-id="${escapeHtml(id)}" data-session-count="${sessCount}" title="이 run으로 만든 채팅 세션 보기" ${sessCount === 0 ? 'disabled' : ''}>💬 ${sessCount}</button>
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-run-export" data-run-id="${escapeHtml(id)}" title="이 run 1개만 export">📤</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-run-delete" data-run-id="${escapeHtml(id)}">🗑</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr>
                    <th>Run ID</th><th>생성</th><th>상태</th><th style="text-align:right">행</th>
                    <th style="text-align:right">override</th><th style="text-align:right">크기</th><th>액션</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // Override 표 렌더 (run별)
        function refreshOverridesTable() {
            const body = $('.tw-ws-overrides-body', overlay);
            if (!body) return;
            const overrides = (() => { try { return loadReviewOverrides(); } catch { return {}; } })();
            const runs = (() => { try { return loadBatchRuns(); } catch { return {}; } })();
            const ids = Object.keys(overrides);
            if (!ids.length) {
                body.innerHTML = `<div class="tw-ws-empty">override가 없습니다.</div>`;
                return;
            }
            const rows = ids.sort().map(id => {
                const bucket = overrides[id] || {};
                const n = Object.keys(bucket).length;
                const orphan = !runs[id];
                return `
                <tr class="${orphan ? 'tw-ws-row-orphan' : ''}" data-run-id="${escapeHtml(id)}">
                    <td><div style="font-family:monospace;font-size:11px">${escapeHtml(id)}</div></td>
                    <td style="text-align:right">${n}개</td>
                    <td>${orphan ? '<span class="tw-ws-warn-badge">고아 (run 없음)</span>' : '<span style="color:#4ade80;font-size:11px">✓ run 존재</span>'}</td>
                    <td>
                        <div class="tw-ws-actions">
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-override-clear" data-run-id="${escapeHtml(id)}" title="이 run의 override 전부 삭제">🗑 비우기</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr><th>Run ID</th><th style="text-align:right">개수</th><th>상태</th><th>액션</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // IDB 자동 백업 슬롯 표 렌더
        async function refreshSlotsTable() {
            const body = $('.tw-ws-slots-body', overlay);
            if (!body) return;
            body.innerHTML = `<div class="tw-ws-empty">로딩 중…</div>`;
            let all = [];
            try { all = await readAllBackupSlots(); } catch (e) {
                body.innerHTML = `<div class="tw-ws-empty">IDB 접근 실패: ${escapeHtml(String(e?.message || e))}</div>`;
                return;
            }
            if (!all.length) {
                body.innerHTML = `<div class="tw-ws-empty">자동 백업 슬롯이 비어 있습니다.</div>`;
                return;
            }
            all.sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));
            const rows = all.map(snap => {
                const slot = snap.slot ?? '?';
                const savedAt = String(snap.savedAt || '').slice(0, 19).replace('T', ' ');
                const trigger = escapeHtml(String(snap.trigger || '?'));
                const sCount = snap.sessions ? Object.keys(snap.sessions).length : 0;
                const oCount = snap.overrides ? Object.values(snap.overrides).reduce((s, b) => s + Object.keys(b || {}).length, 0) : 0;
                const rCount = snap.runs ? Object.keys(snap.runs).length : 0;
                const sizeKb = (() => {
                    try { return (new Blob([JSON.stringify(snap)]).size / 1024).toFixed(1); } catch { return '?'; }
                })();
                return `
                <tr data-slot="${slot}">
                    <td>#${slot}</td>
                    <td>${escapeHtml(savedAt) || '-'}</td>
                    <td>${trigger}</td>
                    <td style="text-align:right">${sCount} / ${rCount} / ${oCount}</td>
                    <td style="text-align:right">${sizeKb} KB</td>
                    <td>
                        <div class="tw-ws-actions">
                            <button type="button" class="tw-btn tw-btn-ghost tw-btn-ws-slot-download" data-slot="${slot}" title="JSON 다운로드">📤</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-slot-restore" data-slot="${slot}" title="이 슬롯으로 LS 통째 덮어쓰기">♻ 복원</button>
                            <button type="button" class="tw-btn tw-btn-danger tw-btn-ws-slot-restore-partial" data-slot="${slot}" title="복원 항목 선택 후 부분 복원">♻ 선택</button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
            body.innerHTML = `
            <table class="tw-ws-table">
                <thead><tr>
                    <th>Slot</th><th>저장 시각</th><th>Trigger</th>
                    <th style="text-align:right">세션 / run / override</th>
                    <th style="text-align:right">크기</th><th>액션</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>`;
        }

        // 워크스페이스 모든 패널 일괄 갱신
        function refreshWorkspaceUi(options = {}) {
            try { refreshSessionStats(options); } catch (e) { dwarn('stats refresh 실패', e); }
            try { refreshStorageTuningControls(); } catch (e) { dwarn('tuning refresh 실패', e); }
            try { refreshRunsTable(); } catch (e) { dwarn('runs refresh 실패', e); }
            try { refreshOverridesTable(); } catch (e) { dwarn('overrides refresh 실패', e); }
            refreshSlotsTable().catch(e => dwarn('slots refresh 실패', e));
        }

        // 워크스페이스 탭 이벤트 wiring을 named helper로 분리.
        function attachWorkspaceHandlers() {
            attachWorkspaceRunsHandlers();
            attachWorkspaceOverridesHandlers();
            attachWorkspaceSlotsHandlers();
            attachWorkspaceActivityHandlers();
            attachRunSessionsPopoverHandlers();
            attachWorkspaceDangerHandlers();
            attachSessionMaintenanceHandlers();
            attachStorageTuningHandlers();
        }

        function refreshStorageTuningControls() {
            const tuning = loadStorageTuning();
            const section = $('.tw-ws-tuning-section', overlay);
            if (!section) return;
            for (const [key, value] of Object.entries(tuning)) {
                const input = section.querySelector(`[data-tuning-key="${key}"]`);
                if (input) input.value = String(value);
                for (const label of $$(`[data-tuning-label="${key}"]`, overlay)) {
                    label.textContent = String(value);
                }
            }
            const pruneBtn = $('.tw-btn-ws-runs-prune', overlay);
            if (pruneBtn) {
                pruneBtn.title = `최근 ${tuning.batchRunsLimit}개를 제외하고 ${tuning.batchRunMaxAgeDays}일 초과된 완료 run을 정리 (활성/실행중 run은 보호)`;
            }
        }

        function readStorageTuningForm() {
            const section = $('.tw-ws-tuning-section', overlay);
            const patch = {};
            if (!section) return patch;
            for (const input of $$('[data-tuning-key]', section)) {
                patch[input.getAttribute('data-tuning-key')] = input.value;
            }
            return patch;
        }

        function attachStorageTuningHandlers() {
            const section = $('.tw-ws-tuning-section', overlay);
            if (!section) return;
            section.addEventListener('click', onStorageTuningClick);
        }

        async function onStorageTuningClick(e) {
            const save = e.target.closest('.tw-btn-storage-tuning-save');
            if (save) {
                const tuning = saveStorageTuning(readStorageTuningForm());
                logActivity('config', '보관/성능 설정 저장', tuning);
                toast('보관/성능 설정을 저장했습니다.', 'success');
                refreshStorageTuningControls();
                refreshSessionStats({ force: true, reason: 'storage-tuning-save' });
                try { startSegmentWatcher(); } catch (_) {}
                return;
            }
            const reset = e.target.closest('.tw-btn-storage-tuning-reset');
            if (reset) {
                const ok = await twConfirm({
                    title: '보관/성능 설정 초기화',
                    message: '세션 TTL, run 보관 수, 감지 간격을 기본값으로 되돌립니다.\n\n계속하시겠습니까?',
                });
                if (!ok) return;
                const tuning = resetStorageTuning();
                logActivity('config', '보관/성능 설정 기본값 복원', tuning);
                toast('보관/성능 설정을 기본값으로 되돌렸습니다.', 'success');
                refreshStorageTuningControls();
                refreshSessionStats({ force: true, reason: 'storage-tuning-reset' });
                try { startSegmentWatcher(); } catch (_) {}
                return;
            }
        }

        // Batch Run 섹션 이벤트 위임
        function attachWorkspaceRunsHandlers() {
            const runsSection = $('.tw-ws-runs-section', overlay);
            if (!runsSection) return;
            runsSection.addEventListener('click', onWorkspaceRunsClick);
        }

        async function onWorkspaceRunsClick(e) {
            const refresh = e.target.closest('.tw-btn-ws-runs-refresh');
            if (refresh) { refreshRunsTable(); refreshSessionStats({ force: true, reason: 'runs-refresh' }); return; }
            const prune = e.target.closest('.tw-btn-ws-runs-prune');
            if (prune) {
                const policy = getBatchRunRetentionPolicy();
                const dry = pruneOldRuns({ ...policy, dryRun: true });
                if (!dry.candidates.length) {
                    toast(`정리 대상 run이 없습니다 (정책: 최근 ${policy.keepRecent}개 유지 / ${policy.maxAgeDays}일 초과 / 활성·실행중 보호).`, 'info');
                    return;
                }
                const sample = dry.candidates.slice(0, 5).map(c => `• ${c.id} (${c.status}, ${c.ageDays}일)`).join('\n');
                const more = dry.candidates.length > 5 ? `\n…외 ${dry.candidates.length - 5}개` : '';
                const ok = await twConfirm({
                    title: '오래된 run 정리',
                    message: `정책: 최근 ${policy.keepRecent}개 유지 / ${policy.maxAgeDays}일 초과 / 활성·실행중 run 보호\n\n` +
                        `정리 대상 ${dry.candidates.length}개:\n${sample}${more}\n\n` +
                        `짝 override + 세션의 importedFromRunId도 함께 정리됩니다.\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                const r = pruneOldRuns({ ...policy, dryRun: false });
                if (r.saveFailed) {
                    logActivity('error', '오래된 run 정리 실패', { candidates: r.candidates.length, reason: 'saveBatchRuns failed' });
                    toast('정리 실패: batch run 저장에 실패해 관련 override/session/applied 정리를 건너뛰었습니다.', 'error');
                    refreshWorkspaceUi({ force: true, reason: 'runs-prune-failed' });
                    return;
                }
                logActivity('prune', `오래된 run 정리`, {
                    runs: r.removed,
                    overrideRuns: r.removedOverrideRuns,
                    nullifiedSessions: r.nullifiedSessions,
                    appliedEntries: r.removedAppliedEntries,
                });
                toast(`정리 완료: run ${r.removed} / override run ${r.removedOverrideRuns} / 세션 nullify ${r.nullifiedSessions} / applied ${r.removedAppliedEntries}`, 'success');
                invalidateWorkspaceStatsCache('runs-prune');
                refreshWorkspaceUi({ force: true, reason: 'runs-prune' });
                return;
            }
            const act = e.target.closest('.tw-btn-ws-run-activate');
            if (act) {
                const rid = act.getAttribute('data-run-id');
                setActiveBatchRunId(rid);
                syncBatchRunFromLs();
                logActivity('config', `활성 run 변경`, { runId: rid });
                toast(`run ${rid} 활성화`, 'success');
                invalidateWorkspaceStatsCache('active-run-change');
                refreshRunsTable();
                refreshSessionStats({ force: true, reason: 'active-run-change' });
                return;
            }
            const exp = e.target.closest('.tw-btn-ws-run-export');
            if (exp) {
                const rid = exp.getAttribute('data-run-id');
                const runs = loadBatchRuns();
                const overrides = loadReviewOverrides();
                const single = {
                    version: 3,
                    exported: new Date().toISOString(),
                    schemaVersion: CURRENT_SCHEMA_VERSION,
                    batchRuns: { [rid]: _stripRunForBackup(runs[rid] || {}) },
                    overrides: overrides[rid] ? { [rid]: overrides[rid] } : {},
                };
                downloadJson(JSON.stringify(single, null, 2), `tms_run_${rid}_${new Date().toISOString().slice(0,10)}.json`);
                toast(`run ${rid} export 완료`, 'success');
                return;
            }
            const del = e.target.closest('.tw-btn-ws-run-delete');
            if (del) {
                const rid = del.getAttribute('data-run-id');
                await onDeleteRun(rid);
                logActivity('prune', `run 삭제`, { runId: rid });
                invalidateWorkspaceStatsCache('run-delete');
                refreshWorkspaceUi({ force: true, reason: 'run-delete' });
                return;
            }
        }

        // Override 섹션 이벤트 위임
        function attachWorkspaceOverridesHandlers() {
            const overridesSection = $('.tw-ws-overrides-section', overlay);
            if (!overridesSection) return;
            overridesSection.addEventListener('click', onWorkspaceOverridesClick);
        }

        async function onWorkspaceOverridesClick(e) {
            const prune = e.target.closest('.tw-btn-ws-overrides-prune');
            if (prune) {
                const { ws } = getCachedWorkspaceStats({ force: true, reason: 'override-prune-preview' });
                if (ws.orphanOverrideRunCount === 0) {
                    toast('고아 override가 없습니다.', 'info');
                    return;
                }
                const ok = await twConfirm({
                    title: '고아 override 정리',
                    message: `run이 없는 override를 정리합니다.\n\nrun ${ws.orphanOverrideRunCount}개 / override ${ws.orphanOverrideEntryCount}개\n\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                const r = pruneOrphanOverrides();
                logActivity('prune', `고아 override 정리`, { runs: r.removedRuns, entries: r.removedEntries });
                toast(`정리 완료: run ${r.removedRuns}개 / override ${r.removedEntries}개`, 'success');
                invalidateWorkspaceStatsCache('override-prune');
                refreshOverridesTable();
                refreshSessionStats({ force: true, reason: 'override-prune' });
                return;
            }
            const clr = e.target.closest('.tw-btn-ws-override-clear');
            if (clr) {
                const rid = clr.getAttribute('data-run-id');
                const ok = await twConfirm({
                    title: 'override 비우기',
                    message: `run ${rid} 의 override를 모두 삭제합니다.\n\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                const n = clearOverridesForRun(rid);
                logActivity('prune', `override 비우기`, { runId: rid, count: n });
                toast(`override ${n}개 삭제됨`, 'success');
                invalidateWorkspaceStatsCache('override-clear');
                refreshOverridesTable();
                refreshSessionStats({ force: true, reason: 'override-clear' });
                // review 패널 열려 있으면 갱신
                if (typeof renderReviewTable === 'function' && currentMainTab === 'review') {
                    try { renderReviewTable(); } catch {}
                }
                return;
            }
        }

        // IDB 슬롯 섹션 이벤트 위임
        function attachWorkspaceSlotsHandlers() {
            const slotsSection = $('.tw-ws-slots-section', overlay);
            if (!slotsSection) return;
            slotsSection.addEventListener('click', onWorkspaceSlotsClick);
        }

        async function onWorkspaceSlotsClick(e) {
            const refresh = e.target.closest('.tw-btn-ws-slots-refresh');
            if (refresh) { refreshSlotsTable(); return; }
            const snap = e.target.closest('.tw-btn-ws-slots-snapshot');
            if (snap) {
                triggerBackupAsync('manual');
                toast('IDB 백업을 시작했습니다 (백그라운드).', 'info');
                setTimeout(() => refreshSlotsTable(), 400);
                return;
            }
            const dl = e.target.closest('.tw-btn-ws-slot-download');
            if (dl) {
                const slot = Number(dl.getAttribute('data-slot'));
                try {
                    const all = await readAllBackupSlots();
                    const s = all.find(x => x && x.slot === slot);
                    if (!s) { toast(`slot ${slot} 비어 있음`, 'warn'); return; }
                    downloadJson(JSON.stringify(s, null, 2), `tms_idb_slot${slot}_${(s.savedAt || '').slice(0,10)}.json`);
                    toast(`slot ${slot} 다운로드`, 'success');
                } catch (err) { toast(`다운로드 실패: ${err.message}`, 'error'); }
                return;
            }
            const rs = e.target.closest('.tw-btn-ws-slot-restore');
            if (rs && !e.target.closest('.tw-btn-ws-slot-restore-partial')) {
                const slot = Number(rs.getAttribute('data-slot'));
                const ok = await twConfirm({
                    title: 'IDB 슬롯 복원',
                    message: `slot ${slot} 의 스냅샷으로 LS의 sessions / overrides / batchRuns 를 통째 덮어씁니다.\n\n현재 데이터는 사라집니다 (복원 직전 IDB에 자동 1회 백업 후 진행).\n\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                try {
                    // triggerBackupAsync + 200ms sleep 대신 createBackupNow await —
                    //   실제로 모든 backup이 끝난 뒤에만 복원을 진행해서 safety net이 실제로 동작하게 만든다.
                    // pre-restore backup 실패는 조용히 삼키지 않고 사용자 confirm으로 승격.
                    try {
                        await createBackupNow('pre-restore');
                    } catch (be) {
                        dwarn('pre-restore backup 실패', be);
                        const proceed = await twConfirm({
                            title: 'pre-restore 백업 실패',
                            message: `복원 직전 자동 백업을 만들지 못했습니다 (${be.message || be}).\n\nsafety net 없이 그대로 복원을 진행하면 현재 데이터는 되돌릴 수 없습니다.\n\n그래도 계속하시겠습니까?`,
                            danger: true,
                        });
                        if (!proceed) { toast('복원 취소됨 (pre-restore 백업 실패)', 'warn'); return; }
                    }
                    const r = await restoreFromBackupSlot(slot, 'overwrite');
                    logActivity('restore', `IDB 슬롯 복원`, { slot, sessions: r.sessions, runs: r.runs, overrides: r.overrides });
                    toast(`복원 완료: 세션 ${r.sessions} / run ${r.runs} / override ${r.overrides}`, 'success');
                    invalidateWorkspaceStatsCache('slot-restore');
                    refreshWorkspaceUi({ force: true, reason: 'slot-restore' });
                    // 활성 run 메모리 동기화
                    try { syncBatchRunFromLs(); renderBatchRun(); } catch {}
                } catch (err) { toast(`복원 실패: ${err.message}`, 'error'); }
                return;
            }
            // 부분 복원 — 범위 선택 다이얼로그 후 제한된 scope만 덮어씀.
            const rsp = e.target.closest('.tw-btn-ws-slot-restore-partial');
            if (rsp) {
                const slot = Number(rsp.getAttribute('data-slot'));
                let counts = null;
                try {
                    const all = await readAllBackupSlots();
                    const s = all.find(x => x && x.slot === slot);
                    if (!s) { toast(`slot ${slot} 비어 있음`, 'warn'); return; }
                    counts = {
                        sessions: Object.keys(s.sessions || {}).length,
                        runs: Object.keys(s.runs || {}).length,
                        overrides: Object.values(s.overrides || {}).reduce((acc, b) => acc + Object.keys(b || {}).length, 0),
                    };
                } catch (_) { /* counts 없이도 다이얼로그는 열 수 있음 */ }
                const scope = await twChooseRestoreScope({ slot, counts });
                if (!scope) return;
                try {
                    // 부분 복원도 동일하게 사전 백업 await.
                    // 부분 복원도 pre-restore backup 실패를 사용자 confirm으로 승격.
                    try {
                        await createBackupNow('pre-restore');
                    } catch (be) {
                        dwarn('pre-restore backup 실패', be);
                        const proceed = await twConfirm({
                            title: 'pre-restore 백업 실패',
                            message: `부분 복원 직전 자동 백업을 만들지 못했습니다 (${be.message || be}).\n\nsafety net 없이 계속하시겠습니다?`,
                            danger: true,
                        });
                        if (!proceed) { toast('부분 복원 취소됨 (pre-restore 백업 실패)', 'warn'); return; }
                    }
                    const r = await restoreFromBackupSlot(slot, 'overwrite', scope);
                    const picked = [scope.sessions && '세션', scope.runs && 'run', scope.overrides && 'override'].filter(Boolean).join(' / ');
                    logActivity('restore', `IDB 슬롯 부분 복원`, { slot, picked, sessions: r.sessions, runs: r.runs, overrides: r.overrides });
                    toast(`부분 복원 완료(${picked}): 세션 ${r.sessions} / run ${r.runs} / override ${r.overrides}`, 'success');
                    invalidateWorkspaceStatsCache('slot-partial-restore');
                    refreshWorkspaceUi({ force: true, reason: 'slot-partial-restore' });
                    try { syncBatchRunFromLs(); renderBatchRun(); } catch {}
                } catch (err) { toast(`부분 복원 실패: ${err.message}`, 'error'); }
                return;
            }
        }

        // Activity / 감사 로그 섹션 + 콘솔 로그 레벨 토글
        const activitySection = $('.tw-ws-activity-section', overlay);
        function refreshLogLevelButtons() {
            if (!activitySection) return;
            const cur = (() => {
                try {
                    const stored = localStorage.getItem('tms_workflow_log_level');
                    return (stored && LOG_LEVEL_RANK[stored] != null) ? stored : 'warn';
                } catch { return 'warn'; }
            })();
            activitySection.querySelectorAll('.tw-btn-ws-log-level').forEach(b => {
                b.classList.toggle('is-active', b.getAttribute('data-level') === cur);
            });
        }
        function refreshActivityTable() {
            const body = activitySection && $('.tw-ws-activity-body', activitySection);
            if (!body) return;
            const log = getActivityLog();
            if (!log.length) {
                body.innerHTML = `<div class="tw-ws-empty">감사 로그가 비어 있습니다.</div>`;
                return;
            }
            body.innerHTML = log.map(e => {
                const ts = new Date(e.t || 0);
                const tstr = isFinite(ts.getTime()) ? `${String(ts.getMonth()+1).padStart(2,'0')}-${String(ts.getDate()).padStart(2,'0')} ${String(ts.getHours()).padStart(2,'0')}:${String(ts.getMinutes()).padStart(2,'0')}:${String(ts.getSeconds()).padStart(2,'0')}` : '?';
                const cat = String(e.cat || 'misc');
                const meta = e.meta != null ? (typeof e.meta === 'string' ? e.meta : (() => { try { return JSON.stringify(e.meta); } catch { return ''; } })()) : '';
                return `<div class="tw-ws-activity-row">
                    <span class="ts">${escapeHtml(tstr)}</span>
                    <span class="cat cat-${escapeHtml(cat)}">${escapeHtml(cat)}</span>
                    <span class="msg">${escapeHtml(String(e.msg || ''))}${meta ? `<span class="meta">${escapeHtml(meta)}</span>` : ''}</span>
                </div>`;
            }).join('');
        }
        function attachWorkspaceActivityHandlers() {
            if (!activitySection) return;
            activitySection.addEventListener('click', onWorkspaceActivityClick);
        }

        async function onWorkspaceActivityClick(e) {
            const lv = e.target.closest('.tw-btn-ws-log-level');
            if (lv) {
                const level = lv.getAttribute('data-level');
                if (level && LOG_LEVEL_RANK[level] != null) {
                    try { localStorage.setItem('tms_workflow_log_level', level); } catch {}
                    LOG_RANK = LOG_LEVEL_RANK[level];
                    refreshLogLevelButtons();
                    toast(`콘솔 로그 레벨 → ${level}`, 'info');
                    logActivity('config', `로그 레벨 변경 → ${level}`);
                    refreshActivityTable();
                }
                return;
            }
            if (e.target.closest('.tw-btn-ws-activity-refresh')) { refreshActivityTable(); return; }
            if (e.target.closest('.tw-btn-ws-activity-clear')) {
                const ok = await twConfirm({
                    title: '감사 로그 비우기',
                    message: `메모리·LS 의 activity 로그를 모두 지웁니다.\n\n계속하시겠습니까?`,
                    danger: true,
                });
                if (!ok) return;
                clearActivityLog();
                refreshActivityTable();
                toast('감사 로그를 비웠습니다.', 'success');
                return;
            }
        }

        // Run 행 → 채팅 세션 역방향 점프 popover
        function closeRunSessionsPopover() {
            const ex = document.querySelector('.tw-ws-run-sessions-popover');
            if (ex) ex.remove();
        }
        function openRunSessionsPopover(anchor, runId) {
            closeRunSessionsPopover();
            const sessions = findSessionsForRun(runId);
            const pop = document.createElement('div');
            pop.className = 'tw-ws-run-sessions-popover';
            const headHtml = `<div class="head"><span>💬 run ${escapeHtml(runId)} → 세션 (${sessions.length})</span><button type="button" class="tw-btn tw-btn-ghost tw-ws-run-sessions-close" style="font-size:11px;padding:2px 8px">닫기</button></div>`;
            const rowsHtml = sessions.length
                ? sessions.map(s => {
                    const ts = s.updated ? new Date(s.updated).toISOString().slice(0,16).replace('T',' ') : '';
                    return `<a href="#" class="session-row" data-session-id="${escapeHtml(s.stringId)}">
                        <div><span class="sid">${escapeHtml(s.stringId)}</span> <span style="color:#888;font-size:11px">· ${s.msgCount}msg · ${escapeHtml(ts)}</span></div>
                        ${s.lastMsgPreview ? `<div class="preview">${escapeHtml(s.lastMsgPreview)}</div>` : ''}
                    </a>`;
                }).join('')
                : `<div class="tw-ws-empty">관련 세션이 없습니다.</div>`;
            pop.innerHTML = headHtml + rowsHtml;
            const rect = anchor.getBoundingClientRect();
            pop.style.top = `${Math.round(rect.bottom + window.scrollY + 4)}px`;
            pop.style.left = `${Math.round(rect.left + window.scrollX)}px`;
            document.body.appendChild(pop);
            pop.addEventListener('click', (ev) => {
                if (ev.target.closest('.tw-ws-run-sessions-close')) { closeRunSessionsPopover(); return; }
                const row = ev.target.closest('.session-row');
                if (row) {
                    ev.preventDefault();
                    const sid = row.getAttribute('data-session-id');
                    closeRunSessionsPopover();
                    try {
                        // 모달 닫기 (워크스페이스 탭 → 채팅 패널 보이게)
                        // selector 오류 guard — 실제 클래스는 .tw-btn-settings-close.
                        //   popover 점프 도입 시 typo로 모달이 안 닫혀서
                        //   채팅 탭 점프가 처음부터 시각적으로 작동 안 했음.
                        const closeBtn = $('.tw-btn-settings-close', overlay);
                        if (closeBtn) closeBtn.click();
                        if (typeof setMainTab === 'function') setMainTab('chat');
                        try { currentStringId = sid; } catch {}
                        try { if (typeof loadSegmentInfo === 'function') loadSegmentInfo(sid); } catch (e) { dwarn('loadSegmentInfo 실패', e); }
                        try { if (typeof renderChatHistory === 'function') renderChatHistory(); } catch (e) { dwarn('renderChatHistory 실패', e); }
                        logActivity('config', `\uc138\uc158 \uc810\ud504`, { runId, sessionId: sid });
                    } catch (err) { dwarn('\uc138\uc158 \uc810\ud504 \uc2e4\ud328', err); }
                }
            });
            // 외부 클릭으로 닫기
            setTimeout(() => {
                document.addEventListener('click', function offClick(ev) {
                    if (!pop.contains(ev.target) && !ev.target.closest('.tw-btn-ws-run-sessions')) {
                        closeRunSessionsPopover();
                        document.removeEventListener('click', offClick, true);
                    }
                }, true);
            }, 0);
        }
        // runs 섹션에 sessions 버튼 클릭 위임 (capture)
        function attachRunSessionsPopoverHandlers() {
            const runsForSessions = $('.tw-ws-runs-section', overlay);
            if (!runsForSessions) return;
            runsForSessions.addEventListener('click', onRunSessionsPopoverClick);
        }

        function onRunSessionsPopoverClick(e) {
            const btn = e.target.closest('.tw-btn-ws-run-sessions');
            if (!btn || btn.disabled) return;
            e.stopPropagation();
            const rid = btn.getAttribute('data-run-id');
            openRunSessionsPopover(btn, rid);
        }

        // 위험 영역 (Factory Reset)
        function attachWorkspaceDangerHandlers() {
            const dangerSection = $('.tw-ws-danger-section', overlay);
            if (!dangerSection) return;
            dangerSection.addEventListener('click', onWorkspaceDangerClick);
        }

        async function createVerifiedPreResetBackup(label) {
            toast('초기화 전 백업을 만드는 중입니다...', 'info');
            const ok = await preActionBackup(label);
            if (!ok) throw new Error('초기화 전 백업을 만들지 못했습니다.');
            toast('초기화 전 백업 완료. 초기화를 진행합니다.', 'success');
            return true;
        }

        async function onWorkspaceDangerClick(e) {
            const isFull = !!e.target.closest('.tw-btn-ws-danger-reset-full');
            const isWs = !isFull && !!e.target.closest('.tw-btn-ws-danger-reset');
            if (!isFull && !isWs) return;
            const label = isFull ? '전체 초기화 (프롬프트 포함)' : '워크스페이스 초기화';
            const ok = await twConfirm({
                title: `🚨 ${label}`,
                message: `워크스페이스 LS 키${isFull ? ' + 시스템 프롬프트' : ''} 를 모두 삭제합니다.\n\n` +
                    `초기화 전 백업을 먼저 만들고, 성공이 확인된 뒤에만 초기화를 진행합니다.\n` +
                    `백업 실패 시 초기화는 중단됩니다. 이후 IDB 슬롯의 [♻ 복원] 으로 되돌릴 수 있습니다.\n\n` +
                    `정말 진행하시겠습니까?`,
                danger: true,
            });
            if (!ok) return;
            try {
                await createVerifiedPreResetBackup(label);
                const r = factoryResetWorkspace({ includePrompts: isFull });
                logActivity('reset', `${label} 완료`, { keys: r.clearedKeys.length, includePrompts: r.promptsCleared });
                toast(`초기화 완료: ${r.clearedKeys.length} 개 LS 키 삭제`, 'success');
                invalidateWorkspaceStatsCache('workspace-reset');
                refreshWorkspaceUi({ force: true, reason: 'workspace-reset' });
                // 메모리 동기화
                try { syncBatchRunFromLs(); } catch {}
                try { if (typeof renderBatchRun === 'function') renderBatchRun(); } catch {}
            } catch (err) {
                logActivity('error', `${label} 실패`, { msg: String(err && err.message || err) });
                toast(`초기화 실패: ${err.message || err}`, 'error');
            }
        }

        function attachSessionMaintenanceHandlers() {
            const pruneButton = $('.tw-btn-session-prune', overlay);
            if (!pruneButton) return;
            pruneButton.addEventListener('click', onSessionPruneClick);
        }

        function onSessionPruneClick() {
            const removed = pruneExpiredSessions();
            if (removed > 0) {
                toast(`오래된 세션 ${removed}개 삭제됨`, 'success');
            } else {
                toast(`${getStorageTuningValue('sessionTtlDays')}일 이상 된 세션이 없습니다.`, 'info');
            }
            invalidateWorkspaceStatsCache('session-prune');
            refreshSessionStats({ force: true, reason: 'session-prune' });
        }

        attachWorkspaceHandlers();

        // export 체크박스 매트릭스 + 프리셋
        const exportMatrix = $('.tw-ws-export-matrix', overlay);
        function getExportMatrix() {
            const get = (key) => {
                const el = exportMatrix && exportMatrix.querySelector(`input[data-export-key="${key}"]`);
                return !!(el && el.checked);
            };
            return {
                sessions: get('sessions'),
                prompts: get('prompts'),
                promptContent: get('promptContent'),
                categoryGuidelines: get('categoryGuidelines'),
                batchRuns: get('batchRuns'),
                overrides: get('overrides'),
                stripRaw: get('stripRaw'),
            };
        }
        function setExportMatrix(state) {
            for (const [k, v] of Object.entries(state)) {
                const el = exportMatrix && exportMatrix.querySelector(`input[data-export-key="${k}"]`);
                if (el) el.checked = !!v;
            }
        }
        function refreshExportMatrixCounts() {
            if (!exportMatrix) return;
            const ws = (() => {
                try {
                    if (typeof getCachedWorkspaceStats === 'function') return getCachedWorkspaceStats().ws;
                    return getWorkspaceStats();
                } catch { return null; }
            })();
            if (!ws) return;
            let cgCount = 0;
            try {
                const cg = loadCategoryGuidelines();
                cgCount = Object.keys(cg).filter(k => (cg[k]?.content || '').trim().length > 0).length;
            } catch (_) {}
            const counts = {
                sessions: ws.sessionCount,
                prompts: ws.promptCount,
                batchRuns: ws.runCount,
                overrides: ws.overrideCount,
                categoryGuidelines: cgCount,
            };
            for (const [k, v] of Object.entries(counts)) {
                const el = exportMatrix.querySelector(`[data-count="${k}"]`);
                if (el) el.textContent = `(${v})`;
            }
        }
        refreshExportMatrixCounts();
        // 매트릭스 카운트는 워크스페이스 진입 시 한 번 더 갱신되도록 refreshWorkspaceUi에 hook
        const _origRefreshWs = refreshWorkspaceUi;
        refreshWorkspaceUi = function patchedRefreshWorkspaceUi(options = {}) {
            try { _origRefreshWs(options); } catch (e) { dwarn('ws refresh 실패', e); }
            try { refreshExportMatrixCounts(); } catch {}
            try { refreshActivityTable(); } catch (e) { dwarn('activity refresh 실패', e); }
            try { refreshLogLevelButtons(); } catch (e) { dwarn('log btn refresh 실패', e); }
        };
        // 초기 1회 강제 호출 (워크스페이스 탭 처음 들어오면 자동 호출되지만, activity 초기 표시를 보장)
        try { refreshActivityTable(); refreshLogLevelButtons(); } catch {}

        $('.tw-btn-export-selected', overlay).addEventListener('click', () => {
            const m = getExportMatrix();
            if (!m.sessions && !m.prompts && !m.batchRuns && !m.overrides && !m.categoryGuidelines) {
                toast('백업할 항목을 1개 이상 선택하세요.', 'warn');
                return;
            }
            const json = exportSessionsJson({
                includeSessions: m.sessions,
                includePrompts: m.prompts,
                includeBatchRuns: m.batchRuns,
                includeOverrides: m.overrides,
                includeCategoryGuidelines: m.categoryGuidelines,
                stripRawSegments: m.stripRaw,
                redactPromptContent: !m.promptContent, // 본문 포함 체크 시 raw
            });
            const parts = [];
            if (m.sessions) parts.push('s');
            if (m.prompts) parts.push('p');
            if (m.categoryGuidelines) parts.push('c');
            if (m.batchRuns) parts.push('r');
            if (m.overrides) parts.push('o');
            const tag = parts.join('') || 'empty';
            const fname = `tms_backup_${tag}_${new Date().toISOString().slice(0,10)}.json`;
            downloadJson(json, fname);
            const labels = [];
            if (m.sessions) labels.push('세션');
            if (m.prompts) labels.push(m.promptContent ? '프롬프트(raw)' : '프롬프트(제목)');
            if (m.categoryGuidelines) labels.push('카테고리');
            if (m.batchRuns) labels.push('run');
            if (m.overrides) labels.push('override');
            toast(`백업 다운로드: ${labels.join(' + ')}` + (m.batchRuns && m.stripRaw ? ' (raw 제외)' : ''), 'success');
        });

        overlay.querySelectorAll('.tw-btn-export-preset').forEach(btn => {
            btn.addEventListener('click', () => {
                const preset = btn.getAttribute('data-preset');
                if (preset === 'sessions') {
                    setExportMatrix({ sessions: true, prompts: false, promptContent: false, categoryGuidelines: false, batchRuns: false, overrides: false });
                } else if (preset === 'sessions+prompts') {
                    setExportMatrix({ sessions: true, prompts: true, promptContent: false, categoryGuidelines: false, batchRuns: false, overrides: false });
                } else if (preset === 'workspace') {
                    setExportMatrix({ sessions: true, prompts: true, promptContent: true, categoryGuidelines: true, batchRuns: true, overrides: true });
                }
                toast(`프리셋 적용: ${btn.textContent.trim()}`, 'info');
            });
        });

        function downloadJson(json, filename) {
            const blob = new Blob([json], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = filename;
            a.click();
        }

        const importFileInput = $('.tw-session-import-file', overlay);
        $('.tw-btn-session-import', overlay).addEventListener('click', () => {
            importFileInput.click();
        });
        importFileInput.addEventListener('change', async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;

            try {
                const text = await file.text();
                const preview = JSON.parse(text);
                const hasSessions = !!preview.sessions;
                const hasPrompts = !!preview.prompts;
                const hasOverrides = !!preview.overrides;
                const hasBatchRuns = !!preview.batchRuns;
                const hasCategoryGuidelines = preview.categoryGuidelines !== undefined;
                const sessionCount = hasSessions ? Object.keys(preview.sessions).length : 0;
                const promptCount = hasPrompts ? preview.prompts.length : 0;
                const overrideCount = hasOverrides
                    ? Object.values(preview.overrides).reduce((s, b) => s + Object.keys(b || {}).length, 0)
                    : 0;
                const batchRunCount = hasBatchRuns ? Object.keys(preview.batchRuns).length : 0;
                const categoryGuidelineCount = hasCategoryGuidelines
                    ? Object.keys(preview.categoryGuidelines || {}).filter(k => (preview.categoryGuidelines[k]?.content || '').trim().length > 0).length
                    : 0;

                if (!hasSessions && !hasPrompts && !hasOverrides && !hasBatchRuns && !hasCategoryGuidelines) {
                    toast('유효하지 않은 백업 파일입니다.', 'error');
                    importFileInput.value = '';
                    return;
                }

                // 항목별 신규/덮어쓸/동일 카운트 미리보기
                let diff = null;
                try { diff = diffImportPreview(preview); } catch (e) { dwarn('diff 실패', e); }
                const fmtDiff = (label, total, d) => {
                    if (!d) return `• ${label} ${total}개`;
                    return `• ${label} ${total}개 → 신규 ${d.added} / 덮어쓸 ${d.overwrite} / 동일 ${d.same}`;
                };
                const previewLines = [];
                if (hasSessions) previewLines.push(fmtDiff('세션', sessionCount, diff && diff.sessions));
                if (hasPrompts) previewLines.push(fmtDiff('프롬프트', promptCount, diff && diff.prompts));
                if (hasCategoryGuidelines) previewLines.push(`• 카테고리 가이드라인 ${categoryGuidelineCount}개`);
                if (hasBatchRuns) previewLines.push(fmtDiff('batch run', batchRunCount, diff && diff.batchRuns));
                if (hasOverrides) previewLines.push(fmtDiff('override entry', overrideCount, diff && diff.overrides));

                // 사용자에게 복원 범위 선택 요청
                let restorePrompts = false;
                if (hasPrompts) {
                    restorePrompts = await twConfirm({
                        title: '프롬프트 복원 여부',
                        message: `이 백업에는 다음이 포함되어 있습니다:\n\n` + previewLines.join('\n') +
                            `\n\n프롬프트도 함께 복원하시겠습니까?`,
                        confirmLabel: '세션 + 프롬프트',
                        cancelLabel: '세션만',
                    });
                }

                // 카테고리 가이드라인 복원 여부
                let restoreCategoryGuidelines = false;
                if (hasCategoryGuidelines) {
                    restoreCategoryGuidelines = await twConfirm({
                        title: '카테고리 가이드라인 복원',
                        message: `이 백업에는 카테고리 가이드라인 ${categoryGuidelineCount}개가 있습니다.\n\n기존 22개 슬롯은 통째로 덮어쓰여집니다.\n복원하시겠습니까?`,
                        confirmLabel: '복원',
                        cancelLabel: '건너뜀',
                        danger: true,
                    });
                }

                // workspace 백업이면 overrides/batchRuns 복원 여부 추가 prompt
                let restoreOverrides = false;
                let restoreBatchRuns = false;
                if (hasOverrides || hasBatchRuns) {
                    restoreBatchRuns = await twConfirm({
                        title: '워크스페이스 복원 여부',
                        message: `이 백업에 포함된 워크스페이스 데이터를 복원하시겠습니까?\n\n` +
                            (hasBatchRuns ? fmtDiff('batch run', batchRunCount, diff && diff.batchRuns) + ' (raw segment 제외)\n' : '') +
                            (hasOverrides ? fmtDiff('override entry', overrideCount, diff && diff.overrides) + '\n' : '') +
                            `\n기존 데이터는 동일 키 기준으로 덮어씌워집니다.`,
                        confirmLabel: '복원',
                        cancelLabel: '건너뜀',
                        danger: true,
                    });
                    restoreOverrides = restoreBatchRuns && hasOverrides;
                }

                // 세션 복원 최종 확인 — diff 요약 재표시
                if (hasSessions) {
                    const lines = [];
                    if (diff && diff.sessions) {
                        lines.push(fmtDiff('세션', sessionCount, diff.sessions));
                    } else {
                        lines.push(`세션 ${sessionCount}개`);
                    }
                    if (restorePrompts) lines.push(fmtDiff('프롬프트', promptCount, diff && diff.prompts));
                    if (restoreBatchRuns) lines.push(fmtDiff('batch run', batchRunCount, diff && diff.batchRuns));
                    if (restoreOverrides) lines.push(fmtDiff('override entry', overrideCount, diff && diff.overrides));
                    const msg = lines.join('\n') + `\n\n동일 키는 덮어쓰기됩니다 (값이 같으면 변화 없음).\n계속하시겠습니까?`;
                    const okRestore = await twConfirm({ title: '복원 확인', message: msg, danger: true });
                    if (!okRestore) {
                        importFileInput.value = '';
                        return;
                    }
                }

                const result = importSessionsJson(text, {
                    restoreSessions: hasSessions,
                    restorePrompts: restorePrompts,
                    restoreOverrides: restoreOverrides,
                    restoreBatchRuns: restoreBatchRuns,
                    restoreCategoryGuidelines: restoreCategoryGuidelines,
                });

                const parts = [];
                if (result.sessionsCount > 0) parts.push(`세션 ${result.sessionsCount}개`);
                if (result.promptsCount > 0) parts.push(`프롬프트 ${result.promptsCount}개`);
                if (result.categoryGuidelinesCount > 0) parts.push(`카테고리 ${result.categoryGuidelinesCount}개`);
                if (result.batchRunsCount > 0) parts.push(`batch run ${result.batchRunsCount}개`);
                if (result.overridesCount > 0) parts.push(`override ${result.overridesCount}개`);
                toast(`복원 완료: ${parts.join(', ')}`, 'success');

                invalidateWorkspaceStatsCache('json-import');
                refreshSessionStats({ force: true, reason: 'json-import' });
                // 프롬프트도 복원됐으면 드롭다운 갱신
                if (result.promptsCount > 0) {
                    renderAllPromptSelects(modalEl);
                    refresh(); // 프롬프트 편집 화면도 갱신
                }
                // 카테고리 가이드라인 복원 시 settings 패널도 갱신
                if (result.categoryGuidelinesCount > 0) {
                    try { refreshExportMatrixCounts(); } catch (_) {}
                }
            } catch (err) {
                toast('복원 실패: ' + err.message, 'error');
                console.error('[TMS-WF] import error', err);
            }
            importFileInput.value = '';
        });

        $('.tw-btn-session-clear-all', overlay).addEventListener('click', async () => {
            const stats = getSessionStats();
            if (stats.count === 0) {
                toast('삭제할 세션이 없습니다.', 'info');
                return;
            }
            const ok = await twConfirm({
                title: '모든 세션 삭제',
                message: `정말로 ${stats.count}개의 모든 세션을 삭제하시겠습니까?\n\n⚠️ 세션만 삭제되며 시스템 프롬프트는 보존됩니다.\n이 작업은 되돌릴 수 없습니다.`,
                danger: true,
            });
            if (!ok) return;
            clearAllSessions();
            toast('모든 세션이 삭제되었습니다. (프롬프트는 보존됨)', 'success');
            invalidateWorkspaceStatsCache('session-clear-all');
            refreshSessionStats({ force: true, reason: 'session-clear-all' });
            if (currentStringId) renderChatHistory();
        });

        // 초기화 시 통계 로드
        refreshWorkspaceUi();
    }

    // ========================================================================
    // §21 단축키 등록 (Alt+Z) + 디버그 export
    // ========================================================================
    function notifyModalOpenFailure(label, err) {
        const msg = `${label}: ${err && err.message || err}`;
        toast(msg, 'error');
        try { logActivity('error', msg); } catch (_) {}
    }
    const HOTKEY_FOCUS_POLICIES = Object.freeze({
        A: '모달 내부 또는 일반 페이지 포커스에서는 Alt+Z를 허용한다.',
        B: '모달 밖 INPUT/contentEditable 포커스에서는 사용자의 입력을 보호하기 위해 차단한다.',
        C: '모달 밖 TEXTAREA 포커스는 TMS 번역 입력창으로 간주해 허용한다.',
    });
    function shouldHandleAltZForTarget(target) {
        const inOwnModal = !!(modalEl && target && target.nodeType && modalEl.contains(target));
        if (inOwnModal) return { ok: true, policy: 'A', reason: 'own-modal' };
        const tagName = String(target && target.tagName || '').toUpperCase();
        if (tagName === 'INPUT' || !!(target && target.isContentEditable)) {
            return { ok: false, policy: 'B', reason: 'input-or-contenteditable' };
        }
        if (tagName === 'TEXTAREA') {
            return { ok: true, policy: 'C', reason: 'textarea' };
        }
        return { ok: true, policy: 'A', reason: 'page' };
    }
    document.addEventListener('keydown', (e) => {
        // Alt+Z (Mac에선 Option+Z). e.code 기준으로 키보드 레이아웃 영향을 줄인다.
        const isAltZ = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey &&
                       e.code === 'KeyZ';
        if (!isAltZ) return;

        const tgt = e.target;
        const hotkeyDecision = shouldHandleAltZForTarget(tgt);
        if (!hotkeyDecision.ok) {
            dverbose(`Alt+Z - 정책 ${hotkeyDecision.policy} 차단:`, hotkeyDecision.reason);
            return;
        }
        if (hotkeyDecision.policy === 'C') {
            dverbose('Alt+Z - 정책 C 허용:', hotkeyDecision.reason);
        }

        e.preventDefault();
        e.stopPropagation();

        dverbose('Alt+Z 감지 → 모달 토글 시도');
        try {
            if (modalEl && modalEl.style.display !== 'none' && !modalEl.classList.contains('tw-hidden')) {
                dverbose('모달 숨기기');
                hideModal();
            } else {
                dverbose('모달 열기 시도');
                showModal().catch(err => {
                    console.error('[TMS-WF] showModal 실패:', err);
                    notifyModalOpenFailure('TMS Workflow 모달 오픈 실패', err);
                });
            }
        } catch (err) {
            console.error('[TMS-WF] 에러:', err);
            notifyModalOpenFailure('TMS Workflow 에러', err);
        }
    }, true);

    // 진단용: window에 함수 노출
    // debug surface gate — localStorage.tms_workflow_debug_surface === 'on'일 때만
    //   getSegment / getCurrentStringId / getParams 등 상세 디버그 surface를 노출한다.
    //   open / close / version은 관리용으로 항상 남겨 둔다.
    {
        window.tmsWorkflow = {
            open: () => showModal(),
            close: () => hideModal(),
        };
        if (isDebugSurfaceEnabled({ warn: true })) {
            window.tmsWorkflow.getCurrentStringId = () => getCurrentStringId(true);
            window.tmsWorkflow.getParams = () => getUrlParams();
            window.tmsWorkflow.getSegment = async (id) => {
                const sid = id || getCurrentStringId();
                if (!sid) return null;
                return await fetchSegmentDetail(sid);
            };
        }
    }

    // node 테스트 환경에서만 내부 순수 함수를 노출 (브라우저에서는 영향 없음)
    if (typeof globalThis !== 'undefined' && globalThis.__TMS_TEST_HOOK__) {
        globalThis.__TMS_TEST_EXPORTS__ = {
            // validators
            validatePhase1Compact, validatePhase2Compact, validatePhase3Compact, computeTranslationWarnings,
            parseBatchPhaseOutput,
            extractPlaceholders, analyzeIdCoverage, normalizeId,
            classifyCoverageRepair, repairParsedPhaseExtraIds, repairParsedEscapedControlTokens,
            summarizeSavedResultShape, formatSavedResultShapeSummary, classifySavedResultShapeIssue,
            extractStringIdFromItem,
            collectPhase1CategoryIds,
            TOKEN_PATTERN_PARTS, buildTokenPattern, containsCjkIdeograph,
            listEscapedMarkupTags, listUrls, listNumberSequences,
            normalizeTbTermRow, extractVisibleTbTerms, extractBatchApiTerms, buildBatchTbSummary,
            normalizePromptTableCell, formatBatchTbSummary, formatBatchSegmentList,
            formatPhase1ResultTsv, formatPhase2ResultTsv,
            resolveFinalCandidate,
            // diff
            diffWords, tokenizeForDiff, renderDiffHtml,
            // override LS
            getReviewOverride, setReviewOverride, clearReviewOverride,
            loadReviewOverrides, saveReviewOverrides, countReviewOverridesForRun,
            gcOrphanReviewOverrides, normalizeReviewOverrideEntry,
            buildReviewOverrideGcIndex, normalizeActiveRunIdForKnownRuns,
            // applied-from-batch
            recordAppliedFromBatch, getAppliedFromBatch,
            normalizeAppliedFromBatchRecord, getAppliedFromBatchTextState,
            pruneAppliedFromBatchOrphans,
            // export/compare/log 헬퍼
            findPriorRunsForCurrent, buildRunCompareRows,
            buildCsvFromRun, buildJsonExportFromRun,
            buildFilteredLogLines,
            // API helpers
            fetchActiveResultSnapshot, formatTaskFailureTraceback,
            normalizeBatchNotesChunkSize, isRetryableBatchNotesError, mergeBatchNotes,
            // 배치 패널 카드 통계
            buildBatchSummaryStats, computeAppliedStats,
            buildBatchValidationDiagnostics, formatBatchValidationDiagnosticReport,
            buildBatchValidationDiagnosticsForRun,
            // IDB backup helpers
            openBackupDb, buildBackupSnapshot, _stripRunForBackup,
            // storage/maintenance helpers
            getWorkspaceStats, runModalOpenMaintenance,
            // misc
            escapeHtml, LS_KEYS,
            getDebugSurfaceSetting, isDebugSurfaceEnabled,
            pruneCorruptedStorageQuarantine, parseCorruptedStorageTimestamp, copyActivityMeta,
            normalizeStorageTuning, loadStorageTuning, saveStorageTuning,
            resetStorageTuning, getStorageTuningValue, getBatchRunRetentionPolicy,
            normalizeBatchPhasePromptConfig, loadBatchPhasePromptConfig, saveBatchPhasePromptConfig,
            migrateBatchPhasePromptConfigStorage, getBatchPhaseFrame, getBatchPhasePromptDefault,
            createCategorySnapshotMeta, normalizeActiveCategoryIdsWithMeta,
            HOTKEY_FOCUS_POLICIES, shouldHandleAltZForTarget,
        };
    }

    console.log('%c[TMS Workflow v' + SCRIPT_VERSION + '] 로드됨. Alt+Z로 모달 오픈 · 워크스페이스 탭에 📜 Activity / 🚨 위험 영역 카드 포함', 'background:#4ade80;color:#000;padding:2px 6px;border-radius:3px;font-weight:600');
    console.log('%c[TMS Workflow] 진단: window.tmsWorkflow.open() / window.tmsLog("verbose") · window.tmsActivity는 localStorage.tms_workflow_debug_surface=on 시 노출', 'color:#888');
    // 활성 인스턴스가 정확히 어떤 버전인지 확인할 수 있도록 window 노출
    try { window.tmsWorkflow = window.tmsWorkflow || {}; window.tmsWorkflow.version = SCRIPT_VERSION; } catch (_) {}
})();
