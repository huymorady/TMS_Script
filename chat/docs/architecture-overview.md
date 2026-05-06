# TMS CAT Tool Userscript — 아키텍처 개요 (v0.8.41 기준)

대상 파일: `cat-tool-chat.user.js` (배포용 단일 IIFE), `src/cat-tool-chat/` (manifest 기반 원본), `src/shared/ui-theme.js` (chat UI token bridge).
관련 문서:
- 모듈별 상세: [section-reference.md](section-reference.md)
- 소스 위치 / 함수 역할 안내: [source-navigation.md](source-navigation.md)
- 알려진 이슈 / 개선 후보: [known-issues.md](known-issues.md)
- 배치 탭 v1 완료 기록: [plans/completed/chat-modal-batch-tabs-spec-plan.md](plans/completed/chat-modal-batch-tabs-spec-plan.md)

---

## 1. 전체 그림

스크립트는 TMS Naive UI 위에 **모달 1개**(Alt+Z 토글)를 띄워서 두 가지 흐름을 제공한다.

| 흐름 | 단위 | 진입 | 결과 적용 |
|---|---|---|---|
| **채팅** | 단일 세그먼트 | 모달 `채팅` 탭 | 사용자 명시 채택(`번역 채택` / 인라인 `✓ 셀로 적용`) |
| **배치** | 현재 페이지 (≤50개) | 모달 `배치 실행` 탭 | 검토 후 사용자 명시 적용 (자동 저장 없음) |

두 흐름 모두 TMS의 `prefix_prompt_tran` API를 통해 LLM 호출 → 결과를 `storage string`의 `active_result`에서 다시 읽는 stateless 구조다.

---

## 2. 모듈 ToC (코드 §1–§21 매핑)

| § | 영역 | 라인 | 핵심 책임 |
|---|---|---|---|
| §1 | 상수 & 설정 | L307 | `LS_KEYS`, `SCRIPT_VERSION`, `CURRENT_SCHEMA_VERSION=3`, IDB 백업 설정, `CATEGORY_CATALOG`/version(0–21) |
| §2 | 유틸리티 | L529 | DOM 헬퍼, `lsGet/Set` (손상 시 격리/정리), 로깅, URL params, `twConfirm`, debug surface setting helper |
| §3 | Activity ring | L836 | 200건 ring buffer 감사 로그 + LS 동기화 + meta copy + 디버그 surface 게이트 |
| §4 | API 래퍼 | L1034 | `apiJson`, `callPrefixPromptTran`, `pollTask`, stale 응답 가드, task failure traceback 마스킹 |
| §5 | Batch helpers | L1226 | 응답 정규화, ID coverage, token pattern builder, prompt/output TSV formatter/parser, placeholder/한자 검증, warn-only 보존 검증, Phase 1 category union, saved-result shape diagnostics, extra-only repair |
| §6 | textarea 탐색·주입 | L2637 | selector/depth 기반 `findTranslationTextarea(Strict)`, native setter + Vue 이벤트 |
| §7 | 세션 관리 | L2779 | 세션 CRUD, 30일 TTL 자동 정리, workspace stats 집계, 오래된 run 수동 정리 |
| §8 | IndexedDB ring 백업 | L3445 | 5-슬롯 round-robin, threshold/final phase trigger, 복원 |
| §9 | 시스템 프롬프트 | L3839 | chat 프롬프트, Phase 슬롯 3종, config-backed Frame/default seed, 카테고리 가이드라인 |
| §10/10b/10c | 활성 세그먼트 | L4254 | DOM 기반 ID 추출, visible item fallback, 채팅·배치 통합 상태 |
| §11 | applied-from-batch | L4431 | 배치 자동 적용 추적(djb2 해시), drift 감지 |
| §12 | 리뷰 override | L4635 | (runId, stringId) 키 override + 백업 카운터 |
| §13 | batch → chat 시드 | L5006 | 배치 결과 + 형제 세그먼트 + TB 용어로 채팅 시드 |
| §14a/14b | 컨텍스트·프롬프트 조립 | L5100 | 세그먼트 메타 → 텍스트, 최종 prefix_prompt 생성 |
| §15 | Batch workflow state | L5190 | run 객체 lifecycle, Phase 1 / 2 / 3 실행기 (internal `phase1 / phase2 / phase3`), TSV prompt blocks/output parser context, readback diagnostics |
| §16 | 모달 UI | L6015 | HTML 템플릿 + CSS, 4개 메인 탭, shared UI token bridge |
| §17 | 이벤트 핸들러 | L7506 | `attachHandlers` — 버튼/탭/입력 전부 |
| §18 | Show/Hide + 자동 감지 | L10882 | `showModal`, `loadSegmentInfo`(BigInt token+epoch), segment context renderer, 0.5s polling watcher |
| §19 | 채팅 흐름 | L11097 | `onSend` (snapshot + detached DOM + session save-failure 가드), DOM 기반 batch seed tag, 인라인 액션/adopt stringId snapshot |
| §20 | 설정 패널 | L11542 | 3-tab overlay: 시스템 프롬프트 / 카테고리 / 워크스페이스. stats cache, verified reset backup, handler helper 경유 |
| §21 | 단축키 + 디버그 surface | L13321 | Alt+Z, focus policy A/B/C, `window.tmsWorkflow`, 디버그 게이트 |

