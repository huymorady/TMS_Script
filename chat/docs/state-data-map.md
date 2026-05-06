# cat-tool-chat 상태 / 저장소 지도 (v0.8.41)

이 문서는 `cat-tool-chat.user.js`가 쓰는 상태와 저장소를 한눈에 찾기 위한 지도다.

대상:
- 원본 소스: `src/cat-tool-chat/`
- 배포 파일: `cat-tool-chat.user.js`
- 기준 버전: `SCRIPT_VERSION = 0.8.41`

중요 원칙:
- `localStorage`가 주 저장소다.
- `IndexedDB`는 복구용 ring backup이다. 주 저장소로 보지 않는다.
- 배치 phase는 화면과 내부 계약 모두 `Phase 1/2/3`에 대응하며, 내부 tag와 run field는 `phase1`, `phase2`, `phase3`를 사용한다.
- v0.8.40 이전에는 내부 tag/field가 `1+2 / 3 / 4+5`, `phase12 / phase3 / phase45`였지만, 현재 runtime은 새 phase contract만 사용한다.
- 상태 구조를 바꾸면 렌더링, export/import, backup/restore, 테스트 문서를 같이 확인한다.

---

## 빠른 지도

| 상태 영역 | 저장 위치 / 키 | 주 소유 파일 | 주요 읽기/쓰기 흐름 | 주의점 |
|---|---|---|---|---|
| 시스템 프롬프트 | `LS_KEYS.SYSTEM_PROMPTS`, `LS_KEYS.ACTIVE_PROMPT_ID` | `sections/09-prompts.js`, `sections/20-settings/04-system-prompts.js` | 채팅 프롬프트 선택, 설정 UI 저장 | 배치 phase 프롬프트와 분리되어 있다. |
| Phase 프롬프트 | `LS_KEYS.BATCH_PHASE_PROMPTS`, `LS_KEYS.BATCH_PHASE_PROMPT_CONFIG` | `sections/09-prompts.js`, `sections/20-settings/02-phase-prompts.js` | 배치 Phase 1/2/3 실행 prompt builder | 슬롯명은 `phase1`, `phase2`, `phase3`이고 frame/default seed는 config를 거친다. |
| 카테고리 가이드라인 | `LS_KEYS.CATEGORY_GUIDELINES`, `LS_KEYS.CATEGORY_GUIDELINES_ENABLED` | `sections/09-prompts.js`, `sections/20-settings/03-category-guidelines.js` | Phase 2/3 프롬프트 주입, 설정 UI | 0번 공통 카테고리는 항상 활성 후보에 포함된다. |
| 채팅 세션 | `LS_KEYS.SESSIONS` | `sections/07-sessions.js` | 채팅 렌더/전송/가져오기/내보내기 | TTL 정리와 run 연결 정리가 함께 걸려 있다. |
| 배치 run | `LS_KEYS.BATCH_RUNS`, `LS_KEYS.ACTIVE_BATCH_RUN` | `sections/15-batch-state.js` | 배치 수집, phase 실행, 결과/로그/리뷰 화면 | GC는 최근 run 10개와 활성 run 중심이다. |
| 배치 적용 기록 | `LS_KEYS.APPLIED_FROM_BATCH` | `sections/11-applied-from-batch.js` | 리뷰 탭 적용, textarea drift 감지 | run 삭제/복원/가져오기 후 고아 기록 정리가 필요하다. |
| 리뷰 직접 수정 | `LS_KEYS.REVIEW_OVERRIDES` | `sections/12-review-overrides.js` | 리뷰 행 inline edit, 최종 후보 계산 | phase 원본은 불변으로 두고 override만 별도 저장한다. |
| 모달 위치/크기 | `LS_KEYS.MODAL_POS`, `LS_KEYS.MODAL_SIZE` | `sections/16-modal/*`, `sections/18-modal-lifecycle.js` | 모달 이동/크기 조절 | UI만 담당한다. 데이터 복원 대상은 아니다. |
| 작업 로그 | `LS_KEYS.ACTIVITY_LOG` | `sections/03-activity.js` | 워크스페이스 activity 탭, debug surface | 운영 추적용 ring 로그다. |
| 보관/성능 설정 | `LS_KEYS.STORAGE_TUNING` | `sections/02-utils.js`, `sections/20-settings/05-workspace.js` | 세션 TTL, run 보관, watcher interval, 백업 주기 | 값은 key별 min/max로 정규화된다. |
| 백업 슬롯 | IndexedDB `tms-workflow-backup/snapshots` | `sections/08-idb-backup.js` | 수동 백업, 자동 백업, 부분/전체 복원 | 기본 백업은 원문 세그먼트와 prompt log raw를 제외한다. 명시적 `includeRaw` 옵션만 raw를 보존한다. |

