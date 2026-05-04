# TMS API 레퍼런스 — v5.0~v5.1 작업 정리

> 출처: cat-tool-tb v5.0 → v5.0.1 → v5.1 개발 과정에서 실측·검증된 사항
> 검증 환경: tms.skyunion.net, claude-sonnet-4-6 모델, projectId=46/77, languageId=27

---

## 1. 신규 검증된 엔드포인트

### 1.1 `POST /api/translate/projects/{projectId}/prefix_prompt_tran/`

**용도**: 자유 프롬프트 주입형 LLM 호출 (번역 엔드포인트로 위장된 일반 LLM 호출)

**페이로드**:
```json
{
  "language_id_list": [27],
  "string_id_list": [6220633],
  "prefix_prompt": "<자유 프롬프트 텍스트>",
  "is_associated": false,
  "model": "claude-sonnet-4-6"
}
```

**응답**:
```json
{
  "result": true,
  "code": "OK",
  "data": { "task_id": "ec2ac3b1-fbc9-4779-9135-5dec433987e5" }
}
```

**동작 특성**:
- 비동기 처리 → `task_id` 반환 → `task_results/`로 폴링
- 결과는 `string_id_list[i]`의 `active_result.result`에 저장됨 (덮어씀)
- `is_associated: false`여도 결과 저장 발생함 — **복원 필요**
- 단일 세그먼트 처리 시 폴링 1회(5초) 만에 SUCCESS 가능
- 다중 세그먼트는 약 9개당 20초

**프롬프트 길이 검증**:
- 실측 22,563자 정상 처리 (실측 1차 9,761자, 2차 22,563자 모두 안정)
- 멀티라인·마크다운 표·복잡한 지시 모두 작동
- `prefix_prompt`만으로 시스템 메시지 역할 가능

**모델 옵션**:
- `claude-sonnet-4-6` (마커 준수 우수, 응답 안정성 최고로 검증됨)
- `gpt-5.2-chat`
- `deepseek-v3`

---

### 1.2 `GET /api/translate/model_list/`

**용도**: 사용 가능한 LLM 모델 목록 조회

**응답 구조** (확정):
```json
{
  "result": true,
  "code": "OK",
  "message": "success",
  "data": ["claude-sonnet-4-6", "gpt-5.2-chat", "deepseek-v3"]
}
```

**중요**: `data`는 **단순 문자열 배열**. 객체 배열 아님.
잘못된 접근: `models[0].name` ❌
올바른 접근: `models[0]` ✅

---

### 1.3 `GET /api/translate/task_results/{task_id}/`

**용도**: 비동기 작업 폴링

**응답**:
```json
{
  "data": {
    "status": "STARTED" | "SUCCESS" | "FAILURE",
    "result": "{\"PROCESS\":1,\"TOTAL\":1}",
    "traceback": null
  }
}
```

**특성**:
- `result` 필드는 진행률 카운터를 담은 JSON 문자열 (파싱 필요)
- `STARTED` 상태에서는 `result`에 `{}` 또는 진행 카운터
- `SUCCESS`로 전환되면 실제 결과는 `string_id_list`의 세그먼트 `active_result.result`에서 조회
- `FAILURE` 시 `traceback` 필드에 에러 정보

---

### 1.4 `POST /api/translate/results_active/`

**용도**: 세그먼트 번역문 강제 저장 (복원·수정용)

**페이로드**:
```json
{
  "language": 27,
  "result": "원래 번역문",
  "translator_type": 1,
  "belong_to": 6220633
}
```

**필드 의미**:
- `language`: 언어 ID (정수)
- `result`: 저장할 번역문 텍스트
- `translator_type`: 번역 출처 타입 (아래 §2 참조)
- `belong_to`: 대상 세그먼트의 string_id

---

## 2. translator_type 코드값 — 신규 발견

기존 메모리에는 `2: AI번역`만 기록되어 있었으나, 실측에서 다음 값 관찰됨:

| 값 | 의미 (추정) |
|---|---|
| `1` | **수동 입력** 또는 **TM 적용** (실측에서 마지막 세그먼트가 이 값) |
| `2` | AI 번역 (기존 기록) |

향후 다른 값(`3`, `4` 등)도 발견 시 추가 검증 필요.

---

## 3. 서버 자동 주입 컨텍스트 (디버그 검증)

`prefix_prompt_tran/` 호출 시 LLM에 전달되는 컨텍스트의 정체:

### 서버가 자동으로 추가하는 것
- **`string_id_list[i]`의 원문 텍스트만** prefix_prompt 끝에 이어붙임

### 서버가 추가하지 **않는** 것 (확정됨)
- ❌ 시스템 메시지
- ❌ 번역가 역할 부여
- ❌ 언어 페어 정보 ("Translate from zh to ko" 같은 지시)
- ❌ TM (Translation Memory)
- ❌ 글로사리·TB 자동 주입
- ❌ 추가 user 메시지

### 의미
- **우리 prefix_prompt가 LLM이 받는 거의 모든 입력**
- 일반 목적 LLM 호출과 사실상 동일
- 단, 응답 결과가 `active_result.result`에 저장되는 부산물이 있음
- LLM이 prefix_prompt 끝의 자동 주입된 원문을 "응답해야 할 위치"로 오인할 수 있음 → 가드 필요

