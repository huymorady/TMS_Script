# TMS CAT Tool Userscript — 알려진 이슈 / 개선 후보 (v0.8.41 기준)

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
| - | - | 현재 활성 이슈 없음 | - | - |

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
| - | - | 현재 활성 이슈 없음 | - |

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
| 후속 | 프롬프트 크기 | `SEGMENTS_TSV.id`와 별도 `Allowed IDs` 목록이 현재 중복된다. 다만 최근 로그에서 out-of-scope ID가 실제로 나왔기 때문에 이번 TSV 전환에서는 안전 가드로 유지한다 | 실화면에서 Phase 1/2/3 TSV 입력이 안정적으로 검증된 뒤, 별도 패치로 `Allowed IDs` 제거 또는 축약 여부를 판단 |
| 후속 | 실패 복구 | v0.8.38은 validation 이전 저장본 구조 오류와 일부 로컬 보정 가능한 Phase 결과를 구분하지만, 실패한 부분만 LLM 재검증/부분 수정하는 흐름은 아직 미구현이다 | 진단 리포트 기반으로 재호출 prompt와 적용 범위를 별도 계획 문서에서 설계 |
| 후속 | TSV 줄바꿈 | v0.8.39는 Phase 2/3 출력 contract를 TSV로 낮추고 literal `\n` 사용을 지시하지만, 모델이 실제 줄바꿈으로 TSV 행을 깨는 경우의 적극 복구는 아직 확장하지 않았다 | 실로그에서 실제 줄바꿈 파손이 반복되면 multiline TSV repair를 별도 패치로 설계 |

