# TMS CAT Tool Userscript - 소스 위치 / 함수 역할 안내 (v0.8.39)

이 문서는 `cat-tool-chat` 소스를 볼 때 "어느 파일에서 무엇을 찾아야 하는지"를 빠르게 확인하기 위한 기준 문서다.

대상:
- 배포 파일: `cat-tool-chat.user.js`
- 원본 소스: `src/cat-tool-chat/`
- 조립 순서: `src/cat-tool-chat/manifest.json`

중요 원칙:
- `cat-tool-chat.user.js`는 빌드 결과물이다. 직접 수정하지 않는다.
- 실제 수정은 `src/cat-tool-chat/` 아래 원본 파일에서 한다.
- 원본을 수정한 뒤 `npm run build`로 배포 파일을 다시 만든다.
- 구조나 함수 역할이 바뀌면 이 문서와 `section-reference.md`를 같이 갱신한다.

---

## 문서 읽는 순서

1. 전체 흐름을 보고 싶으면 `chat/docs/architecture-overview.md`를 먼저 본다.
2. 화면 구조와 버튼/상태 연결을 빠르게 찾고 싶으면 `chat/docs/modal-ui-map.md`를 본다.
3. 저장 구조와 상태 흐름을 확인하려면 `chat/docs/state-data-map.md`를 본다.
4. 파일 위치와 함수 책임을 찾고 싶으면 이 문서를 본다.
5. 섹션별 세부 함수와 상태 키를 찾고 싶으면 `chat/docs/section-reference.md`를 본다.
6. 패치별 검증 범위는 `chat/docs/verification-matrix.md`를 본다.
7. 실제 작업 순서는 `chat/docs/patch-playbook.md`를 본다.
8. 최근 패치 흐름은 `chat/docs/patch-history.md`를 본다.
9. 아직 남은 개선 후보는 `chat/docs/known-issues.md`를 본다.
10. 빌드/watch/최신성 검사는 `chat/docs/build-workflow.md`를 본다.
11. 주석을 추가하거나 정리할 때는 `chat/docs/comment-policy.md`를 본다.

---

## 전역 문서화 규칙

새 함수, 헬퍼, 파일 분리를 추가할 때는 아래 규칙을 따른다.

주석 정책은 [comment-policy.md](comment-policy.md)를 우선한다. 코드에는 섹션 탐색, race/stale 방어, backup/restore, schema migration, TMS API/DOM 계약처럼 실수하면 위험한 이유만 짧게 남긴다. 패치 배경과 긴 설계 설명은 문서로 옮긴다.

1. 함수가 외부 이벤트의 진입점이면 `entry point`로 문서화한다.
   - 예: 버튼 클릭, 단축키, API 호출 시작, modal open.
   - 대표: `onRunBatchPhase`, `onSend`, `showSettingsPanel`.

2. 함수가 특정 단계 하나만 맡으면 `helper`로 문서화한다.
   - 예: 검증, confirm, 상태 준비, 결과 저장, 실패 처리.
   - helper는 이름만 보고 역할을 추측할 수 있어야 한다.

3. 한 흐름에서 helper가 3개 이상으로 나뉘면 역할 표를 추가한다.
   - 표 위치: 해당 섹션의 `section-reference.md`.
   - 표 열: `함수`, `위치`, `역할`, `주요 상태/호출`, `실패 처리`.

4. 함수 위치는 파일 경로 + 함수명으로 적는다.
   - 라인 번호는 참고용으로만 쓴다. 편집 후 쉽게 밀리기 때문이다.
   - 예: `sections/17-handlers/07-batch-actions.js :: executeBatchPhaseTask`.

5. 흐름 순서가 바뀌면 `architecture-overview.md`도 갱신한다.
   - 예: 배치 phase 실행 순서, 채팅 적용 순서, 백업/복원 순서.

6. unresolved 항목은 `known-issues.md`, 해결된 항목은 `해결됨 / 회귀 보호` 섹션에 남긴다.
   - 코드만 고치고 known issue를 지우면 나중에 왜 사라졌는지 추적하기 어렵다.

7. 새 원본 파일을 추가하면 `manifest.json`과 `section-reference.md`를 함께 갱신한다.
   - `manifest.json` 누락 시 배포 파일에 들어가지 않는다.
   - `section-reference.md` 누락 시 다음 작업자가 위치를 찾기 어렵다.

8. 구조를 보호할 가치가 있으면 `tools/source-layout.tests.js`에 구조 테스트를 추가한다.
   - 예: 대형 함수가 다시 커지지 않게 helper 위임을 검사.

---

## 현재 소스 위치 지도

| 영역 | 원본 위치 | 찾을 내용 |
|---|---|---|
| header / IIFE | `00-userscript-header.js`, `01-iife-open.js`, `99-iife-close.js` | Tampermonkey 메타, IIFE 시작/종료 |
| §1 | `sections/01-constants.js` | `SCRIPT_VERSION`, `LS_KEYS`, schema, backup 상수, category catalog/version |
| §2 | `sections/02-utils.js` | DOM helper, localStorage helper, 손상 LS 격리/정리, logging, masking, confirm modal |
| §3 | `sections/03-activity.js` | activity ring, activity meta copy, debug activity surface |
| §4 | `sections/04-api.js` | TMS API wrapper, task poll, task failure masking, saved result readback |
| §5 | `sections/05-batch-compact-helpers.js` | batch JSON/TSV output parsing, prompt TSV formatting, placeholder/TB/hanja validation, token pattern builder |
| §6 | `sections/06-textarea-dom.js` | TMS textarea selector/depth 탐색, strict 탐색, 값 주입 |
| §7 | `sections/07-sessions.js` | chat session CRUD, TTL prune, workspace stats |
| §8 | `sections/08-idb-backup.js` | IndexedDB ring backup, restore, rollback |
| §9 | `sections/09-prompts.js` | system prompt, phase prompt slot/config, category guideline/snapshot meta, frame |
| §10 | `sections/10-active-segment.js` | active segment detection, current string state |
| §11 | `sections/11-applied-from-batch.js` | batch 적용 추적, drift/orphan cleanup |
| §12 | `sections/12-review-overrides.js` | review override 저장, GC, imported run 연결 정리 |
| §13 | `sections/13-batch-to-chat.js` | batch 결과를 chat session seed로 변환 |
| §14 | `sections/14-context-and-prompts.js` | segment context, final prefix prompt assembly |
| §15 | `sections/15-batch-state.js` | batch run state, run id, attempt id, persist, lock, API retry/readback helpers |
| §16 | `sections/16-modal/*` | modal template, styles, shared selectors |
| §17 | `sections/17-handlers/*` | modal event handlers, review controls, batch actions |
| §18 | `sections/18-modal-lifecycle.js` | modal show/hide, active segment watcher |
| §19 | `sections/19-chat-flow.js` | chat render/send/adopt/apply actions |
| §20 | `sections/20-settings/*` | settings overlay, phase prompt UI, category UI, workspace UI, import/export |
| §21 | `sections/21-hotkeys-debug.js` | Alt+Z, public debug surface, load banner |

---

## v0.8.11 storage/activity infra helper 지도

위치:
- `src/cat-tool-chat/sections/02-utils.js`
- `src/cat-tool-chat/sections/03-activity.js`
- `src/cat-tool-chat/sections/18-modal-lifecycle.js`

| 함수 | 현재 위치 | 역할 |
|---|---:|---|
| `parseCorruptedStorageTimestamp` | `02-utils.js` | `__tms_corrupted_*_<timestamp>` 키의 timestamp suffix를 읽는다 |
| `pruneCorruptedStorageQuarantine` | `02-utils.js` | 30일을 넘은 손상 LS 격리 키만 삭제하고, 최근/형식 불명 키는 보존한다 |
| `copyActivityMeta` | `03-activity.js` | Activity log meta를 bounded selective copy로 복사하고 순환 객체는 문자열로 접는다 |
| `_copyActivityMetaValue` | `03-activity.js` | `copyActivityMeta`의 내부 재귀 복사 helper. 3-depth 이후에는 요약 문자열을 쓴다 |

현재 연결:

```text
showModal
-> runModalOpenMaintenance
   -> pruneCorruptedStorageQuarantine

logActivity
-> copyActivityMeta
   -> _copyActivityMetaValue
```

---

## v0.8.12 small known-issue burn-down helper 지도

위치:
- `src/cat-tool-chat/sections/04-api.js`
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/10-active-segment.js`
- `src/cat-tool-chat/sections/11-applied-from-batch.js`
- `src/cat-tool-chat/sections/19-chat-flow.js`

| 함수 | 현재 위치 | 역할 |
|---|---:|---|
| `fetchActiveResultSnapshot` | `04-api.js` | chat readback 결과와 `fetchOk`를 함께 반환해 호출부가 조회 실패와 빈 번역을 구분한다 |
| `normalizeId` | `05-batch-compact-helpers.js` | 숫자는 number, 그 외 값은 trimmed string으로 통일해 object/null이 비교 키에 새지 않게 한다 |
| `extractStringIdFromItem` | `10-active-segment.js` | `data-key`의 `stringItemNNN` 패턴만 API string id로 인정한다 |
| `recordAppliedFromBatch` | `11-applied-from-batch.js` | full text 대신 `hash` + `textLength` signature를 저장해 적용 추적과 LS 용량을 함께 관리한다 |
| `onSend` result readback guard | `19-chat-flow.js` | request segment id와 `fetchActiveResultSnapshot.fetchOk`를 검사해 모호한 실패를 빈 결과로 처리하지 않는다 |

현재 연결:

```text
onSend
-> normalizeId(requestSegment.id/string_id)
-> fetchActiveResultSnapshot
   -> fetchSegmentDetail