---

## 3. 데이터 플로우 — 풀 배치 사이클

happy path 한 번을 함수 체인으로 따라가면:

### 3.1 수집
1. `onBatchCollect()` (§17/§15)
2. → `createBatchRunBase()` → `persistBatchRun()`  (§15, status=`idle`)
3. → `fetchCurrentPageSegments(run)` (§15) → `normalizeSegmentListResponse` (§5)
4. → `fetchBatchNotes(expectedIds)` (§15, 기본 100개 adaptive chunking)

### 3.2 Phase 1 / 2 / 3 실행
모든 phase는 같은 `onRunBatchPhase(phaseTag)` (§17) 골격을 쓰고, 내부 tag는 `phase1 / phase2 / phase3`만 사용한다. 실제 단계는 헬퍼로 분리되어 있다:
1. `validateBatchPhaseStart()` — 실행 가능 상태 확인
2. `confirmBatchStorageOverwrite()` — storage cell overwrite 보호
3. `confirmBatchOverridePreservation()` — 직접 수정 override 보존 확인
4. `prepareBatchPhaseRun()` — status/model/lastError 갱신 후 persist
5. `executeBatchPhaseTask()` — TSV 기반 prompt 생성, Phase 1 attempt_id 주입, API 호출, poll, `fetchOk` 기반 결과 readback, Phase 2/3 TSV parse, raw-free 진단, validation 이전 구조 오류 분류, stale 확인, 검증, small extra-only local repair
6. `handleBatchPhaseSuccess()` — `run.phase1 / run.phase2 / run.phase3 = {raw, parsed, validation}` 저장
7. `handleBatchPhaseFailure()` — workflowCode별 상태 매핑과 사용자 알림

Phase 1 결과의 활성 카테고리는 Phase 1 category collector가 top-level `cats`와 `groups[].cats`를 함께 수집한 뒤 저장한다. 카탈로그상 유효한 category source가 전혀 없으면 검증 실패로 처리해 기본 `[0]`만 남는 축소를 막는다. 일부 group에 `cats`가 없더라도 다른 source에서 유효 category를 찾으면 통과하고, 누락 group은 validation metadata에 남긴다.

### 3.3 검토 → 적용
1. `renderReviewTable()` (§17/§20) — `phase2` 번역 + `phase3` revision + override + applied 배지 통합. 시작 시 render token을 갱신해 이전 async chunk를 무효화한다.
2. 사용자 인라인 편집 → `setReviewOverride(runId, stringId, text)` (§12) → 저장 성공 시 카운터 bump → 임계 도달 시 `triggerBackupAsync()` (§8)
3. 일괄 적용 버튼 → `applyBatchAndRender()` (§17) → `applyBatchTranslationsByIds()` (§17) →
   - `findStringItemByStringId` (§6) → `findTranslationTextarea` (§6)
   - `injectTextareaValue` (§6, native setter + input/change/n-input dispatch)
   - `recordAppliedFromBatch` (§11) — djb2 해시 + textLength + runId signature 기록