---

## 상태 계층

### 1. 메모리 상태

브라우저 세션 동안만 유지되는 상태다.

대표 예시:
- `modalEl`: 모달 루트 DOM.
- `currentStringId`, `currentSegment`: 현재 선택된 TMS 세그먼트.
- `currentMainTab`, `settingsTab`: 현재 열린 탭.
- `reviewView`, `logView`: 리뷰/로그 필터와 선택 상태. `reviewView.needsRender/hasRendered`는 숨은 review 탭 렌더 지연 상태다.
- `_batchPersistPending`: 배치 run 저장 debounce 상태.
- `_batchOpLock`, `_batchLease`: 배치 실행 중 중복 실행을 막는 잠금.
- `_pendingSettingsCommits`: 설정 textarea 저장 예약 상태.

패치 시 확인:
- 화면만 바꾸는 상태인지, 저장까지 필요한 상태인지 먼저 구분한다.
- 저장이 필요한 상태면 `LS_KEYS` 또는 기존 저장 helper를 먼저 찾는다.

### 2. localStorage 상태

실제 작업의 source of truth다.

`LS_KEYS` 정의 위치:
- `src/cat-tool-chat/sections/01-constants.js`

| 키 | 용도 | 대표 소유 함수 |
|---|---|---|
| `SYSTEM_PROMPTS` | 채팅용 시스템 프롬프트 목록 | `loadPrompts`, `savePrompts` |
| `ACTIVE_PROMPT_ID` | 채팅 탭 활성 프롬프트 ID | `getActivePromptId`, `setActivePromptId` |
| `SESSIONS` | stringId별 채팅 세션 | `loadSessions`, `saveSessions`, `setSession` |
| `MODEL` | 선택 모델 | `getSelectedModel` |
| `MODAL_POS` | 모달 위치 | 모달 lifecycle/drag handler |
| `MODAL_SIZE` | 모달 크기 | 모달 resize handler |
| `BATCH_RUNS` | 배치 run 묶음 | `loadBatchRuns`, `saveBatchRuns` |
| `ACTIVE_BATCH_RUN` | 현재 활성 batch run ID | `getActiveBatchRunId`, `setActiveBatchRunId` |
| `APPLIED_FROM_BATCH` | TMS textarea에 적용된 배치 결과 추적 | `recordAppliedFromBatch`, `getAppliedFromBatch` |
| `REVIEW_OVERRIDES` | 리뷰 탭 직접 수정값 | `getReviewOverride`, `setReviewOverride` |
| `COMPACT_MODE` | compact prompt 모드 | handler toggle |
| `SCHEMA_VERSION` | 저장 구조 버전 | 마이그레이션/진단 |
| `BACKUP_NEXT_SLOT` | 다음 IndexedDB backup slot 번호 | `_nextBackupSlot` |
| `OVERRIDE_WRITE_COUNTER` | override 자동 백업 카운터 | `_bumpOverrideWriteCounter` |
| `SESSION_WRITE_COUNTER` | session 자동 백업 카운터 | `_bumpSessionWriteCounter` |
| `ACTIVITY_LOG` | activity 로그 | `logActivity`, activity UI |
| `STORAGE_TUNING` | 보관/성능 설정 | `loadStorageTuning`, `saveStorageTuning` |
| `CATEGORY_GUIDELINES` | 카테고리별 세부 가이드라인 | `loadCategoryGuidelines`, `saveCategoryGuidelines` |
| `CATEGORY_GUIDELINES_ENABLED` | 카테고리 가이드라인 주입 스위치 | `loadCategoryGuidelinesEnabled` |
| `VERBOSE_PROMPT_LOG_ENABLED` | phase prompt log 저장 스위치 | `loadVerbosePromptLogEnabled` |
| `BATCH_PHASE_PROMPTS` | Phase 1/2/3 프롬프트 슬롯 | `loadBatchPhasePrompts`, `setBatchPhasePrompt` |
| `BATCH_PHASE_PROMPT_CONFIG` | Phase frame/default seed 설정 | `loadBatchPhasePromptConfig`, `getBatchPhaseFrame`, `getBatchPhasePromptDefault` |