-> fetchOk=false면 throw

recordAppliedFromBatch
-> hashTextShort(text)
-> textLength
```

---

## v0.8.18 applied / override migration helper 지도

위치:
- `src/cat-tool-chat/sections/01-constants.js`
- `src/cat-tool-chat/sections/11-applied-from-batch.js`
- `src/cat-tool-chat/sections/12-review-overrides.js`
- `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `SCHEMA_MIGRATIONS[2]` | `01-constants.js` | applied/override 저장소 one-time migration 진입점 |
| `normalizeAppliedFromBatchRecord` | `11-applied-from-batch.js` | legacy string/object applied 기록을 v2 signature record로 정규화 |
| `migrateAppliedFromBatchStorage` | `11-applied-from-batch.js` | `LS_KEYS.APPLIED_FROM_BATCH`를 v2로 writeback하고 full text snapshot을 제거 |
| `getAppliedFromBatchTextState` | `11-applied-from-batch.js` | 현재 textarea/result 값이 기록된 `hash+textLength`와 같은지 `ok/drifted/unknown`으로 판정 |
| `assertRunIdSet` | `11-applied-from-batch.js` | applied orphan prune 호출부가 `Set` 계약을 지키는지 강제 |
| `normalizeReviewOverrideEntry` | `12-review-overrides.js` | legacy string override를 `{schemaVersion, text, updatedAt}` v2 entry로 정규화 |
| `migrateReviewOverridesStorage` | `12-review-overrides.js` | `LS_KEYS.REVIEW_OVERRIDES`를 v2로 writeback하고 invalid entry를 제거 |
| `buildReviewOverrideGcIndex` | `12-review-overrides.js` | 실제 `BATCH_RUNS` 키, 유효 activeRunId, stale activeRunId를 한 번에 계산 |
| `normalizeActiveRunIdForKnownRuns` | `12-review-overrides.js` | activeRunId가 known run에 없으면 stale로 분류하고, confirmed GC에서만 null 처리 |
| `getOverridePreservationPromptMeta` | `17-handlers/07-batch-actions.js` | final 후보에 영향 주는 phase 재실행에서 override 보존 confirm 문구를 만든다 |

현재 연결:

```text
ensureSchemaVersion
-> SCHEMA_MIGRATIONS[2]
   -> migrateAppliedFromBatchStorage
   -> migrateReviewOverridesStorage

renderReviewTable
-> getAppliedFromBatch
-> getAppliedFromBatchTextState

renderBatchSummaryCards
-> computeAppliedStats
-> getAppliedFromBatchTextState

onReviewOverrideGc
-> buildReviewOverrideGcIndex({ clearStaleActive: false })
-> gcOrphanReviewOverrides()
   -> buildReviewOverrideGcIndex({ clearStaleActive: true })
```

## v0.8.19 prompt config / category snapshot helper 지도

위치:
- `src/cat-tool-chat/sections/01-constants.js`
- `src/cat-tool-chat/sections/09-prompts.js`
- `src/cat-tool-chat/sections/13-batch-to-chat.js`
- `src/cat-tool-chat/sections/14-context-and-prompts.js`
- `src/cat-tool-chat/sections/15-batch-state.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `SCHEMA_MIGRATIONS[3]` | `01-constants.js` | phase prompt config를 one-time normalize/writeback하는 진입점 |
| `LS_KEYS.BATCH_PHASE_PROMPT_CONFIG` | `01-constants.js` | Phase frame/default seed의 런타임 설정 저장 키 |
| `CATEGORY_CATALOG_VERSION` | `01-constants.js` | phase category snapshot에 남길 카탈로그 버전 |
| `normalizeBatchPhasePromptConfig` | `09-prompts.js` | raw config를 `{version, frame, defaults}` 형태로 정규화 |
| `loadBatchPhasePromptConfig` / `saveBatchPhasePromptConfig` | `09-prompts.js` | prompt config LS load/save |
| `migrateBatchPhasePromptConfigStorage` | `09-prompts.js` | schema v3에서 config 기본값/누락 슬롯을 writeback |
| `getBatchPhaseFrame` / `getBatchPhasePromptDefault` | `09-prompts.js` | 배치 prompt builder가 frame/default seed를 읽는 단일 경로 |
| `createCategorySnapshotMeta` | `09-prompts.js` | `{catalogVersion, droppedIds}` 메타 생성 |
| `normalizeActiveCategoryIdsWithMeta` | `09-prompts.js` | 활성 category IDs와 silent-drop 방지용 meta를 함께 반환 |
| `importBatchResultToChat(..., {allowFallback})` | `13-batch-to-chat.js` | 결과 텍스트가 없어도 fallback 허용 시 빈 세션 생성 |
| `buildPrefixPrompt(..., {isWorkflowMode})` | `14-context-and-prompts.js` | workflow JSON prompt 여부를 호출부가 명시할 수 있게 함 |

현재 연결:

```text
ensureSchemaVersion
-> SCHEMA_MIGRATIONS[3]
   -> migrateBatchPhasePromptConfigStorage

getWorkflowBasePrompt
-> loadBatchPhasePrompts
-> getBatchPhasePromptDefault
-> getBatchPhaseFrame

storePhaseResult(Phase 1)
-> normalizeActiveCategoryIdsWithMeta
-> run.activeCategoryIds / run.activeCategoryMeta
```

## v0.8.20 workspace stats / reset / hotkey policy helper 지도

위치:
- `src/cat-tool-chat/sections/20-settings/05-workspace.js`
- `src/cat-tool-chat/sections/20-settings/06-export-import.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `_workspaceStatsCache` | `05-workspace.js` | 워크스페이스 탭에서 같은 통계를 반복 계산하지 않도록 최근 `getWorkspaceStats/getSessionStats` 결과를 보관 |
| `invalidateWorkspaceStatsCache` | `05-workspace.js` | run/override/session/import/reset처럼 저장소가 바뀐 직후 stats cache를 명시적으로 무효화 |
| `getCachedWorkspaceStats` | `05-workspace.js` | 기본은 cache를 재사용하고, `{force:true}` 호출에서만 stats를 새로 계산 |
| `refreshSessionStats(options)` | `05-workspace.js` | 저장 현황 카드 렌더. `options.force`를 받아 변경 직후만 강제 갱신 |
| `createVerifiedPreResetBackup` | `05-workspace.js` | 워크스페이스/전체 초기화 전에 `preActionBackup` 성공을 확인하고 실패 시 reset을 중단 |
| `HOTKEY_FOCUS_POLICIES` | `21-hotkeys-debug.js` | Alt+Z 포커스 정책 A/B/C를 코드에서 바로 확인할 수 있는 문서화 상수 |
| `shouldHandleAltZForTarget` | `21-hotkeys-debug.js` | keydown 대상 DOM을 보고 Alt+Z 허용/차단과 적용 정책을 반환 |

현재 연결:

```text
Settings > Workspace tab
-> refreshWorkspaceUi
   -> refreshSessionStats
      -> getCachedWorkspaceStats

workspace mutation
-> invalidateWorkspaceStatsCache
-> refreshSessionStats({ force: true, reason })

Danger reset
-> onWorkspaceDangerClick
   -> createVerifiedPreResetBackup
      -> preActionBackup
   -> factoryResetWorkspace

document keydown Alt+Z
-> shouldHandleAltZForTarget
   -> 정책 A: 모달 내부/일반 페이지 허용
   -> 정책 B: INPUT/contentEditable 차단
   -> 정책 C: TEXTAREA 허용
```

## v0.8.21 chat lifecycle / rendering helper 지도

위치:
- `src/cat-tool-chat/sections/18-modal-lifecycle.js`
- `src/cat-tool-chat/sections/19-chat-flow.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `nextSegmentLifecycleToken` | `18-modal-lifecycle.js` | `loadSegmentInfo`와 watcher epoch가 사용하는 단조 증가 token을 BigInt로 갱신 |
| `nextSegmentWatcherEpoch` | `18-modal-lifecycle.js` | watcher 시작/중지 시 이전 async 루프를 무효화하는 epoch helper |
| `renderContextSection` | `18-modal-lifecycle.js` | 세그먼트 context panel의 label/value 한 줄을 escapeHtml 경유로 렌더 |
| `renderSegmentContext` | `18-modal-lifecycle.js` | 세그먼트 ID, 원문, 기존 번역을 한 곳에서 조립해 inline template 누락을 줄임 |
| `createChatRunIdTag` | `19-chat-flow.js` | batch seed 메시지 안의 runId tag DOM 노드를 직접 생성 |
| `appendBatchSeedMessage` | `19-chat-flow.js` | `"시드됨"` 텍스트 검색 없이 batch seed system 메시지와 runId tag를 DOM으로 구성 |
| `actionStringId` | `19-chat-flow.js` | 인라인 apply/override/copy 액션 시작 시점의 stringId snapshot |
| `requestStringId` | `19-chat-flow.js` | `onAdoptTranslation` 시작 시점의 stringId snapshot |

현재 연결:

```text
startSegmentWatcher / stopSegmentWatcher
-> nextSegmentWatcherEpoch
   -> nextSegmentLifecycleToken

