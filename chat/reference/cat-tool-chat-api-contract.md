# cat-tool-chat API 사용 계약

이 문서는 `cat-tool-chat` 스크립트가 TMS CAT API를 안전하게 호출하기 위해 지키는 클라이언트 쪽 계약을 정리한다.

## 문서 경계

| 문서 | 역할 |
|---|---|
| [TMS CAT 툴 API 레퍼런스](TMS%20CAT%20툴%20API%20레퍼런스) | 서버 API의 관찰된 엔드포인트, 응답 구조, 검증 상태 |
| 이 문서 | `cat-tool-chat`이 API 응답을 해석하고 보호하는 구현 계약 |
| [tms-api-verification-backlog.md](tms-api-verification-backlog.md) | 아직 실측이 필요한 항목과 안전한 검증 절차 |
| [source-notes/](source-notes/) | 통합 전 원본 노트 보관 |

근거 원본은 [source-notes/tms-api-reference-v0.7.48-code-contract.md](source-notes/tms-api-reference-v0.7.48-code-contract.md)이며, 현재 코드 위치는 아래 파일을 우선 본다.

| 코드 위치 | 주요 역할 |
|---|---|
| `src/cat-tool-chat/sections/04-api.js` | 공통 API 호출, JSON 응답 가드, 세그먼트 상세 조회 |
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | 배치 결과 JSON 추출, 세그먼트 목록 정규화 |
| `src/cat-tool-chat/sections/15-batch-state.js` | 배치 상태, 수집 세그먼트, 결과 스냅샷 보관 |
| `src/cat-tool-chat/sections/19-chat-flow.js` | 단건 채팅 번역 흐름과 결과 정리 |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | 배치 실행, task 폴링, 결과 재조회/검증 |

## 1. 공통 API 호출 계약

공통 API 호출은 TMS 세션 쿠키를 그대로 쓰는 같은 출처 요청을 전제로 한다.

| 항목 | 계약 |
|---|---|
| 인증 | `credentials: 'same-origin'` |
| 변이 요청 헤더 | `Content-Type: application/json`, `X-CSRFToken`, `X-Requested-With: XMLHttpRequest` |
| JSON 판별 | `content-type`이 `application/json` 또는 `+json`일 때만 JSON으로 파싱 |
| 비JSON 응답 | 로그인 HTML, CloudFront 오류, 서버 오류 페이지로 보고 명시적 API 오류 처리 |
| 오류 본문 | 원문 전체를 노출하지 않고 길이, 해시, 짧은 앞부분만 남김 |

비JSON 응답 본문에 `login`, `sign in`, `csrf`, `登录`, `로그인` 계열 문구가 있으면 세션 만료 가능성을 함께 표시한다. 이 규칙은 `res.json()`에서 나는 단순 문법 오류를 사용자에게 보여주지 않기 위한 방어선이다.

## 2. URL 컨텍스트 계약

현재 TMS 화면의 hash URL에서 `projectId`, `fileId`, `languageId`, `page`, `pageSize` 값을 읽는다. API 요청을 만들 때는 `languageId`를 `target_language` 쿼리로 넘긴다.

| 값 | 처리 |
|---|---|
| `projectId`, `fileId`, `languageId`, `stringId` | 정수 문자열인지 먼저 검증한 뒤 숫자로 변환 |
| `page` | 없거나 잘못되면 1로 fallback |
| `pageSize` / `page_size` | 없거나 잘못되면 `BATCH_DEFAULT_PAGE_SIZE`로 fallback |

`parseInt`만 단독으로 쓰면 `12abc` 같은 값도 12로 바뀔 수 있으므로, 정규식 검증 후 변환하는 쪽을 기준으로 둔다.

## 3. 세그먼트 상세 조회 계약

번역 결과의 정식 조회 위치는 `results/`가 아니라 `strings/?id=...` 응답의 `active_result.result`다.

조회 후에는 응답 세그먼트의 `id`, `string_id`, `stringId` 중 하나를 요청한 `stringId`와 비교한다. 값이 다르면 오래된 응답이나 다른 세그먼트 응답으로 보고 폐기한다.

| 함수 계열 | 반환 의미 |
|---|---|
| `fetchSegmentDetail` | 세그먼트 상세를 읽고 요청 ID와 응답 ID를 검증 |
| `fetchActiveResult` | 현재 `active_result.result` 문자열만 읽는 경량 조회 |
| `fetchSavedResultSnapshot` | `{raw, segment, fetchOk}` 형태로 조회 성공 여부까지 보존 |

`raw || ''`만 쓰면 "실제 빈 번역 칸"과 "조회 실패"가 모두 빈 문자열이 된다. 배치 경로는 `fetchOk`를 별도로 유지해 두 경우를 구분한다.

## 4. `prefix_prompt_tran/` 실행 계약

`cat-tool-chat`은 대화형/배치 번역 모두 `prefix_prompt_tran/`을 AI指令 실행 통로로 사용한다.

| 항목 | 계약 |
|---|---|
| 엔드포인트 | `POST /api/translate/projects/{project_id}/prefix_prompt_tran/` |
| 대상 | `string_id_list`, `language_id_list` |
| 저장 위치 | 대상 세그먼트의 `active_result.result` |
| 완료 확인 | 응답의 `task_id`로 `task_results/` 폴링 |
| 현재 기본값 | chat 스크립트에서는 `is_associated: true` 고정 사용 |