스키마 버전:
- 현재 `CURRENT_SCHEMA_VERSION = 3`.
- `SCHEMA_MIGRATIONS[2]`는 `APPLIED_FROM_BATCH`와 `REVIEW_OVERRIDES`를 v2 저장 구조로 writeback한다.
- `SCHEMA_MIGRATIONS[3]`는 `BATCH_PHASE_PROMPT_CONFIG`를 기본 구조로 정규화해 writeback한다.
- 새 저장 구조를 추가하면 `CURRENT_SCHEMA_VERSION`을 올리고 `SCHEMA_MIGRATIONS` step과 구조 테스트를 함께 추가한다.

### 3. IndexedDB 백업

백업 DB:
- 이름: `tms-workflow-backup`
- store: `snapshots`
- slot 수: 5개 ring buffer

snapshot 구조:

```js
{
  slot,
  savedAt,
  schemaVersion,
  trigger,
  sessions,
  overrides,
  runs
}
```

백업에서 제외되는 항목:
- `run.segments`: API에서 다시 받을 수 있고 용량이 크다.
- `run.promptLog`: 디버깅용 verbose prompt log다.
- `phase1.raw`, `phase2.raw`, `phase3.raw`: 원문 raw 응답이다. parsed 결과만 보존한다.

예외:
- `buildBackupSnapshot(trigger, {includeRaw:true})`를 명시하면 위 raw 항목을 보존한다. 기본값은 항상 `false`다.

복원 특징:
- `overwrite`와 `merge` 모드가 있다.
- 부분 복원 범위는 `sessions`, `overrides`, `runs`로 나뉜다.
- 저장 실패 시 사전 snapshot으로 rollback한다.
- 복원된 run에 segments가 없으면 `restoredFromBackup` 플래그가 붙는다.
- `openBackupDb()`는 성공한 DB 연결만 캐시한다. `indexedDB` 없음, `open()` 실패, `onerror`, `onblocked` 실패는 캐시하지 않고 다음 호출에서 다시 시도한다.
- IDB request는 8초, write transaction은 10초 timeout을 둔다. timeout은 백업 실패로만 기록되고 localStorage 원본은 유지된다.
- 최신 백업 선택은 `savedAt` 문자열 비교가 아니라 parsed timestamp 기준이다. invalid timestamp는 가장 오래된 값처럼 취급한다.

---

## 핵심 객체 구조

### Chat session

위치:
- `LS_KEYS.SESSIONS`
- 소유: `sections/07-sessions.js`

대표 구조:

```js
{
  [stringId]: {
    messages: [
      { role: "user" | "assistant" | "system", content: "..." }
    ],
    system: "...",
    source: "manual" | "batch_import",
    importedFromRunId: "run_...",
    importedAt: "...",
    updated: 1710000000000
  }
}
```

관련 흐름:
- 채팅 탭 렌더: `getSession(currentStringId)`
- 채팅 전송: `setSession(stringId, session)`
- 배치 결과 가져오기: `importBatchRunToChat`, `importSessionsJson`
- 정리: `pruneExpiredSessions`, `nullifyDanglingImportedFromRunId`