### 3.4 채팅 통합 (선택)
1. 리뷰 row → `importBatchResultToChat()` (§13) — 형제 세그먼트(최대 5) + TB + 글자수 system 메시지로 시드
2. 사용자 대화: `onSend()` (§19) — 진입 시 stringId/segment **snapshot 가드** (v0.7.18), user message 저장 실패 시 API 호출 전 중단
3. AI 응답 저장: `setSession()` 실패 시 응답 DOM은 비영속 상태로 표시하고 복사/재시도 경로를 남김 (v0.8.25)
4. 적용: `onAdoptTranslation()` (§19) → `findTranslationTextareaStrict` (§6, fallback 금지)
5. 채택 시 `clearAppliedFromBatch` (§11) — 채팅이 소유권 가져감
6. 옵션: `✓ override 굳히기` → `setReviewOverride` (§12)

---

## 4. 상태·영속화 맵

### 4.1 LS_KEYS 전체 인덱스

| LS Key | 소유 § | Write 진입 | Read 진입 | Lifetime | IDB 백업 | 마이그레이션 |
|---|---|---|---|---|---|---|
| `SYSTEM_PROMPTS` | §9 | savePrompts | loadPrompts, getActivePrompt | 영구 | ✓ | 없음 |
| `ACTIVE_PROMPT_ID` | §9 | setActivePromptId | getActivePromptId | 영구 | ✓ | v0.7.48: chat/batch 분리 → 단일화 |
| `SESSIONS` | §7 | setSession, prune | loadSessions, getSession | 기본 30일 TTL, tuning 가능 | ✓ | 없음 |
| `MODEL` | §9 | setSelectedModel | getSelectedModel | 영구 | ✓ | 없음 |
| `MODAL_POS` / `MODAL_SIZE` | §17 | drag/resize | showModal | 영구 | ✗ | 없음 |
| `BATCH_RUNS` | §15 | saveBatchRuns(+GC) | loadBatchRuns | run당, 기본 10개 GC, tuning 가능 | ✓ (segments/promptLog/.raw 제외) | 없음 |
| `ACTIVE_BATCH_RUN` | §15 | setActiveBatchRunId | getActiveBatchRunId | 단일 ref | ✓ | 없음 |
| `APPLIED_FROM_BATCH` | §11 | recordAppliedFromBatch, prune | getAppliedFromBatch, review render | 영구 (TTL 없음) | ✗ | v2: full text 제거, signature writeback |
| `REVIEW_OVERRIDES` | §12 | setReviewOverride, GC | loadReviewOverrides, getReviewOverride | 영구 (orphan 가능) | ✓ | v2: string entry→object writeback |
| `COMPACT_MODE` | §17 | toggle | settings init | 영구 | ✗ | 없음 |
| `SCHEMA_VERSION` | §2/§8 | ensureSchemaVersion | ensureSchemaVersion | 단일 정수 | ✓ | v2 applied/override, v3 phase prompt config |
| `BACKUP_NEXT_SLOT` | §8 | _nextBackupSlot | _nextBackupSlot | ring index | ✗ | 없음 |
| `OVERRIDE_WRITE_COUNTER` | §8/§12 | bump | bump | 누적 카운터 | ✓ | 없음 |
| `SESSION_WRITE_COUNTER` | §8/§7 | bump | bump | 누적 카운터 | ✓ | 없음 |
| `ACTIVITY_LOG` | §3 | logActivity | getActivityLog | ring 200건 | ✗ | 없음 |
| `STORAGE_TUNING` | §2/§20 | saveStorageTuning/reset | loadStorageTuning | 영구 | ✗ | key별 min/max clamp |
| `CATEGORY_GUIDELINES` | §9 | saveCategoryGuidelines | loadCategoryGuidelines | id 0–21 | ✓ | id 화이트리스트 필터 |
| `CATEGORY_GUIDELINES_ENABLED` | §9 | save | load | 글로벌 toggle | ✓ | 없음 |
| `VERBOSE_PROMPT_LOG_ENABLED` | §9 | save | load | 글로벌 toggle (debug) | ✗ | 없음 |
| `BATCH_PHASE_PROMPTS` | §9/§15 | setBatchPhasePrompt, reset | loadBatchPhasePrompts | 사용자 편집 슬롯 3개 | ✓ | 없음 |
| `BATCH_PHASE_PROMPT_CONFIG` | §9/§15 | save/migrateBatchPhasePromptConfig | getBatchPhaseFrame, getBatchPhasePromptDefault | frame/default seed config | ✗ | v3 normalize/writeback |

