# TMS API verification backlog

이 문서는 `TMS CAT 툴 API 레퍼런스`의 미검증 항목을 실제 실측 작업으로 바꾸기 위한 실행 백로그다.

## 기준 문서

- 공식 레퍼런스: [TMS CAT 툴 API 레퍼런스](TMS%20CAT%20툴%20API%20레퍼런스)
- chat API 사용 계약: [cat-tool-chat-api-contract.md](cat-tool-chat-api-contract.md)
- 추출 원본 보관: [source-notes/](source-notes/)
- 관련 코드: `src/cat-tool-chat/sections/04-api.js`, `05-batch-compact-helpers.js`, `15-batch-state.js`, `19-chat-flow.js`, `17-handlers/07-batch-actions.js`

공식 레퍼런스와 source note가 충돌하면 최신 실측 또는 현재 코드로 다시 확인한다. 서버 API 사실은 공식 레퍼런스를, `cat-tool-chat` 구현 계약은 chat API 사용 계약 문서를 우선한다.

## 공통 안전 규칙

| 규칙 | 이유 |
|---|---|
| 더미 세그먼트 또는 테스트 프로젝트에서 먼저 실행 | `prefix_prompt_tran/`, `results_active/`, `string_notes/`는 실제 번역 데이터를 바꿀 수 있음 |
| 실행 전 `active_result.result`와 `translator_type` 백업 | 결과 덮어쓰기 또는 출처 코드 변경 복구용 |
| task `SUCCESS`만 믿지 않고 `strings/?id=...` 재조회 | `task_results/`에는 본문이 없고, 저장 반영이 늦을 수 있음 |
| 재조회 시 이전 raw와 새 raw를 직접 비교 | 길이만 비교하면 stale raw 또는 동일 길이 변경을 놓칠 수 있음 |
| 실패/오염 사례는 source note로 보관 | 공식 레퍼런스에는 검증된 결론만 남기기 위함 |

## 실행 기록 양식

새 검증을 진행하면 `source-notes/`에 아래 형식으로 남긴다.

```markdown
# TMS API 검증 노트 - {ID} {주제}

> 날짜:
> 검증자:
> TMS URL:
> projectId / fileId / languageId:
> 대상 string_id:
> 모델:
> 관련 스크립트 버전:

## 목적

## 사전 백업
- active_result.result:
- translator_type:

## 요청
- endpoint:
- method:
- payload:

## 응답
- task_id:
- task_results:
- strings readback:

## 결론

## 레퍼런스 반영 필요
```

## 우선순위 1

### B-3 translator_type 전체 매핑

목표: `translator_type` 값이 어떤 저장 경로를 뜻하는지 확정한다.

준비:
- 테스트 세그먼트 1개
- 기존 번역문과 `translator_type` 백업
- 수동 저장, TM 적용, AI 번역, 번역 삭제를 각각 실행할 수 있는 UI 상태

절차:
1. `strings/?id=...`로 최초 `active_result`를 저장한다.
2. 수동으로 번역문을 입력하고 저장한 뒤 `translator_type`을 기록한다.
3. TM 적용 후 저장하고 다시 기록한다.
4. `gpt_translate/` 또는 `prefix_prompt_tran/` 결과 저장 후 기록한다.
5. 빈 값 저장 또는 `result_clear/` 후 `translator_type`을 기록한다.
6. `results_active/`로 원래 번역문과 원래 `translator_type`을 복원한다.

완료 기준:
- `null`, `1`, `2`, 기타 관찰값의 의미와 재현 조건이 표로 정리됨
- 복원 시 어떤 `translator_type`을 유지해야 하는지 권고가 생김

위험:
- 복원 시 `translator_type`을 잘못 넣으면 번역 출처가 바뀔 수 있음

### B-2-e T메뉴 AI指令 当前文件 페이로드

목표: AI指令의 파일 전체 모드가 어떤 payload를 보내는지 확인한다.

준비:
- 작은 테스트 파일
- 네트워크 로그 또는 API logger
- 실행 후 복원 가능한 더미 세그먼트

절차:
1. T메뉴에서 AI指令 当前文件 모드를 연다.
2. 고유 마커가 있는 짧은 prompt를 입력한다.
3. 요청 body를 캡처한다.
4. `file_id_list`, `string_id_list`, `language_id_list`, `is_associated`, `model` 유무를 기록한다.
5. task 완료 후 영향받은 세그먼트 범위를 확인한다.

완료 기준:
- 파일 모드가 `file_id_list`를 쓰는지, `string_id_list`를 생략하는지 확정
- 파일 전체 모드의 세그먼트 범위 산정 방식이 정리됨

위험:
- 파일 전체에 영향을 줄 수 있으므로 운영 파일에서 금지

### A-2 prefix_prompt_tran 배치 크기 한계

목표: 50개 이상 세그먼트에서 안정적인 batch 크기와 timeout 기준을 정한다.

준비:
- 50개, 100개 이상 세그먼트가 있는 테스트 파일
- 호출 전 storage string 백업
- prompt 길이별 샘플: 짧은 prompt, 20KB급 prompt

