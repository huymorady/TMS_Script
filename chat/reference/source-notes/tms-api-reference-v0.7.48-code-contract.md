# TMS API 참조 (user-script 관찰 기반)

대상: `cat-tool-chat.user.js` v0.7.48 §4 (API 래퍼) + §5 (응답 정규화) 코드에서 역추출한 행동 계약.

> **주의 — 비공식 문서**
> 모든 항목은 user-script가 호출·관찰한 표면일 뿐이며 TMS 서버의 공식 스펙이 아니다.
> 미사용 endpoint, 옵션 파라미터, 에러 코드 enum은 다루지 않는다.
> 라인 번호는 v0.7.48 기준 (±10줄 표류 가능).

관련 문서: [architecture-overview.md](architecture-overview.md), [section-reference.md](section-reference.md), [known-issues.md](known-issues.md).

---

## 1. 인증·요청 헤더

| 항목 | 값 | 출처 |
|---|---|---|
| 쿠키 기반 세션 | `credentials: 'same-origin'` | §4 `apiJson` L630 |
| CSRF 토큰 | `X-CSRFToken: <cookie csrftoken>` | §2 `getCsrfToken` L245, §4 L632 |
| AJAX 마커 | `X-Requested-With: XMLHttpRequest` | §4 L633 |
| Content-Type (POST) | `application/json` | §4 L631 |

세션 만료 시 서버가 **JSON 대신 HTML(login redirect)** 을 반환하므로 §4는 `content-type` 검사를 먼저 한다 (L645–656). HTML 본문에 로그인 폼·CSRF·`登录`·`로그인` 등이 보이면 친화적 에러 메시지로 wrap.

## 2. URL 컨텍스트 파라미터

TMS UI는 hash router 기반이며 user-script가 의존하는 파라미터 (§2 `getUrlParams` L250):

```
#/translating?projectId=237&fileId=26179&languageId=27&page=1&pageSize=50&...
```

| 키 | 타입 | 용도 |
|---|---|---|
| `projectId` | int | path param `/projects/{projectId}/...` |
| `fileId` | int | strings/notes 쿼리 |
| `languageId` | int | strings/notes 쿼리 + `language_id_list` body |
| `page` / `pageSize` | int | 세그먼트 페이지네이션 (기본 50) |

