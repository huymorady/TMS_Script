# TMS CAT Tool Userscript — 알려진 이슈 / 개선 후보 (v0.8.22 기준)

서브에이전트 코드 리뷰(2026-04 시점)와 Oracle 보조 리뷰(2026-05-06)로 식별한 이슈 카탈로그. 향후 패치 우선순위 기준 자료.
관련 문서: [architecture-overview.md](architecture-overview.md), [section-reference.md](section-reference.md).

운영 원칙:
- 실제 패치 시 본 표의 행을 issue 트래커 또는 commit 메시지에 인용한다.
- 패치 완료 시 본 문서에서 행을 제거(또는 "✅ {commit hash}" 표시)한다.
- 신규 발견 항목은 동일 포맷으로 추가하고 라인 번호는 발견 시점 기준으로 적는다.
- 라인 번호는 ±10줄 표류 가능 — `git blame` / grep으로 재확인 후 수정한다.

---

## High severity (구조·디자인 큰 변경 필요)

| § | 라인 | 분류 | 내용 | 권장 조치 |
|---|---|---|---|---|
| §17 | `17-handlers/07-batch-actions.js` L18 / L271 | 렌더 정합성 | `renderReviewTable()`의 early return 경로가 기존 chunk 렌더 token을 무효화하지 않아, 50행 초과 review 렌더 중 run 전환/초기화/비교 모드 진입 시 stale row가 다시 붙을 수 있음 | 함수 시작부에서 `summaryEl/tableEl` 확보 직후 token 증가와 `_pendingFlush=null`을 수행하고, 모든 return 경로가 이전 chunk를 취소하도록 테스트 추가 |
| §12 | `12-review-overrides.js` L95-L130 | 저장소 실패 처리 | `setReviewOverride()` / `clearReviewOverride()`가 `saveReviewOverrides()` 실패 boolean을 무시해 override 저장 실패를 성공 toast/log/backup counter처럼 처리할 수 있음 | 저장/삭제 함수가 boolean 또는 예외로 실패를 전파하고, final edit/chat override/revert 호출부에서 실패 toast와 성공 로그 차단 |
| §19 | `19-chat-flow.js` L122 / L198 | 세션 영속화 | `onSend()`가 `setSession()` 실패를 확인하지 않아 입력창 삭제와 API 호출/응답 표시가 진행되고, 새로고침 뒤 채팅 이력이 사라질 수 있음 | user message 저장 실패 시 API 호출 전 중단하고 입력값을 보존. AI 응답 저장 실패 시 비영속 응답 상태와 복사/재시도 경로 제공 |
| §7 | `07-sessions.js` L218-L228 | 정리 원자성 | `pruneOldRuns()`가 `saveBatchRuns(remaining)` 성공 전 override/session cleanup을 먼저 수행하고, applied-from-batch cleanup도 누락해 부분 손실 또는 stale applied 기록을 남길 수 있음 | `saveBatchRuns(..., {skipGc:true})` 성공 확인 후 관련 override/session/applied cleanup을 수행하고 실패 시 cleanup을 하지 않거나 rollback |
| §5/§17 | `05-batch-compact-helpers.js` L314 / `17-handlers/07-batch-actions.js` L459 | Phase 검증 | Phase 1 검증이 top-level `cats` 누락을 통과시키고 `storePhaseResult()`는 `parsed.cats`만 읽어, `groups[].cats`만 온 경우 활성 카테고리가 `[0]`으로 축소될 수 있음 | `validatePhase12Compact()`에서 `cats` 계약을 검증하거나 `parsed.cats`와 `groups[].cats` union을 정규화해 `activeCategoryIds`에 반영 |
| §4 | `04-api.js` L117-L125 | 민감 로그 | `pollTask()`의 `FAILURE` 분기가 서버 `traceback`을 `maskSensitive()` 없이 Error message에 넣어 lastError/log/toast로 전파할 수 있음 | traceback은 길이/hash/head 요약으로 마스킹하고, 원문은 verbose/debug 경로에서만 제한적으로 확인 |
| §5/§9 | `05-batch-compact-helpers.js` L87-L102 / `09-prompts.js` L83 | 보존 검증 | 프롬프트 계약은 escaped tag, URL, 숫자 보존을 요구하지만 `TOKEN_PATTERN_PARTS`는 placeholder/printf/실제 tag 중심이라 `&lt;...&gt;`, URL, 숫자 변형을 놓칠 수 있음 | escaped HTML/XML tag, URL, 숫자 sequence 검증을 warn-only부터 추가하고 단계별 회귀 테스트 작성 |

