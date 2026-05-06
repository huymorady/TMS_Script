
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