### 4.2 백업 커버리지 비대칭

- IDB ring 백업 대상: 사용자 데이터(세션/프롬프트/카테고리/배치 결과/override)
- 배치 결과의 raw payload는 기본 제외하며, 진단용으로 `buildBackupSnapshot(..., {includeRaw:true})`를 명시할 때만 포함
- **백업 미포함**: `APPLIED_FROM_BATCH`, `COMPACT_MODE`, `ACTIVITY_LOG`, `VERBOSE_PROMPT_LOG_ENABLED`, `BACKUP_NEXT_SLOT`
  - Rationale: applied는 derived, compact/log/verbose는 cosmetic·debug, BACKUP_NEXT_SLOT은 operational

### 4.3 GC / Orphan 패턴

| 트리거 | 동작 | 잔여 위험 |
|---|---|---|
| `pruneExpiredSessions()` (modal maintenance) | tuning TTL 경과 세션 삭제. v0.8.13부터 하루 1회 cadence | 모달 안 열면 누적 |
| `saveBatchRuns(skipGc=false)` | createdAt/updatedAt 기준 상위 10개 + active 유지. 수동 prune은 자체 후보 계산 후 `skipGc:true`로 저장 | restore/import도 `skipGc=true` |
| `gcOrphanReviewOverrides()` | run 없는 override 정리. 실제 `BATCH_RUNS` 키만 known으로 보고 stale activeRunId는 confirmed GC에서 null 처리 | TTL 없음 → 명시 호출 필요 |
| `clearAppliedFromBatchByRunId()` (run 삭제 시) | 자동 호출 | restore/import의 skipGc 경로는 `pruneAppliedFromBatchOrphans(new Set(...))` 별도 |
| `nullifyDanglingImportedFromRunId()` | session.importedFromRunId 정리 | 자동 (v0.7.32) |
| `pruneOldRuns()` 수동 정리 | `BATCH_RUNS` 저장 성공 뒤 override/session/applied cleanup 수행 | 저장 실패 시 부속 기록 보존 |

### 4.4 동시성·정합성 가드 (도입 시점)