### §16 / §17 (UI · 핸들러)
| 라인 | 분류 | 내용 | 권장 |
|---|---|---|---|
| - | - | 현재 활성 이슈 없음 | - |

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
| §17 0.8.23 | 렌더 정합성 | `renderReviewTable()` 시작 시 pending chunk token을 무효화해 run 전환/초기화/비교 모드 진입 뒤 stale review row가 다시 붙는 위험을 차단 |
| §12/§17/§19 0.8.24 | 저장소 실패 처리 | `setReviewOverride()` / `clearReviewOverride()`가 저장 실패를 boolean으로 전파하고, final edit/revert/chat override/override import 호출부가 실패 시 성공 로그·토스트·렌더 갱신을 중단 |
| §19 0.8.25 | 세션 영속화 | `onSend()`가 사용자 메시지 저장 실패 시 입력을 보존하고 API 호출 전 중단하며, AI 응답 저장 실패 시 비영속 응답으로 표시해 새로고침 전 복사/재시도 가능성을 남김 |
| §7 0.8.26 | 정리 원자성 | `pruneOldRuns()`가 `saveBatchRuns(remaining, {skipGc:true})` 성공 후에만 override/session/applied cleanup을 수행하고, 저장 실패 시 관련 cleanup을 건너뛰도록 변경 |
| §5/§17 0.8.27 | Phase 검증 | Phase 1 category ids를 top-level `cats`와 `groups[].cats` union으로 수집하고, 카탈로그상 유효한 category source가 없는 Phase 1 결과를 invalid 처리해 활성 카테고리 `[0]` 축소를 방지 |
| §4 0.8.28 | 민감 로그 | `pollTask()` FAILURE traceback을 `formatTaskFailureTraceback()` + `maskSensitive(..., {headChars:0, force:true})` 경로로 요약해 사용자 표시 오류에 원문 traceback preview가 노출되지 않도록 수정 |
| §5/§9 0.8.29 | 보존 검증 | escaped HTML/XML tag, URL, 숫자 sequence를 `TOKEN_PATTERN_PARTS` hard gate에 넣지 않고 `computeTranslationWarnings()`의 warn-only preservation mismatch로 분리. review 필터/summary chip에서 `보존 토큰`으로 확인 가능 |
| §17 0.8.29 | 경고 필터 | 실패한 Phase 4+5 결과가 있을 때 warning source를 Phase 4+5가 아닌 실제 렌더 기준(Phase 3)으로 맞춰 review table warn chip/filter와 summary 기준을 통일 |
| §5 0.8.30 | TB 요약 | `extractVisibleTbTerms()`와 `extractBatchApiTerms()`가 raw `{source,target}` row 배열을 반환하도록 바꿔 같은 source의 다중 target을 extractor 단계에서 덮어쓰지 않게 수정. merge/de-dup/sort는 `buildBatchTbSummary()`가 계속 담당 |
| §16/§17 0.8.31 | 상태 표시 | `computeAppliedStats()`가 review table과 같은 `getAppliedFromBatchTextState()` helper로 v2 applied signature를 비교하도록 수정해 summary card drift 오판을 방지 |
| §5/§15 0.8.32 | 저장본 진단 | Phase 결과 readback 로그에 raw-free JSON shape summary를 추가하고, Phase 2 prompt schema 예시에 실제 `attempt_id`와 JSON `phase:"3"` 계약을 명시 |
| §5/§15/§17 0.8.33 | 배치 검증 보정 | `string_notes` 결과는 현재 페이지 expected ID만 저장하고 외부 연결 ID 수를 로그로 분리한다. 모델이 작은 extra ID만 추가한 경우 Phase 1 `groups[].ids`, Phase 2 `translations[]`, Phase 3 `revisions[]`에서 해당 ID를 로컬 제거하고 재검증 통과 시만 `repair` 메타데이터와 함께 저장 |
| §5/§15/§17 0.8.34 | 프롬프트 압축 | 배치 입력을 `SEGMENTS_TSV`, `BATCH_TB_TSV`, `PHASE1_GROUPS_TSV`, `PHASE2_TRANSLATIONS_TSV`로 압축하고 batch prompt의 opaque `Context` 숫자는 생략한다. 모델 출력 계약은 기존 compact JSON 그대로 유지 |
| §16/§17 0.8.35 | 검증 UX | 실패 validation이 있으면 batch sidebar에 진단 패널을 표시하고 누락/외부/중복 ID 위치, 복사용 리포트, 로그 탭 필터 이동 버튼을 제공한다. active run 설정 줄에는 수집 시각을 표시해 이전 run 혼동을 줄인다 |
| §16/§17 0.8.36 | 검증 UX | 검증 실패 진단 패널에 `검증 절차 시작` 버튼을 추가해 문제 ID를 펼치고, 작업자가 확인 절차를 시작했다는 로그와 절차 안내를 남김. 자동 수정이나 LLM 재호출은 수행하지 않음 |
| §5/§15/§17 0.8.37 | 저장본 구조 진단 | `json=array`, `phase 없음`, `attempt 없음`처럼 validation 객체 생성 전 실패하는 저장본 구조 오류를 `SAVED_RESULT_SHAPE_ERROR`로 분류하고, batch sidebar 진단 카드와 재실행 안내를 표시 |
| §5/§17 0.8.38 | 검증 보정 | Phase 2/3 결과에서 모델이 실제 줄바꿈/탭을 출력한 경우 원문에 `\n`, `\r`, `\t` 리터럴 토큰이 있을 때만 parsed 결과를 escaped 문자열로 정규화하고 `repair` metadata를 남긴다. TB target의 `장비/장착` 같은 slash 표기는 대체 후보로 풀어 둘 중 하나라도 있으면 누락 경고로 보지 않는다 |
| §5/§9/§15/§17 0.8.39 | 출력 계약 완화 | Phase 2/3 모델 출력 계약을 strict JSON wrapper에서 단순 TSV로 전환했다. readback 계층의 `parseBatchPhaseOutput()`이 TSV 또는 legacy JSON을 내부 canonical JSON으로 감싼 뒤 기존 validator에 넘긴다. Phase 2 `gid`는 Phase 1에서, Phase 3 keep row는 Phase 2에서 스크립트가 채운다. 기존 LS 저장 슬롯에 남은 JSON-only Phase 2/3 프롬프트는 무시해 새 TSV 기본값으로 폴백한다 |
| §1/§15/§17 0.8.40 | Phase 라벨/재실행 UX | `Phase 3` 로그가 `Phase 2`로 재변환되는 표시 회귀를 막고, 이미 검증 완료된 Phase 재실행은 별도 확인 모달을 거치게 했다. 완료 Phase를 재실행했을 때 저장본이 동일하면 stale 실패 대신 기존 결과 유지로 기록한다 |
| §1/§5/§15/§17 0.8.41 | Phase 내부 태그 정리 | 런타임 phase tag와 상태 키를 `phase1 / phase2 / phase3`로 통일하고, run field와 validation key도 `run.phase1 / run.phase2 / run.phase3`, `validations.phase1 / validations.phase2 / validations.phase3` 기준으로 맞췄다 |

---

## 패치 시 체크리스트 (제안)

1. 본 문서에서 대상 행 제거 또는 ✅ 표시 + commit hash 기재
2. 라인 번호 수정 (가능하면 grep으로 anchor 재확인)
3. `tests/`에 회귀 테스트 추가 (특히 race · validation · 마이그 영역)
4. 마이그 동반 변경은 `CURRENT_SCHEMA_VERSION` bump + `SCHEMA_MIGRATIONS` step
5. 주석은 `comment-policy.md` 기준으로 최소화하고, 패치 이력은 문서에 남긴다