`task_results/`의 `SUCCESS`는 작업 완료 신호일 뿐, 번역 본문을 직접 담는 통로가 아니다. 본문은 task 완료 후 `strings/?id=...`로 다시 읽는다.

## 5. task 폴링 계약

`task_results/{uuid}/`는 약 5초 간격으로 조회한다.

| 값 | 의미 |
|---|---|
| `TOTAL` | 처리 대상 전체 수 |
| `PROCESS` | 현재까지 처리된 수 |
| `SUCCESS` | 성공한 수 |
| `FAILURE` | 실패한 수 |

기본 `pollTask` 설정은 최대 20회, 5초 간격, 총 100초 timeout이다. batch phase 실행은 긴 작업을 고려해 `BATCH_MAX_POLL_ATTEMPTS = 90`, `BATCH_POLL_INTERVAL_MS = 5000`으로 override한다.

task `SUCCESS` 이후 저장 반영은 별도 재조회로 확인한다. batch 경로는 `BATCH_RESULT_RETRY_ATTEMPTS = 30`, `BATCH_RESULT_RETRY_INTERVAL_MS = 2000`으로 `active_result.result`를 다시 읽고, 이전 raw와 `attempt_id`를 함께 비교한다.

진행률은 `PROCESS / TOTAL`, 성공률은 `SUCCESS / TOTAL`로 분리해서 표시한다.

## 6. 세그먼트 목록 정규화 계약

`strings/` 목록 조회는 서버 응답 형태가 흔들릴 수 있다. 클라이언트는 아래 세 형태를 모두 받아들인다.

| 응답 형태 | 처리 |
|---|---|
| `data: []` | `data`를 목록으로 사용 |
| `data.items: []` | `items`를 목록으로 사용 |
| `data.results: []` | `results`를 목록으로 사용 |

정규화 함수는 목록뿐 아니라 `shape`, `count`, `page`, `totalPage` 같은 메타도 함께 남긴다. 새 응답 형태가 발견되면 먼저 정규화 함수를 보강하고, API 레퍼런스에는 서버 응답 변형으로 기록한다.

## 7. `string_notes/` 조회 계약

세그먼트 노트는 반복 `strings=` 파라미터로 조회한다.

```text
GET /api/translate/string_notes/?strings=ID1&strings=ID2&strings=ID3
```

| 항목 | 계약 |
|---|---|
| 파라미터 | 쉼표 구분이 아니라 반복 `strings=` 사용 |
| 청크 크기 | 100개 ID 단위 |
| 중복 제거 | `note.id` 기준 |
| 내부 키 | UI/프롬프트에 넘기기 전 내부 `_id`는 제거 |

`?file=...` 방식은 불안정하게 관찰되었으므로 현재 구현 기본값으로 쓰지 않는다.

## 8. 출력 정리 계약

chat 단건 번역과 batch 구조화 응답은 정리 방식이 다르다.

| 경로 | 정리 방식 |
|---|---|
| chat 단건 번역 | `sanitizeChatTranslation`으로 코드 펜스, `번역:`, 양끝 마크다운/따옴표를 보수적으로 제거 |
| batch 구조화 응답 | `stripCodeFence`, `extractAllJsonCandidates`, `parseWorkflowJson`으로 phase 일치 JSON 후보를 골라 파싱 |

batch 결과는 JSON 원본일 수 있으므로 chat용 사니타이즈를 적용하지 않는다.

## 9. 코드 대조 기록

2026-05-05 기준 `src/cat-tool-chat/`와 대조한 결과다.

| 계약 | 코드 상태 | 비고 |
|---|---|---|
| 공통 API JSON/content-type 가드 | 일치 | `04-api.js`의 `apiJson` |
| URL/DOM ID 엄격 검증 | 보강 완료 | `fetchSegmentDetail`, `callPrefixPromptTran`에서 `projectId/fileId/languageId/stringId` 검증 |
| 세그먼트 ID 불일치 폐기 | 일치 | `fetchSegmentDetail` |
| `pollTask` 기본값 | 일치 | 기본 20회 x 5초 |
| batch phase 폴링 | 문서 보강 | batch는 90회 x 5초 override |
| `strings/` 목록 정규화 | 일치 | `normalizeSegmentListResponse`가 `data[]`, `data.items[]`, `data.results[]` 처리 |
| `string_notes/` 조회 | 일치 | `fetchBatchNotes`가 100개 chunk와 `note.id` dedupe 처리 |
| batch JSON 파싱 | 문서 보강 | 실제 함수명은 `parseWorkflowJson` 계열 |

## 10. 변경 시 점검 목록

API 호출 또는 결과 해석 코드를 바꾸면 아래를 함께 확인한다.

| 변경 영역 | 같이 볼 문서/코드 |
|---|---|
| 엔드포인트, 페이로드, 서버 응답 사실 | [TMS CAT 툴 API 레퍼런스](TMS%20CAT%20툴%20API%20레퍼런스) |
| API 래퍼, JSON 가드, 오류 마스킹 | `04-api.js`, 이 문서 1장 |
| 세그먼트 조회와 저장 확인 | `04-api.js`, `15-batch-state.js`, 이 문서 3장 |
| 배치 결과 정규화 | `05-batch-compact-helpers.js`, `07-batch-actions.js`, 이 문서 6~8장 |
| 미검증 가설 | [tms-api-verification-backlog.md](tms-api-verification-backlog.md) |

구현 계약이 바뀌면 이 문서를 먼저 갱신하고, 서버 API 사실이 새로 확인된 경우에만 API 레퍼런스도 함께 갱신한다.