---

## Medium severity (안전성·정합성 잠재 위험)

| § | 라인 | 분류 | 내용 | 권장 조치 |
|---|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - | - |

---

## Low severity (DRY · 가독성 · 작은 UX)

### §1 / §2 / §3 (인프라)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

### §4 / §5 (API · 검증)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| `05-batch-compact-helpers.js` L628-L668 | TB 요약 | 부분 유효: `buildBatchTbSummary()`는 다중 target을 보존하지만, 입력 extractor(`extractVisibleTbTerms`, `extractBatchApiTerms`)가 `Map<src,target>`로 같은 source의 target을 먼저 접어 일부 용어 후보가 누락될 수 있음 | extractor도 row 배열 또는 `Map<src,target[]>`를 반환하게 바꾸고 API 내부/visible 내부 중복 target 보존 테스트 추가 |

### §6 / §7 (DOM · 세션)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

### §8 (IDB 백업)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

### §10/10b/10c (활성 세그먼트)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

### §11 / §12 (applied · override)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

### §13 / §14 / §15 (조립 · 워크플로우)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

### §16 / §17 (UI · 핸들러)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| `17-handlers/04-batch-render.js` L421-L437 | 상태 표시 | `computeAppliedStats()`가 v2 applied record의 제거된 `text` 필드와 비교해 summary card의 drift 수를 오판할 수 있음 | review table과 동일하게 `getAppliedFromBatchTextState()` helper를 사용 |
| `17-handlers/07-batch-actions.js` L76-L84 | 경고 필터 | Phase 4+5 검증 실패 상태에서도 `warnings`가 있으면 review table warn chip/filter가 실패한 Phase 4+5 기준을 참조할 수 있음 | warn source 선택 조건을 `usePhase45 && phase45Validation.warnings`로 제한하고 summary/review 기준을 통일 |

### §18 / §19 (Show/Hide · 채팅)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

### §20 / §21 (설정 · 단축키)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

---

## 해결됨