| 가드 | 위치 | 도입 |
|---|---|---|
| 세그먼트 watcher epoch | §18 | v0.7.22 |
| `loadSegmentInfo` token 가드 | §18 | v0.7.22 (#C1-P1-7) |
| `onSend` snapshot (requestStringId/Segment) | §19 | v0.7.18 → v0.7.29 currentSegment null 초기화 |
| 세션 reload-before-push | §19 | v0.7.22 (#C1-P1-10) |
| API 응답 segId 검증 | §4 | v0.7.22 (#C1-P0-2) |
| `findTranslationTextareaStrict` (apply/adopt 강제) | §6 | v0.7.32 (#D6-P2-9) |
| Batch op 전역 mutex `withBatchLock` | §15 | v0.7.29 (#D3-P1-3) |
| `_priorSnapshot`/`_rollbackImport` 원자성 | §15 | v0.7.30 (#D4-P1-5) |
| `previousRaw` snapshot (in-memory 오인 차단) | §15 | v0.7.28 (#D2-P0-2) |
| Cross-tab batch lease | §15 | v0.7.34 (#D8) |
| `attempt_id` echo | §15/§4 | v0.7.33 (#D7). v0.8.39부터 Phase 2/3 TSV 출력은 모델 echo 대신 스크립트가 readback 후 내부 JSON에 붙인다 |
| Phase1 refetch/collect fail-closed | §15 | v0.7.37 (#D11) |
| Batch notes adaptive chunk / stale-confirm readback | §15/§17 | v0.8.15 |
| LS 손상 격리 (`__tms_corrupted_*`) | §2 | v0.7.23 (#C2-P1-15), 30일 초과 정리 v0.8.11 |
| Debug surface opt-in | §3/§21 | v0.7.26 → v0.7.36, helper 중앙화 v0.8.10 |
| `onSend` detached DOM guard | §19 | v0.8.10 |
| Applied/override schema migration v2 | §1/§11/§12 | v0.8.18 |
| Phase prompt config migration v3 + category snapshot meta | §1/§9/§15/§17 | v0.8.19 |
| Workspace stats cache + verified reset backup | §20 | v0.8.20 |
| Alt+Z focus policy A/B/C | §21 | v0.8.20 |
| Lifecycle BigInt tokens + context renderer | §18 | v0.8.21 |
| DOM batch seed tag + chat action snapshots | §19 | v0.8.21 |
| Chat session save-failure guard | §19 | v0.8.25 |
| Manual run prune save-before-cleanup | §7 | v0.8.26 |
| Phase 1 category union | §5/§17 | v0.8.27 |
| Task failure traceback forced masking | §4 | v0.8.28 |
| Warn-only preservation checks | §5/§17 | v0.8.29 |
| TB extractor row-array contract | §5/§17 | v0.8.30 |
| Applied summary signature drift check | §11/§17 | v0.8.31 |
| Saved result shape diagnostics | §5/§15 | v0.8.32 |
| Current-page notes + deterministic extra-only repair | §5/§15/§17 | v0.8.33 |
| Batch prompt TSV input blocks | §5/§15 | v0.8.34 |
| Batch validation diagnostics panel | §16/§17 | v0.8.35 |
| Batch validation procedure start action | §16/§17 | v0.8.36 |
| Saved result shape error sidebar card | §5/§15/§17 | v0.8.37 |
| Phase 2/3 TSV output parser | §5/§9/§15/§17 | v0.8.39 |
| Legacy JSON-only prompt slot filter | §9/§15 | v0.8.39 |

---

## 5. 안전 모델 (적용=수동 원칙)

전체 인프라(검증·snapshot·override·lease·attempt_id·카테고리·Phase Frame)는 한 가지 원칙을 지키기 위해 만들어져 있다.

> **다중 세그먼트 자동 저장은 어떤 단계도 수행하지 않는다.**

(spec [plans/completed/chat-modal-batch-tabs-spec-plan.md](plans/completed/chat-modal-batch-tabs-spec-plan.md) §15 v1 완료 기준 7번)

검토(`결과 검토` 탭)에서 사용자가 명시 클릭한 세그먼트만 textarea로 주입한다. TMS 저장 API 기반 자동 저장은 별도 설계 후 구현 대상으로 남긴다.

---

## 6. 관련 외부 의존

- TMS API 엔드포인트: `/api/translate/projects/{projectId}/prefix_prompt_tran/`, `/api/translate/strings/`, `/api/translate/string_notes/`, task polling
- TMS DOM 가정: `.string-item[data-key="stringItem{ID}"]`, 번역 textarea는 data/ARIA/class/placeholder selector 우선순위와 DOM depth로 선택
- 브라우저 API: `localStorage`, `IndexedDB`, `fetch`
- Vue Naive UI: `.n-input` wrapper에 추가 이벤트 dispatch

---

## 7. 주석 정책

코드 주석은 섹션 탐색, race/stale 방어, backup/restore, schema migration, TMS API/DOM 계약처럼 실수하면 위험한 이유만 짧게 남긴다.
패치 배경, 긴 설계 이유, 버전별 변화는 [comment-policy.md](comment-policy.md), [patch-history.md](patch-history.md), [section-reference.md](section-reference.md)에서 관리한다.