loadSegmentInfo
-> nextSegmentLifecycleToken(loadSegmentInfo._token)
-> fetchSegmentDetail
-> renderSegmentContext

renderChatHistory(batch_import)
-> appendBatchSeedMessage
   -> createChatRunIdTag

onChatMessageAction
-> actionStringId snapshot
-> getSession(actionStringId)
-> setReviewOverride(runId, actionStringId, text)

onAdoptTranslation
-> requestStringId snapshot
-> getSession(requestStringId)
-> findTranslationTextareaStrict(requestStringId)
```

---

## v0.8.22 chat UI theme bridge 지도

위치:
- `src/cat-tool-chat/manifest.json`
- `src/shared/ui-theme.js`
- `src/cat-tool-chat/sections/16-modal/02-styles.js`

| 항목 | 현재 위치 | 역할 |
|---|---:|---|
| `../shared/ui-theme.js` | `manifest.json` | chat 섹션보다 먼저 조립되어 `TMS_UI_THEME`, `buildTmsUiThemeVars`를 같은 IIFE에 제공 |
| `buildTmsUiThemeVars('#tms-workflow-modal')` | `16-modal/02-styles.js :: injectStyles` | 공통 `--tms-ui-*` CSS 변수를 chat 모달 root에 주입 |
| `--tw-*` token bridge | `16-modal/02-styles.js` | 기존 chat CSS가 쓰는 `--tw-*` 이름을 유지하면서 공통 `--tms-ui-*` 값을 우선 참조 |

현재 연결:

```text
manifest.json
-> ../shared/ui-theme.js
-> sections/16-modal/02-styles.js

injectStyles
-> buildTmsUiThemeVars('#tms-workflow-modal')
-> #tms-workflow-modal --tw-* fallback bridge
-> 기존 .tw-* CSS가 --tw-* 토큰을 사용
```

주의:
- chat은 작은 팝업과 달리 `tms-ui-*` class를 대량 적용하지 않는다.
- UI 구조 변경 없이 색/반경/그림자/font/input 토큰만 먼저 공통화한다.

---

## v0.8.23 review render token helper 지도

위치:
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- `tools/source-layout.tests.js`

| 함수/테스트 | 현재 위치 | 역할 |
|---|---:|---|
| `invalidateReviewTablePendingChunks` | `07-batch-actions.js` | `renderReviewTable()` 호출 시작마다 render token을 갱신하고 `_pendingFlush`를 비워 이전 async chunk를 무효화 |
| `review table render invalidates pending chunks before early returns` | `source-layout.tests.js` | early return보다 먼저 token invalidation이 실행되는 구조를 고정 |

현재 연결:

```text
renderReviewTable
-> invalidateReviewTablePendingChunks
   -> renderReviewTable._token 증가
   -> renderReviewTable._pendingFlush = null
-> 데이터 없음 / 검증 실패 / 비교 모드 early return
-> 이전 async renderNextChunk는 token mismatch로 종료
```

주의:
- `requestIdleCallback` 자체를 취소하지 않고 token guard로 stale chunk를 막는다.
- `renderNextChunk`와 `_pendingFlush`의 `myToken` 비교를 제거하면 race 방어가 깨진다.

---

## v0.8.24 review override save-failure 지도

위치:
- `src/cat-tool-chat/sections/12-review-overrides.js`
- `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js`
- `src/cat-tool-chat/sections/17-handlers/02-review-controls.js`
- `src/cat-tool-chat/sections/17-handlers/05-review-history.js`
- `src/cat-tool-chat/sections/19-chat-flow.js`
- `tools/source-layout.tests.js`

| 함수/호출부 | 현재 위치 | 역할 |
|---|---:|---|
| `setReviewOverride` / `clearReviewOverride` | `12-review-overrides.js` | `saveReviewOverrides()` 실패 시 `false`를 반환하고 backup counter를 올리지 않는다 |
| `reportReviewOverrideSaveFailure` | `06-final-edit-and-review-apply.js` | final edit 저장/삭제 실패를 toast + batch log로 보고하고 성공 흐름을 중단 |
| `handleReviewRevertFinal` | `02-review-controls.js` | 되돌리기 삭제 실패 시 성공 로그와 table render를 실행하지 않는다 |
| `onImportOverridesFile` | `05-review-history.js` | override import 저장 실패 시 완료 toast/log/render를 실행하지 않는다 |
| `onChatMessageAction` override 분기 | `19-chat-flow.js` | chat 결과 override 저장 실패를 catch 경로로 보내 성공 toast를 막는다 |

현재 연결:

```text
final edit / revert / chat override / override import
-> setReviewOverride 또는 clearReviewOverride 또는 saveReviewOverrides
-> false면 성공 toast/log/render 중단
-> true면 기존 성공 경로 유지
```

---

## v0.8.25 chat session save-failure 지도

위치:
- `src/cat-tool-chat/sections/19-chat-flow.js`
- `src/cat-tool-chat/sections/16-modal/02-styles.js`
- `tools/source-layout.tests.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `userSessionSaved` guard | `19-chat-flow.js :: onSend` | 사용자 메시지를 `setSession()`으로 저장하지 못하면 입력값을 지우지 않고 API 호출 전 중단 |
| `aiSessionSaved` guard | `19-chat-flow.js :: onSend` | AI 응답 저장 실패를 성공 저장으로 오인하지 않도록 toast와 unsaved 표시를 남김 |
| `markChatResponseUnsaved` | `19-chat-flow.js` | 이미 받은 AI 응답 DOM에 `tw-msg-unsaved` 상태와 안내 문구를 붙여 복사/재시도 경로를 남김 |
| `.tw-msg-unsaved*` | `16-modal/02-styles.js` | 저장 실패 응답의 테두리와 안내 문구를 경고색으로 표시 |
| `chat send session save failures stop unsafe progress` | `source-layout.tests.js` | `onSend()`가 저장 실패 확인 전 UI append/input clear/API call을 진행하지 않는 구조를 고정 |

현재 연결:

```text
onSend
-> getSession(requestStringId)
-> session.messages.push(user)
-> setSession(requestStringId, session)
   -> false면 toast + send button 복구 + return
-> append user message / input clear / API call
-> result readback
-> freshSession.messages.push(ai)
-> setSession(requestStringId, freshSession)
   -> false면 markChatResponseUnsaved + warn toast
-> current segment이면 active_result/loadSegmentInfo/updateAdoptButton(freshSession)
```

주의:
- user message 저장 실패는 요청 자체를 보내지 않는다. 보내고 나서 이력이 사라지는 상태가 더 위험하기 때문이다.
- AI 응답 저장 실패는 이미 비용과 시간이 든 응답이므로 화면에 남기되, 새로고침 후 사라질 수 있음을 표시한다.

---

## v0.8.26 prune old runs atomic cleanup 지도

위치:
- `src/cat-tool-chat/sections/07-sessions.js`
- `src/cat-tool-chat/sections/20-settings/05-workspace.js`
- `tools/source-layout.tests.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `cleanupPrunedBatchRunReferences` | `07-sessions.js` | 삭제 저장이 끝난 run의 override, importedFromRunId, applied 기록을 후보 run 단위로 정리 |
| `saveBatchRuns(remaining, { skipGc: true })` | `07-sessions.js :: pruneOldRuns` | `pruneOldRuns`가 계산한 `remaining` 집합을 추가 GC 없이 그대로 저장 |
| `saveFailed` | `07-sessions.js :: pruneOldRuns` | `BATCH_RUNS` 저장 실패 시 cleanup을 건너뛰었음을 Workspace UI에 전달 |
| `removedAppliedEntries` | `07-sessions.js :: pruneOldRuns` | 정리된 applied-from-batch 항목 수를 Workspace UI와 로그에 전달 |
| `runs-prune-failed` branch | `20-settings/05-workspace.js` | 저장 실패 시 성공 toast 대신 error toast를 표시하고 관련 cleanup이 건너뛰어진 사실을 알림 |

현재 연결:

```text
Workspace > 오래된 run 정리
-> pruneOldRuns({ dryRun: false })
   -> candidates 계산
   -> remaining에서 후보 run 제거
   -> saveBatchRuns(remaining, { skipGc: true })
      -> false면 saveFailed=true 반환, cleanup 없음
   -> cleanupPrunedBatchRunReferences(runId)
      -> clearOverridesForRun
      -> nullifyDanglingImportedFromRunId
      -> clearAppliedFromBatchByRunId