### 검증 방법
디버그 프롬프트에 고유 마커(`MARK_START` ~ `MARK_END`)를 두고, 마커 앞뒤에 무엇이 있는지 LLM에게 물어보면 노출됨.

---

## 4. URL 파라미터 패턴

웹 작업 화면의 hash:
```
#/translating?projectId=46&languageId=27&fileId=26490&page=1
```

추출 코드:
```javascript
const hash = location.hash;
const queryStart = hash.indexOf('?');
const params = new URLSearchParams(queryStart >= 0 ? hash.slice(queryStart + 1) : '');
// params.get('projectId'), params.get('languageId'), params.get('fileId')
```

---

## 5. CSRF 인증

- 쿠키명: `csrftoken`
- 헤더명: `X-CSRFToken`
- credentials: `same-origin`
- 추가 권장 헤더: `X-Requested-With: XMLHttpRequest`

표준 fetch wrapper:
```javascript
fetch(url, {
  credentials: 'same-origin',
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    'X-CSRFToken': document.cookie.match(/csrftoken=([^;]+)/)[1],
  },
});
```

---

## 6. DOM 패턴

### 세그먼트 식별
- 셀렉터: `.string-item`
- 속성: `data-key="{prefix}stringItem{string_id}"`
- string_id 추출 정규식: `/stringItem(\d+)/`

### 원문/번역문 추출
- 원문: `div.origin_string[data-type="origin_string"]`
- 번역문: `textarea.n-input__textarea-el`
- TB 스팬: `div.origin_string[data-type="origin_string"] span.vb[data-tooltip]`
  - 텍스트: 원문 용어
  - data-tooltip: TB 번역어

---

## 7. LLM 응답 안정성 (claude-sonnet-4-6 기준)

실측 검증 결과:
- 마커 기반 출력 강제 → 100% 준수 (3차 실측 모두 정확)
- JSON 스키마 강제 → 100% 준수
- 마크다운 코드블록 자동 회피 → 100% (방어 코드는 있지만 트리거 안 됨)
- "원문 무시" 지시 준수 → 명시적 가드 시 100%
- 환각 발생률 → 0% (실측 28건 중 0건)

`gpt-5.2-chat`, `deepseek-v3`는 별도 검증 미실시.

---

## 8. 결과가 저장되는 위치

`prefix_prompt_tran/` 호출 후:
- 각 `string_id_list[i]`마다 LLM 응답이 그 세그먼트의 `active_result.result`에 저장됨
- `active_result.translator_type` 도 변경됨 (값 미확인, 복원 시 원본 값 유지 권장)
- 단일 세그먼트 호출 시 다른 세그먼트는 영향 없음

조회 방법:
```
GET /api/translate/strings/?id={segId}&project={pid}&target_language={lid}&file={fid}
→ data[0].active_result.result
```

---

## 9. 실용 패턴 — Dummy 세그먼트 백업/복원

`prefix_prompt_tran/`을 검수 등 비번역 용도로 사용 시:

```javascript
// 1. 백업
const seg = await fetchSegment(lastSegId);
const backup = {
  segId: lastSegId,
  languageId: langId,
  result: seg.active_result?.result || '',
  translator_type: seg.active_result?.translator_type ?? 2,
};
sessionStorage.setItem('TMS_QA_BACKUP', JSON.stringify(backup));

// 2. 호출 + 폴링 + 결과 추출

// 3. 복원
await fetch('/api/translate/results_active/', {
  method: 'POST',
  headers: { ... },
  body: JSON.stringify({
    language: backup.languageId,
    result: backup.result,
    translator_type: backup.translator_type,
    belong_to: backup.segId,
  }),
});

// 4. 복원 검증
const segAfter = await fetchSegment(backup.segId);
if (segAfter.active_result.result !== backup.result) { /* 수동 복구 */ }
```

---

## 10. 호출 흔적 (운영 모니터링 가능 영역)

각 `prefix_prompt_tran/` 호출은:
- task_id 발급 (UUID v4)
- 모델별 토큰 사용량 추적 가능 (서버 측)
- 일반 번역 작업과 구별 안 되는 패턴 — 단, 호출량이 비정상적으로 많으면 감지 가능

---

## 11. 해결된 이슈

### `prefix_prompt` 필드 — 이전 미지원 → **현재 지원 확정**
기존 메모리에 "`pre_tran/`의 `prefix_prompt` 필드 미지원"으로 기록되어 있었으나, 이는 `pre_tran/` 엔드포인트에 한정된 사실이었음. **`prefix_prompt_tran/`** 엔드포인트는 별개로 자유 프롬프트 주입을 완전 지원함.

---

## 12. 미검증 영역 (향후 조사 가치)

- `is_associated: true`일 때의 동작 (연관 세그먼트가 LLM에 어떻게 전달되는지)
- 다른 모델(`gpt-5.2-chat`, `deepseek-v3`)의 응답 안정성
- 호출량 한도 (rate limit) 존재 여부
- `prefix_prompt_tran/`의 일일/월간 호출 제한
- 100개 이상 세그먼트 한 번에 호출 시 안정성 (이론상 가능, 실측 미실시)
- `string_id_list`에 빈 배열 또는 다른 프로젝트 세그먼트 ID 넣었을 때 동작