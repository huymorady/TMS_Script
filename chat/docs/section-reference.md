# TMS CAT Tool Userscript — 모듈별 레퍼런스 (v0.8.41)

대상 파일: `cat-tool-chat.user.js` (배포 파일), `src/cat-tool-chat/sections/*.js` 및 `src/cat-tool-chat/sections/*/*.js` (원본 섹션). 라인 번호는 ±10줄 오차 가능 (편집 후 표류).
상위 문서: [architecture-overview.md](architecture-overview.md). 소스 위치와 함수 역할 문서화 규칙은 [source-navigation.md](source-navigation.md). 이슈는 [known-issues.md](known-issues.md).

각 섹션 항목 형식:
- **목적** — 한두 줄
- **주요 entry point** — 함수/객체
- **데이터 구조** — LS 키, in-memory state
- **의존** — 호출하는 § / 호출당하는 §
- **주의사항** — race 가드, fail-closed, 버전 anchor

---

## 주석 정리 메모

`§1~§8`은 2026-05-05 주석 분리 1차 범위다. 소스 안의 오래된 `v0.7.x` / `v0.8.x` 리뷰 대응 anchor는 줄이고, 아래 섹션별 **주의사항**에 동작 계약과 안전 이유를 남긴다.

원칙:
- 코드에는 schema migration, strict validation, backup/restore, fail-closed, placeholder/token edge case처럼 실수하면 데이터가 오염될 수 있는 이유만 짧게 둔다.
- 버전별 변화 흐름은 `patch-history.md`, 함수 위치와 책임은 이 문서와 `source-navigation.md`에서 찾는다.
- `§9~§21`은 별도 cleanup wave에서 같은 방식으로 정리한다.

---

## §1 상수 & 설정 (L48–197)

**목적.** 전 글로벌 상수의 단일 소스. `LS_KEYS`(스키마 키), `SCRIPT_VERSION`(banner/진단 단일 출처), IDB 백업 설정, `CATEGORY_CATALOG`(V3.1 0–21).

**주요 entry point.**
- `LS_KEYS` — 스키마 키 dict
- `CURRENT_SCHEMA_VERSION = 3`, `SCHEMA_MIGRATIONS[2]`, `SCHEMA_MIGRATIONS[3]` — applied/override 및 phase prompt config 저장소 마이그레이션
- `BACKUP_DB_NAME`, `BACKUP_SLOT_COUNT = 5`, `OVERRIDE_BACKUP_THRESHOLD = 10`, `SESSION_BACKUP_THRESHOLD = 30`
- `STORAGE_TUNING_DEFAULTS`, `STORAGE_TUNING_LIMITS` — 워크스페이스 보관/성능 설정의 기본값과 허용 범위
- `BATCH_NOTES_CHUNK_SIZE`, `BATCH_NOTES_CHUNK_MIN` — `string_notes` adaptive 조회의 기본/최소 청크
- `BATCH_STALE_CONFIRM_ATTEMPTS`, `BATCH_STALE_CONFIRM_INTERVAL_MS` — stale 결과 최종 확인 루프 한도
- `CATEGORY_CATALOG_VERSION = 1`, `CATEGORY_CATALOG` (frozen `[{id, name}]`, 22개)
- `DEFAULT_PROMPT`, `LS_KEYS.BATCH_PHASE_PROMPT_CONFIG`(§9 참조)

**의존.** Pure constants. §2 이상 모든 § 참조.

**주의사항.**
- v0.7.7 #10: 스키마 마이그레이션 placeholder. 키 변경 시 step 등록 + `CURRENT_SCHEMA_VERSION` bump 필수
- v0.8.18: 첫 실사용 step `migrateTo2()`가 `migrateAppliedFromBatchStorage`와 `migrateReviewOverridesStorage`를 호출한다
- v0.8.19: `migrateTo3()`가 `migrateBatchPhasePromptConfigStorage`를 호출해 phase frame/default seed config를 writeback한다
- v0.7.7 #12: ring 5 슬롯 round-robin (modulo)
- v0.7.38 #D12: 카테고리 0–21 V3.1 spec 고정. 변경 시 LS 마이그 필요
- v0.7.43: 당시 phase 슬롯 키를 legacy 구조로 하드코드했다. v0.8.41 현재 runtime 슬롯은 `phase1 / phase2 / phase3`다.
- v0.8.14: `SESSION_TTL_DAYS`, `BATCH_RUNS_LIMIT`, `SESSION_CHECK_INTERVAL`, `SESSION_BACKUP_THRESHOLD`는 기본값이며 실제 런타임 값은 `LS_KEYS.STORAGE_TUNING`으로 조정 가능
- v0.8.15: batch note 조회와 stale 결과 확인 한도는 상수로 분리했다. `string_notes` 기본 청크는 100, retryable 실패 시 최소 10까지 줄인다

---

## §2 유틸리티 (L198–360)

**목적.** DOM 헬퍼, LS 접근(손상 격리/정리 포함), 로그 레벨 게이팅, 마스킹, URL 파라미터, 스키마 가드, 모달 confirm.