```

주의:
- `pruneOldRuns`는 자체 정책으로 삭제 후보를 이미 계산하므로 저장 단계에서 §15 자동 GC가 다시 돌면 안 된다.
- 저장 실패 시 부속 기록을 지우지 않는다. 그래야 run은 남아 있는데 override/session/applied만 사라지는 부분 손실을 피할 수 있다.

---

## v0.8.28 task failure traceback masking 지도

위치:
- `src/cat-tool-chat/sections/04-api.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`
- `tools/source-layout.tests.js`
- `tests/cat-tool-chat-pure.test.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `formatTaskFailureTraceback` | `04-api.js` | task failure traceback을 `maskSensitive(..., {headChars:0, force:true})` 요약으로 바꿔 사용자 표시 오류에 원문 preview가 들어가지 않게 한다 |
| `pollTask` FAILURE branch | `04-api.js` | `formatTaskFailureTraceback(data.data.traceback)` 결과만 `Error.message`에 넣는다 |
| `__TMS_TEST_EXPORTS__` | `21-hotkeys-debug.js` | 순수 테스트에서 traceback formatter를 검증할 수 있게 노출 |

현재 연결:

```text
pollTask
-> status === 'FAILURE'
   -> dverbose(raw traceback) only when verbose log is enabled
   -> formatTaskFailureTraceback
      -> maskSensitive(text, {headChars:0, force:true})
   -> throw Error("작업 실패: <masked summary>")
```

주의:
- `maskSensitive()`는 verbose 모드에서 원문을 반환할 수 있으므로, 사용자 표시 오류 경로에서는 반드시 `force:true`를 함께 사용한다.
- `maskSensitive()`의 `head` preview도 traceback 앞부분을 담을 수 있으므로, traceback 사용자 표시 경로에서는 `headChars:0`을 사용한다.
- raw traceback은 `lastError`, batch log, toast로 흘러가면 안 된다.

---

## v0.8.30 TB extractor multi-target 지도

위치:
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`
- `tools/source-layout.tests.js`
- `tests/cat-tool-chat-pure.test.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `normalizeTbTermRow` | `05-batch-compact-helpers.js` | source/target을 trim하고 둘 다 있을 때만 `{source,target}` row로 정규화 |
| `extractBatchApiTerms` | `05-batch-compact-helpers.js` | `segments[].match_terms[]`를 raw row 배열로 수집. 같은 source의 다른 target을 여기서 덮어쓰지 않는다 |
| `extractVisibleTbTerms` | `05-batch-compact-helpers.js` | DOM tooltip TB term을 raw row 배열로 수집. 같은 source의 다른 tooltip target을 여기서 덮어쓰지 않는다 |
| `buildBatchTbSummary` | `05-batch-compact-helpers.js` | API row와 visible row를 `Map<src,target[]>`로 합쳐 exact duplicate target만 제거하고 source 정렬 후 row 배열로 반환 |
| `expandTbTargetTerms` | `05-batch-compact-helpers.js` | 검증 시 `장비/장착` 같은 slash target을 `장비`, `장착` 대체 후보로 분리 |
| `validateParsedPhase` TB fallback | `17-handlers/07-batch-actions.js` | 레거시/초기 run에서 visible TB fallback을 row object로 읽어 `Map<src,target[]>` 검증 입력을 만든다 |
| `__TMS_TEST_EXPORTS__` | `21-hotkeys-debug.js` | 순수 테스트에서 TB row extractor와 summary merge를 직접 검증할 수 있게 노출 |

현재 연결:

```text
onBatchCollect
-> buildBatchTbSummary(segments)
   -> extractBatchApiTerms(segments)  // raw rows
   -> extractVisibleTbTerms()         // raw rows
   -> merge/de-dup/sort
-> run.tbSummary
-> validateParsedPhase
   -> Map<src,target[]>
   -> computeTranslationWarnings TB check
```

주의:
- extractor는 수집만 담당한다. 같은 source의 target 접기, exact duplicate 제거, 정렬은 `buildBatchTbSummary()`가 맡는다.
- target 순서는 입력 순서를 보존한다. source 정렬은 summary 반환 직전에만 적용한다.
- `computeTranslationWarnings()`는 `Map<src,target[]>`에서 target 중 하나라도 final에 있으면 TB 누락으로 보지 않는다. target 안의 slash(`/`)도 대체 후보로 분리한다.

---

## v0.8.29 warn-only preservation validation 지도

위치:
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/16-modal/01-template.js`
- `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`
- `tools/source-layout.tests.js`
- `tests/cat-tool-chat-pure.test.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `TOKEN_PATTERN_PARTS` | `05-batch-compact-helpers.js` | Phase 검증의 hard placeholder gate 전용. escaped tag/URL/숫자 sequence를 여기에 추가하지 않는다 |
| `listEscapedMarkupTags` | `05-batch-compact-helpers.js` | `&lt;...&gt;` 형태의 escaped HTML/XML tag를 순서대로 추출 |
| `trimUrlToken` | `05-batch-compact-helpers.js` | URL 끝의 문장부호/불균형 닫는 괄호만 제거해 `(https://...)` 같은 문맥의 false positive를 줄인다 |
| `listUrls` | `05-batch-compact-helpers.js` | `http(s)://`와 `www.` URL을 순서대로 추출하고 `trimUrlToken`으로 문장 끝 장식을 제외 |
| `listNumberSequences` | `05-batch-compact-helpers.js` | hard token, escaped tag, URL을 제거한 뒤 `3-12`, `1,500`, `12.5%` 같은 숫자 sequence를 추출 |
| `computeTranslationWarnings` preservation fields | `05-batch-compact-helpers.js` | `escapedTagMismatch`, `urlMismatch`, `numberSequenceMismatch`를 warn-only로 반환. `ok` 판정에는 영향 없음 |
| `collectPreservationWarningIds` | `17-handlers/04-batch-render.js` | 보존 경고가 있는 row id를 summary/filter용 Set으로 수집 |
| `formatPreservationWarningDetails` | `17-handlers/04-batch-render.js` | review row chip tooltip/toast용 expected/actual 보존 토큰 차이를 요약 |
| `warn source fallback` | `17-handlers/04-batch-render.js`, `17-handlers/07-batch-actions.js` | Phase 4+5 validation이 실패하면 실제 review row가 Phase 3 텍스트를 쓰므로 warning도 Phase 3 기준으로 폴백 |
| `warn-preserve` filter | `16-modal/01-template.js`, `17-handlers/07-batch-actions.js` | 보존 토큰 경고가 있는 row만 검토 탭에서 필터링 |
| `__TMS_TEST_EXPORTS__` | `21-hotkeys-debug.js` | 순수 테스트에서 보존 토큰 추출 헬퍼를 검증할 수 있게 노출 |

현재 연결:

```text
Phase 2/3 validation
-> computeTranslationWarnings
   -> listEscapedMarkupTags / listUrls / listNumberSequences
   -> warnings.escapedTagMismatch / urlMismatch / numberSequenceMismatch
-> buildBatchSummaryStats / renderReviewTable
   -> collectPreservationWarningIds
   -> warn-preserve filter + 보존 토큰 chip
```

주의:
- 보존 경고는 프롬프트 계약 위반 가능성을 보여주는 검토 신호다. 즉시 실패로 막지 않는다.
- URL 안의 숫자, placeholder `{0}`, rich text `<size=12>` 안의 숫자는 숫자 sequence 경고로 중복 계산하지 않는다.
- 실패한 Phase 4+5의 warning은 표시하지 않는다. review table이 Phase 3 텍스트를 기준으로 렌더되는 상태라 warning도 같은 기준을 따라야 한다.
- hard gate로 승격할지는 실제 운영 로그와 false positive를 본 뒤 별도 패치로 판단한다.

---

## v0.8.27 Phase 1 category union 지도

위치:
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`
- `tools/source-layout.tests.js`
- `tests/cat-tool-chat-pure.test.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `collectPhase12CategoryIds` | `05-batch-compact-helpers.js` | Phase 1 결과의 top-level `cats`와 모든 `groups[].cats`를 한 배열로 수집 |
| `collectKnownPhase12CategoryIds` | `05-batch-compact-helpers.js` | 수집된 cats 중 `CATEGORY_CATALOG`에 있는 유효 ID만 검증용으로 계산 |
| `validatePhase12Compact` category contract | `05-batch-compact-helpers.js` | 카탈로그상 유효한 top-level 또는 group category source가 하나도 없으면 invalid 처리 |
| `storePhaseResult` Phase 1 branch | `17-handlers/07-batch-actions.js` | 저장 시 `collectPhase12CategoryIds(parsed)`를 `normalizeActiveCategoryIdsWithMeta`에 전달 |
| `__TMS_TEST_EXPORTS__` | `21-hotkeys-debug.js` | 순수 테스트에서 Phase 1 validation과 category collector를 검증할 수 있게 노출 |

현재 연결:

```text
Phase 1 parse result
-> validatePhase12Compact
   -> collectPhase12CategoryIds
   -> collectKnownPhase12CategoryIds
   -> knownCategoryIds.length === 0이면 invalid
-> storePhaseResult
   -> collectPhase12CategoryIds(parsed)
   -> normalizeActiveCategoryIdsWithMeta
   -> run.activeCategoryIds / activeCategoryMeta
```