주의:
- `messages`가 배열이 아니면 정상 세션으로 보지 않는다.
- export/import 경로에서 redacted prompt는 복원하지 않는다.

### Batch run

위치:
- `LS_KEYS.BATCH_RUNS`
- 활성 ID: `LS_KEYS.ACTIVE_BATCH_RUN`
- 소유: `sections/15-batch-state.js`

대표 구조:

```js
{
  runId,
  projectId,
  fileId,
  languageId,
  page,
  pageSize,
  model,
  scope,
  status,
  segments,
  notesByStringId,
  storageStringId,
  initialStorageRaw,
  tbSummary,
  activeCategoryIds,
  activeCategoryMeta,
  phase1: {
    attemptId,
    raw,
    parsed,
    validation,
    startedAt,
    finishedAt
  },
  phase2: {
    attemptId,
    raw,
    parsed,
    validation,
    startedAt,
    finishedAt
  },
  phase3: {
    attemptId,
    raw,
    parsed,
    validation,
    startedAt,
    finishedAt
  },
  validations,
  logs,
  promptLog,
  lastExpectedPhase,
  lastError,
  createdAt,
  updatedAt
}
```

상태 전환의 큰 흐름:

```text
수집
-> Phase 1 분석
-> Phase 2 번역
-> Phase 3 검수
-> 리뷰/적용
```

내부 계약:

| 화면 단계 | 내부 tag / run field | validation key | 대표 역할 |
|---|---|---|
| Phase 1 | `phase1` / `run.phase1` | `validations.phase1` | 세그먼트 분석, 카테고리 선정, 그룹화 |
| Phase 2 | `phase2` / `run.phase2` | `validations.phase2` | 한국어 번역 생성 |
| Phase 3 | `phase3` / `run.phase3` | `validations.phase3` | 번역 검수와 수정 제안 |

관련 흐름:
- 생성: `createBatchRunBase`, `ensureBatchRun`
- 저장: `persistBatchRun`, `persistBatchRunDebounced`
- GC: `saveBatchRuns`
- 수집: `fetchCurrentPageSegments`, `fetchBatchNotes`
- phase 실행: `onRunBatchPhase`, `executeBatchPhaseTask`, `storePhaseResult`
- 결과 확인: `waitForExpectedBatchResult`

주의:
- `saveBatchRuns`는 기본적으로 최근 run 10개와 active run을 중심으로 정리한다.
- `phase3_ready` 전환 시 백업이 트리거된다.
- `skipGc: true` 경로를 쓰면 별도의 orphan cleanup이 필요할 수 있다.
- `activeCategoryMeta`는 `{catalogVersion, droppedIds}`로 Phase 1 출력의 unknown/future category ID를 추적한다.

### Review overrides

위치:
- `LS_KEYS.REVIEW_OVERRIDES`
- 소유: `sections/12-review-overrides.js`

대표 구조:

```js
{
  [runId]: {
    [stringId]: {
      schemaVersion: 2,
      text: "...",
      updatedAt: 1710000000000,
      migratedAt: "..."
    }
  }
}
```

호환 구조:
- 과거 값은 문자열일 수 있다.
- `loadReviewOverrides`/schema migration v2가 문자열을 v2 object entry로 writeback한다.
- `getReviewOverride`는 안전망으로 문자열과 `{ text }`를 모두 읽는다.

관련 흐름:
- 저장: `setReviewOverride`
- 삭제: `clearReviewOverride`
- phase 재실행 확인: `countReviewOverridesForRun`
- 정리: `gcOrphanReviewOverrides`, `clearOverridesForRun`
- GC index: `buildReviewOverrideGcIndex`

주의:
- phase 결과 자체를 수정하지 않고 override만 별도 저장한다.
- override 저장 횟수가 threshold를 넘으면 backup이 자동 실행된다.
- v0.8.18부터 stale activeRunId는 known run으로 취급하지 않는다. confirmed GC에서만 `ACTIVE_BATCH_RUN`을 null로 정리한다.

### Applied from batch