**주요 entry point.**
- `$(sel, root?)`, `$$(sel, root?)`
- `lsGet(key, def)`, `lsSet(key, val)` — boolean 반환 (v0.7.21 #B2~)
- `parseCorruptedStorageTimestamp(key)`, `pruneCorruptedStorageQuarantine({now, retentionDays})` — 손상 LS 격리 키 정리
- `dverbose / dinfo / dwarn / derror` — `LOG_RANK` 게이팅
- `maskSensitive(value, {headChars, force})` — djb2 32-bit 해시 + 프리뷰
- `getUrlParams()` — `projectId/fileId/languageId/page/pageSize` 등
- `parseRequiredInt(raw, name)` — 엄격 파싱 `/^-?\d+$/`
- `ensureSchemaVersion()` — 마이그 게이트 (현재 no-op)
- `twConfirm({title, message, ...})`, `twChooseRestoreScope({slot, counts})`
- `getDebugSurfaceSetting({warn})`, `isDebugSurfaceEnabled(options)` — debug surface on/off 판별
- `normalizeStorageTuning`, `loadStorageTuning`, `saveStorageTuning`, `resetStorageTuning`, `getStorageTuningValue`, `getBatchRunRetentionPolicy` — 보관/성능 설정 load/save/sanitize
- `escapeHtml`

**데이터 구조.**
- `LOG_RANK` (정수 0–4)
- 손상 격리 키: `__tms_corrupted_${key}_${ts}`
- 손상 격리 보존 기간: `CORRUPTED_STORAGE_RETENTION_DAYS = 30`

**의존.** 모든 §의 fundamental utilities.

**주의사항.**
- v0.7.21 #B4: `parseRequiredInt`로 느슨한 문자열 거부
- v0.7.23 #C2-P1-15: 손상 JSON은 quarantine 키로 격리 + activity log + toast
- v0.7.7 #13: `maskSensitive` djb2 (식별용, 보안용 아님). LOG_RANK≥4면 마스킹 우회
- v0.7.26 #C5-P1-18 → v0.7.36 #D10-P2: 디버그 surface는 opt-in 게이트
- v0.8.10: `tms_workflow_debug_surface`는 `on/off`만 인정하며, 그 외 값은 `warn:true` 호출에서 한 번 경고 후 `off` 처리
- v0.8.11: `__tms_corrupted_*` 키는 timestamp suffix가 있고 30일을 넘은 항목만 자동 삭제. malformed suffix는 보존
- v0.8.14: storage tuning 값은 정수로 반올림한 뒤 key별 min/max로 clamp한다. 잘못된 값은 기본값으로 되돌린다

---

## §3 Activity ring (L361–462)

**목적.** in-memory + LS 동기화 감사 로그. 200건 ring buffer. 디버그 surface opt-in.

**주요 entry point.**
- `logActivity(category, message, meta)`
- `copyActivityMeta(meta)` — bounded selective copy, circular fallback
- `getActivityLog()` (얕은 복사)
- `clearActivityLog()`
- 내부: `_activityRing`, `_persistActivityDebounced()` (250ms)

**데이터 구조.**
- `LS_KEYS.ACTIVITY_LOG: Array<{t, cat, msg, meta?}>`
- `ACTIVITY_RING_CAP = 200` (newest-first unshift)
- cat enum: `error|warn|info|cleanup|config|misc`

**의존.** 호출자: §15 (배치 GC), §12 (override GC), §7 (세션 prune), §8 (백업 트리거), §20 (설정 패널), 위험 작업 전체.

**주의사항.**
- 디버그 surface opt-in (`window.tmsActivity`만 게이트 뒤). 판별은 §2 `isDebugSurfaceEnabled({warn:true})`를 사용
- v0.8.11: Activity `meta`는 `copyActivityMeta`를 통해 복사한다. 순환 객체는 문자열 fallback, 깊은 객체는 3-depth에서 요약
- 250ms debounce → 크래시 시 미flush 메모리 손실

---

## §4 API 래퍼 (L567–693)

**목적.** TMS 서버 API 래퍼. CSRF, content-type 검증, 에러 마스킹, 로그인 redirect 감지, double-encoded JSON task 결과 파싱.

**주요 entry point.**
- `apiJson(url, options)` — fetch wrapper
- `fetchSegmentDetail(stringId)` — URL/DOM ID 엄격 검증 + stale 응답 감지 (segId vs stringId)
- `callPrefixPromptTran(projectId, stringId, prefixPrompt, model)` → ID 검증 후 taskId
- `parseTaskProgress(rawResult)` — `{TOTAL, SUCCESS, FAILURE, PROCESS}`
- `formatTaskFailureTraceback(traceback)` — task failure 원문 traceback을 사용자 표시용 요약으로 강제 마스킹
- `pollTask(taskId, {maxAttempts, interval, onProgress})`
- `fetchActiveResultSnapshot(stringId)` — `{fetchOk, result}` 형태로 chat readback 성공 여부를 함께 반환
- `fetchActiveResult(stringId)` — 기존 호환 wrapper. 내부에서 `fetchActiveResultSnapshot` 사용

**주의사항.**
- v0.7.22 #C1-P0-2: 응답 segId 검증 (cross-response 차단)
- v0.7.7 #13: 에러 본문 djb2 마스킹
- content-type 체크로 JSON vs HTML(login redirect) 조기 분기
- task 결과는 double-encoded JSON
- v0.8.9: `fetchSegmentDetail`, `callPrefixPromptTran`에서 `projectId/fileId/languageId/stringId` 엄격 검증
- v0.8.12: chat 결과 조회는 `fetchOk=false`를 빈 번역으로 삼지 않고 호출부에서 fail-closed 처리
- v0.8.28: `pollTask()` FAILURE traceback은 `formatTaskFailureTraceback()`에서 `maskSensitive(..., {headChars:0, force:true})`로 요약한 뒤 Error message에 넣는다. 사용자 표시 오류에는 raw preview를 남기지 않으며, raw traceback은 verbose 진단 로그에서만 제한적으로 확인

---

## §5 Batch compact workflow helpers (L736–1405)

**목적.** 배치 응답 정규화, ID coverage, placeholder/printf/Unity rich text/BBCode 토큰 패턴, hanja/TB 검증.

**주요 entry point.**
- `normalizeSegmentListResponse(listData)` → `{segments, meta}` (data.items[] / data.results[] / data[] 자동 감지)
- `normalizeId(id)` — 숫자는 number, 그 외 값은 trimmed string. nullish/object가 비교 키에 그대로 새지 않게 primitive-only 보장
- `analyzeIdCoverage(expectedIds, actualIds)` → `{ok, missing, extra, duplicates}`
- `TOKEN_PATTERN_PARTS`, `buildTokenPattern()`, `TOKEN_PATTERN`
- `listEscapedMarkupTags()`, `trimUrlToken()`, `listUrls()`, `listNumberSequences()` — prompt 보존 계약 중 warn-only로 다루는 escaped tag/URL/숫자 sequence 추출
- `extractAllPlaceholders(text)` → Set
- `extractOrderedPlaceholders(text)` → Array (순서·중복 보존)
- `findUnmatchedPlaceholders(src, dst)`
- `containsCjkIdeograph(text)` — 보호 토큰 제거 후 Han ideograph 존재 여부 판정
- `collectPhase1CategoryIds(phase1Compact)` — Phase 1 top-level `cats`와 `groups[].cats`를 같은 저장/검증 입력으로 수집
- `collectKnownPhase1CategoryIds(categoryIds)` — 수집된 cats 중 `CATEGORY_CATALOG`에 있는 유효 ID만 Phase 1 검증용으로 계산
- `normalizeTbTermRow()`, `extractVisibleTbTerms()`, `extractBatchApiTerms()`, `buildBatchTbSummary()` — TB 원자료는 row 배열로 수집하고, merge/de-dup/sort는 summary 단계에서 수행
- `expandTbTargetTerms(dstTerms)` — `장비/장착`처럼 slash로 들어온 TB target을 대체 후보로 분리
- `formatBatchTbSummary(tbSummary)` — 배치 TB 요약을 `BATCH_TB_TSV` 입력 블록으로 렌더링
- `normalizePromptTableCell(value)` — TSV 셀의 탭/줄바꿈/공백/빈 값을 안정적으로 정규화
- `formatPhase1ResultTsv(parsed)`, `formatPhase2ResultTsv(parsed)` — 직전 Phase 확정 결과를 다음 Phase prompt용 TSV 입력 블록으로 축약
- `parseBatchPhaseOutput(rawText, phaseTag, context)` — Phase 2/3 저장본을 TSV로 읽고 내부 canonical JSON으로 감싼다
- `wrapPhase2TsvOutput(rawText, context)` — `id<TAB>t` TSV를 `{phase:"phase2", translations[]}`로 변환하며 `gid`는 Phase 1 group map에서 채운다
- `wrapPhase3TsvOutput(rawText, context)` — changed-only `id<TAB>t<TAB>r` TSV 또는 `NO_CHANGES`를 `{phase:"phase3", revisions[]}`로 변환하며 누락 ID는 keep revision으로 채운다
- `buildBatchPhaseOutputDiagnostics(rowIds, expectedIds, malformedRows, opts)` — TSV/JSON readback의 rows/missing/extra/duplicate/malformed 요약을 만든다
- `repairParsedEscapedControlTokens(phaseTag, parsed, segmentSource)` — Phase 2/3 parsed 결과의 실제 줄바꿈/탭을 원문 리터럴 escape token 기준으로 정규화
- `summarizeSavedResultShape(rawText, expectedPhase)` — 저장본 raw를 노출하지 않고 JSON type/keys/phase/attempt/compact 개수/parse error만 요약
- `formatSavedResultShapeSummary(summary)` — readback 로그에 붙일 짧은 `json=...` 진단 문자열 생성
- `classifySavedResultShapeIssue(summary, {requireAttemptId})` — validation 이전의 저장본 구조 오류(`json=array`, `phase 없음`, `attempt 없음`, parse 실패)를 workflow error 후보로 분류
- 검증: `checkPlaceholderOrder`, `checkHanjaCount`, `checkTbMatch`(caseSensitive/minLen)

**주의사항.**
- v0.7.25 #C4-P2-22: `i/f` width 추가
- v0.7.31 #D5-P1-12: `u/x/X/o/c/p/g/e` + `ld/lld/lu/llu` 추가
- v0.7.31 #D5-P1-13: ordered Array 반환 (`%s %s` 중복 보존)
- v0.7.31 #D5-P1-16: 보호 토큰(BBCode 속성, HTML href) 제거 후 hanja 검사 → false positive 차단
- v0.7.25 #C4-P2-24: `\p{Script=Han}/u`로 CJK Extensions A-G 커버
- v0.8.12: duplicate placeholder order는 `listPlaceholders` 기반 회귀 테스트로 고정
- v0.8.16: 보호 토큰 패턴은 `TOKEN_PATTERN_PARTS` 조각과 `buildTokenPattern`으로 구성한다. `containsCjkIdeograph`는 Hangul/Hiragana/Katakana false positive를 테스트로 막는다
- v0.8.27: Phase 1 category ids는 top-level `cats`와 `groups[].cats` union으로 수집한다. 카탈로그상 유효한 category source가 없으면 Phase 1 validation은 실패한다
- v0.8.29: escaped HTML/XML tag, URL, 숫자 sequence는 `TOKEN_PATTERN_PARTS` hard gate에 넣지 않는다. `computeTranslationWarnings()`의 `escapedTagMismatch`/`urlMismatch`/`numberSequenceMismatch`로만 노출해 `ok` 판정은 막지 않는다. 실패한 Phase 3이 있으면 review warning source는 실제 렌더 기준인 Phase 2로 폴백한다
- v0.8.30: TB extractor는 `Map<src,target>`가 아니라 raw `{source,target}` row 배열을 반환한다. 같은 source의 다중 target은 extractor에서 접지 않고, `buildBatchTbSummary()`가 최종 중복 제거와 정렬을 담당한다
- v0.8.32: saved-result 진단 helper는 `cleaned`, context preview, 번역문 값 같은 raw 내용을 로그에 넣지 않는다. keys/개수/phase/attempt_id와 parse error 요약만 허용한다
- v0.8.33: extra-only coverage 보정은 parse/freshness가 이미 통과한 결과에만 적용한다. missing, duplicate, wrong phase, 다른 validation 실패가 있으면 자동 보정하지 않는다
- v0.8.34: batch prompt 입력은 TSV 블록으로 압축한다. v0.8.39부터 Phase 2/3 모델 출력도 TSV를 기본 계약으로 쓰며, 내부 저장/검증 구조는 기존 JSON 형태를 유지한다
- v0.8.37: 저장본이 expected Phase JSON 객체가 아니거나 attempt_id가 없으면 validation 단계로 넘기지 않고 `SAVED_RESULT_SHAPE_ERROR`로 분류한다
- v0.8.38: `\n`, `\r`, `\t` 리터럴 토큰이 필요한 세그먼트에서 모델이 실제 control character를 출력하면 validation 전 parsed 결과를 escaped 문자열로 보정한다. TB target의 slash 표기는 대체 후보로 풀어 하나라도 쓰이면 통과한다
- v0.8.39: Phase 2/3 readback은 `parseBatchPhaseOutput()`을 먼저 거친다. legacy compact JSON은 계속 허용하지만, TSV면 스크립트가 `attempt_id`, `phase`, `gid`, keep revision을 붙여 기존 validator에 넘긴다. 실제 multiline TSV repair는 후속 과제다

---

## §6 textarea 탐색 & 값 주입 (L1406–1495)

**목적.** TMS Naive UI에서 stringId의 textarea 찾고, native setter 우회로 Vue/React reactivity 트리거.

**주요 entry point.**
- `findStringItemByStringId(stringId)` — `data-key="stringItem{ID}"`
- `extractStringIdFromItem(item)` — `stringItem(\d+)` 명시 패턴만 허용
- `TRANSLATION_TEXTAREA_SELECTORS` — data/ARIA/class/placeholder 기반 번역 textarea 후보 우선순위
- `findPreferredTranslationTextarea(item)` — selector rank → DOM depth → DOM 순서로 writable textarea 선택
- `findTranslationTextarea(stringId)` — explicit → active → focused fallback
- `findTranslationTextareaStrict(stringId)` — explicit only (apply/adopt 안전 경로)
- `injectTextareaValue(textarea, value)` — `Object.getOwnPropertyDescriptor` setter + `input/change/n-input` 이벤트

**주의사항.**
- v0.7.32 #D6-P2-9: 채팅 apply/adopt에서 strict 강제 → 다른 셀 자동 쓰기 사고 차단
- v0.8.17: exact placeholder 의존을 제거하고 `TRANSLATION_TEXTAREA_SELECTORS`와 `getElementDepthWithin`로 다국어 UI/nested editor fallback을 완화
- triple event dispatch (Vue Naive UI 호환)

---

## §7 세션 관리 (L1496–1977)

**목적.** stringId 단위 세션(메시지/system/source/import 메타) CRUD + storage tuning 기반 TTL 자동 정리.

**주요 entry point.**
- `loadSessions()`, `saveSessions(sessions)` — 타입 가드 (object only)
- `getSession(stringId)`, `setSession(stringId, session)`
- `clearSession(stringId)`, `clearAllSessions()`
- `pruneExpiredSessions()` (modal open 시 호출)
- `pruneOldRuns(opts)` — 워크스페이스 수동 run 정리. 저장 성공 뒤 관련 기록 정리
- `cleanupPrunedBatchRunReferences(runId)` — 정리된 run의 override/session/applied 부속 기록 삭제
- `getSessionStats()`, `getWorkspaceStats()` — 집계. `getWorkspaceStats()`는 부분 실패를 `hasErrors/errors[]`로 함께 반환

**데이터 구조.**
- 세션: `{messages: [{role:'user'|'ai', content}], system?, source?: 'manual'|'batch_import', importedFromRunId?, importedAt?, updated}`
- TTL: 기본 30일, `STORAGE_TUNING.sessionTtlDays`로 조정 가능

**주의사항.**
- v0.7.23 #C2-P1-13: 세션 쓰기마다 카운터 bump → 기본 threshold 30회마다 IDB backup
- v0.7.23 #C2-P1-28: load 시 object 가드 (Array면 `{}` 폴백, 그러나 silent)
- v0.8.13: workspace stats에서 sessions/prompts/runs/overrides/LS 크기 계산 중 일부가 실패해도 나머지 값을 표시하고, 실패 소스는 워크스페이스 카드에 경고로 노출
- v0.8.14: 세션 TTL과 run 수동 prune 정책은 `getStorageTuningValue` / `getBatchRunRetentionPolicy`를 통해 읽는다
- v0.8.26: `pruneOldRuns()`는 `saveBatchRuns(remaining, {skipGc:true})` 성공 후에만 override/session/applied cleanup을 수행한다. 실패 시 `saveFailed:true`를 반환하고 부속 기록은 보존한다
- TTL은 modal open 시에만 prune

---

## §8 IndexedDB ring 백업 (L2098–2442)

**목적.** LS 손실(quota/수동 삭제/유저스크립트 충돌) 대비 5-슬롯 IDB ring buffer.

**주요 entry point.**
- `openBackupDb()` — lazy singleton. 성공한 DB 연결은 캐시하고, open 실패는 캐시 해제 후 다음 호출에서 재시도
- `writeBackupSlot(snapshot)` — round-robin via `BACKUP_NEXT_SLOT`. IDB transaction timeout과 request error path를 단일 settle 가드로 처리
- `readAllBackupSlots()`, `getLatestBackupSnapshot()` — 최신 슬롯은 `savedAt` parsed timestamp 기준으로 정렬
- `buildBackupSnapshot(trigger, options)` — sessions/overrides/runs. 기본은 raw·promptLog·.raw 제외, `{includeRaw:true}`면 raw payload 보존
- `triggerBackupAsync(reason)` — threshold 체크 후 write
- `_bumpSessionWriteCounter()` — `STORAGE_TUNING.sessionBackupThreshold` 값에 도달하면 backup trigger
- `maybeRestoreFromBackup()` — LS 비어 있고 IDB에 있으면 prompt
- `restoreFromBackupSlot(slot, scope)` — scope 부분 복원 (v0.7.24)

**데이터 구조.**
- IDB: `tms-workflow-backup` v1, store `snapshots`, keyPath `slot`
- snapshot: `{slot, savedAt(ISO), schemaVersion, trigger, sessions, overrides, runs}`
- trigger: `manual|override-threshold|run-complete|restore-init`
- timeout: request 8초, write transaction 10초. timeout은 LS source-of-truth를 바꾸지 않고 백업 실패로만 보고

**주의사항.**
- v0.7.30 #D4-P1-5: import/restore 원자성 (`_priorSnapshot`/`_rollbackImport`), UI 슬롯 복원은 `await createBackupNow`로 사전 백업 보장
- v0.7.24 #C3-P1-14: 부분 복원 다이얼로그 + scope param
- v0.8.8: `indexedDB` 없음, `open()` throw, `onerror`, `onblocked` 실패 promise는 영구 캐시하지 않음

---

## §9 시스템 프롬프트 (L2444–2763)

**목적.** chat 시스템 프롬프트, 카테고리 가이드라인(0–21), Phase 슬롯(3), Phase frame/default config, verbose log toggle.

**주요 entry point.**
- `loadPrompts()`, `savePrompts(prompts)`
- `getActivePrompt()`, `getActivePromptId()`, `setActivePromptId(id)` (v0.7.48 단일화)
- `getSelectedModel()`, `setSelectedModel(model)`
- `loadCategoryGuidelines()`, `saveCategoryGuidelines(map)`, `getCategoryGuidelineContent(id)`
- `loadCategoryGuidelinesEnabled()`, `saveCategoryGuidelinesEnabled(bool)`
- `loadVerbosePromptLogEnabled()`, `saveVerbosePromptLogEnabled(bool)`
- `loadBatchPhasePrompts()`, `setBatchPhasePrompt(slot, content)`, `resetBatchPhasePrompt(slot)`
- `normalizeBatchPhasePromptConfig`, `loadBatchPhasePromptConfig`, `saveBatchPhasePromptConfig`
- `isLegacyJsonOnlyBatchPhasePrompt(slot, value)` — Phase 2/3 저장 슬롯에 남은 옛 JSON-only 지시를 TSV 기본값으로 폴백시키는 guard
- `migrateBatchPhasePromptConfigStorage`, `getBatchPhaseFrame`, `getBatchPhasePromptDefault`
- `createCategorySnapshotMeta`, `normalizeActiveCategoryIdsWithMeta`, `normalizeActiveCategoryIds`
- `extractCategoryChecklist(content)` — `### ✅ 체크리스트` 섹션 추출 (v0.7.46)

**주의사항.**
- v0.7.38 #D12: 카테고리 슬롯 (id 0 = 공통, 필수)
- v0.7.40: 글로벌 enable toggle
- v0.7.42: verbose prompt log opt-in (debug용, 1MB cap, phase당 최근 3건)
- v0.7.43: phase 슬롯 폴백 (비면 default seed)
- v0.8.19: Phase frame/default seed는 `LS_KEYS.BATCH_PHASE_PROMPT_CONFIG`를 통해 정규화해 읽는다. source fallback은 config 손상/누락 시 안전망이다
- v0.8.39: `BATCH_PHASE_PROMPT_CONFIG_VERSION=2`는 legacy JSON-only frame/default seed를 자동 교체한다. 공통 frame은 JSON만 강제하지 않고 Phase별 output contract(JSON/TSV/NO_CHANGES)를 따르게 한다. 별도 `BATCH_PHASE_PROMPTS` 저장 슬롯에 남은 Phase 2/3 JSON-only 지시는 `loadBatchPhasePrompts()`와 `saveBatchPhasePrompts()`에서 무시한다
- v0.8.19: Phase 1 category ID 정규화는 `{catalogVersion, droppedIds}` 메타를 함께 남긴다
- v0.7.48: chat/batch 분리 API 제거 → 단일 active prompt

---

## §10 / §10b / §10c 활성 세그먼트 (L2765–2909)

**목적.** TMS DOM에서 active 세그먼트 위치, stringId 추출, 채팅·배치 통합 상태 조회.

**주요 entry point.**
- `findActiveStringItem()` — `.active` → focused textarea ancestor → visible top/left fallback
- `getVisibleStringItemCandidates(items)` — visible `.string-item` 후보를 `rect.top`, `rect.left` 순으로 정렬
- `extractStringIdFromItem(item)` — `stringItem(\d+)` 명시 패턴만 허용
- `getCurrentStringId(verbose)`
- `getSegmentWorkState(stringId)` →
  ```
  {id, chat: {hasSession, messageCount, lastTranslation, updatedAt},
       batch: {runId, hasPhase3, phase3Text, groupId, hasRevision, revisionText, changed, reasons},
       finalCandidate, finalCandidateStatus, finalCandidateSource,
       status: 'fresh'|'chat_only'|'batch_only'|'both'}
  ```

**주의사항.**
- finalCandidate 우선순위: `phase3` revision (t≠null) → `phase3` keep(`phase2` 유지) → `phase2` → chat AI message
- v0.8.16: `resolveFinalCandidate`가 batch revision/keep/chat/none 상태와 source를 함께 반환하기 시작했다. v0.8.41 현재 batch phase source는 `phase3_revision|phase3_keep|phase2|chat|none` 기준으로 읽는다.
- v0.8.17: 스크롤 fallback은 grid-like layout에서도 안정적이도록 visible item 후보를 top/left 기준으로 고른다
- 스크롤 fallback (`rect.top < window.innerHeight/2`) 가정 깨지면 fragile
- v0.8.12: 임의 tail number fallback 제거. `data-key`에 `stringItemNNN`이 없으면 ID를 알 수 없는 것으로 처리

---

## §11 applied-from-batch 추적 (L2910–2984)

**목적.** 배치 자동 적용 추적(djb2 해시 + textLength + runId). 사용자 수동 변경 시 drift 감지. orphan GC.

**주요 entry point.**
- `hashTextShort(s)` — djb2 32-bit
- `loadAppliedFromBatch()`, `saveAppliedFromBatch()`
- `normalizeAppliedFromBatchRecord(entry)`, `migrateAppliedFromBatchStorage()` — 레거시 string/object → v2 signature writeback
- `buildAppliedFromBatchRecord(runId, phase, text)` — full text 없이 signature record 생성
- `getAppliedFromBatchTextState(record, currentText)` — `ok|drifted|unknown` 비교
- `assertRunIdSet(allowedRunIds)` — orphan prune의 Set 계약 강제
- `recordAppliedFromBatch(stringId, runId, phase, text)`
- `getAppliedFromBatch(stringId)`, `clearAppliedFromBatch(stringId)`
- `clearAppliedFromBatchByRunId(runId)`
- `pruneAppliedFromBatchOrphans(allowedRunIds)` (v0.7.37)

**데이터 구조.**
```js
{
  [stringId]: {
    schemaVersion: 2,
    runId: string | null,
    runIdMissingReason: string | null,
    appliedAt: string | null,
    phase,
    hash,
    textLength,
    migratedAt?
  }
}
```

**주의사항.**
- v0.7.36 #D10-P2: run 삭제 시 applied 자동 정리
- v0.7.37 #D11-P3: skipGc 경로용 별도 prune 헬퍼
- v0.8.12: `hash` 옆에 `textLength`를 함께 저장해 짧은 해시 충돌을 한 번 더 좁힌다
- v0.8.18: `text` full snapshot은 더 이상 새 기록에 저장하지 않는다. 레거시 기록은 migration에서 `hash+textLength`로 축약된다
- `pruneAppliedFromBatchOrphans`는 `Set`만 받는다. import/restore 호출부는 `new Set(Object.keys(runs))`를 넘겨야 한다

---

## §12 리뷰 override (L2985–3139)

**목적.** (runId, stringId) 키 사용자 override 저장. 임계마다 IDB 백업 트리거. orphan GC.

**주요 entry point.**
- `loadReviewOverrides()`, `saveReviewOverrides(map)` (boolean 반환)
- `normalizeReviewOverrideEntry(entry)`, `migrateReviewOverridesStorage()` — 레거시 string → v2 entry writeback
- `getReviewOverride(runId, stringId)`, `setReviewOverride(runId, stringId, text)` (`setReviewOverride`는 boolean 반환)
- `clearReviewOverride(runId, stringId)`, `clearOverridesForRun(runId)` (`clearReviewOverride`는 boolean 반환)
- `countReviewOverridesForRun(runId)` — phase re-run 가드용
- `buildReviewOverrideGcIndex({clearStaleActive})`, `normalizeActiveRunIdForKnownRuns()` — known run/stale active 판정
- `gcOrphanReviewOverrides()` → `{removedRunIds, removedItems, totalItemsRemoved, runIdsKept}`
- `nullifyDanglingImportedFromRunId(runId)`

**데이터 구조.**
- `{[runId]: {[stringId]: {schemaVersion: 2, text, updatedAt, migratedAt?}}}`
- legacy string entry는 `loadReviewOverrides()` 또는 schema migration v2에서 v2 object로 writeback된다
- 카운터 `OVERRIDE_WRITE_COUNTER`, threshold 10

**주의사항.**
- v0.7.7 #12: 카운터 기반 백업 트리거
- v0.7.21 #B2: `saveReviewOverrides` boolean 반환
- v0.7.32 #D6-P2-11: GC 시 dangling override + importedFromRunId 정리
- v0.8.18: `gcOrphanReviewOverrides`는 실제 `BATCH_RUNS` 키만 known run으로 인정한다. stale activeRunId는 preview에서 표시하고 confirmed GC에서 `ACTIVE_BATCH_RUN=null`로 정리한다
- v0.8.18: phase 재실행 confirm은 `getOverridePreservationPromptMeta`가 담당한다. Phase 2/3처럼 final 후보에 영향 주는 rerun에서만 override 보존 경고를 띄운다
- v0.8.24: `setReviewOverride`/`clearReviewOverride`는 저장 성공 여부를 boolean으로 반환한다. final edit, revert, chat override, override import 호출부는 실패 시 성공 로그·토스트·렌더 갱신을 중단한다.

---

## §13 batch → chat 시드 (L3236–3319)

**목적.** 배치 결과(Phase 2 번역 또는 Phase 3 검수) + 형제 세그먼트(최대 5) + TB + 글자수로 채팅 시드.

**주요 entry point.**
- `importBatchResultToChat(stringId, run, options = {phase: 'auto', allowFallback: true})`

**주의사항.**
- auto: `run.phase3.validation.ok`이면 Phase 3 검수 결과, 아니면 `run.phase2` 번역 결과
- v0.8.19: `allowFallback !== false`이면 phase 결과 텍스트가 없어도 active_result fallback 또는 빈 세션 생성으로 이어가며, 빈 AI 메시지는 만들지 않는다
- v0.7.8 #3: 같은 gid 형제 5개 reference (revision changed 시 revision, 아니면 phase3)
- system 메시지에 runId 클릭 가능 태그 (review jump)

---

## §14a / §14b 컨텍스트 & 프롬프트 조립 (L3321–3393)

**목적.** segment → readable 텍스트 (§14a). system + seed + context + history + user → 최종 prefix_prompt (§14b).

**주요 entry point.**
- `buildSegmentContext(segment)` — `[원문] [글자수 제한] [용어집] [Context ID]`
- `buildPrefixPrompt(systemPrompt, segmentContext, history, userMessage, sessionSystem, {isWorkflowMode})`

**주의사항.**
- v0.3.3: workflow 모드(`[WORKFLOW_MODE]` / `CURRENT_PHASE` 포함)는 OUTPUT_RULE 추가 안 함
- v0.8.19: `options.isWorkflowMode === true`가 우선이며, substring 감지는 기존 호환용 fallback으로만 남긴다

---

## §15 Batch workflow state + prompt builders (L3394–4005)

**목적.** 배치 run 객체 lifecycle, phase 실행기, prompt builder, GC, attempt_id, lease.

**주요 entry point.**
- `loadBatchRuns()`, `saveBatchRuns(runs, {skipGc})`
- `normalizeSaveBatchRunsOptions(opts)` — `skipGc === true`만 GC bypass로 인정
- `getActiveBatchRunId()`, `setActiveBatchRunId(runId)`
- `makeBatchRunId(params)` — `yyyyMMddHHmmssMMM-p{pid}-f{fid}-l{lid}-{rand4}`
- `makeAttemptId()` — phase별 echo check
- `persistBatchRun()`, `persistBatchRunDebounced()`
- `createBatchRunBase()`, `ensureBatchRun()`
- `setBatchStatus(status)`, `appendBatchLog(message, type)`
- `fetchCurrentPageSegments(run)`
- `fetchBatchNotes(expectedIds)` — `string_notes/` adaptive chunk + 현재 페이지 ID 필터 + `note.id` dedupe
- `normalizeBatchNotesChunkSize`, `isRetryableBatchNotesError`, `fetchBatchNotesChunk`, `mergeBatchNotes` — note 조회 청크/재시도/외부 연결 ID 무시 통계 helper
- `formatBatchSegmentList(run)` — batch 대상 세그먼트를 `SEGMENTS_TSV` 입력 블록으로 렌더링. opaque `seg.context` 숫자는 생략
- `fetchSavedResultSnapshot(storageStringId)` — `fetchOk` 플래그로 빈 칸과 조회 실패 구분
- `waitForExpectedBatchResult`, `waitForExpectedBatchResultWithStaleConfirm` — phase 결과 readback, `fetchOk` fail-closed, stale 확인 루프, raw-free shape diagnostics, validation 이전 구조 오류 분류
- `onBatchCollect()`, `onRunBatchPhase(phase)`, `onBatchRefetchResult()`, `onBatchReset()`
- `getWorkflowBasePrompt(phaseTag)` — slot → chat 폴백
- `getActiveCategories()` — Phase 1 결과 파싱
- `buildActiveCategoryGuidelinesBlock(activeIds, {checklistOnly})` — Phase 2/3 주입 (v0.7.46부터 Phase 3는 checklistOnly)
- `withBatchLock(fn)` — 전역 mutex
- `refreshCategoryTokenMeter()` — 토큰 미터 (v0.7.47)

**데이터 구조.**
```
run = {
  runId, projectId, fileId, languageId, page, pageSize, model, scope: 'current_page',
  status: 'idle'|'segment_fetching'|'phase{1|2|3}_{running|ready}'|'stale',
  segments, notesByStringId, storageStringId, initialStorageRaw, tbSummary,
  phase1: {raw, parsed: {groups: [...]}, validation, repair?} | null,
  phase2: {raw, parsed: {translations: [{id, t, gid}]}, validation, repair?} | null,
  phase3: {raw, parsed: {revisions: [{id, t|null, r, gid}]}, validation, repair?} | null,
  validations: {phase1?, phase2?, phase3?}, logs: [{at, type, message}], lastExpectedPhase, lastError,
  activeCategoryIds, activeCategoryMeta, createdAt, updatedAt,
  promptLog?: [...]  // verbose toggle ON 시 phase당 최근 3건
}
```

**주의사항.**
- batch run GC keep 수는 기본 10개이며 `STORAGE_TUNING.batchRunsLimit`로 조정 가능. active는 항상 유지
- `skipGc`는 restore/import/rollback처럼 전체 run 보존이 필요한 경로에서만 명시적으로 `true`로 전달한다
- v0.7.18 #4: persist 실패(quota) → throw / toast
- v0.7.33 #D7: attempt_id echo 검증
- v0.7.34 #D8: cross-tab lease + active hijack 방지
- v0.7.37 #D11: refetch/collect fail-closed + beforeunload lease 해제 + applied GC on overwrite
- v0.7.38 #D12: activeCategoryIds 추출
- v0.8.19: `activeCategoryMeta`는 `{catalogVersion, droppedIds}`로 unknown/future category ID drop을 추적한다
- v0.7.40: 카테고리 enable toggle 반영
- v0.7.42: verbose prompt log
- v0.7.43/44: phase 슬롯 + Frame
- v0.8.19: `getWorkflowBasePrompt`는 `getBatchPhaseFrame()`과 `getBatchPhasePromptDefault(slot)`을 통해 config-backed frame/default seed를 읽는다
- v0.7.46: 최종 검수 phase는 체크리스트만 주입하는 흐름이 들어왔다. v0.8.41 현재 이 흐름은 Phase 3 `checklistOnly:true`로 이어진다
- v0.8.15: `fetchBatchNotes`는 414/431/502/503/504 계열 실패에서 청크를 절반으로 줄여 같은 offset을 재시도한다. phase 결과 polling은 매 snapshot의 `fetchOk`를 검사하고, stale 판정은 짧은 확인 루프를 한 번 더 실행한다
- v0.8.32: 결과 polling 로그는 `phase=미확인`만 남기지 않고 `json=object`, `keys=...`, `translations=...`, `parse=...` 같은 구조 요약을 함께 남긴다. 현재 Phase 2 parsed 결과는 내부 JSON `phase:"phase2"` 계약을 따른다
- v0.8.33: `fetchBatchNotes`는 현재 페이지 expected ID만 저장하고 외부 연결 note ID 수를 로그에 남긴다. Phase 결과가 parse/freshness는 통과했지만 coverage extra-only로만 실패하면 작은 extra ID만 로컬 제거 후 같은 validator로 재검증한다
- v0.8.37: readback 결과가 `json=array`처럼 Phase JSON 객체가 아니면 `SAVED_RESULT_SHAPE_ERROR`로 빠르게 실패시키고, 사용자 표시 로그는 항상 `Phase 1/2/3` 라벨을 사용한다
- v0.8.34: `buildPhase*CompactPrompt()`의 입력 섹션은 `SEGMENTS_TSV`, `BATCH_TB_TSV`, `PHASE1_GROUPS_TSV`, `PHASE2_TRANSLATIONS_TSV`를 사용한다
- v0.8.38: Phase 결과를 저장하기 전 `tryNormalizeParsedEscapedControlTokens()`가 로컬 보정 가능한 escaped control token 문제를 먼저 정규화하고, 이후 기존 validator와 extra-only repair를 적용한다
- v0.8.35: 자동 보정으로 해결되지 않은 검증 실패는 batch sidebar의 진단 패널에서 Phase별 문제 ID/위치를 확인하고 리포트로 복사한다. 이 패널은 자동 수정이나 LLM 재호출을 수행하지 않는다
- v0.8.39: Phase 2/3 prompt 출력 계약은 strict JSON wrapper가 아니라 TSV다. `waitForExpectedBatchResult()`는 TSV readback의 `attempt_id` echo를 요구하지 않고, `parseBatchPhaseOutput()`이 만든 canonical JSON을 validator에 전달한다. Phase 1은 compact JSON 계약을 유지한다
- v0.8.41: 내부 tag/run field/validation key는 `phase1 / phase2 / phase3`, `run.phase1 / run.phase2 / run.phase3`, `validations.phase1 / validations.phase2 / validations.phase3`로 통일한다. legacy phase contract는 runtime 설명으로 사용하지 않는다.

---

## §16 모달 UI (L5517–7001)

**목적.** 모달 HTML 템플릿 + CSS. 4 메인 탭(채팅/배치/검토/로그). 탭 전환 인프라.

**원본 파일.**
- `sections/16-modal/01-template.js`
- `sections/16-modal/02-styles.js`
- `sections/16-modal/03-selects.js`

**주요 entry point.**
- `createModal()` (factory)
- `modalEl` (cached)
- `setMainTab(tabName)`, `requestReviewRender(reason)`
- 컨텐츠 렌더러: `renderChatHistory()`, `renderBatchRun()`, `renderReviewTable()`, `renderLogOutput()`

**주의사항.**
- review 탭 표는 숨은 상태에서 즉시 재렌더하지 않고 `reviewView.needsRender`로 지연한다
- 헤더 `tw-seg-info`는 좁은 모달에서 2줄 clamp로 접힌다
- v0.8.22: `manifest.json`에서 `../shared/ui-theme.js`를 chat 섹션보다 먼저 조립한다. `injectStyles()`는 `buildTmsUiThemeVars('#tms-workflow-modal')`를 사용해 공통 `--tms-ui-*` 변수를 주입하고, 기존 `--tw-*` 토큰은 `var(--tms-ui-*, fallback)` 브리지로 유지한다

---

## §17 이벤트 핸들러 (L7002–10229)

**목적.** `attachHandlers(el)`로 모달 모든 버튼/입력/탭 리스너 등록.

**원본 파일.**
- `sections/17-handlers/01-attach-handlers.js`
- `sections/17-handlers/02-review-controls.js`
- `sections/17-handlers/03-modal-interaction.js`
- `sections/17-handlers/04-batch-render.js`
- `sections/17-handlers/05-review-history.js`
- `sections/17-handlers/06-final-edit-and-review-apply.js`
- `sections/17-handlers/07-batch-actions.js`

**주요 entry point (대표).**
- 채팅: `onSend`, `onResetSession`, `onAdoptTranslation`, `onChatMessageAction`
- 배치: `onBatchCollect`, `onRunBatchPhase`, `onBatchRefetchResult`, `onBatchReset`
- Phase 실행 분해: `validateBatchPhaseStart`, `confirmBatchStorageOverwrite`, `confirmBatchOverridePreservation`, `prepareBatchPhaseRun`, `executeBatchPhaseTask`, `handleBatchPhaseSuccess`, `handleBatchPhaseFailure`
- 검토: `attachReviewTableHandlers`, `onReviewTableClick`, `onReviewTableKeydown`, `applyBatchAndRender`, `applyBatchTranslationsByIds`, `onReviewOverrideGc`, `onToggleFailedOnly`
- 토글: `toggleLsFlag`, 메인탭, compact mode, prompt log toggle, settings

**Phase 실행 helper 역할 (v0.8.2).**

| 함수 | 원본 파일 | 역할 |
|---|---|---|
| `validateBatchPhaseStart` | `sections/17-handlers/07-batch-actions.js` | 실행 중 상태, 수집 여부, phase 선행 조건 검사 |
| `confirmBatchStorageOverwrite` | `sections/17-handlers/07-batch-actions.js` | `storageStringId` 기존 내용 조회와 덮어쓰기 확인 |
| `confirmBatchOverridePreservation` | `sections/17-handlers/07-batch-actions.js` | 직접 수정 override가 있는 phase 재실행 확인 |
| `prepareBatchPhaseRun` | `sections/17-handlers/07-batch-actions.js` | 모델/상태/lastError를 실행 상태로 정리하고 persist |
| `executeBatchPhaseTask` | `sections/17-handlers/07-batch-actions.js` | prompt 생성, attempt_id, API 호출, polling, stale-confirm 결과 readback, validation |
| `handleBatchPhaseSuccess` | `sections/17-handlers/07-batch-actions.js` | 검증 결과 저장, 로그, 화면 갱신, 성공 toast |
| `handleBatchPhaseFailure` | `sections/17-handlers/07-batch-actions.js` | workflowCode를 상태로 매핑하고 실패 로그/화면/toast 처리 |

**Review/toggle helper 역할 (v0.8.3).**

| 함수 | 원본 파일 | 역할 |
|---|---|---|
| `toggleLsFlag` | `sections/17-handlers/01-attach-handlers.js` | localStorage 기반 ON/OFF 버튼의 dataset, label, `aria-pressed`, 후처리 콜백을 한 곳에서 갱신 |
| `applyBatchAndRender` | `sections/17-handlers/06-final-edit-and-review-apply.js` | 검토 적용 대상 ID를 계산하고 `applyBatchTranslationsByIds` 실행 후 배치/검토 화면을 함께 갱신 |
| `applyBatchTranslationsByIds` | `sections/17-handlers/06-final-edit-and-review-apply.js` | 지정된 stringId들의 최종 후보를 TMS textarea에 순차 주입하고 성공/실패 상태를 기록 |

**Review row helper 역할 (v0.8.4).**

| 함수 | 원본 파일 | 역할 |
|---|---|---|
| `attachReviewTableHandlers` | `sections/17-handlers/02-review-controls.js` | `.tw-review-table`의 click/keydown/change 이벤트를 named handler에 연결 |
| `onReviewTableClick` | `sections/17-handlers/02-review-controls.js` | warn chip, copy/apply/chat refine/edit/save/cancel/revert, row focus 클릭 액션을 위임 처리 |
| `onReviewTableKeydown` | `sections/17-handlers/02-review-controls.js` | review row 단축키 `ArrowUp/Down`, `E`, `A`, `C` 처리 |
| `onReviewTableSelectionChange` | `sections/17-handlers/02-review-controls.js` | select-all과 개별 선택 변경 후 선택 개수 상태 갱신 |
| `copyReviewFinalText` | `sections/17-handlers/02-review-controls.js` | 최종 후보 복사와 empty/copy 실패 toast 처리 |
| `handleReviewRevertFinal` | `sections/17-handlers/02-review-controls.js` | 직접 수정 되돌리기 confirm, override 삭제, 로그/렌더 갱신 |

더 자세한 위치 찾기 규칙은 [source-navigation.md](source-navigation.md)를 기준으로 한다.

**주의사항.**
- v0.8.3: compact mode / prompt log toggle은 `toggleLsFlag`를 통해 상태 표시와 저장 방식을 맞춘다.
- v0.8.3: 선택/전체/수정만 적용 버튼은 `applyBatchAndRender`를 통해 공통 후처리를 공유한다.
- v0.8.4: `attachHandlers`는 review table 세부 액션을 직접 알지 않고 `attachReviewTableHandlers`에 위임한다.
- v0.8.23: `invalidateReviewTablePendingChunks()`가 `renderReviewTable()` 시작 시 token과 `_pendingFlush`를 먼저 무효화해 early return 뒤 남은 async chunk가 stale row를 붙이지 못하게 한다.
- v0.8.27: `storePhaseResult()`는 Phase 1 성공 시 Phase 1 category collector를 사용해 group-only cats 출력도 활성 카테고리에 반영한다.
- v0.8.35: `renderBatchValidationPanel()`은 실패 validation이 있을 때 진단 카드와 `문제 ID 보기` / `검증 리포트 복사` / `로그에서 보기` 버튼을 표시한다. `buildBatchValidationDiagnostics()`는 Phase별 parsed output에서 ID 위치를 수집하고, `formatBatchValidationDiagnosticReport()`는 작업자 공유용 텍스트를 만든다.
- v0.8.36: `검증 절차 시작` 액션은 실패 Phase의 문제 ID를 펼치고, 진단 카드 안에 확인 절차를 표시하며, batch log에 절차 시작 기록을 남긴다. 이 액션은 자동 수정이나 LLM 재호출을 수행하지 않는다.
- v0.8.37: `buildBatchValidationDiagnosticsForRun()`은 validation 객체가 없어도 `run.lastPhaseIssue.kind === "saved_result_shape"`이면 저장본 구조 오류 카드를 만든다. 이 카드에도 같은 버튼들이 표시된다.
- v0.8.31: `computeAppliedStats()`는 review table과 같은 `getAppliedFromBatchTextState()`로 applied v2 signature를 비교한다. summary card와 review row의 drift 기준이 달라지면 안 된다.

---

## §18 모달 Show/Hide + 자동 감지 (L8067–8259)

**목적.** showModal/hideModal, modal-open maintenance, segment 자동 감지(storage tuning 기반 polling, epoch 가드), `loadSegmentInfo` race 가드.

**주요 entry point.**
- `showModal()` — `runModalOpenMaintenance()` → batch sync → render
- `runModalOpenMaintenance()` — schema/IDB restore는 userscript 세션당 1회, 손상 LS 격리/세션 prune은 하루 1회 cadence로 실행
- `hideModal()`
- `loadSegmentInfo(stringId)` — token+epoch race 가드
- `nextSegmentLifecycleToken(current)` / `nextSegmentWatcherEpoch()` — BigInt 기반 lifecycle token/epoch 갱신 helper
- `renderSegmentContext(seg, stringId)` — context panel HTML 조립 helper
- `startSegmentWatcher()`, `stopSegmentWatcher()`

**주의사항.**
- v0.7.22 #C1-P1-7: token+stringId stale 가드
- v0.7.29 #D3-P1-7: `currentSegment = null` 진입 초기화
- v0.8.11: `showModal()` 진입 maintenance에서 오래된 손상 LS 격리 키를 정리
- v0.8.13: 모달을 여러 번 열어도 schema/IDB/prune 유지보수를 매번 반복하지 않도록 캐시
- v0.8.14: segment watcher interval은 기본 500ms이며 `STORAGE_TUNING.segmentPollIntervalMs`로 조정 가능
- v0.8.21: segment watcher/load token은 BigInt helper로 갱신해 장기 실행 누적 위험을 제거한다
- v0.8.21: context panel HTML은 `renderSegmentContext`에 집중해 escapeHtml 누락 가능성을 줄인다
- watcher 폴링은 storage tuning 값이 너무 낮으면 페이지 부담이 커질 수 있다

---

## §19 채팅 흐름 (L8260–8646)

**목적.** 채팅 메시지 렌더, snapshot 가드 send, 인라인 액션, adopt.

**주요 entry point.**
- `renderChatHistory()` — batch_import source면 seed system 메시지 + runId 태그
- `appendMessage(role, content)`, `updateProgressMessage()`, `markChatResponseUnsaved()`, `updateAdoptButton()`
- `isModalOwnedNode(node)`, `isChatProgressMessageConnected(msgEl)` — 모달 detach 후 DOM 갱신 방지 helper
- `createChatRunIdTag(runId)`, `appendBatchSeedMessage(runId)` — batch seed 메시지와 runId tag를 DOM으로 구성
- `onSend()` — snapshot stringId/segment, API, result fetch, session save
- `onResetSession()`, `onAdoptTranslation()`
- `onChatMessageAction(e)` — 인라인 apply / override / copy

**채팅 진행 DOM helper 역할 (v0.8.10).**

| 함수 | 위치 | 역할 | 주요 상태/호출 | 실패 처리 |
|---|---:|---|---|---|
| `isModalOwnedNode` | `19-chat-flow.js` | 버튼/메시지 노드가 현재 모달에 아직 속하는지 확인 | `modalEl.contains(node)` | 모달 또는 노드가 없으면 `false` |
| `isChatProgressMessageConnected` | `19-chat-flow.js` | 진행 메시지가 여전히 표시 가능한 DOM인지 확인 | `isModalOwnedNode(progressMsg)` | detached면 `false` |
| `updateProgressMessage` | `19-chat-flow.js` | 진행 메시지 본문을 안전하게 교체 | `.tw-msg-content`, `isChatProgressMessageConnected` | detached/content 없음이면 갱신 생략 |
| `markChatResponseUnsaved` | `19-chat-flow.js` | AI 응답은 받았지만 세션 저장에 실패한 메시지를 비영속 상태로 표시 | `.tw-msg-unsaved`, `.tw-msg-unsaved-note` | detached면 표시 생략 |

**주의사항.**
- v0.7.18 #1: requestStringId/Segment snapshot (watcher 변경에도 안전)
- v0.7.22 #C1-P1-10: setSession 전 reload (수동 편집 보호)
- v0.7.29 #D3-P1-7: `currentSegment` null 후 onSend에서 segId vs requestStringId 재확인
- v0.7.32 #D6-P2-9: adopt/apply는 strict textarea 탐색
- v0.8.10: `onSend` await 도중 모달이 닫히면 진행/성공/오류 메시지와 전송 버튼 복구 DOM 갱신을 생략
- v0.8.12: `onSend` 진입 시 request segment id가 없으면 중단하고, 결과 readback은 `fetchActiveResultSnapshot.fetchOk`를 검사한다
- v0.8.21: batch seed runId tag는 `"시드됨"` 텍스트 검색 대신 DOM helper로 직접 붙인다
- v0.8.21: 인라인 action/adopt는 시작 시점의 `actionStringId`/`requestStringId` snapshot으로 세션과 textarea를 조회한다
- v0.8.25: user message 저장 실패는 입력값을 보존하고 API 호출 전 중단한다. AI 응답 저장 실패는 결과를 화면에 남기되 `markChatResponseUnsaved`로 새로고침 후 사라질 수 있음을 표시한다

---

## §20 설정 패널 (L8647–10138)

**목적.** 3-탭 overlay: 시스템 프롬프트 / 카테고리 가이드라인 / 워크스페이스(세션·run·override·IDB·activity·danger zone).

**원본 파일.**
- `sections/20-settings/01-shell-and-tabs.js`
- `sections/20-settings/02-phase-prompts.js`
- `sections/20-settings/03-category-guidelines.js`
- `sections/20-settings/04-system-prompts.js`
- `sections/20-settings/05-workspace.js`
- `sections/20-settings/06-export-import.js`

**주요 entry point.**
- `showSettingsPanel()` (overlay 생성 + `attachSettingsTabHandlers`, `attachWorkspaceHandlers` 경유 handler attach)
- `refreshSystemPrompts()`, `refreshPhasePromptSlots()`, `refreshCategoryGuidelines()`, `refreshWorkspaceUi()`
- `refreshCategoryTokenMeter()` (v0.7.47)
- 카테고리: search, single-expand 카드 그리드, inline editor (400ms debounce save)
- 워크스페이스: 세션 prune/clear, run GC, override GC, IDB 슬롯, backup/restore, export/import, 보관/성능 설정, danger zone (factory reset)

**System prompt helper 역할 (v0.8.7).**

| 함수 | 원본 파일 | 역할 | 주요 상태/호출 | 실패 처리 |
|---|---|---|---|---|
| `refreshSystemPrompts` | `04-system-prompts.js` | 프롬프트 목록과 편집 입력값을 현재 선택 기준으로 동기화 | `loadPrompts`, `getActivePromptId`, `attachSystemPromptListHandlers` | 현재 ID가 없으면 첫 번째 프롬프트로 fallback |
| `attachSystemPromptHandlers` | `04-system-prompts.js` | 닫기/새로 만들기/저장/삭제 버튼 handler 연결 | `.tw-btn-settings-*`, `onSettings*` handlers | 버튼이 없으면 해당 handler 연결 생략 |
| `attachSystemPromptListHandlers` | `04-system-prompts.js` | 목록 item click을 선택 helper로 위임 | `.tw-settings-list-item`, `selectSystemPromptForEdit` | item이 없으면 반복 없음 |
| `selectSystemPromptForEdit` | `04-system-prompts.js` | 선택한 프롬프트를 name/content 입력에 반영하고 active class 갱신 | `currentEditingId`, `nameInput`, `contentTextarea` | ID가 없으면 return |
| `onSettingsCloseClick` | `04-system-prompts.js` | overlay 닫기와 메인 prompt select 재렌더 | `overlay.remove`, `renderAllPromptSelects` | 별도 실패 처리 없음 |
| `onSettingsNewPromptClick` | `04-system-prompts.js` | 새 프롬프트 생성, 저장, 선택, focus | `loadPrompts`, `savePrompts`, `refreshSystemPrompts` | 저장 실패 처리는 기존 저장 helper 계약 유지 |
| `onSettingsSavePromptClick` | `04-system-prompts.js` | 현재 프롬프트 이름/본문 저장 | `currentEditingId`, `savePrompts`, `toast` | 대상 프롬프트가 없으면 조용히 return |
| `onSettingsDeletePromptClick` | `04-system-prompts.js` | 삭제 confirm과 활성 프롬프트 fallback 처리 | `twConfirm`, `setActivePromptId`, `renderAllPromptSelects` | 최소 1개 유지, confirm 취소 시 return |

**Category guideline helper 역할 (v0.8.6).**

| 함수 | 원본 파일 | 역할 | 주요 상태/호출 | 실패 처리 |
|---|---|---|---|---|
| `attachCategoryGuidelineHandlers` | `03-category-guidelines.js` | 카테고리 설정 UI의 카드/편집/툴바 handler 연결을 지휘 | `attachCategoryCardHandlers`, `attachCategoryExpandPanelHandlers`, `attachCategoryToolbarHandlers` | 세부 attach helper의 DOM 가드에 위임 |
| `attachCategoryToolbarHandlers` | `03-category-guidelines.js` | enable toggle, search, resize handler를 한 번만 연결 | `categoriesTab._toolbarBound`, `.tw-category-enable-toggle`, `.tw-category-search` | `categoriesTab`이 없거나 이미 연결됐으면 return |
| `onCategoryEnableToggleChange` | `03-category-guidelines.js` | 카테고리 주입 enable 저장과 LS 재동기화 | `saveCategoryGuidelinesEnabled`, `loadCategoryGuidelinesEnabled`, `logActivity`, `toast` | 저장 확인 실패 시 checkbox를 저장된 값으로 되돌림 |
| `onCategorySearchInput` | `03-category-guidelines.js` | 검색어 변경 후 목록 재렌더 | `refreshCategoryGuidelines` | 별도 실패 처리 없음 |
| `scheduleCategoryExpandPanelPosition` | `03-category-guidelines.js` | resize 뒤 확장 패널 위치 재계산 예약 | `requestAnimationFrame`, `positionCategoryExpandPanel` | list가 없으면 return |
| `attachCategoryCardHandlers` | `03-category-guidelines.js` | 카드 click handler 연결 | `.tw-category-card`, `onCategoryCardClick` | 카드 없음이면 반복 없음 |
| `onCategoryCardClick` | `03-category-guidelines.js` | 단일 카드 확장/닫기 토글과 빠른 연속 클릭 lock | `categoriesTab._categoryExpandLock`, `_expandedCategoryId`, `CATEGORY_ID_SET` | 잘못된 id면 return, lock은 `setTimeout`으로 해제 |
| `attachCategoryExpandPanelHandlers` | `03-category-guidelines.js` | 확장 패널 textarea 저장/blur/닫기 handler 연결 | `registerSettingsCommit`, `unregisterSettingsCommit`, `commitCategoryGuidelineEdit` | 패널 또는 textarea가 없으면 return |
| `commitCategoryGuidelineEdit` | `03-category-guidelines.js` | 카테고리 본문 저장과 길이/chip/토큰 미터 갱신 | `loadCategoryGuidelines`, `saveCategoryGuidelines`, `refreshCategoryTokenMeter` | 잘못된 category id면 return |
| `onCategoryExpandCloseClick` | `03-category-guidelines.js` | 확장 패널 닫기 | `_expandedCategoryId = null`, `refreshCategoryGuidelines` | `categoriesTab`이 없으면 return |

**Settings helper 역할 (v0.8.5).**

| 함수 | 현재 위치 | 역할 | 주요 상태/호출 | 실패 처리 |
|---|---:|---|---|---|
| `attachSettingsTabHandlers` | `01-shell-and-tabs.js` | 설정 탭 버튼 click 연결과 탭별 refresh callback 실행 | `.tw-settings-tab`, `refreshWorkspaceUi`, `refreshCategoryGuidelines`, `refreshPhasePromptSlots` | 콜백 내부 함수가 없으면 기존 가드로 무시 |
| `attachWorkspaceHandlers` | `05-workspace.js` | 워크스페이스 탭 handler 묶음 연결 | run/override/slot/activity/danger/session attach helper | 각 attach helper가 대상 DOM 없으면 return |
| `onWorkspaceRunsClick` | `05-workspace.js` | run refresh/prune/activate/export/delete 분기 | `pruneOldRuns`, `setActiveBatchRunId`, `onDeleteRun`, `downloadJson` | confirm 취소 또는 대상 없음이면 return |
| `onWorkspaceOverridesClick` | `05-workspace.js` | 고아 override 정리와 run별 override clear | `getWorkspaceStats`, `pruneOrphanOverrides`, `clearOverridesForRun` | 대상 없음/confirm 취소면 return |
| `onWorkspaceSlotsClick` | `05-workspace.js` | IDB 슬롯 snapshot/download/restore/partial restore | `readAllBackupSlots`, `createBackupNow`, `restoreFromBackupSlot` | 슬롯 없음, confirm 취소, restore 실패는 toast |
| `onWorkspaceActivityClick` | `05-workspace.js` | console log level과 activity refresh/clear 처리 | `LOG_LEVEL_RANK`, `refreshLogLevelButtons`, `clearActivityLog` | level invalid면 무시 |
| `onRunSessionsPopoverClick` | `05-workspace.js` | run별 연결 세션 popover 열기 | `.tw-btn-ws-run-sessions`, `openRunSessionsPopover` | disabled/대상 없음이면 return |
| `invalidateWorkspaceStatsCache` | `05-workspace.js` | 저장소 변경 뒤 workspace stats cache 무효화 | run/override/import/session/reset handler | reason 문자열을 verbose log에 남김 |
| `getCachedWorkspaceStats` | `05-workspace.js` | workspace stats와 session stats를 cache-first로 반환 | `getWorkspaceStats`, `getSessionStats`, `refreshSessionStats` | `{force:true}`면 새로 계산 |
| `refreshSessionStats(options)` | `05-workspace.js` | 저장 현황 카드 렌더 | `getCachedWorkspaceStats`, `.tw-stat-body` | stats 실패는 `refreshWorkspaceUi`에서 catch |
| `createVerifiedPreResetBackup` | `05-workspace.js` | reset 전에 IDB 사전 백업 성공을 확인 | `preActionBackup`, `toast` | 백업 실패 시 throw로 reset 중단 |
| `onWorkspaceDangerClick` | `05-workspace.js` | workspace/full reset confirm, 검증된 pre-backup, reset 실행 | `createVerifiedPreResetBackup`, `factoryResetWorkspace`, `syncBatchRunFromLs` | 실패 시 activity error + toast |
| `onSessionPruneClick` | `05-workspace.js` | TTL 만료 chat session 수동 정리 | `pruneExpiredSessions`, `refreshSessionStats` | 제거 대상 없으면 info toast |
| `attachStorageTuningHandlers` | `05-workspace.js` | 보관/성능 설정 save/reset 버튼 연결 | `saveStorageTuning`, `resetStorageTuning`, `refreshStorageTuningControls` | confirm 취소 또는 DOM 없음이면 return |
| `refreshStorageTuningControls` | `05-workspace.js` | tuning input/label/title을 현재 LS 값으로 동기화 | `loadStorageTuning`, `.tw-ws-tuning-section` | 섹션 없으면 return |

**주의사항.**
- v0.7.40: enable toggle UI
- v0.7.42: verbose prompt log toggle + 설명 toast
- v0.7.43: phase 슬롯 preview 버튼
- v0.7.47: 토큰 미터 (Phase 1/2/3 셀, 30k warn / 60k danger)
- v0.7.48: 단일 💬 배지 (chat/batch 분리 폐기)
- v0.8.6: 카테고리 카드/편집/툴바 handler는 `attachCategoryGuidelineHandlers`와 named helper로 분리
- v0.8.7: 시스템 프롬프트 목록/편집 버튼 handler는 `attachSystemPromptHandlers`와 named helper로 분리
- v0.8.20: 워크스페이스 stats는 탭 진입 시 cache를 재사용하고, run/override/session/import/reset 변경 직후에만 명시적으로 무효화/강제 갱신한다
- v0.8.20: danger reset은 `createVerifiedPreResetBackup` 성공 후에만 진행하며, 백업 실패 시 초기화하지 않는다

---

## §21 단축키 + 디버그 surface (L10139–10250)

**목적.** Alt+Z 토글, `window.tmsWorkflow` 안정 API, `window.tmsActivity`/`tmsLog` 디버그 surface (opt-in).

**주요 entry point.**
- 글로벌 keydown 리스너 — Alt+Z (`code === 'KeyZ'`)
- `HOTKEY_FOCUS_POLICIES` — Alt+Z 포커스 정책 A/B/C 문서화 상수
- `shouldHandleAltZForTarget(target)` — keydown 대상별 허용/차단 정책 판단 helper
- `window.tmsWorkflow.open() / close() / version` — 항상 노출
- 디버그 surface 게이트 (§2 `isDebugSurfaceEnabled({warn:true})`)에서만 노출:
  - `window.tmsWorkflow.getCurrentStringId()` 등
  - `window.tmsActivity.get()`, `window.tmsActivity.clear()`
  - `window.tmsLog(level)`
- 콘솔 banner — `[TMS Workflow v${SCRIPT_VERSION}]`

**주의사항.**
- v0.7.26 #C5-P1-18 → v0.7.36 #D10-P2: opt-out → opt-in 전환
- v0.8.10: `getDebugSurfaceSetting`/`isDebugSurfaceEnabled`를 테스트 export에 포함해 on/off/오타 분기를 고정
- v0.8.20: Alt+Z 포커스 정책은 A(모달 내부/일반 페이지 허용), B(INPUT/contentEditable 차단), C(TEXTAREA 허용)로 명시한다
- showModal 실패 시 `notifyModalOpenFailure()`가 toast와 Activity 로그로 보고