주의:
- top-level `cats`만 강제하지 않는다. 모델이 group별 cats만 반환해도 의미 있는 category 정보면 보존한다.
- 일부 group의 `cats`가 비어 있어도 다른 source에서 유효 category를 찾으면 통과하고, 누락 group은 `groupsMissingCats` metadata에 남긴다.
- top-level과 group cats가 모두 없거나 알 수 없는 ID만 있으면 Phase 3/4+5에 카테고리 가이드라인을 주입할 근거가 없으므로 Phase 1 검증 실패로 처리한다.

---

## v0.8.13 storage backup maintenance helper 지도

위치:
- `src/cat-tool-chat/sections/07-sessions.js`
- `src/cat-tool-chat/sections/08-idb-backup.js`
- `src/cat-tool-chat/sections/18-modal-lifecycle.js`
- `src/cat-tool-chat/sections/20-settings/05-workspace.js`

| 함수 | 현재 위치 | 역할 |
|---|---:|---|
| `settleIdbOnce` | `08-idb-backup.js` | IDB request/transaction 성공·실패·timeout 중 먼저 온 결과만 반영한다 |
| `_idbReq` | `08-idb-backup.js` | request timeout과 기본 실패 메시지를 포함한 Promise wrapper |
| `parseBackupSavedAt` | `08-idb-backup.js` | backup snapshot의 `savedAt`을 timestamp로 바꾸고, invalid 값은 0으로 보수 처리한다 |
| `_stripRunForBackup` | `08-idb-backup.js` | 기본 백업에서는 raw payload를 제거하고, `{includeRaw:true}` 요청에서만 보존한다 |
| `buildBackupSnapshot` | `08-idb-backup.js` | sessions/overrides/runs snapshot을 만든다. 두 번째 인자로 raw 포함 여부를 받는다 |
| `getWorkspaceStats` | `07-sessions.js` | 통계 부분 실패를 `hasErrors/errors[]`로 반환해 설정 UI가 경고를 표시한다 |
| `runModalOpenMaintenance` | `18-modal-lifecycle.js` | schema/IDB restore는 세션 1회, prune은 하루 1회로 제한한다 |

현재 연결:

```text
showModal
-> runModalOpenMaintenance
   -> ensureSchemaVersion
   -> pruneCorruptedStorageQuarantine
   -> maybeRestoreFromBackup
   -> pruneExpiredSessions

getLatestBackupSnapshot
-> readAllBackupSlots
-> parseBackupSavedAt 기준 정렬

refreshSessionStats
-> getWorkspaceStats
-> ws.hasErrors면 저장 현황 카드에 부분 실패 표시
```

---

## v0.8.14 storage tuning helper 지도

위치:
- `src/cat-tool-chat/sections/01-constants.js`
- `src/cat-tool-chat/sections/02-utils.js`
- `src/cat-tool-chat/sections/07-sessions.js`
- `src/cat-tool-chat/sections/08-idb-backup.js`
- `src/cat-tool-chat/sections/15-batch-state.js`
- `src/cat-tool-chat/sections/18-modal-lifecycle.js`
- `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- `src/cat-tool-chat/sections/20-settings/05-workspace.js`

| 함수/상수 | 현재 위치 | 역할 |
|---|---:|---|
| `LS_KEYS.STORAGE_TUNING` | `01-constants.js` | 보관/성능 설정 저장 키 |
| `STORAGE_TUNING_DEFAULTS` / `STORAGE_TUNING_LIMITS` | `01-constants.js` | 기본값과 허용 범위 |
| `normalizeStorageTuning` | `02-utils.js` | raw 설정값을 정수 + min/max로 정규화 |
| `loadStorageTuning` / `saveStorageTuning` / `resetStorageTuning` | `02-utils.js` | tuning LS load/save/reset |
| `getStorageTuningValue` | `02-utils.js` | 런타임 call site에서 단일 값 조회 |
| `getBatchRunRetentionPolicy` | `02-utils.js` | run 보관 수와 old-run 기준일 묶음 반환 |
| `normalizeSaveBatchRunsOptions` | `15-batch-state.js` | `skipGc === true`만 GC bypass로 인정 |
| `attachStorageTuningHandlers` | `20-settings/05-workspace.js` | 워크스페이스 tuning save/reset 연결 |

현재 연결:

```text
Workspace > 보관 · 성능 설정
-> saveStorageTuning / resetStorageTuning
-> refreshStorageTuningControls

pruneExpiredSessions
-> getStorageTuningValue('sessionTtlDays')

saveBatchRuns
-> normalizeSaveBatchRunsOptions
-> getStorageTuningValue('batchRunsLimit')

startSegmentWatcher
-> getStorageTuningValue('segmentPollIntervalMs')
```

---

## v0.8.15 API retry/readback helper 지도

위치:
- `src/cat-tool-chat/sections/01-constants.js`
- `src/cat-tool-chat/sections/15-batch-state.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

| 함수/상수 | 현재 위치 | 역할 |
|---|---:|---|
| `BATCH_NOTES_CHUNK_SIZE` / `BATCH_NOTES_CHUNK_MIN` | `01-constants.js` | `string_notes` 조회의 기본/최소 청크 크기 |
| `normalizeBatchNotesChunkSize` | `15-batch-state.js` | note 조회 청크 값을 10~100 사이 정수로 정규화 |
| `isRetryableBatchNotesError` | `15-batch-state.js` | 414/431/502/503/504 및 URL/게이트웨이 계열 메시지를 재시도 대상으로 분류 |
| `fetchBatchNotesChunk` | `15-batch-state.js` | 반복 `strings=` query로 `string_notes` 한 청크를 조회 |
| `mergeBatchNotes` | `15-batch-state.js` | note 결과를 현재 페이지 stringId bucket으로 합치고 `note.id` 중복 제거 및 외부 연결 ID 무시 통계를 반환 |
| `waitForExpectedBatchResult` | `15-batch-state.js` | phase 결과를 polling하면서 매 snapshot의 `fetchOk`를 확인 |
| `waitForExpectedBatchResultWithStaleConfirm` | `15-batch-state.js` | stale 판정 시 짧은 확인 루프를 한 번 더 실행 |

현재 연결:

```text
onBatchCollect
-> fetchBatchNotes
   -> fetchBatchNotesChunk
   -> retryable 실패면 chunkSize 절반으로 축소 후 같은 offset 재시도
   -> mergeBatchNotes

executeBatchPhaseTask
-> waitForExpectedBatchResultWithStaleConfirm
   -> waitForExpectedBatchResult
      -> fetchSavedResultSnapshot
      -> fetchOk=false면 SNAPSHOT_FAIL
      -> summarizeSavedResultShape
      -> formatSavedResultShapeSummary
   -> STALE_RESULT만 짧은 확인 루프 재시도
-> validateParsedPhase
-> tryRepairParsedPhase
   -> repairParsedPhaseExtraIds
   -> validateParsedPhase 재검증 통과 시만 수락
```

---

## v0.8.32 saved-result diagnostics helper 지도

