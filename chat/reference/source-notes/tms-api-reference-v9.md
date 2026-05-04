# TMS API 레퍼런스 보강 (v9)

> **대상 본문**: `TMS_API_레퍼런스_v8.md`
> **수집 시점**: 2026-04-26 (v0.4.0 ~ v0.5.0 패치 시리즈)
> **수집 맥락**: 프로젝트 워크플로우 스크립트 (`cat-tool-chat.user.js`) 패치 1~4 작업 중 누적 관찰
> **상태**: 본문 v8에 미반영. 차기 통합 시 v9로 머지.
> **변경 항목**: 7개

본문 v8 이후 추가로 확인된 사항들을 변경 항목 단위로 정리합니다. 각 항목은 본문의 어느 섹션에 들어가야 하는지 → "📍 머지 위치"로 명시했습니다.

---

## 📦 변경 항목 1 — `prefix_prompt_tran/` 대형 배치 실측 추가

📍 **머지 위치**: §3.1 LLM 번역 → ② AI指令 (prefix_prompt_tran/) → "처리 속도 (실측)"

### 새 데이터

기존 v8에는 1개/9개 사례만 있었음. 이번 세션에서 25개 배치도 확인:

| 세그먼트 수 | prompt 길이 | 폴링 횟수 | 총 소요 | 세그먼트당 |
|---|---|---|---|---|
| 1 | 미상 | 1회 | ~5초 | ~5.0초 |
| 9 | 미상 | 4회 | ~20초 | ~2.2초 |
| **25 (신규)** | **17,813자** | **3회** | **~20초** | **~0.8초** |

### 함의

- 배치 크기가 커질수록 세그먼트당 처리 시간 **감소** (서버 내부 병렬화 효과)
- 25개에서 9개보다 더 빠른 건 LLM 단일 호출이 더 효율적이라서로 추정
- 배치 호출 시 폴링은 동일 5초 간격, 약 3회면 충분 (작업량과 무관하게 LLM 1회 호출 수준)

---

## 📦 변경 항목 2 — `prefix_prompt` 17KB 길이 정상 작동 (A-3 부분 해소)

📍 **머지 위치**: §3.1 LLM 번역 → ② AI指令 → "프롬프트 자유도" 또는 §검증된 동작 ⑱

### 기존 v8 기록

> 한계: 상한 미확정 (3KB+ 정상, 100KB급은 미테스트)

### 보강 데이터

이번 세션에서 **17,813자(약 17KB) prompt 정상 작동 실측**:
- 25 세그먼트 + v3.1 워크플로우 시스템 프롬프트 + TB 용어 46개 + 备注 100건 합산
- 정상 SUCCESS, 응답 길이 4,616자
- 서버에서 거부, 분할, 잘림 모두 없음

### TODO 갱신

- A-3 "prefix_prompt 길이 하드 제한" → **17KB까지 검증 완료, 50KB+ 미확정**
- 100KB급 테스트는 여전히 우선순위 낮음 (실용 범위 충분히 넘김)

---

## 📦 변경 항목 3 — `task_results.result` 진행률 키 4종 명확화

📍 **머지 위치**: §3.5 비동기 작업 → `task_results/{uuid}/` 응답 스키마

### 본문 v8 상태

PROCESS 필드가 실시간 진행률임은 확정됐으나, **응답 객체의 진행률 4개 키 전체** 의미는 분산 기록.

### 통합 정리

```json
{
  "data": {
    "status": "STARTED" | "SUCCESS" | "FAILURE",
    "result": "{\"TOTAL\": 21, \"SUCCESS\": 13, \"FAILURE\": 0, \"PROCESS\": 13}"
  }
}
```

`data.result`는 이중 인코딩된 JSON 문자열. 파싱 후:

| 키 | 의미 | 진행 중 변화 | 완료 시점 |
|---|---|---|---|
| `TOTAL` | 처리 대상 전체 수 | 고정 | 고정 |
| `PROCESS` | 처리된(완료된) 수 — **실시간 카운터** | 0→TOTAL 증가 | TOTAL과 일치 |
| `SUCCESS` | 처리에 성공한 수 | 0→TOTAL 증가 | 정상 시 TOTAL |
| `FAILURE` | 처리에 실패한 수 | 0 또는 증가 | 0 (정상) |

### 클라이언트 활용

```javascript
const inner = JSON.parse(data.result);
const progress = inner.PROCESS / inner.TOTAL;  // 0.0 ~ 1.0
const failed = inner.FAILURE > 0;
const finished = data.status === 'SUCCESS';
```

`SUCCESS`와 `PROCESS`가 거의 같이 움직이지만 의미는 다름:
- `PROCESS` = "끝난 수" (성공+실패 합)
- `SUCCESS` = "성공한 수"
- 따라서 `PROCESS = SUCCESS + FAILURE` 가 항상 성립

---

## 📦 변경 항목 4 — task SUCCESS 후 결과 저장 동기화 갭 (실측)

📍 **머지 위치**: §주의사항 & 함정 → 새 항목 추가

### 관찰 패턴

`prefix_prompt_tran/` task가 `SUCCESS`로 떨어진 직후, **클라이언트가 `strings/?id={id}`로 결과를 다시 읽어도 이전(또는 동일)한 응답이 일정 시간 반환됨**.

이번 세션 실측 사례:
- task SUCCESS: `08:26:06`
- 1차 결과 조회: `08:26:08` — 응답 받음, 길이 4616
- 2차 ~ 30차 (약 2분): **동일한 응답이 그대로 유지됨**

### 추정 원인

- task SUCCESS는 LLM 응답이 서버에 도착했다는 뜻
- 그러나 그 결과를 `string` 레코드의 `active_result`에 반영하는 후처리는 별도
- 짧은 비동기 갭 동안 클라이언트 조회는 **이전 또는 새 결과의 마지막 안정된 상태**를 반환

### 함의

- "task SUCCESS = 즉시 새 번역 조회 가능"이 아님
- 클라이언트가 새 결과를 신뢰성 있게 받으려면 **이전 raw와 비교하여 변경 여부 확인** 필요
- 단순 수치(`length`)만 비교하면 동일 길이 다른 내용도 stale로 오판 가능 → raw 문자열 직접 비교가 안전

### 클라이언트 패턴 (구현 참고)

스크립트에서 사용 중인 패턴:

```javascript
// previousRaw: task 호출 직전 active_result.result
// 폴링하며 새 raw가 previousRaw와 다른지 확인
async function waitForNewResult(stringId, previousRaw, maxAttempts = 30) {
    for (let i = 0; i < maxAttempts; i++) {
        await sleep(5000);
        const r = await fetch(`/api/translate/strings/?id=${stringId}&...`);
        const newRaw = r.data?.[0]?.active_result?.result || '';
        if (newRaw && newRaw !== previousRaw) return newRaw;
    }
    throw new Error('새 결과 도착 안 됨 (stale)');
}
```

stale로 분류해야 할 경우:
- 동일 raw가 30회 이상 반환됨
- task 직전 raw들 중 어느 것과도 일치 (재조회 시 stale 후보 다수 비교)

---

## 📦 변경 항목 5 — `strings/` 페이지 응답 구조 두 가지 (data 배열 vs data.items)

📍 **머지 위치**: §3.2 번역 저장/조회 → 세그먼트 목록 조회 (페이지)

### 관찰

`/api/translate/strings/?project={p}&file={f}&page={n}&page_size={ps}` 응답이 **두 가지 형태**로 관찰됨:

**형태 A**: `data`가 배열 직접
```json
{ "result": true, "code": "OK", "data": [ { "id": ... }, ... ] }
```