위치:
- `LS_KEYS.APPLIED_FROM_BATCH`
- 소유: `sections/11-applied-from-batch.js`

대표 구조:

```js
{
  [stringId]: {
    schemaVersion: 2,
    runId,
    runIdMissingReason,
    appliedAt,
    phase,
    hash,
    textLength,
    migratedAt
  }
}
```

관련 흐름:
- 기록: `recordAppliedFromBatch` (`hash` + `textLength` + run metadata)
- 단일 삭제: `clearAppliedFromBatch`
- run 단위 삭제: `clearAppliedFromBatchByRunId`
- orphan 정리: `pruneAppliedFromBatchOrphans`
- 조회: `getAppliedFromBatch`
- 비교: `getAppliedFromBatchTextState`

주의:
- `hash`는 짧은 동기 해시다. 보안용이 아니라 변경 감지용이다.
- `textLength`는 v0.8.12부터 같이 저장하며, 해시 충돌 가능성을 좁히는 보조 단서다.
- v0.8.18부터 새 기록에는 full `text`를 저장하지 않는다. 레거시 full text는 schema migration v2에서 `hash+textLength`로 축약된다.
- `runId`가 없는 레거시 기록은 `runIdMissingReason`으로 이유를 남겨 `null` 의미를 구분한다.
- TMS textarea 내용이 사용자가 직접 바꾼 것인지, 배치 적용분인지 판단할 때 쓰인다.

### Storage tuning

위치:
- `LS_KEYS.STORAGE_TUNING`
- 소유: `sections/02-utils.js`
- UI: `sections/20-settings/05-workspace.js`

대표 구조:

```js
{
  sessionTtlDays: 30,
  batchRunsLimit: 10,
  batchRunMaxAgeDays: 30,
  segmentPollIntervalMs: 500,
  sessionBackupThreshold: 30
}
```

주의:
- 저장 시 `STORAGE_TUNING_LIMITS`로 정수 clamp를 거친다.
- 기본값은 기존 상수와 같아서 미설정 사용자는 동작이 바뀌지 않는다.
- `segmentPollIntervalMs`를 너무 낮추면 페이지 부담이 커질 수 있다.

### Category guidelines

위치:
- `LS_KEYS.CATEGORY_GUIDELINES`
- 스위치: `LS_KEYS.CATEGORY_GUIDELINES_ENABLED`
- 소유: `sections/09-prompts.js`, `sections/20-settings/03-category-guidelines.js`

대표 구조:

```js
{
  [categoryId]: {
    name: "...",
    content: "..."
  }
}
```

관련 흐름:
- 불러오기: `loadCategoryGuidelines`
- 저장: `saveCategoryGuidelines`
- 프롬프트 주입: `buildActiveCategoryGuidelinesBlock`
- 체크리스트 추출: `extractCategoryChecklist`

주의:
- `CATEGORY_ID_SET`에 없는 ID는 무시된다.
- Phase 3 검수에서는 체크리스트만 추출하는 경로가 있다.

### Batch phase prompts

위치:
- `LS_KEYS.BATCH_PHASE_PROMPTS`
- `LS_KEYS.BATCH_PHASE_PROMPT_CONFIG`
- 소유: `sections/09-prompts.js`, `sections/20-settings/02-phase-prompts.js`

대표 구조:

```js
{
  phase1: "...",
  phase2: "...",
  phase3: "..."
}
```

관련 흐름:
- 불러오기: `loadBatchPhasePrompts`, `getBatchPhasePrompt`
- 저장: `setBatchPhasePrompt`
- 초기화: `resetBatchPhasePrompt`
- config 불러오기: `loadBatchPhasePromptConfig`, `getBatchPhaseFrame`, `getBatchPhasePromptDefault`
- 화면 label: `BATCH_PHASE_SLOT_LABELS`
- 기본 prompt: `BATCH_PHASE_PROMPT_CONFIG.defaults`

주의:
- phase frame/default seed는 `BATCH_PHASE_PROMPT_CONFIG`로 정규화된다. source fallback은 config 손상/누락 시 안전망이다.
- 슬롯이 없으면 기본 prompt로 fallback한다.