위치:
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/15-batch-state.js`

| 함수 | 현재 위치 | 역할 |
|---|---:|---|
| `summarizeSavedResultShape` | `05-batch-compact-helpers.js` | 저장본 raw를 직접 노출하지 않고 top-level type, keys, phase, attempt_id, compact 배열 개수, parse error 요약만 만든다 |
| `formatSavedResultShapeSummary` | `05-batch-compact-helpers.js` | `json=object, keys=..., phase=...` 형태의 짧은 batch log 문자열로 변환한다 |
| `classifySavedResultShapeIssue` | `05-batch-compact-helpers.js` | expected Phase JSON 객체가 아니거나 `phase`/`attempt_id`가 없으면 validation 이전 구조 오류로 분류한다 |
| `waitForExpectedBatchResult` | `15-batch-state.js` | 각 readback attempt 로그에 shape summary를 붙이고, 구조 오류는 `SAVED_RESULT_SHAPE_ERROR`로 fail-fast 처리한다 |
| `buildPhase3CompactPrompt` | `15-batch-state.js` | UI상 Phase 2 실행 prompt를 만든다. v0.8.39부터 모델 출력은 `id<TAB>t` TSV이고 내부 JSON `phase:"3"`은 readback parser가 구성한다 |

현재 연결:

```text
waitForExpectedBatchResult
-> fetchSavedResultSnapshot
-> parseWorkflowJson(raw, expectedPhase) 또는 parseBatchPhaseOutput(raw, expectedPhase, context)
-> summarizeSavedResultShape(raw, expectedPhase)
-> formatSavedResultShapeSummary
-> classifySavedResultShapeIssue
-> appendBatchLog(... json=..., keys=..., phase=..., attempt=...)
-> 구조 오류면 makeWorkflowError("SAVED_RESULT_SHAPE_ERROR")
```

---

## v0.8.33 / v0.8.34 / v0.8.38 / v0.8.39 validation repair + prompt/output TSV 지도

위치:
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/15-batch-state.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`
- `tools/source-layout.tests.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `mergeBatchNotes` | `15-batch-state.js` | `string_notes` 응답 중 현재 페이지 expected ID만 저장하고, 외부 연결 ID 수는 stats로만 남긴다 |
| `classifyCoverageRepair` | `05-batch-compact-helpers.js` | Phase 결과가 small extra-only coverage 실패인지 판정한다 |
| `repairParsedPhaseExtraIds` | `05-batch-compact-helpers.js` | Phase 1 `groups[].ids`, Phase 2 `translations[]`, Phase 3 `revisions[]`에서 out-of-scope ID만 제거한 후보를 만든다 |
| `repairParsedEscapedControlTokens` | `05-batch-compact-helpers.js` | Phase 2/3 parsed 결과에서 실제 줄바꿈/탭을 원문 리터럴 escape token 기준으로 정규화한다 |
| `tryNormalizeParsedEscapedControlTokens` | `17-handlers/07-batch-actions.js` | validation 전에 escaped control token 보정을 적용하고 batch log와 repair metadata를 남긴다 |
| `tryRepairParsedPhase` | `17-handlers/07-batch-actions.js` | repair 후보를 같은 validator로 재검증하고 통과한 경우에만 `repair` metadata를 저장한다 |
| `normalizePromptTableCell` | `05-batch-compact-helpers.js` | TSV 셀의 탭, 줄바꿈, 빈 값, 반복 공백을 안정적으로 정규화한다 |
| `formatBatchSegmentList` | `15-batch-state.js` | batch 대상 세그먼트를 `SEGMENTS_TSV`로 렌더링하고 opaque `Context` 숫자는 생략한다 |
| `formatBatchTbSummary` | `05-batch-compact-helpers.js` | batch TB 요약을 `BATCH_TB_TSV`로 렌더링한다 |
| `formatPhase12ResultTsv` | `05-batch-compact-helpers.js` | Phase 1 확정 group 결과를 다음 prompt용 `PHASE1_GROUPS_TSV`로 축약한다 |
| `formatPhase3ResultTsv` | `05-batch-compact-helpers.js` | Phase 2 확정 translation 결과를 review prompt용 `PHASE2_TRANSLATIONS_TSV`로 축약한다 |
| `parseBatchPhaseOutput` | `05-batch-compact-helpers.js` | Phase 2/3 readback raw를 legacy JSON 또는 TSV로 해석하고 내부 canonical JSON으로 감싼다 |
| `wrapPhase2TsvOutput` | `05-batch-compact-helpers.js` | `id<TAB>t` TSV를 `phase:"3"` translations 배열로 변환하고, `gid`는 Phase 1 group map에서 붙인다 |
| `wrapPhase3TsvOutput` | `05-batch-compact-helpers.js` | changed-only TSV 또는 `NO_CHANGES`를 `phase:"4+5"` revisions 배열로 변환하고, 생략 ID는 keep revision으로 채운다 |
| `buildBatchPhaseOutputDiagnostics` | `05-batch-compact-helpers.js` | readback output의 rows/missing/extra/duplicate/malformed 수를 로그용으로 요약한다 |
| `isLegacyJsonOnlyBatchPhasePrompt` | `09-prompts.js` | 예전 LS 저장 슬롯의 Phase 2/3 JSON-only 지시를 runtime prompt에서 제외한다 |
| `getBatchPhaseOutputParseContext` | `15-batch-state.js` | TSV wrapping에 필요한 attempt ID, Phase 1/2 parsed 결과, expected IDs를 한 객체로 만든다 |
| `__TMS_TEST_EXPORTS__` | `21-hotkeys-debug.js` | repair/TSV helper를 로컬 순수 테스트에서 직접 호출할 수 있게 노출한다 |

현재 연결:

```text
onBatchCollect
-> fetchBatchNotes
   -> mergeBatchNotes(..., allowedIdSet)
   -> notesByStringId.__stats.ignoredStringIds
-> appendBatchLog("备注 있는 현재 페이지 세그먼트 ...")
-> appendBatchLog("배치 TB 용어 ...")

executeBatchPhaseTask
-> waitForExpectedBatchResult
   -> parseBatchPhaseOutput(Phase 2/3)
      -> legacy JSON이면 기존 parsed 유지
      -> TSV면 script가 attempt_id/phase/gid/keep revision을 채움
-> tryNormalizeParsedEscapedControlTokens
-> validateParsedPhase
-> tryRepairParsedPhase
   -> repairParsedPhaseExtraIds
   -> validateParsedPhase 재검증
-> storePhaseResult(..., repair)

buildPhase*CompactPrompt
-> formatBatchTbSummary
-> formatBatchSegmentList
-> formatPhase12ResultTsv / formatPhase3ResultTsv
-> Phase 1 output contract는 compact JSON 유지
-> Phase 2/3 output contract는 TSV / NO_CHANGES 사용
```

주의:
- repair는 missing/duplicate/wrong phase/parse/freshness 실패에는 적용하지 않는다.
- escaped control token 보정은 source에 `\n`, `\r`, `\t` 리터럴 토큰이 있을 때만 적용한다. 일반 줄바꿈 의도까지 임의로 바꾸지 않는다.
- `Allowed IDs`는 `SEGMENTS_TSV.id`와 중복되지만, 실화면 TSV 안정화 전까지 out-of-scope ID 방지용으로 유지한다.
- TSV는 prompt 입력과 Phase 2/3 모델-facing 출력에 사용한다. 저장된 phase 결과와 validator 계약은 JSON 구조 그대로 유지한다.
- Phase 2 `gid`와 Phase 3 keep revision은 모델에게 다시 요구하지 않고 readback parser가 확정된 이전 phase 결과에서 채운다.
- 사용자가 0.8.39 이전에 저장해 둔 Phase 2/3 JSON-only 슬롯은 `loadBatchPhasePrompts()`에서 무시되어 TSV 기본 seed로 폴백한다.
- 실제 multiline TSV repair는 아직 후속 과제다. 현재 prompt는 literal `\n` 사용만 요구한다.

---

## v0.8.35 batch validation diagnostics UI 지도

위치:
- `src/cat-tool-chat/sections/16-modal/01-template.js`
- `src/cat-tool-chat/sections/16-modal/02-styles.js`
- `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `batchValidationView` | `16-modal/01-template.js` | 진단 상세 펼침 여부를 메모리에서만 보관한다 |
| `.tw-batch-validation-panel` | `16-modal/01-template.js` | 실패 validation이 있을 때만 보이는 batch sidebar 진단 컨테이너 |
| `buildBatchValidationDiagnostics` | `17-handlers/04-batch-render.js` | Phase별 `parsed + validation`에서 누락/외부/중복/스키마 문제와 위치를 진단 객체로 만든다 |
| `buildSavedResultShapeDiagnostic` | `17-handlers/04-batch-render.js` | validation 객체가 없는 저장본 구조 오류를 sidebar 진단 카드로 변환한다 |
| `formatBatchValidationDiagnosticReport` | `17-handlers/04-batch-render.js` | 작업자가 복사해 공유할 수 있는 짧은 검증 리포트를 만든다 |
| `buildBatchValidationDiagnosticsForRun` | `17-handlers/04-batch-render.js` | active run의 실패 Phase 진단과 `lastPhaseIssue` 기반 저장본 구조 진단 목록을 만든다 |
| `renderBatchValidationProcedureHtml` | `17-handlers/04-batch-render.js` | `검증 절차 시작` 이후 카드 안에 표시할 작업자 확인 절차를 만든다 |
| `renderBatchValidationPanel` | `17-handlers/04-batch-render.js` | 진단 카드, 상세 문제 ID, 복사/로그 이동 버튼을 렌더한다 |
| `onBatchValidationPanelClick` | `17-handlers/04-batch-render.js` | 상세 토글, 리포트 복사, 로그 탭 필터 이동을 처리한다 |
| `formatBatchCollectedAt` | `17-handlers/04-batch-render.js` | active run 설정 줄에 수집 시각을 표시해 이전 run 재사용 여부를 알아보기 쉽게 한다 |
| `.tw-btn-validation-start` | `17-handlers/04-batch-render.js` | 실패 Phase의 검증 절차를 명시적으로 시작한다. 문제 ID를 펼치고 로그를 남기지만 자동 수정은 하지 않는다 |

현재 연결:

```text
renderBatchRun
-> renderBatchSummaryCards
-> renderBatchValidationPanel
   -> buildBatchValidationDiagnosticsForRun
      -> buildSavedResultShapeDiagnostic (validation 이전 구조 오류)
      -> buildBatchValidationDiagnostics
         -> collectPhaseIdLocations
         -> summarizeValidationIssues

tw-batch-validation-panel click
-> onBatchValidationPanelClick
   -> 검증 절차 시작: batchValidationView.procedurePhaseKey 설정 + 문제 ID 펼침 + batch log 기록
   -> 문제 ID 보기: batchValidationView.expanded toggle
   -> 검증 리포트 복사: formatBatchValidationDiagnosticReport -> clipboard
   -> 로그에서 보기: logView.query 설정 -> logs tab 이동
```

주의:
- 이 패널은 자동 수정, 중복 제거, LLM 재호출을 수행하지 않는다.
- Phase 1은 `groups[].ids`, Phase 2는 `translations[].id`, Phase 3은 `revisions[].id` 위치를 기준으로 표시한다.
- 저장본 구조 오류 카드는 위치 정보 대신 `json=array`, `phase 없음`, `attempt 없음` 같은 구조 요약과 재실행 안내를 표시한다.

---

## v0.8.16 token/language/final candidate helper 지도