**형태 B**: `data.items`에 배열 + 메타
```json
{
  "result": true,
  "code": "OK",
  "data": {
    "items": [ { "id": ... }, ... ],
    "count": 25,
    "page": 1
  }
}
```

### 분기 조건 (추정)

- `page_size`나 페이지네이션 파라미터의 사용 여부
- 단일 ID 조회(`?id=...`)는 형태 A
- 페이지 단위 조회는 형태 B인 경우가 많음 (확정 아님)

### 클라이언트 권장 처리

```javascript
function extractItems(data) {
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.data?.items)) return data.data.items;
    return [];
}
```

### TODO

- 어떤 파라미터 조합이 형태 A vs 형태 B를 결정하는지 명확화 (지금은 양쪽 다 처리하는 것이 안전)

---

## 📦 변경 항목 6 — `string_notes/` 활용 패턴 (워크플로우 통합)

📍 **머지 위치**: §3.2 → ⑪ `string_notes/` (이미 v8에 추가됨, 추가 활용 정보 보강)

### 추가 관찰

현재 페이지 25개 세그먼트 → `string_notes/` 배치 조회 시 **100개 note 반환**.

해석:
- 세그먼트당 평균 4개 col이 채워져 있음
- VR-Batch 프로젝트 기준: col 1~5 + col 9가 빈번히 사용됨 (=6개 미만)
- 일부 세그먼트는 일부 col만 채워져 있어 평균이 낮아짐

### 응답 크기 가늠

- 25 세그먼트 × ~4 note = 100 note
- note 1개당 평균 ~150 byte (id, content, row, col, strings 배열, 타임스탬프)
- 총 응답 ~15 KB
- 100개 세그먼트 시 ~60 KB 예상

### 워크플로우 프롬프트 주입 영향

- 25 세그먼트 + 100 notes + TB 용어 46개 + v3.1 시스템 프롬프트 → 최종 prompt **17,813자**
- 이 중 note 부분은 약 5~6 KB 차지 추정
- prompt 효율 위해서는 **번역 무관 col(배치명, 담당자, Excel Key 등)을 분석 단계에서 제외**하는 것도 고려 가능

### 권장 구현 패턴

```javascript
// 노트 배치 조회 (반복 파라미터)
const noteUrl = '/api/translate/string_notes/?' +
                segmentIds.map(id => `strings=${id}`).join('&');
const notes = (await fetch(noteUrl).then(r => r.json())).data;

// 세그먼트별 그룹핑 (col 순서 정렬)
const byString = {};
for (const n of notes) {
    for (const sid of (n.strings || [])) {
        (byString[sid] ||= []).push({ col: n.col, content: n.content });
    }
}
for (const sid in byString) {
    byString[sid].sort((a, b) => a.col - b.col);
}
```

---

## 📦 변경 항목 7 — `prefix_prompt_tran/` 응답이 LLM JSON일 때의 클라이언트 처리

📍 **머지 위치**: §주의사항 & 함정 → 새 항목 추가

### 관찰

`prefix_prompt_tran/`은 응답을 **세그먼트의 번역 결과로 그대로 저장**함. 사용자가 prefix_prompt에서 "JSON으로 출력하라"고 지시한 경우, JSON 텍스트가 그대로 `active_result.result`에 들어감.

이때 응답 raw에는 다음과 같은 변형이 자주 섞여 있음:

| 변형 | 예 | 처리 |
|---|---|---|
| 코드 블록 래핑 | `` ```json\n{...}\n``` `` | 펜스 제거 |
| 단순 코드 블록 | `` ```\n{...}\n``` `` | 펜스 제거 |
| 본문 + 부가 설명 | `{...}\n\n위 분석에서...` | **JSON 본체만 추출 필요** |
| 다중 코드 블록 | `` ```json\n{...}\n```\n\n```json\n{...}\n``` `` | 첫 번째만 사용 |
| 트레일링 콤마 | `{ "a":1, }` | 표준 `JSON.parse`는 거부 |