---

## 주요 데이터 흐름

### 채팅 흐름

```text
현재 TMS 세그먼트 감지
-> currentStringId / currentSegment 갱신
-> getSession(currentStringId)
-> 채팅 탭 렌더
-> 사용자가 메시지 전송
-> callPrefixPromptTran
-> 응답을 session.messages에 추가
-> setSession(currentStringId, session)
```

확인 파일:
- `sections/10-active-segment.js`
- `sections/14-context-and-prompts.js`
- `sections/19-chat-flow.js`

### 배치 흐름

```text
현재 페이지 수집
-> createBatchRunBase / ensureBatchRun
-> BATCH_RUNS 저장
-> Phase 1 실행: phase1.parsed 저장
-> Phase 2 실행: phase2.parsed 저장
-> Phase 3 실행: phase3.parsed 저장
-> 리뷰 탭에서 최종 후보 계산
-> textarea 적용
-> APPLIED_FROM_BATCH 기록
```

확인 파일:
- `sections/15-batch-state.js`
- `sections/17-handlers/07-batch-actions.js`
- `sections/17-handlers/06-final-edit-and-review-apply.js`

### 리뷰 최종 후보 흐름

```text
phase2 번역
-> phase3 검수 결과가 있으면 덮어쓰기
-> review override가 있으면 다시 덮어쓰기
-> 최종 후보 표시
-> 적용 시 TMS textarea에 주입
```

확인 파일:
- `sections/12-review-overrides.js`
- `sections/17-handlers/02-review-controls.js`
- `sections/17-handlers/06-final-edit-and-review-apply.js`

### 백업 / 복원 흐름

```text
sessions / overrides / runs 읽기
-> 기본은 raw가 큰 필드 제거
-> request/transaction timeout guard
-> IndexedDB slot에 snapshot 저장
-> 최신 슬롯 조회 시 savedAt timestamp 정렬
-> 복원 시 prior snapshot 확보
-> runs 먼저 저장
-> sessions / overrides 저장
-> 실패하면 rollback
-> orphan applied 기록 정리
```

확인 파일:
- `sections/08-idb-backup.js`
- `sections/07-sessions.js`
- `sections/11-applied-from-batch.js`

---

## 패치 시 확인 규칙

### `BATCH_RUNS` 구조를 바꿀 때

함께 확인:
- `renderBatchRun`
- `renderReviewTable`
- `renderLogOutput`
- `buildCsvFromRun`
- `buildJsonExportFromRun`
- `exportSessionsJson`
- `importSessionsJson`
- `buildBackupSnapshot`
- `restoreFromBackupSlot`
- `saveBatchRuns` GC 경로

### `SESSIONS` 구조를 바꿀 때

함께 확인:
- `getSession`
- `setSession`
- `pruneExpiredSessions`
- `getSessionStats`
- `getWorkspaceStats`
- `exportSessionsJson`
- `importSessionsJson`
- 배치 결과 chat import 경로

### prompt/category 저장 구조를 바꿀 때

함께 확인:
- `buildPromptForPhase`
- `getBatchPhasePrompt`
- `buildActiveCategoryGuidelinesBlock`
- 설정 UI의 저장/초기화 버튼
- export/import의 restore 범위
- verbose prompt log redaction

### 저장 helper를 바꿀 때

함께 확인:
- `lsSet` 실패 반환을 호출부가 쓰는지
- 실패 시 사용자에게 toast/log가 남는지
- backup/restore rollback이 유지되는지
- `skipGc: true` 경로에서 orphan cleanup이 필요한지

---

## 관련 문서

- 전체 구조: [architecture-overview.md](architecture-overview.md)
- 모달 UI 지도: [modal-ui-map.md](modal-ui-map.md)
- 소스 위치: [source-navigation.md](source-navigation.md)
- 섹션 레퍼런스: [section-reference.md](section-reference.md)
- 검증 기준: [verification-matrix.md](verification-matrix.md)