| 기준 | 분류 | 해결 내용 |
|---|---|---|
| §20 L8750–8820 | 가시성 | 시스템 프롬프트/카테고리/워크스페이스 설정 패널의 깨진 HTML 구조를 정리하고 탭별 렌더를 회귀 테스트로 고정 |
| §21 L10147 | 키 감지 | Alt+Z 감지를 `e.code === 'KeyZ'` 기준으로 전환해 키보드 레이아웃 의존도를 낮춤 |
| §21 L10185 | UX | `showModal` 실패 시 `alert()` 대신 기존 toast + Activity 로그로 보고하도록 변경 |
| §9 L2547 | 저장소 타입 | `loadCategoryGuidelinesEnabled`가 boolean만 신뢰하고 비-boolean 값은 기본값 + 경고로 처리 |
| §7 L1502 / §9 L2460–2462 | 로깅 | `loadSessions`, `loadPrompts` 타입 폴백 시 `warnStorageFallback`으로 Activity/콘솔 경고를 남김 |
| §20 L9100–9150 | UX | Phase 프롬프트/카테고리 textarea 입력 대기분을 `blur`와 `pagehide`에서 즉시 flush |
| §2 L227–235 | 에러 | `parseRequiredInt` 실패 메시지에 실제 현재값을 함께 표시 |
| §7 L1521–1540 | edge | 세션 TTL/통계 계산에서 시스템 시계 역행으로 생기는 음수 age를 무시 |
| §20 L8900–8950 | 동기화 | 카테고리 enable 토글 저장 직후 LS 값을 다시 읽어 checkbox를 재동기화 |
| §Repo 기반 | 유지보수 | `tools/build-userscript.js`, `npm run build/watch/build:check`로 배포 파일 최신성 검사 기반 추가. 0.8.0에서 원본은 manifest 기반으로 전환 |
| §2 L299–339 | UX | `twConfirm` Enter 단축키가 input/textarea/select/button/contenteditable 안에서는 네이티브 동작을 존중하도록 가드 |
| §15 L3535 | 안정성 | `makeBatchRunId` 난수 suffix를 4자로 강제하고 길이 assert를 추가 |
| §Repo 0.8.0 | 유지보수 | `src/cat-tool-chat/manifest.json` + `sections/*.js` ToC 기준 1차 분리. 배포 파일은 manifest 조립 결과로 생성 |
| §Repo 0.8.1 | 유지보수 | `§16`, `§17`, `§20` 대형 섹션을 `sections/16-modal/`, `sections/17-handlers/`, `sections/20-settings/` 하위 조각으로 2차 물리 분리 |
| §17 0.8.2 | 유지보수 | `onRunBatchPhase`를 검증/저장소 overwrite 확인/override 보존 확인/실행/성공/실패 헬퍼로 분해하고 구조 테스트로 고정 |
| §17 0.8.3 | 유지보수 | `toggleLsFlag`와 `applyBatchAndRender`를 추가해 사이드바 토글/검토 적용 버튼의 중복 핸들러를 정리하고 구조 테스트로 고정 |
| §17 0.8.4 | 유지보수 | review table click/keydown/change 액션을 `attachReviewTableHandlers`와 named helper로 분리하고 구조 테스트로 고정 |
| §20 0.8.5 | 유지보수 | 설정 탭 전환과 워크스페이스 run/override/slot/activity/danger/session handler를 `attachSettingsTabHandlers`, `attachWorkspaceHandlers`, `onWorkspace*` helper로 분리하고 구조 테스트로 고정 |
| §20 0.8.6 | 유지보수/UX | 카테고리 카드/편집/툴바 handler를 `attachCategoryGuidelineHandlers` 계열 named helper로 분리하고, single-expand 카드 빠른 클릭 race를 lock으로 완화 |
| §20 0.8.7 | 유지보수 | 시스템 프롬프트 목록/닫기/새로 만들기/저장/삭제 handler를 `attachSystemPromptHandlers` 계열 named helper로 분리하고 구조 테스트로 고정 |
| §8 0.8.8 | 복구성 | `openBackupDb()`가 `indexedDB` 없음, `open()` throw, `onerror`, `onblocked` 실패 promise를 캐시하지 않도록 수정하고 실패 후 재시도 회귀 테스트를 추가 |
| §4 0.8.9 | API 계약 | `fetchSegmentDetail`과 `callPrefixPromptTran`에서 URL/DOM 유래 `projectId/fileId/languageId/stringId`를 `parseRequiredInt`로 검증하도록 보강 |
| §19 0.8.10 | 렌더 | `onSend` 진행/성공/오류 메시지 갱신과 버튼 복구를 모달에 연결된 DOM일 때만 수행하도록 guard 추가 |
| §2/§3/§21 0.8.10 | 디버그 | `tms_workflow_debug_surface` 판별을 `getDebugSurfaceSetting`/`isDebugSurfaceEnabled`로 중앙화하고 on/off 외 값은 toast/warn으로 보고 |
| §2 0.8.11 | 격리 | `__tms_corrupted_*` 손상 LS 격리 키 중 30일 초과 항목을 모달 open maintenance에서 자동 정리 |
| §3 0.8.11 | 성능 | Activity meta 복사를 `copyActivityMeta` helper로 분리해 일반 객체는 bounded selective copy, 순환 객체는 문자열 fallback 처리 |
| §4/§5/§6/§10/§11/§14/§15/§19 0.8.12 | known issue burn-down | `normalizeId`를 primitive-only로 정규화하고, `extractStringIdFromItem`의 tail-number fallback을 제거했으며, applied record에 `textLength` 보조 필드를 추가. 채팅 결과 readback은 `fetchActiveResultSnapshot.fetchOk`를 검사해 실패 시 fail-closed 처리 |
| §5/§14/§15 0.8.12 | 회귀 보호 | duplicate placeholder order, `[Context ID]` 라벨, `activeCategoryIds`의 `CATEGORY_ID_SET` 정규화는 현 코드 기준 해결 상태로 확인하고 회귀 테스트/구조 테스트로 고정 |
| §7/§8/§18 0.8.13 | 저장소 안정성 | `getWorkspaceStats`가 부분 실패를 `hasErrors/errors`로 노출하고, IDB request/transaction에 timeout+단일 settle 가드를 추가. 백업 최신순은 parsed timestamp 기준으로 정렬하며 `buildBackupSnapshot(..., {includeRaw:true})` 옵션과 모달 open maintenance 캐시를 추가 |
| §1/§7/§15/§18 0.8.14 | 보관/성능 설정 | `LS_KEYS.STORAGE_TUNING` 기반으로 세션 TTL, 세션 백업 주기, batch run 보관 수, 오래된 run 기준일, 세그먼트 감지 간격을 워크스페이스 탭에서 조정 가능하게 하고 `saveBatchRuns`의 `skipGc === true` 계약을 명시적으로 정규화 |
| §4/§15 0.8.15 | API/재시도 계약 | `fetchBatchNotes`가 100개 기본 청크에서 retryable 414/431/502/503/504 실패 시 청크를 절반으로 줄여 재시도하고, phase 결과 readback은 매 snapshot의 `fetchOk`를 검사한다. stale 결과는 짧은 확인 루프를 한 번 더 돈 뒤 최종 실패 처리 |
| §5/§10 0.8.16 | 토큰/언어/최종 후보 | `TOKEN_PATTERN_PARTS`와 `buildTokenPattern`으로 보호 토큰 패턴을 조각화하고, `containsCjkIdeograph` 테스트로 Hangul/Kana false positive를 방지. `resolveFinalCandidate`가 `phase45_revision/phase45_keep/phase3/chat/none` 상태를 명시 |
| §6/§10/§16 0.8.17 | DOM/반응형/렌더 | 번역 textarea 탐색을 `TRANSLATION_TEXTAREA_SELECTORS` + depth 기반 선택으로 바꾸고, visible segment fallback은 `rect.left` tie-break를 사용한다. 숨은 review 탭 렌더는 `requestReviewRender`로 지연하며, 좁은 모달에서 `tw-seg-info`를 2줄 clamp로 접는다 |
| §1/§11/§12 0.8.18 | 저장소 마이그레이션 | `CURRENT_SCHEMA_VERSION=2`와 `SCHEMA_MIGRATIONS[2]`를 추가하고 applied/override 레거시 데이터를 one-time writeback한다. applied는 full text 대신 `hash+textLength` signature만 저장하며, override GC는 실제 `BATCH_RUNS` 키와 stale activeRunId를 같은 index helper로 판정한다 |
| §9/§13/§14 0.8.19 | 프롬프트/카테고리 계약 | `CURRENT_SCHEMA_VERSION=3`과 `BATCH_PHASE_PROMPT_CONFIG`를 추가해 Phase frame/default seed를 LS-backed config로 정규화한다. Phase category snapshot은 catalog version/droppedIds를 남기며, batch-to-chat import는 `allowFallback` 기본 허용, prefix prompt는 explicit `isWorkflowMode` 옵션을 지원한다 |
| §20/§21 0.8.20 | 성능/신뢰/문서 | 워크스페이스 stats 캐시와 명시적 무효화, 초기화 전 백업 성공 확인 toast, Alt+Z 정책 A/B/C helper 문서화를 추가 |
| §18/§19 0.8.21 | 생명주기/렌더/상태 | BigInt lifecycle token, `renderSegmentContext`, DOM 기반 batch seed run tag, chat action/adopt stringId snapshot으로 남은 Show/Hide·채팅 이슈를 정리 |
| §16 0.8.22 | UI 기반 | `src/shared/ui-theme.js`를 chat manifest에 연결하고 기존 `--tw-*` 토큰을 공통 `--tms-ui-*` 토큰과 브리지 |

---

## 패치 시 체크리스트 (제안)

1. 본 문서에서 대상 행 제거 또는 ✅ 표시 + commit hash 기재
2. 라인 번호 수정 (가능하면 grep으로 anchor 재확인)
3. `tests/`에 회귀 테스트 추가 (특히 race · validation · 마이그 영역)
4. 마이그 동반 변경은 `CURRENT_SCHEMA_VERSION` bump + `SCHEMA_MIGRATIONS` step
5. 주석은 `comment-policy.md` 기준으로 최소화하고, 패치 이력은 문서에 남긴다