`languageId`는 `parseRequiredInt`(엄격 정규식 `/^-?\d+$/`)로 검증 — `parseInt` 느슨 파싱이 `"123abc"`를 통과시키는 문제 회피 (v0.7.21 #B4).

---

## 3. 엔드포인트 카탈로그

### 3.1 `GET /api/translate/strings/`

**용도.** 단건 세그먼트 상세 또는 페이지 단위 세그먼트 리스트.

**호출 패턴.**
- 단건: `?id={stringId}&project={pid}&target_language={lid}&file={fid}` (§4 `fetchSegmentDetail` L671)
- 리스트: `?project={pid}&target_language={lid}&file={fid}&page={p}&page_size={ps}` (§15 `fetchCurrentPageSegments` L3741)

**응답 shape (3가지, §5 `normalizeSegmentListResponse` L797).**

| shape 태그 | 구조 | 사용 추정 |
|---|---|---|
| `data[]` | `{data: [...]}` | 단건 조회 (id 필터) |
| `data.items[]` | `{data: {items: [...], count, page, total_page}}` | 페이지네이션 응답 (variant A) |
| `data.results[]` | `{data: {results: [...]}}` | 페이지네이션 응답 (variant B) |

**세그먼트 객체 필드 (관찰분).**

| 필드 | 타입 | 비고 |
|---|---|---|
| `id` / `string_id` / `stringId` | int | id 키가 일관되지 않음 — §4 L676 `seg.id ?? seg.string_id ?? seg.stringId` |
| `active_result.result` | string | LLM 결과(또는 사용자 저장본). **이중 인코딩 아님** (단순 문자열) |
| 기타 | varies | source/target text, gid 등은 §15에서 위치별 사용 |

**Race / stale 가드.**
- 응답 `segId` 가 요청 `stringId`와 다르면 폐기 (§4 L678–682, v0.7.22 #C1-P0-2)
- 단건 조회는 `data[0]` 만 사용 — 멀티 매치 시 첫 항목 신뢰

### 3.2 `GET /api/translate/string_notes/`

**용도.** 세그먼트별 번역 메모/용어집/컨텍스트 노트.

**호출 패턴.** 반복 파라미터 형식 — `?strings=123&strings=456&...` (§15 `fetchBatchNotes` L3754).

**제약 — 운영 가정.**
- 반복 파라미터 형식만 지원 (배열 직렬화 변형은 미테스트)
- URL ~8KB 초과 시 서버 502 / 무응답 가능
- 100개 chunk (~1.6KB) 단위로 분할 호출 후 client-side merge
- `note.id` 기준 dedupe (한 노트가 여러 chunk의 stringId에 걸칠 수 있음)

**응답 shape.**

```
{
  data: [
    { id: <noteId>, strings: [<sid>, ...], col: <int>, content: <string> },
    ...
  ]
}
```

**소비 측 변환 (§15 L3766).**
- `notesByStringId[stringId] = [{col, content}, ...]` — `_id`는 dedupe 후 제거
- `col` 오름차순 정렬은 호출자 책임 (§15 `formatBatchSegmentList` L3804)

### 3.3 `POST /api/translate/projects/{projectId}/prefix_prompt_tran/`

**용도.** LLM 호출 시작. 동기 응답으로 task ID 반환 → polling으로 결과 수신.

**요청 body (§4 `callPrefixPromptTran` L685).**

```json
{
  "language_id_list": [<int>],
  "string_id_list": [<int>],
  "prefix_prompt": "<프롬프트 텍스트>",
  "is_associated": true,
  "model": "<모델 식별자>"
}
```

| 필드 | 타입 | 비고 |
|---|---|---|
| `language_id_list` | int[] | 단일 lid만 사용 (배열은 서버 contract) |
| `string_id_list` | int[] | chat=1개 / batch=현재 페이지 (≤50) |
| `prefix_prompt` | string | system + context + history + user 합본 (§14b) |
| `is_associated` | bool | 항상 true (의미 미확인) |
| `model` | string | UI에서 선택한 모델 식별자 |

**응답.**

```json
{ "data": { "task_id": "<uuid>" } }
```

### 3.4 `GET /api/translate/task_results/{taskId}/`

**용도.** 비동기 작업 polling.

**Polling 정책 (§4 `pollTask` L737).**
- 기본 간격: 5000ms (`interval`)
- 기본 최대 시도: 20회 (`maxAttempts`) → 총 100초 timeout
- 각 시도에서 `data.status` 확인

**응답.**

```json
{ "data": { "status": "STARTED|SUCCESS|FAILURE", "result": "<string>", "traceback": "<string?>" } }
```

| status | 의미 | 처리 |
|---|---|---|
| `STARTED` (외 비-종결) | 진행 중 | 다음 시도 |
| `SUCCESS` | 완료 | `data.data` 반환 |
| `FAILURE` | 실패 | `data.traceback`을 메시지로 throw |

**`result` 필드 — 이중 인코딩 JSON.**

`task_results.result`는 string이고, 그 안에 다시 JSON.stringify된 객체가 들어 있다 (§4 `parseTaskProgress` L716, 2026-04-23 레퍼런스 확정 주석).

```jsonc
// JSON.parse(data.result) →
{
  "TOTAL":   <int>,   // 전체 건수
  "SUCCESS": <int>,   // 성공 건수
  "FAILURE": <int>,   // 실패 건수
  "PROCESS": <int>    // 실시간 완료 카운터 (STARTED 중에도 채워짐)
}
```

**진행률 계산.** `PROCESS / TOTAL` (0–100%, §4 L723).

> **주의.** `prefix_prompt_tran` 결과 본문(LLM 응답)은 **task_results에 직접 들어오지 않는다**. polling이 SUCCESS로 끝난 뒤 §3.1로 세그먼트 상세를 다시 조회해 `active_result.result`를 읽어야 한다 (§4 `fetchActiveResult` L750, §15 `fetchSavedResultSnapshot` L3775).

---

## 4. 결과 회수 패턴 (LLM 호출 → 본문 수신)

```text
1. POST prefix_prompt_tran/         → task_id
2. loop: GET task_results/{task_id}/ until status === 'SUCCESS'
   - intermediate progress: parseTaskProgress(result) → {processed, total, percent}
3. GET strings/?id={storageStringId} → seg.active_result.result
   - fetchSavedResultSnapshot 은 {raw, segment, fetchOk} 반환
   - fetchOk=false (id mismatch / 빈 응답) ↔ raw='' (조회 OK + 빈 셀) 구분 필수
```

| 함수 | 위치 | 반환 |
|---|---|---|
| `callPrefixPromptTran` | §4 L685 | `task_id` |
| `pollTask` | §4 L737 | `data.data` (`{status, result, ...}`) |
| `parseTaskProgress` | §4 L716 | `{processed, total, percent, success, failure}` |
| `fetchActiveResult` | §4 L750 | string (단순 — fetchOk 분리 안 됨, chat 경로 전용) |
| `fetchSavedResultSnapshot` | §15 L3775 | `{raw, segment, fetchOk}` (배치 권장 경로, v0.7.33) |

**중요한 비대칭.**
- chat 경로(`fetchActiveResult`)는 `seg=null`을 빈 문자열로 평탄화 → fetch 실패와 빈 셀을 구분 못 함
- batch 경로(`fetchSavedResultSnapshot`)는 v0.7.33 (#D7-P1-3)에서 `fetchOk` 플래그 분리

---

## 5. 에러·실패 모드

| 시나리오 | §4 처리 | 사용자 메시지 |
|---|---|---|
| 응답 content-type ≠ JSON | 본문 mask + 로그인 패턴 검사 | `API 응답이 JSON이 아닙니다 [{status}] ... (로그인 세션 만료 가능성)` |
| `res.json()` 파싱 실패 | error.message mask | `API JSON 파싱 실패 [{status}]: ...` |
| `!res.ok` 또는 `data.result === false` | server message mask | `API 오류: {status} {masked message}` |
| polling timeout (20×5s = 100s) | throw | `폴링 시간 초과 (100초, 20회 시도)` |
| polling FAILURE | traceback 노출 | `작업 실패: {traceback}` |
| 응답 segId 불일치 | 결과 폐기 + dwarn | (silent — `null` 반환) |

**민감 정보 마스킹 (v0.7.7 #13).** 모든 에러 본문은 `maskSensitive`로 djb2 32-bit 해시 + 헤드 미리보기로 축약. verbose 모드에서만 원문 노출.

---

## 6. LLM 응답 sanitization (chat 경로 전용)

`active_result.result` 가 LLM 출력이므로 모델별 오염 패턴이 섞일 수 있다. §4 `sanitizeChatTranslation` (L756) 가 보수적으로 정리:

| 단계 | 패턴 |
|---|---|
| 1 | 양끝 코드펜스 ``` ``` ``` |
| 2 | 첫 줄의 `번역:`, `번역문:`, `번역 결과:` 라벨 |
| 3 | 양끝 마크다운 wrap: `**`, `*`, `__`, `_` (짝 일치 + 내부 같은 마커 없을 때) |
| 4 | 양끝 따옴표: `"` `'` `“ ”` `‘ ’` `「 」` `『 』` |

> **batch 결과(JSON 본문)에는 적용 금지** — chat 단일 세그먼트 경로 전용. JSON 추출은 §5의 별도 헬퍼가 담당.

---

## 7. ID 정규화 / 일관성

`normalizeId(id) → Number.isFinite(n) ? n : id` (§5 L834). 서버 응답에서 stringId가 string/int 혼용되므로 비교 전 정규화 필수.

`analyzeIdCoverage(expected, actual)` (§5 L838) — Set 기반 missing/extra/duplicates 분석. 배치 페이지 응답 검증에 사용.

---

## 8. 알려진 운영 상수 (실측)

| 상수 | 값 | 위치 | 비고 |
|---|---|---|---|
| `string_notes` chunk size | 100 | §15 L3753 | URL ~1.6KB 가정 |
| `pollTask` interval | 5000ms | §4 L737 | 호출 시 override 가능 |
| `pollTask` maxAttempts | 20 | §4 L737 | 합산 100s timeout |
| `BATCH_DEFAULT_PAGE_SIZE` | 50 | §1 (URL fallback) | TMS UI default 추정 |
| Segment watcher polling | 500ms | §18 | 모달 자동 감지 (API 아님) |

---

## 9. DOM 계약 (API와 함께 깨지면 적용 단계가 무너짐)

API와 별개지만 같은 TMS UI 변경에 영향 받음 — §6 textarea 탐색·주입.

| 항목 | 값 | 위험 |
|---|---|---|
| 세그먼트 셀 selector | `.string-item[data-key="stringItem{ID}"]` | TMS UI 마크업 변경 시 즉시 깨짐 |
| 번역 textarea placeholder | `请输入译文` (CN 하드코드) | 다국어 UI 미지원 (known-issues §6 L1428) |
| 값 주입 | `Object.getOwnPropertyDescriptor` native setter + `input/change/n-input` 3종 dispatch | Vue Naive UI 호환 |

---

## 10. 사용자 정의 시 권장 안전 가드

실제 다른 user-script나 도구로 같은 API를 부를 때 채택 가치 있는 것:

1. **content-type 우선 검사** — JSON 외에는 모두 에러 (로그인 만료 친화 메시지)
2. **응답 segId vs 요청 stringId 비교** — race / cross-response 차단
3. **`active_result.result` 별도 조회** — task_results는 progress만 들고, 본문은 strings 재조회
4. **fetchOk 분리** — `null` 응답과 빈 셀 구분
5. **민감 본문 마스킹** — 디폴트 djb2 해시 + 짧은 헤드 프리뷰
6. **string_notes 100개 chunk + note.id dedupe** — URL 길이 / chunk 경계 노트 중복 처리
7. **`task_results.result` 이중 디코딩** — 외층 JSON.parse 후 `result` 필드 다시 JSON.parse
8. **CSRF 쿠키 자동 추출** — `csrftoken` 쿠키 → `X-CSRFToken` 헤더
9. **URL hash router 기반 컨텍스트** — `#/translating?...`에서 `URLSearchParams` 추출
10. **엄격 int 검증** — URL param은 `parseInt` 대신 `/^-?\d+$/` 정규식 후 `parseInt`

---

## 11. 미확인 / 후속 조사 후보

- 다른 task type (`is_associated: false`, 모델별) 의 `result` 구조 차이
- `string_notes`의 `col` 필드 정의 (term/comment 구분?)
- 응답 `data.result === false` 시 동반 `code` enum
- pagination meta의 `count` vs `total_page` 정확한 의미 (서버 확인 필요)
- `prefix_prompt_tran` 동시성 제한 (현재 한 번에 한 task만 가정)
- attempt_id echo 패턴 (v0.7.33) — 서버가 echo 한다는 가정만 있고 응답 상의 정확한 필드명 미문서화
