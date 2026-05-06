# cat-tool-chat 모달 UI 구조 지도

이 문서는 `cat-tool-chat` 모달을 빠르게 고치기 위한 시각화 노트다.

목표:
- 화면에서 보이는 영역이 어느 소스 파일과 연결되는지 바로 찾는다.
- 버튼/탭/렌더 함수/상태 저장소의 연결고리를 한눈에 본다.
- 새 패치 전에 어느 범위를 건드려야 하는지 빠르게 판단한다.

기준 버전: `v0.8.41`

주요 소스:
- 모달 HTML: `src/cat-tool-chat/sections/16-modal/01-template.js`
- 모달 스타일/토큰 브리지: `src/cat-tool-chat/sections/16-modal/02-styles.js`
- 공용 selector/render select: `src/cat-tool-chat/sections/16-modal/03-selects.js`
- 메인 handler 연결: `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- 탭/드래그/리사이즈/lock: `src/cat-tool-chat/sections/17-handlers/03-modal-interaction.js`
- 모달 열기/닫기/세그먼트 로드: `src/cat-tool-chat/sections/18-modal-lifecycle.js`
- 채팅 흐름: `src/cat-tool-chat/sections/19-chat-flow.js`
- 설정 overlay: `src/cat-tool-chat/sections/20-settings/*`

---

## 1. 전체 생성 흐름

```mermaid
flowchart TD
    A[Alt+Z 또는 tmsWorkflow.open] --> B[showModal]
    B --> C[getCurrentStringId]
    B --> D[ensureSchemaVersion]
    B --> E[maybeRestoreFromBackup]
    B --> F[pruneExpiredSessions]
    B --> G[createModal]
    G --> H[injectStyles<br/>shared theme vars + tw bridge]
    G --> I[attachHandlers]
    G --> J[restoreModalPosition]
    G --> K[populateSelects]
    B --> L[loadSegmentInfo]
    B --> M[renderChatHistory]
    B --> N[syncBatchRunFromLs]
    B --> O[setMainTab currentMainTab]
    B --> P[startSegmentWatcher]
```

빠른 판단:
- 모달이 안 열림: `18-modal-lifecycle.js :: showModal`, `getCurrentStringId`, `createModal` 확인
- HTML 구조가 깨짐: `16-modal/01-template.js` 확인
- 버튼이 반응 없음: `17-handlers/01-attach-handlers.js` 확인
- 탭 전환/드래그/리사이즈 문제: `17-handlers/03-modal-interaction.js` 확인
- 현재 세그먼트 정보가 이상함: `18-modal-lifecycle.js :: loadSegmentInfo` 확인

---

## 2. 모달 DOM 구조

```text
#tms-workflow-modal
├─ .tw-header
│  ├─ .tw-title
│  ├─ .tw-seg-info
│  └─ .tw-header-right
│     ├─ .tw-btn-settings
│     └─ .tw-btn-close
├─ .tw-main-tabs
│  ├─ [data-tab="chat"]
│  ├─ [data-tab="batch"]
│  ├─ [data-tab="review"]
│  └─ [data-tab="logs"]
├─ .tw-body[data-tab-content="chat"]
├─ .tw-batch-panel[data-tab-content="batch"]
├─ .tw-review-panel[data-tab-content="review"]
├─ .tw-log-panel[data-tab-content="logs"]
└─ .tw-resize-handle
```

탭 표시 방식:
- 탭 버튼: `.tw-main-tab.active`
- 탭 패널: `.tw-tab-content.active`
- 전환 함수: `setMainTab(tab)`

`setMainTab`의 추가 작업:

| 탭 | 추가 호출 |
|---|---|
| `chat` | 별도 재렌더 없음. 세그먼트 로드 후 `renderChatHistory()`가 주로 갱신 |
| `batch` | `ensureBatchRun()`, `renderBatchRun()` |
| `review` | `requestReviewRender('tab-open')` → `renderReviewTable()` |
| `logs` | `renderLogOutput()` |

---

## 3. 메인 탭별 연결 지도

```mermaid
flowchart LR
    Shell[Modal Shell] --> Chat[Chat Tab]
    Shell --> Batch[Batch Tab]
    Shell --> Review[Review Tab]
    Shell --> Logs[Logs Tab]
    Shell --> Settings[Settings Overlay]

    Chat --> SESSIONS
    Chat --> TMSActiveResult[TMS textarea / active_result]

    Batch --> BATCH_RUNS
    Batch --> TaskAPI[prefix_prompt_tran / pollTask]
    Batch --> StorageCell[storageStringId translation cell]

    Review --> REVIEW_OVERRIDES
    Review --> APPLIED_FROM_BATCH
    Review --> TextareaInject[TMS textarea injection]

    Logs --> RunLogs[run.logs / validations / raw / promptLog]

    Settings --> PROMPTS
    Settings --> CATEGORY_GUIDELINES
    Settings --> WorkspaceData[Sessions / Runs / Overrides / IDB Backup]
```

---

## 4. Chat 탭

화면 구조:

```text
.tw-body[data-tab-content="chat"]
├─ .tw-context-panel
│  └─ .tw-context-content
└─ .tw-chat-panel
   ├─ .tw-chat-messages
   └─ .tw-chat-input-wrap
      ├─ .tw-chat-prompt-select
      ├─ .tw-model-select
      ├─ .tw-chat-input
      ├─ .tw-btn-reset
      ├─ .tw-btn-adopt
      └─ .tw-btn-send
```

주요 연결:

| UI | handler/render | 상태/저장소 | 파일 |
|---|---|---|---|
| 세그먼트 정보 | `loadSegmentInfo`, `renderSegmentContext` | `currentStringId`, `currentSegment`, TMS segment detail | `18-modal-lifecycle.js` |
| 메시지 목록 | `renderChatHistory`, `appendMessage`, `appendBatchSeedMessage` | `SESSIONS`, batch seed runId tag | `19-chat-flow.js` |
| 프롬프트 선택 | `renderChatPromptSelect`, `syncChatPromptSelects` | `ACTIVE_PROMPT_ID` | `16-modal/03-selects.js` |
| 모델 선택 | `renderModelSelect`, `syncModelSelects` | `MODEL` | `16-modal/03-selects.js` |
| 전송 | `onSend` | `SESSIONS`, `currentSegment`, TMS API, progress DOM guard | `19-chat-flow.js` |
| 세션 초기화 | `onResetSession` | `SESSIONS` | `19-chat-flow.js` |
| 번역 채택 | `onAdoptTranslation` | TMS textarea, `APPLIED_FROM_BATCH` 정리 | `19-chat-flow.js` |
| AI 메시지 액션 | `onChatMessageAction` | textarea apply, clipboard, review override | `19-chat-flow.js` |

패치 팁:
- 채팅 메시지 UI를 고칠 때는 `appendMessage`와 `onChatMessageAction`을 같이 본다.
- 현재 세그먼트가 바뀌는 문제는 `onSend`의 snapshot guard와 `loadSegmentInfo` token guard를 같이 본다.
- 전송 중 모달을 닫은 뒤 progress 메시지나 버튼 상태가 어색하면 `isChatProgressMessageConnected`와 `isModalOwnedNode` guard를 본다.
- 배치 결과 시드 메시지의 runId tag는 `appendBatchSeedMessage`와 `createChatRunIdTag`에서 DOM으로 붙인다.
- 채팅 프롬프트 선택은 batch phase prompt와 분리되어 있다. batch는 Phase 슬롯을 쓴다.

---

## 5. Batch 탭

화면 구조:

```text
.tw-batch-panel[data-tab-content="batch"]
├─ .tw-batch-sidebar
│  ├─ .tw-batch-header-row
│  ├─ .tw-batch-header-right
│  ├─ .tw-batch-run-header
│  ├─ .tw-batch-stepper
│  ├─ .tw-batch-summary-cards
│  ├─ .tw-batch-config-row
│  ├─ .tw-batch-warning
│  └─ .tw-btn-show-segments
└─ .tw-batch-chat-panel
   ├─ .tw-batch-timeline
   ├─ .tw-batch-segments-overlay
   └─ .tw-batch-input-wrap
      ├─ .tw-batch-model-select
      ├─ .tw-btn-batch-collect
      ├─ .tw-btn-phase1
      ├─ .tw-btn-phase2
      ├─ .tw-btn-phase3
      ├─ .tw-btn-batch-refetch
      └─ .tw-btn-batch-reset
```

렌더 흐름:

```mermaid
flowchart TD
    A[renderBatchRun] --> B[renderBatchRunHeader]
    A --> C[renderBatchPhaseStepper]
    A --> D[renderBatchSummaryCards]
    A --> E[renderBatchConfigRow]
    A --> F[updateBatchButtons]
    A --> G[renderBatchTimeline]
    A --> H[renderLogOutput]
    A --> I[renderReviewTable]
```

주요 연결:

| UI | handler/render | 상태/저장소 | 파일 |
|---|---|---|---|
| 현재 페이지 수집 | `onBatchCollect` | `batchRun`, `BATCH_RUNS` | `17-handlers/07-batch-actions.js` |
| Phase 1 실행 | `onRunBatchPhase(PHASE_TAGS.PHASE1)` | `run.phase1`, `validations.phase1`, `storageStringId`, task API | `17-handlers/07-batch-actions.js` |
| Phase 2 실행 | `onRunBatchPhase(PHASE_TAGS.PHASE2)` | `run.phase2`, `validations.phase2`, category block | `17-handlers/07-batch-actions.js` |
| Phase 3 실행 | `onRunBatchPhase(PHASE_TAGS.PHASE3)` | `run.phase3`, `validations.phase3`, checklist-only category block | `17-handlers/07-batch-actions.js` |
| 결과 다시 읽기 | `onBatchRefetchResult` | TMS saved result snapshot | `17-handlers/07-batch-actions.js` |
| 배치 초기화 | `onBatchReset` | active batch run local record | `17-handlers/04-batch-render.js` |
| 컴팩트 토글 | `toggleLsFlag` | `COMPACT_MODE` | `17-handlers/01-attach-handlers.js` |
| prompt log 토글 | `toggleLsFlag` | `VERBOSE_PROMPT_LOG_ENABLED` | `17-handlers/01-attach-handlers.js` |
| summary card 클릭 | `onBatchSummaryCardClick` | `reviewView.filter`, review tab 이동, lazy review render | `17-handlers/04-batch-render.js` |
| 세그먼트 overlay | `openSegmentsOverlay`, `closeSegmentsOverlay` | run segments preview | `17-handlers/04-batch-render.js` |

중요 보호 장치:
- `withBatchLock`: 같은 탭/다른 탭 동시 batch 작업 방지
- `isBatchBusy`: phase running 상태까지 busy로 처리
- `attempt_id echo`: 오래된 task 결과 오인 방지
- `fetchSavedResultSnapshot`: 저장 칸 readback과 overwrite 확인

패치 팁:
- Batch 탭 UI 표시 문제는 대부분 `renderBatchRun` 계열에서 시작한다.
- Phase 실행 순서/실패 처리 문제는 `onRunBatchPhase`가 아니라 `validate/confirm/execute/handle*` helper를 본다.
- Summary card가 review 필터와 연결되므로, 필터 이름을 바꾸면 review 탭도 같이 확인한다.

---

## 6. Review 탭

화면 구조:

```text
.tw-review-panel[data-tab-content="review"]
├─ .tw-compare-banner-bar
├─ .tw-review-summary
├─ .tw-review-toolbar
│  ├─ .tw-btn-review-apply-selected
│  ├─ .tw-btn-review-apply-edited
│  ├─ .tw-btn-review-apply-all
│  ├─ .tw-review-filter
│  ├─ .tw-review-sort
│  ├─ .tw-btn-review-failed-toggle
│  ├─ .tw-review-failed-chips
│  └─ .tw-btn-review-history
├─ .tw-review-history-panel
└─ .tw-review-table
```

주요 연결:

| UI | handler/render | 상태/저장소 | 파일 |
|---|---|---|---|
| 검토 표 | `renderReviewTable` | `batchRun`, `REVIEW_OVERRIDES`, `APPLIED_FROM_BATCH` | `17-handlers/07-batch-actions.js` |
| row click/keydown/change | `attachReviewTableHandlers` | row action, selection, keyboard | `17-handlers/02-review-controls.js` |
| 선택/전체/수정만 입력 | `applyBatchAndRender` | TMS textarea injection | `17-handlers/06-final-edit-and-review-apply.js` |
| 필터/정렬 | inline change handler | `reviewView.filter`, `reviewView.sort` | `17-handlers/01-attach-handlers.js` |
| 실패만 보기 | `onToggleFailedOnly`, `onFailedChipClick` | `reviewView.lastFailedIds` | `17-handlers/03-modal-interaction.js` |
| history panel | `onToggleHistory`, history delegated actions | `BATCH_RUNS`, active run | `17-handlers/01-attach-handlers.js` |
| JSON/CSV export | `onExportRunJson`, `onExportRunCsv` | current run | `17-handlers/01-attach-handlers.js` |
| override export/import/gc | `onExportOverrides`, `onImportOverridesFile`, `onReviewOverrideGc` | `REVIEW_OVERRIDES` | `17-handlers/01-attach-handlers.js` |

패치 팁:
- Review 탭은 batch 결과를 읽는 화면이라, `phase2/phase3` schema 변경 시 가장 먼저 깨질 수 있다.
- Row action을 추가할 때는 `attachReviewTableHandlers` 아래 named helper로 넣는 흐름을 유지한다.
- 일괄 입력은 실제 저장 버튼 클릭이 아니라 textarea 값 주입까지만 수행한다.

---

## 7. Logs 탭

화면 구조:

```text
.tw-log-panel[data-tab-content="logs"]
├─ .tw-log-header
│  ├─ .tw-log-level
│  ├─ .tw-log-search
│  ├─ .tw-btn-log-download
│  └─ .tw-btn-log-copy
└─ .tw-log-output
```

주요 연결:

| UI | handler/render | 상태/저장소 | 파일 |
|---|---|---|---|
| 로그 출력 | `renderLogOutput` | `run.logs`, validations, raw, promptLog | `17-handlers/04-batch-render.js` |
| 레벨 필터 | `onLogLevelChange` | `logView.level` | `17-handlers/01-attach-handlers.js` |
| 검색 | `onLogSearchInput` | `logView.query` | `17-handlers/01-attach-handlers.js` |
| 다운로드 | `onDownloadLog` | filtered log text | `17-handlers/01-attach-handlers.js` |
| 복사 | `onCopyLogOutput` | `.tw-log-output` text | `17-handlers/01-attach-handlers.js` |

패치 팁:
- Phase stepper의 fail/warn 클릭은 logs 탭으로 이동하고 `logView.query`를 phase label로 설정한다.
- prompt log는 평문이 localStorage에 남을 수 있으므로 테스트 후 OFF가 기본이다.

---

## 8. Settings Overlay

설정 overlay는 메인 모달 안에 동적으로 붙는다.

```text
.tw-settings-overlay
└─ .tw-settings-panel
   ├─ .tw-settings-header
   │  ├─ .tw-settings-tabs
   │  │  ├─ [data-tab="prompts"]
   │  │  ├─ [data-tab="categories"]
   │  │  └─ [data-tab="sessions"]
   │  └─ .tw-btn-settings-close
   ├─ .tw-settings-tab-prompts
   ├─ .tw-settings-tab-categories
   └─ .tw-settings-tab-sessions
```

탭 전환:
- 함수: `attachSettingsTabHandlers`
- `prompts`: 시스템 프롬프트 목록/편집
- `categories`: Phase 프롬프트 슬롯 + 카테고리 가이드라인
- `sessions`: 워크스페이스 관리

### 8.1 시스템 프롬프트 탭

```text
.tw-settings-tab-prompts
└─ .tw-settings-prompt-body
   ├─ .tw-settings-list
   └─ .tw-settings-editor
      ├─ .tw-prompt-name
      ├─ .tw-btn-settings-new
      ├─ .tw-prompt-content
      ├─ .tw-btn-settings-delete
      └─ .tw-btn-settings-save
```

| UI | handler/render | 상태/저장소 | 파일 |
|---|---|---|---|
| 목록 렌더 | `refreshSystemPrompts` | `SYSTEM_PROMPTS`, `ACTIVE_PROMPT_ID` | `20-settings/04-system-prompts.js` |
| 목록 click | `selectSystemPromptForEdit` | `currentEditingId` | `20-settings/04-system-prompts.js` |
| 닫기 | `onSettingsCloseClick` | prompt select 재렌더 | `20-settings/04-system-prompts.js` |
| 새 프롬프트 | `onSettingsNewPromptClick` | `SYSTEM_PROMPTS` | `20-settings/04-system-prompts.js` |
| 저장 | `onSettingsSavePromptClick` | `SYSTEM_PROMPTS` | `20-settings/04-system-prompts.js` |
| 삭제 | `onSettingsDeletePromptClick` | `SYSTEM_PROMPTS`, active prompt fallback | `20-settings/04-system-prompts.js` |

### 8.2 카테고리/Phase 프롬프트 탭

```text
.tw-settings-tab-categories
├─ .tw-phase-prompts-section
│  └─ .tw-phase-prompts-list
├─ .tw-category-toolbar
│  ├─ .tw-category-enable-toggle
│  ├─ .tw-category-chip-filled
│  ├─ .tw-category-chip-active
│  └─ .tw-category-search
├─ .tw-category-token-meter
└─ .tw-category-list
   ├─ .tw-category-card
   └─ .tw-category-expand
```

| UI | handler/render | 상태/저장소 | 파일 |
|---|---|---|---|
| Phase 슬롯 | `refreshPhasePromptSlots` | `BATCH_PHASE_PROMPTS` | `20-settings/02-phase-prompts.js` |
| Phase preview/reset/save | Phase prompt handlers | `BATCH_PHASE_PROMPT_CONFIG`, default seed | `20-settings/02-phase-prompts.js` |
| 카테고리 카드 | `refreshCategoryGuidelines` | `CATEGORY_GUIDELINES`, run active ids | `20-settings/03-category-guidelines.js` |
| 카드 click | `onCategoryCardClick` | `_expandedCategoryId`, `_categoryExpandLock` | `20-settings/03-category-guidelines.js` |
| textarea 저장 | `commitCategoryGuidelineEdit` | `CATEGORY_GUIDELINES` | `20-settings/03-category-guidelines.js` |
| enable toggle | `onCategoryEnableToggleChange` | `CATEGORY_GUIDELINES_ENABLED` | `20-settings/03-category-guidelines.js` |
| token meter | `refreshCategoryTokenMeter` | Phase prompt + active category text | `20-settings/03-category-guidelines.js` |

주의:
- Phase 표시명은 UI에서 `Phase 1 / Phase 2 / Phase 3`로 보이고, 내부 tag/run field도 `phase1 / phase2 / phase3`로 맞춘다.
- 카테고리 0은 항상 활성 취급이다.
- 과거 내부 tag에서 새 계약으로 넘어온 배경은 [state-data-map.md](state-data-map.md)의 migration note를 본다.

### 8.3 워크스페이스 탭

```text
.tw-settings-tab-sessions
├─ .tw-session-stats
├─ .tw-session-actions              채팅 세션 관리
├─ .tw-ws-runs-section              Batch Run 관리
├─ .tw-ws-overrides-section         Override 관리
├─ .tw-ws-slots-section             IDB 백업 슬롯
├─ .tw-ws-tuning-section            보관 · 성능 설정
├─ 백업 · 복원 export matrix
├─ .tw-ws-activity-section          Activity / 감사 로그
├─ .tw-ws-danger-section            위험 영역
└─ .tw-session-info                 자동 정리 정책
```

| UI | handler/render | 상태/저장소 | 파일 |
|---|---|---|---|
| 전체 갱신 | `refreshWorkspaceUi` | sessions/runs/overrides/slots/activity, stats cache | `20-settings/05-workspace.js` |
| 저장 현황 | `refreshSessionStats` | `getCachedWorkspaceStats`, `invalidateWorkspaceStatsCache` | `20-settings/05-workspace.js` |
| handler 묶음 | `attachWorkspaceHandlers` | 하위 section click 위임 | `20-settings/05-workspace.js` |
| Run 관리 | `onWorkspaceRunsClick` | `BATCH_RUNS`, active run | `20-settings/05-workspace.js` |
| Override 관리 | `onWorkspaceOverridesClick` | `REVIEW_OVERRIDES` | `20-settings/05-workspace.js` |
| IDB 슬롯 | `onWorkspaceSlotsClick` | IndexedDB backup slots | `20-settings/05-workspace.js` |
| 보관/성능 설정 | `onStorageTuningClick` | `STORAGE_TUNING` | `20-settings/05-workspace.js` |
| Activity | `onWorkspaceActivityClick` | `ACTIVITY_LOG`, log level | `20-settings/05-workspace.js` |
| Danger | `onWorkspaceDangerClick` | workspace reset, verified pre-reset backup | `20-settings/05-workspace.js` |
| Session prune | `onSessionPruneClick` | `SESSIONS` | `20-settings/05-workspace.js` |
| Export/import | export/import handlers | selected backup payload | `20-settings/06-export-import.js` |

---

## 9. 상태 저장소별 영향 범위

| 저장소/상태 | 주 사용 화면 | 변경 시 확인할 화면 |
|---|---|---|
| `currentStringId` | header, chat, context, review jump | Chat, Review, segment watcher |
| `currentSegment` | context, chat prompt assembly | Chat, context panel |
| `currentMainTab` | main tab shell | all tabs |
| `SESSIONS` | Chat, Workspace stats/export | Chat, Workspace |
| `BATCH_RUNS` | Batch, Review, Logs, Workspace | Batch, Review, Logs, Workspace |
| `ACTIVE_BATCH_RUN` | Batch, Review history, Workspace | Batch, Review, Workspace |
| `REVIEW_OVERRIDES` | Review, Chat override action, Workspace | Review, Chat, Workspace |
| `APPLIED_FROM_BATCH` | Review applied/drift state | Review, Batch summary |
| `SYSTEM_PROMPTS` | Chat prompt select, Settings prompts, export | Chat, Settings, Workspace export |
| `ACTIVE_PROMPT_ID` | Chat prompt select | Chat, Settings prompts |
| `BATCH_PHASE_PROMPTS` | Batch phase prompt building, Settings categories | Batch, Settings categories |
| `CATEGORY_GUIDELINES` | Batch prompt building, Settings categories | Batch, Settings categories |
| `CATEGORY_GUIDELINES_ENABLED` | Batch prompt building, Settings categories | Batch, Settings categories |
| `VERBOSE_PROMPT_LOG_ENABLED` | Batch prompt log, Logs | Batch, Logs |
| `ACTIVITY_LOG` | Workspace activity | Workspace |
| IDB backup slots | Workspace restore | Workspace |

---

## 10. 빠른 패치 위치 찾기

| 하고 싶은 수정 | 먼저 볼 파일 | 함께 볼 파일 |
|---|---|---|
| 메인 모달 HTML 추가/이동 | `16-modal/01-template.js` | `17-handlers/01-attach-handlers.js`, `16-modal/02-styles.js` |
| 메인 탭 추가 | `16-modal/01-template.js` | `17-handlers/03-modal-interaction.js`, `17-handlers/01-attach-handlers.js` |
| 채팅 버튼/메시지 동작 수정 | `19-chat-flow.js` | `17-handlers/01-attach-handlers.js` |
| 배치 사이드바/stepper/card 수정 | `17-handlers/04-batch-render.js` | `16-modal/01-template.js`, `16-modal/02-styles.js` |
| Phase 실행 흐름 수정 | `17-handlers/07-batch-actions.js` | `15-batch-state.js`, `09-prompts.js` |
| Review row 액션 추가 | `17-handlers/02-review-controls.js` | `17-handlers/07-batch-actions.js` |
| Review 적용 로직 수정 | `17-handlers/06-final-edit-and-review-apply.js` | `06-textarea-dom.js`, `11-applied-from-batch.js` |
| Logs 출력 내용 수정 | `17-handlers/04-batch-render.js :: renderLogOutput` | `17-handlers/01-attach-handlers.js` |
| 설정 overlay 탭 추가 | `20-settings/01-shell-and-tabs.js` | `16-modal/02-styles.js` |
| 시스템 프롬프트 설정 수정 | `20-settings/04-system-prompts.js` | `09-prompts.js`, `16-modal/03-selects.js` |
| Phase prompt 설정 수정 | `20-settings/02-phase-prompts.js` | `09-prompts.js`, `15-batch-state.js` |
| 카테고리 설정 수정 | `20-settings/03-category-guidelines.js` | `09-prompts.js`, `15-batch-state.js` |
| 워크스페이스 run/override/backup 수정 | `20-settings/05-workspace.js` | `08-idb-backup.js`, `12-review-overrides.js`, `07-sessions.js` |
| export/import 수정 | `20-settings/06-export-import.js` | `08-idb-backup.js`, `07-sessions.js`, `15-batch-state.js` |

---

## 11. 패치 전 체크리스트

- [ ] 화면 HTML만 바꾸는가, 상태 저장소도 바꾸는가?
- [ ] 새 버튼이면 `attachHandlers` 또는 해당 settings helper에 연결했는가?
- [ ] 새 상태면 export/import, backup, workspace stats 영향이 있는가?
- [ ] batch run schema를 바꾸면 `renderBatchRun`, `renderReviewTable`, `renderLogOutput`을 같이 확인했는가?
- [ ] review filter 이름을 바꾸면 summary card jump와 toolbar select 값을 같이 확인했는가?
- [ ] 설정 panel 구조를 바꾸면 `source-navigation.md`와 `section-reference.md`도 갱신했는가?
- [ ] DOM 구조 변경이면 `npm run verify`와 필요한 UI 구조 테스트를 추가했는가?