### 권장 클라이언트 처리

```javascript
function extractJsonBody(raw) {
    let s = raw.trim();

    // 1) ```json 또는 ``` 펜스 제거
    s = s.replace(/^```(?:json)?\s*\n?/i, '').replace(/\n?```\s*$/i, '');

    // 2) 첫 번째 JSON 객체 끝 위치 탐지 (간단 brace counting)
    if (s.startsWith('{')) {
        let depth = 0;
        let inString = false;
        let escape = false;
        for (let i = 0; i < s.length; i++) {
            const ch = s[i];
            if (escape) { escape = false; continue; }
            if (ch === '\\') { escape = true; continue; }
            if (ch === '"') { inString = !inString; continue; }
            if (inString) continue;
            if (ch === '{') depth++;
            else if (ch === '}') {
                depth--;
                if (depth === 0) {
                    s = s.slice(0, i + 1);
                    break;
                }
            }
        }
    }

    return s.trim();
}
```

### 해당 시나리오

- v3.1 프로젝트 워크플로우 프롬프트
- AI에게 구조화된 응답을 요구하는 모든 사용자 지시
- 단순 번역 요청에는 해당 없음 (응답이 짧은 평문이라 펜스만 처리해도 충분)

### TODO 신규

- 트레일링 콤마/JS 스타일 객체를 허용하는 관용 파서(예: JSON5) 도입 여부 — 우선 표준 JSON으로 충분히 작동하면 미도입

---

## 📋 변경 이력 (v9 머지 시 추가용)

| 날짜 | 변경 내용 |
|---|---|
| 2026-04-26 | **v0.4.0~v0.5.0 패치 시리즈에서 누적 관찰 반영** (보강 항목 7개): (1) `prefix_prompt_tran/` 25개 배치 실측 (17KB prompt, ~20초 SUCCESS) — 세그먼트당 처리 시간이 배치 크기에 따라 감소함을 확인. (2) prompt 길이 17KB까지 정상 작동 — A-3 부분 해소. (3) `task_results.result`의 PROCESS/TOTAL/SUCCESS/FAILURE 4종 키 의미 통합 정리 (`PROCESS = SUCCESS + FAILURE`). (4) **task SUCCESS 후 결과 저장 동기화 갭 관찰** — task 완료 직후 strings 재조회가 한동안 동일 raw 반환. 클라이언트는 raw 동일성 비교 폴링으로 stale 감지 필수. (5) `/strings/?...page=` 응답 구조 두 가지 (data 배열 vs data.items 객체) 분기 처리 패턴. (6) `string_notes/` 응답 크기 가늠 (25 세그먼트 → 100 note ≈ 15KB) 및 워크플로우 prompt 효율 시사점. (7) `prefix_prompt_tran/` 응답이 LLM JSON일 때의 raw 변형(코드 펜스, 부가 설명, 다중 블록) 처리 패턴 — `extractJsonBody` 헬퍼 권장. |

---

## 🔗 본문(v8) 머지 가이드

이 보강 문서를 v8 본문에 머지할 때:

1. **변경 항목 1, 2** → §3.1 ② AI指令 섹션의 성능 표와 자유도 표에 추가
2. **변경 항목 3** → §3.5 비동기 작업의 task_results 응답 스키마에 키 의미 표 신설
3. **변경 항목 4** → §주의사항 & 함정 신규 항목 추가
4. **변경 항목 5** → §3.2 페이지 응답 처리 가이드 추가
5. **변경 항목 6** → §3.2 ⑪ `string_notes/` 섹션 후반에 통합 활용 패턴 추가
6. **변경 항목 7** → §주의사항 & 함정에 신규 항목 추가
7. **변경 이력** → 마지막 표에 한 행 추가

머지 후 본문 분량은 약 1500줄 → 1700줄 추정.