절차:
1. 50개 세그먼트로 `prefix_prompt_tran/`을 실행한다.
2. task 시간, polling 횟수, readback 성공률, stale raw 여부를 기록한다.
3. 100개 세그먼트로 반복한다.
4. prompt 길이를 늘려 같은 항목을 비교한다.
5. `pollTask`의 100초 timeout이 충분한지 판단한다.

완료 기준:
- 권장 batch size, timeout, retry/readback 정책이 문서화됨
- 25개 정상 확인 이후 50+ 안정성 여부가 확정됨

위험:
- 토큰 사용량과 대기 시간이 커질 수 있음

### A-4 AI指令과 note 자동 주입 관계

목표: `prefix_prompt_tran/`이 `string_notes/` 내용을 서버에서 자동 주입하는지 확인한다.

준비:
- note에 고유 마커가 있는 테스트 세그먼트
- prompt에는 해당 마커를 직접 쓰지 않는 대조군

절차:
1. note에 고유 마커를 넣거나 기존 고유 note가 있는 세그먼트를 고른다.
2. `prefix_prompt`에는 note 내용을 넣지 않고 모델에게 "제공된 모든 컨텍스트의 고유 마커를 보고하라"고 지시한다.
3. 응답에 note 마커가 나타나는지 확인한다.
4. 같은 세그먼트에서 prompt에 note를 수동 주입한 경우와 비교한다.

완료 기준:
- 서버 자동 note 주입 여부가 확정됨
- 스크립트가 note를 수동 주입해야 하는지 권고가 정리됨

위험:
- 모델 환각과 구분하기 위해 고유 마커를 사용해야 함

### B-5 task 에러 케이스

목표: `task_results/`의 실패 상태와 에러 구조를 확인한다.

준비:
- 테스트 프로젝트
- 안전한 invalid payload 후보
- 운영 세그먼트에 영향을 주지 않는 더미 ID

절차:
1. 잘못된 model, 빈 `string_id_list`, 잘못된 language id 중 안전한 후보를 고른다.
2. 요청이 즉시 4xx로 실패하는지, task가 만들어진 뒤 `FAILURE`로 떨어지는지 구분한다.
3. `status`, `result`, `traceback`, `code`, `message`를 기록한다.
4. 사용자 메시지에 그대로 노출해도 되는 정보와 마스킹할 정보를 분리한다.

완료 기준:
- `PENDING`, `FAILURE`, `RETRY`, `traceback` 관찰 여부가 정리됨
- `apiJson`과 `pollTask` 에러 메시지 정책 개선 필요 여부가 정리됨

위험:
- 잘못된 payload가 서버 로그나 데이터에 남을 수 있음

## 우선순위 2

| ID | 항목 | 다음 행동 | 완료 기준 |
|---|---|---|---|
| CTX-1 | `user_translate_configs/?k_type=ctx` 서버 사용 여부 | 문맥 의존 문장으로 ctx 값 변경 전후 `pre_tran/` 비교 | UI 저장값인지 서버 입력인지 결론 |
| IA-1 | `is_associated:true` 연관 세그먼트 주입 방식 | 주변 세그먼트 고유 마커 노출 여부 확인 | true일 때 추가 컨텍스트 범위 확정 |
| N-1 | `string_notes/` POST/DELETE | 테스트 note 생성/삭제 | 생성/삭제 endpoint와 payload 확정 |
| N-2 | `string_notes/?file=` | 작은 파일에서 timeout/502/정상 응답 비교 | 파일 단위 조회 사용 가능 여부 결론 |
| N-3 | note `col` 번호 매핑 | 프로젝트별 note sample 수집 | col 번호와 컬럼명 매핑표 작성 |
| B-4 | 谷歌翻译 엔드포인트 | Google translate UI 요청 캡처 | endpoint, payload, 저장 방식 확정 |

## 우선순위 3

| ID | 항목 | 다음 행동 | 완료 기준 |
|---|---|---|---|
| C-1 | 태그 포함 세그먼트 AI 번역 | tag/HTML 샘플 번역 | tag 보존 규칙 정리 |
| C-2 | `results_active.chat` 필드 | 저장 방식별 `chat` 배열 확인 | 활용 가능성 또는 미구현 결론 |
| C-3 | `results_history` 구조 | 검수 완료본 생성 후 조회 | 빈 배열이 아닌 조건과 schema 확정 |
| C-4 | polling/backoff 변형 | 장시간/실패 task 간격 기록 | 모든 task가 5초 고정인지 확인 |
| L-1 | 언어 ID 전체 매핑 | `langs/` 응답 수집 | 언어 ID 표 작성 |
| R-1 | `results/` 응답 샘플 | 검수 완료본 생성 후 조회 | `results/` schema 확정 |
| E-1 | `end_of` 필드 의미 | 그룹 경계 파일 비교 | 세그먼트 그룹 끝 마커 여부 확정 |

## 완료 처리 규칙

검증이 끝난 항목은 아래 순서로 정리한다.

1. source note를 `source-notes/`에 추가한다.
2. `TMS CAT 툴 API 레퍼런스` 본문에 검증된 결론만 반영한다.
3. 변경 이력에 날짜와 핵심 결론을 한 줄 추가한다.
4. 이 백로그에서 해당 항목을 제거하거나 완료 섹션으로 옮긴다.