위치:
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/10-active-segment.js`

| 함수/상수 | 현재 위치 | 역할 |
|---|---:|---|
| `TOKEN_PATTERN_PARTS` | `05-batch-compact-helpers.js` | placeholder/printf/escape/rich text/BBCode 토큰 패턴 조각 |
| `buildTokenPattern` | `05-batch-compact-helpers.js` | 패턴 조각을 RegExp로 조립 |
| `containsCjkIdeograph` | `05-batch-compact-helpers.js` | 보호 토큰 제거 후 Han ideograph 잔존 여부 검사 |
| `resolveFinalCandidate` | `10-active-segment.js` | 최종 후보 text/status/source를 명시적으로 계산 |

현재 연결:

```text
listPlaceholders / stripProtectedTokens
-> TOKEN_PATTERN
   -> buildTokenPattern(TOKEN_PATTERN_PARTS)

validatePhase3Compact / validatePhase45Compact
-> containsCjkIdeograph

getSegmentWorkState
-> resolveFinalCandidate
-> finalCandidateStatus / finalCandidateSource
```

---

## v0.8.17 DOM targeting / responsive review helper 지도

위치:
- `src/cat-tool-chat/sections/06-textarea-dom.js`
- `src/cat-tool-chat/sections/10-active-segment.js`
- `src/cat-tool-chat/sections/16-modal/01-template.js`
- `src/cat-tool-chat/sections/16-modal/02-styles.js`
- `src/cat-tool-chat/sections/17-handlers/03-modal-interaction.js`
- `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

| 함수/상태 | 현재 위치 | 역할 |
|---|---:|---|
| `TRANSLATION_TEXTAREA_SELECTORS` | `06-textarea-dom.js` | data/ARIA/class/placeholder 기반 번역 textarea 후보 우선순위 |
| `isWritableTranslationTextarea` | `06-textarea-dom.js` | disabled/readOnly/modal 내부 textarea를 제외 |
| `getElementDepthWithin` | `06-textarea-dom.js` | nested editor fallback에서 얕은 textarea를 우선하기 위한 depth 계산 |
| `findPreferredTranslationTextarea` | `06-textarea-dom.js` | selector rank → DOM depth → DOM 순서로 최적 textarea 선택 |
| `getVisibleStringItemCandidates` | `10-active-segment.js` | visible `.string-item` 후보를 top/left 기준으로 정렬 |
| `reviewView.needsRender/hasRendered` | `16-modal/01-template.js` | 숨은 review 탭 렌더 요청/실제 렌더 여부 |
| `requestReviewRender` | `17-handlers/03-modal-interaction.js` | review 탭이 보일 때만 `renderReviewTable` 실행 |

현재 연결:

```text
findTranslationTextareaInItem
-> findPreferredTranslationTextarea
   -> TRANSLATION_TEXTAREA_SELECTORS
   -> getElementDepthWithin

findActiveStringItem
-> getVisibleStringItemCandidates
   -> rect.top / rect.left sort

renderBatchRun
-> requestReviewRender('batch-run-render')
   -> hidden이면 reviewView.needsRender=true
   -> review tab이면 renderReviewTable
```

---

## v0.8.10 chat stability / debug surface helper 지도

위치:
- `src/cat-tool-chat/sections/02-utils.js`
- `src/cat-tool-chat/sections/19-chat-flow.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`

| 함수 | 현재 위치 | 역할 |
|---|---:|---|
| `getDebugSurfaceSetting` | `02-utils.js` | `tms_workflow_debug_surface` 값을 읽고 `on/off`만 허용한다. 오타 값은 `warn:true` 호출에서 한 번 경고한다 |
| `isDebugSurfaceEnabled` | `02-utils.js` | debug surface 노출 여부를 boolean으로 반환한다 |
| `isModalOwnedNode` | `19-chat-flow.js` | 노드가 현재 모달 DOM 안에 아직 연결되어 있는지 확인한다 |
| `isChatProgressMessageConnected` | `19-chat-flow.js` | 채팅 진행 메시지가 안전하게 갱신 가능한 상태인지 확인한다 |
| `updateProgressMessage` | `19-chat-flow.js` | 진행 메시지 본문을 갱신하되 detached DOM이면 조용히 생략한다 |

현재 연결:

```text
window.tmsLog / window.tmsActivity / window.tmsWorkflow debug methods
-> isDebugSurfaceEnabled({warn:true})
   -> getDebugSurfaceSetting({warn:true})

onSend
-> updateProgressMessage
   -> isChatProgressMessageConnected
      -> isModalOwnedNode
```

---

## v0.8.7 system prompt helper 지도

위치:
- `src/cat-tool-chat/sections/20-settings/04-system-prompts.js`

| 함수 | 현재 위치 | 역할 |
|---|---:|---|
| `refreshSystemPrompts` | `04-system-prompts.js` | 시스템 프롬프트 목록과 편집 textarea를 현재 선택 기준으로 다시 그림 |
| `attachSystemPromptHandlers` | `04-system-prompts.js` | 닫기/새로 만들기/저장/삭제 버튼 handler를 연결 |
| `attachSystemPromptListHandlers` | `04-system-prompts.js` | 목록 item click을 선택 helper로 위임 |
| `selectSystemPromptForEdit` | `04-system-prompts.js` | 선택한 프롬프트를 편집 영역에 반영하고 active 표시를 갱신 |
| `onSettingsCloseClick` | `04-system-prompts.js` | 설정 overlay를 닫고 메인 prompt select를 다시 그림 |
| `onSettingsNewPromptClick` | `04-system-prompts.js` | 새 프롬프트 생성 후 선택/렌더/focus 처리 |
| `onSettingsSavePromptClick` | `04-system-prompts.js` | 현재 편집 중인 프롬프트 이름과 본문 저장 |
| `onSettingsDeletePromptClick` | `04-system-prompts.js` | 삭제 confirm, 활성 프롬프트 fallback, select 재렌더 처리 |

현재 연결:

```text
refreshSystemPrompts
-> attachSystemPromptListHandlers -> selectSystemPromptForEdit

attachSystemPromptHandlers
-> onSettingsCloseClick
-> onSettingsNewPromptClick
-> onSettingsSavePromptClick
-> onSettingsDeletePromptClick
```

## v0.8.6 category guideline helper 지도

위치:
- `src/cat-tool-chat/sections/20-settings/03-category-guidelines.js`

| 함수 | 현재 위치 | 역할 |
|---|---:|---|
| `attachCategoryGuidelineHandlers` | `03-category-guidelines.js` | 카테고리 카드, 확장 편집 패널, 툴바 handler 연결을 한 곳에서 호출 |
| `attachCategoryToolbarHandlers` | `03-category-guidelines.js` | enable toggle, search, resize handler를 한 번만 연결 |
| `onCategoryEnableToggleChange` | `03-category-guidelines.js` | enable toggle 저장, 재동기화, 로그/toast 처리 |
| `onCategorySearchInput` | `03-category-guidelines.js` | 검색어 변경 시 카테고리 카드 목록 갱신 |
| `scheduleCategoryExpandPanelPosition` | `03-category-guidelines.js` | resize 후 확장 패널 위치를 다음 frame에서 재계산 |
| `attachCategoryCardHandlers` | `03-category-guidelines.js` | 카드 click을 `onCategoryCardClick`으로 위임 |
| `onCategoryCardClick` | `03-category-guidelines.js` | 단일 확장 카드 토글과 빠른 연속 클릭 lock 처리 |
| `attachCategoryExpandPanelHandlers` | `03-category-guidelines.js` | textarea input/blur 저장, 닫기 버튼 handler 연결 |
| `commitCategoryGuidelineEdit` | `03-category-guidelines.js` | 카테고리 본문 저장, 카드 길이/채워짐 chip/토큰 미터 갱신 |
| `onCategoryExpandCloseClick` | `03-category-guidelines.js` | 확장 편집 패널 닫기 |

현재 연결:

```text
refreshCategoryGuidelines
-> attachCategoryGuidelineHandlers
   -> attachCategoryCardHandlers -> onCategoryCardClick
   -> attachCategoryExpandPanelHandlers -> commitCategoryGuidelineEdit / onCategoryExpandCloseClick
   -> attachCategoryToolbarHandlers -> onCategoryEnableToggleChange / onCategorySearchInput / scheduleCategoryExpandPanelPosition
```

## v0.8.5 settings helper 지도

위치:
- `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- `src/cat-tool-chat/sections/20-settings/05-workspace.js`

| 함수 | 현재 위치 | 역할 |
|---|---:|---|
| `attachSettingsTabHandlers` | `01-shell-and-tabs.js` | 설정 상단 탭 전환과 탭 진입 시 갱신 콜백 실행 |
| `attachWorkspaceHandlers` | `05-workspace.js` | 워크스페이스 탭의 run/override/slot/activity/danger/session handler를 한 번에 연결 |
| `onWorkspaceRunsClick` | `05-workspace.js` | run 새로고침, 오래된 run 정리, 활성화, 단일 export, 삭제 처리 |
| `onWorkspaceOverridesClick` | `05-workspace.js` | 고아 override 정리와 run별 override 비우기 처리 |
| `onWorkspaceSlotsClick` | `05-workspace.js` | IDB 슬롯 새로고침, 수동 백업, 다운로드, 전체/부분 복원 처리 |
| `onWorkspaceActivityClick` | `05-workspace.js` | 로그 레벨 변경, activity 새로고침/비우기 처리 |
| `onRunSessionsPopoverClick` | `05-workspace.js` | run과 연결된 채팅 세션 popover 열기 |
| `onWorkspaceDangerClick` | `05-workspace.js` | 워크스페이스/전체 초기화 confirm, 검증된 백업, reset 처리 |
| `onSessionPruneClick` | `05-workspace.js` | TTL 만료 채팅 세션 수동 정리 |
| `invalidateWorkspaceStatsCache` | `05-workspace.js` | 저장소 변경 후 워크스페이스 통계 cache 무효화 |
| `getCachedWorkspaceStats` | `05-workspace.js` | 탭 진입 시 통계 재사용, 변경 직후 강제 갱신 |
| `createVerifiedPreResetBackup` | `05-workspace.js` | reset 전에 IDB 백업 성공을 toast로 확인하고 실패 시 중단 |

현재 연결:

```text
showSettingsPanel
-> attachSettingsTabHandlers
-> attachWorkspaceHandlers
   -> attachWorkspaceRunsHandlers -> onWorkspaceRunsClick
   -> attachWorkspaceOverridesHandlers -> onWorkspaceOverridesClick
   -> attachWorkspaceSlotsHandlers -> onWorkspaceSlotsClick
   -> attachWorkspaceActivityHandlers -> onWorkspaceActivityClick
   -> attachRunSessionsPopoverHandlers -> onRunSessionsPopoverClick
   -> attachWorkspaceDangerHandlers -> onWorkspaceDangerClick
   -> attachSessionMaintenanceHandlers -> onSessionPruneClick
```

## v0.8.4 review row helper 지도

위치:
- `src/cat-tool-chat/sections/17-handlers/02-review-controls.js`
- wiring: `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`

| 함수 | 현재 위치 | 역할 | 주요 상태/호출 | 실패 처리 |
|---|---:|---|---|---|
| `attachReviewTableHandlers` | `02-review-controls.js` | review table의 click/keydown/change 이벤트를 한 번에 연결 | `.tw-review-table`, `onReviewTableClick`, `onReviewTableKeydown`, `onReviewTableSelectionChange` | table이 없으면 조용히 return |
| `onReviewTableClick` | `02-review-controls.js` | row click 액션을 class별로 분기 | warn chip, copy/apply/refine/edit/save/cancel/revert, `focusReviewRowFromClick` | 각 액션 helper가 toast/confirm 처리 |
| `onReviewTableKeydown` | `02-review-controls.js` | row 단축키 처리 | `ArrowUp/Down`, `E`, `A`, `C`, `moveReviewRowFocus`, `copyReviewFinalText` | 입력 컨트롤/보조키 조합은 무시 |
| `onReviewTableSelectionChange` | `02-review-controls.js` | select-all과 개별 checkbox 변경 처리 | `.tw-review-select-all`, `.tw-review-select`, `updateReviewApplyStatus` | 대상 class가 아니면 return |
| `copyReviewFinalText` | `02-review-controls.js` | 최종 후보 복사 공통 처리 | `getBatchFinalText`, `navigator.clipboard.writeText`, `toast` | empty/copy 실패 시 toast 옵션별 처리 |
| `handleReviewRevertFinal` | `02-review-controls.js` | 직접 수정 되돌리기 처리 | `twConfirm`, `clearReviewOverride`, `appendBatchLog`, `renderReviewTable` | confirm 취소 또는 run 없음이면 return |

현재 연결:

```text
attachHandlers
-> attachReviewTableHandlers
   -> onReviewTableClick
   -> onReviewTableKeydown
   -> onReviewTableSelectionChange
```

## v0.8.3 review/toggle helper 지도

위치:
- `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js`

| 함수 | 현재 위치 | 역할 | 주요 상태/호출 | 실패 처리 |
|---|---:|---|---|---|
| `toggleLsFlag` | `01-attach-handlers.js` | ON/OFF 버튼의 `data-*`, 문구, `aria-pressed`, LS 저장, 후처리를 공통 처리 | `LS_KEYS.COMPACT_MODE`, `LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED`, `load/saveVerbosePromptLogEnabled` | 저장 실패는 기존 동작처럼 조용히 유지. 후처리 콜백이 있으면 실행 |
| `applyBatchAndRender` | `06-final-edit-and-review-apply.js` | 선택/전체/수정만 적용 버튼의 공통 실행 wrapper | `getSelectedReviewIds`, `getReviewTranslationIds`, `getEditedReviewIds`, `applyBatchTranslationsByIds`, `renderBatchRun`, `renderReviewTable` | 저수준 적용 오류/실패 메시지는 `applyBatchTranslationsByIds`가 처리 |
| `applyBatchTranslationsByIds` | `06-final-edit-and-review-apply.js` | 지정 ID들의 최종 후보를 실제 TMS textarea에 주입 | `applyBatchFinalToTextarea`, `recordAppliedFromBatch`, `updateReviewApplyStatus` | 실패 ID를 `reviewView.lastFailedIds`에 보존 |

현재 버튼 연결:

```text
compact mode button
-> toggleLsFlag(...LS_KEYS.COMPACT_MODE...)

prompt log button
-> toggleLsFlag(...LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED...)

review apply selected/all/edited
-> applyBatchAndRender(getIds)
-> applyBatchTranslationsByIds(ids)
-> renderBatchRun + renderReviewTable
```

## v0.8.2 배치 phase 실행 helper 지도

위치: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

`onRunBatchPhase(phaseTag)`는 이제 실행 순서만 지휘한다. 실제 작업은 아래 helper들이 나눠 맡는다.

| 함수 | 현재 위치 | 역할 | 주요 상태/호출 | 실패 처리 |
|---|---:|---|---|---|
| `validateBatchPhaseStart` | L474 | phase 실행 전 기본 조건 검사 | `run.status`, `run.segments`, `run.phase12`, `run.phase3` | `toast`, `false` 반환 |
| `confirmBatchStorageOverwrite` | L496 | storage cell 덮어쓰기 위험 확인 | `fetchSavedResultSnapshot`, `parseWorkflowJson`, `twConfirm` | 조회 실패/거부 시 `false` 반환 |
| `confirmBatchOverridePreservation` | L539 | 직접 수정 override가 있는 phase 재실행 확인 | `countReviewOverridesForRun`, `twConfirm` | 거부 시 `false` 반환 |
| `prepareBatchPhaseRun` | L560 | 실행 직전 상태를 running으로 전환 | `getSelectedModel`, `persistBatchRun`, `renderBatchRun` | 별도 catch 없음 |
| `executeBatchPhaseTask` | L570 | prompt 생성부터 결과 검증/extra-only 보정까지 실행 | `makeAttemptId`, `buildPromptForPhase`, `callPrefixPromptTran`, `pollTask`, `waitForExpectedBatchResultWithStaleConfirm`, `validateParsedPhase`, `tryRepairParsedPhase` | workflow error를 throw |
| `handleBatchPhaseSuccess` | L619 | 성공 결과 저장과 화면 갱신 | `storePhaseResult`, `persistBatchRun`, `renderBatchRun` | validation warn은 로그로 표시 |
| `handleBatchPhaseFailure` | L631 | 실패 상태 매핑과 사용자 알림 | `workflowCode`, `persistBatchRun`, `renderBatchRun`, `toast` | 상태를 `stale`/`bedrock_timeout`/`failed` 등으로 저장 |
| `onRunBatchPhase` | L645 | 위 helper들을 순서대로 호출하는 orchestration | `withBatchLock`, `ensureBatchRun` | catch에서 `handleBatchPhaseFailure` 호출 |

현재 순서:

```text
onRunBatchPhase
-> validateBatchPhaseStart
-> confirmBatchStorageOverwrite
-> confirmBatchOverridePreservation
-> prepareBatchPhaseRun
-> executeBatchPhaseTask
-> handleBatchPhaseSuccess
   또는 handleBatchPhaseFailure
```

이 구조의 목적:
- 진입 함수는 흐름만 읽히게 유지한다.
- API/poll/readback 같은 무거운 실행은 `executeBatchPhaseTask`로 모은다.
- 사용자 확인 로직은 실행 전에 끝낸다.
- 저장 성공과 실패 처리는 서로 다른 함수로 둔다.

---

## 다음 함수 분리 때 체크리스트

- [ ] 새 helper 이름만 보고 역할이 보이는가?
- [ ] helper 하나가 한 가지 이유로만 바뀌는가?
- [ ] 외부 이벤트 진입점과 내부 helper가 구분되어 있는가?
- [ ] `section-reference.md`에 함수 역할 표를 추가했는가?
- [ ] 전체 흐름 순서가 바뀌었다면 `architecture-overview.md`도 갱신했는가?
- [ ] 알려진 이슈를 해결했다면 `known-issues.md`의 해결 섹션으로 옮겼는가?
- [ ] 구조가 다시 무너지기 쉬우면 `tools/source-layout.tests.js`에 회귀 테스트를 추가했는가?
- [ ] `npm run build` 후 `npm run verify`로 배포 파일 최신성을 확인했는가?
