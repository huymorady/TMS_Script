# TMS_Script

**현재 권장 설치: [브라우저 통합 v2.5](https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-nara-review.user.js)** (`cat-nara-review.user.js`) — 기존 CAT 단축키와 나라 자동 검사를 하나로 통합한 기본 권장 스크립트(`@updateURL`/`@downloadURL` 자동 업데이트 지원). 로컬 수신기 없이 Tampermonkey 저장소에 세그먼트와 검사 결과를 보관하고 JSON/CSV로 내보낸다. **기존 분리 세트(`cat-tool-shortcuts.user.js` + `nara-speller-auto.user.js`)와 동시에 활성화하지 마세요.** [설치·내보내기 안내](docs/cat-nara-browser-review.md). 아래 로컬 수신기 v1.5 내용은 레거시/로컬 수신기 옵션 기록이다.


tms.skyunion.net 웹 CAT 툴용 Tampermonkey 단축키 스크립트 모음입니다.

마우스 우클릭 메뉴를 거쳐야 했던 반복 작업들을 키보드 단축키로 대체하여 번역 작업 효율을 높여줍니다.

---

## 스크립트 목록

| 파일 | 설명 |
|---|---|
| `cat-nara-review.user.js` | **[권장 기본 · v2.5]** CAT 단축키 + 나라 맞춤법 자동 검사/결과 기록 통합 스크립트 (자동 업데이트 지원) |
| `cat-tool-chat.user.js` | AI 번역 워크플로우 모달 (채팅/배치/검토) |
| `cat-tool-lookup.user.js` | 번역 조회 팝업 (마크다운 테이블 매칭) |
| `cat-tool-tb.user.js` | TB 도구 (용어 목록 추출 + 검수 + QA) |
| `cat-tool-shortcuts.user.js` | *(레거시 / 로컬 수신기 옵션)* 분리형 단축키 스크립트 — `cat-nara-review.user.js`와 동시 활성화 금지 |
| `nara-speller-auto.user.js` | *(레거시 / 로컬 수신기 옵션)* 분리형 나라 맞춤법 검사기 보조 스크립트 — `cat-nara-review.user.js`와 동시 활성화 금지 |
| `tms-api-logger-debug.user.js` | TMS API 호출 확인용 디버그 로거 |

---

## 설치 방법

### 사전 준비

1. Chrome 브라우저에 [Tampermonkey](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo) 확장 프로그램을 설치합니다.
2. Chrome 퍼즐 아이콘 → Tampermonkey → **"이 사이트에서 데이터 읽기 및 변경 가능"**이 허용되어 있는지 확인합니다.

### 스크립트 설치

아래 링크를 브라우저에서 열면 Tampermonkey 설치 화면이 자동으로 나타납니다.

- **권장 통합본 (CAT 단축키 + 나라 검사, v2.5)**: [cat-nara-review.user.js](https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-nara-review.user.js) *(자동 업데이트 지원)*
- **AI 번역 워크플로우**: [cat-tool-chat.user.js](https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-chat.user.js)
- **번역 조회 팝업**: [cat-tool-lookup.user.js](https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-lookup.user.js)
- **TB 도구**: [cat-tool-tb.user.js](https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-tb.user.js)
- **API 디버그 로거**: [tms-api-logger-debug.user.js](https://raw.githubusercontent.com/huymorady/TMS_Script/main/tms-api-logger-debug.user.js)

> **레거시 / 로컬 수신기 옵션 (통합본과 동시 활성화 금지)**:
> 로컬 수신기(`tools/nara-review-cli.js`) 연동이 꼭 필요할 때만 아래 분리 세트를 사용하고, `cat-nara-review.user.js`는 비활성화하세요.
> - **분리형 단축키**: [cat-tool-shortcuts.user.js](https://raw.githubusercontent.com/huymorady/TMS_Script/main/cat-tool-shortcuts.user.js)
> - **분리형 맞춤법 검사기 보조**: [nara-speller-auto.user.js](https://raw.githubusercontent.com/huymorady/TMS_Script/main/nara-speller-auto.user.js)

### 업데이트

스크립트에 `@updateURL`이 설정되어 있어 Tampermonkey가 자동으로 업데이트를 감지합니다. 즉시 업데이트가 필요하면 Tampermonkey 대시보드 → 해당 스크립트 → 설정 탭 → **"업데이트 확인"**을 클릭하세요.

---

## 단축키 총 정리

### 메인 단축키 스크립트

#### TB 추가 — `Alt + ``

원문 텍스트를 드래그한 상태에서 사용합니다.

- 우클릭 메뉴의 "添加术语表"를 자동으로 실행하여 TB 추가 팝업을 엽니다.
- 팝업의 세 필드가 자동으로 채워집니다:
  - **术语备注** → `용어` (고정, 필요 시 수정 가능)
  - **Chinese Simplified** → 드래그한 원문 (사이트 오류로 빈칸일 때도 자동 보완)
  - **Korean** → 같은 행의 번역문 (입력되어 있는 경우)

#### TM 검색 — `Alt + 1` (드래그 상태)

- **원문에서 드래그** → 全局搜索 탭에서 `zh-Hans->ko` 방향으로 검색
- **번역문에서 드래그** → 全局搜索 탭에서 `ko->zh-Hans` 방향으로 자동 전환 후 검색
- 검색어가 자동 입력되고 검색 버튼까지 클릭됩니다.

#### 사전 검색 — `Alt + 2~4` (드래그 상태)

원문 또는 번역문에서 텍스트를 드래그한 상태에서 사용합니다.

- `Alt + 2` → 네이버 중국어 사전 검색
- `Alt + 3` → 네이버 영어 사전 검색
- `Alt + 4` → 네이버 한국어 사전 검색

#### CAT 목록 TM 적용 — `Alt + 1~6` (드래그 없이)

번역 입력창에 포커스된 상태에서 텍스트 드래그 없이 사용합니다.

- 오른쪽 CAT 목록의 N번째 항목의 체크(✓) 버튼을 클릭합니다.
- `Alt+1`은 1번(최상위 매치), `Alt+2`는 2번, 최대 6번까지 지원합니다.

#### 태그 삽입 — `Alt + T`

번역 입력창에 포커스된 상태에서 사용합니다.

- 같은 행의 원문에서 태그를 자동으로 추출하여, 누를 때마다 원문 순서대로 하나씩 커서 위치에 삽입합니다.
- 다른 세그먼트로 이동하면 자동으로 리셋됩니다.
- 번역문에 이미 존재하는 태그는 건너뛰고 다음 태그로 넘어갑니다.
- 지원 태그 형식: `{0}`, `{text1}`, `{player_name}`, `%s`, `%d`, `%1$s`, `<br/>`, `<color=red>`, `</color>`, `\n`, `[color=#FF0000]` 등

#### 맞춤법 검사 — `Alt + S` / `Alt + Shift + S`

- `Alt + S` → 현재 세그먼트의 번역문을 클립보드에 복사하고, 나라 맞춤법 검사기를 새 탭으로 엽니다.
- `Alt + Shift + S` → 전체 세그먼트의 번역문을 줄바꿈으로 합쳐서 클립보드에 복사하고, 맞춤법 검사기를 엽니다.
- `nara-speller-auto.user.js`가 설치되어 있으면 자동으로 붙여넣기 + 검사 실행까지 진행됩니다.

#### 저장 개선 — `Ctrl + Enter`

- IME(한국어 입력기) 조합 중인 마지막 글자를 확정한 뒤 저장합니다. 마지막 글자가 잘리는 버그를 방지합니다.
- 각 줄 끝의 불필요한 공백(스페이스)을 자동으로 제거합니다.

#### 도움말 — `Alt + H`

- 모든 스크립트의 단축키를 한눈에 볼 수 있는 도움말 팝업을 엽니다.

---

### 번역 조회 스크립트

#### 팝업 열기/닫기 — `Alt + Q`

- 마크다운 테이블 데이터를 붙여넣고 파싱하면 원문-번역문 매칭 데이터가 저장됩니다.
- 헤더에 "원문"과 "번역문" 열 이름이 있어야 자동으로 해당 열을 감지합니다.
- 여러 번 붙여넣기해서 데이터를 누적할 수 있습니다.
- `sessionStorage`를 사용하여 새로고침해도 데이터가 유지됩니다. 탭을 닫으면 자동 삭제됩니다.

#### 현재 세그먼트 매칭 삽입 — `Alt + W`

- 현재 포커스된 세그먼트의 원문을 저장된 데이터에서 찾아 번역문을 자동 삽입합니다.
- `<br>` ↔ 줄바꿈 변환에 대응하는 정규화 매칭을 지원합니다.
- 삽입 시 번역문의 `<br>`은 실제 줄바꿈(`\n`)으로 변환됩니다.

#### 현재 로드된 세그먼트 초안 저장·삽입 — `Alt + Shift + W`

- v3.5.1: 단건 조회의 `target_language_id`와 목록의 `target_language`를 모두 검증합니다. 두 필드가 함께 있으면 값이 일치해야 하며, 범위 필드 누락·충돌은 계속 차단합니다. 실제 TMS 단건 GET에 수정된 조회 함수를 실행해 통과를 확인했고, 회귀 11개 시나리오 및 전체 79개 테스트를 통과했습니다.
- v3.5부터 화면에 넣는 것과 함께 **서버 초안도 저장**합니다. TMS의 다중 저장은 일부 경로에서 ID만 전송하므로, 화면에만 있는 값은 목록 갱신 시 사라질 수 있습니다.
- 같은 행의 원문과 `.editContainer` 번역칸만 연결합니다. 메모/보조 입력, 기존 번역, 편집 불가·모호한 행은 제외합니다.
- 각 대상의 서버 원문·프로젝트·파일·언어·현재 번역을 먼저 확인합니다. 서버에 다른 번역이 있으면 덮어쓰지 않고 충돌로 표시합니다.
- 포커스 이동이나 blur 대신 네이티브 blur와 같은 `results_active/` 초안 API를 사용합니다. 다시 조회해서 저장값을 확인한 뒤 화면에 반영합니다. 검수/QA·확정 저장은 별도입니다.
- 순차 처리하며 진행 건수를 표시합니다. 작업 중에는 페이지 이동·다른 편집·다중 저장을 기다려 주세요. 재조회 실패나 인증 오류는 즉시 중단하고, 불확실한 쓰기를 자동 재시도하지 않습니다. 중단 전 이미 확인된 초안은 남습니다.
- 서버의 조건부 쓰기 계약이 확인되지 않아, 조회와 저장 사이의 다른 사용자의 동시 수정까지 원자적으로 방지하지는 못합니다.
- 격리 Chromium 회귀: 100행+메모/보조 칸, 기존값 보존, 구조/편집 가능 여부, 재렌더링, 중복 실행, 줄바꿈, 서버 갱신 후 유지, 서버 충돌, 인증 실패, 저장 재조회 불일치를 검사합니다. API는 이 테스트에서 모의 서버입니다. 실제 TMS 내용을 변경하는 검증은 수행하지 않았습니다.
- `node --test tools/cat-tool-lookup-bulk.tests.js` (`npm run verify`에 포함). Chromium이 없으면 건너뛰며 `TMS_TEST_BROWSER`로 경로를 지정할 수 있습니다.

---

### TB 도구 스크립트

#### TB 도구 팝업 열기/닫기 — `Alt + B`

팝업에는 두 개의 탭이 있습니다.

**목록 탭**
- 현재 파일의 모든 세그먼트에서 TB 용어를 자동 추출합니다.
- 원문 기준 정렬된 테이블로 표시됩니다.
- 📋 버튼으로 탭 구분 형식으로 클립보드 복사 (엑셀 붙여넣기 가능)

**검수 탭**
- 각 세그먼트의 번역문에 TB 번역어가 올바르게 반영되었는지 검사합니다.
- 미반영 항목을 세그먼트 번호, 원문 용어, TB 번역어와 함께 표시합니다.
- 항목 클릭 시:
  - 해당 세그먼트로 자동 스크롤 이동 + 번역 입력창 포커스
  - TB 번역어를 클립보드에 자동 복사 → `Ctrl+V`로 바로 붙여넣기 가능
- 📋 버튼으로 검수 결과를 클립보드에 복사

---

## 단축키 요약 테이블

| 단축키 | 조건 | 기능 |
|---|---|---|
| `Alt + `` | 드래그 필수 | TB 추가 (비고/원문/번역문 자동 입력) |
| `Alt + 1` | 드래그 O | TM 검색 (원문: zh→ko / 번역문: ko→zh) |
| `Alt + 2` | 드래그 O | 네이버 중국어 사전 검색 |
| `Alt + 3` | 드래그 O | 네이버 영어 사전 검색 |
| `Alt + 4` | 드래그 O | 네이버 한국어 사전 검색 |
| `Alt + 1~6` | 드래그 X | CAT 목록 N번 체크 |
| `Alt + T` | 입력창 포커스 | 원문 태그 순서대로 삽입 |
| `Alt + S` | 입력창 포커스 | 현재 세그먼트 맞춤법 검사 |
| `Alt + Shift + S` | - | 전체 세그먼트 맞춤법 검사 |
| `Ctrl + Enter` | 입력창 포커스 | IME 확정 + 줄 끝 공백 제거 후 저장 |
| `Alt + H` | - | 단축키 도움말 |
| `Alt + Q` | - | 번역 조회 팝업 열기/닫기 |
| `Alt + W` | 입력창 포커스 | 현재 세그먼트 매칭 삽입 |
| `Alt + Shift + W` | - | 현재 로드된 세그먼트 일괄 매칭 삽입 |
| `Alt + B` | - | TB 도구 팝업 열기/닫기 |

---

## 팝업 공통 기능

모든 팝업(번역 조회, TB 도구, 도움말)에 공통으로 적용됩니다.

- **헤더 제목 클릭** → 접기/펼치기 (헤더만 남기고 본문 숨김)
- **헤더 드래그** → 팝업 위치 자유 이동
- **✕ 버튼** → 팝업 닫기

---

## 기술 정보

- **캡처 단계 이벤트 처리**: 웹 CAT 툴이 키 이벤트를 가로채지 못하도록 캡처 단계(`addEventListener`의 세 번째 인자 `true`)에서 먼저 실행됩니다.
- **`@run-at document-start`**: 메인 단축키 스크립트는 페이지 스크립트보다 먼저 로드되어 안정적으로 동작합니다.
- **Vue/React 반응성 대응**: `nativeSetter`를 사용하여 프레임워크가 값 변경을 인식하도록 합니다.
- **sessionStorage**: 번역 조회 데이터는 새로고침 시 유지되며, 탭 닫기 시 자동 삭제됩니다.
- **자동 업데이트**: `@updateURL` / `@downloadURL`이 GitHub Raw URL로 설정되어 있어, `@version`을 올려 push하면 Tampermonkey가 자동으로 업데이트를 감지합니다.
- **전체 스크립트 관리 기준**: 헤더, 버전 로그, 검증 명령, 분리 기준은 `docs/scripts-inventory.md`에서 관리합니다.
- **AI 번역 워크플로우 개발 문서**: `cat-tool-chat.user.js` 관련 문서와 참고 자료는 `chat/` 허브에 모아둡니다.
- **API 디버그 로거**: `tms-api-logger-debug.user.js`는 API 조사 때만 설치합니다. 콘솔에서 `window.tmsLogs.last()`, `window.tmsLogs.find("keyword")`, `window.tmsLogs.clear()`를 사용할 수 있습니다.

---

## 문제 해결

**스크립트가 동작하지 않는 경우**

1. Tampermonkey 아이콘에 숫자가 표시되는지 확인합니다. 표시되지 않으면 Chrome 확장 프로그램 권한 설정에서 Tampermonkey의 사이트 접근을 허용해 주세요.
2. F12 → 콘솔 탭에서 `[CAT 단축키]`, `[번역 조회]`, `[TB 도구]`, `[TMS-LOG]`로 시작하는 로그 메시지가 있는지 확인합니다.

**맞춤법 검사기에서 자동 붙여넣기가 안 되는 경우**

- TMS의 `Alt+S`로 연 주소에 `?auto=true`가 있어야 자동 실행됩니다.
- v1.4는 탭 활성화와 입력창 준비를 기다린 뒤 클립보드를 읽습니다. 브라우저가 클립보드 접근 권한을 요청하면 허용해 주세요.
- 실패하면 왼쪽 아래 `자동검사 v1.4` 안내와 `붙여넣고 검사` 버튼이 나타납니다. 클립보드 권한을 허용한 뒤 버튼으로 재시도하거나 직접 Ctrl+V로 붙여넣을 수 있습니다.
- `?auto=true`인데 안내도 실행도 없다면 Tampermonkey에서 이 스크립트의 활성화, 설치 버전, 나라 사이트 접근 권한을 확인하세요.
- 2026-11-05: 준비 시간 초과의 무한 대기, 비활성 탭에서의 클립보드 읽기, 고정 지연 뒤 비활성 검사 버튼 클릭을 보완했습니다. 실제 배포 파일을 실행하는 회귀 테스트 5개를 포함해 `npm run verify` 통과. 실제 사이트의 입력/검사 동작은 확인했으나 사용자 브라우저에 설치된 스크립트와 클립보드 권한을 포함한 전체 흐름은 별도 확인이 필요합니다.
- 2026-11-05 v1.4: 첫 로딩의 입력값 초기화/입력창 교체/늦은 이벤트 연결 시 제한 시간 안에서 값을 재입력합니다. 직접 수정한 내용은 보호하고, Windows CRLF를 textarea의 LF와 맞춰 비교합니다. v1.3에서 재현 테스트 4개 실패를 확인한 뒤 수정했습니다. 자동 검사 회귀 11개 포함 `verify` 90개 및 `test:local` 347개 통과. 실제 나라 사이트에 수정 배포본을 실행하여 시험 문장 `조아요 → 좋아요` 결과 화면을 확인했습니다(클립보드 읽기만 고정 시험 문장으로 대체, 사용자 설치본의 Alt+S 전체 흐름은 미확인).

**동료 컴퓨터에 설치할 때**

- 스크립트 설치 링크를 브라우저에서 열면 Tampermonkey 설치 화면이 자동으로 나타납니다.
- Chrome 확장 프로그램 권한에서 Tampermonkey의 사이트 접근이 허용되어 있는지 반드시 확인해 주세요.

### v3.5.2 전달 파일 검증

2026-11-04 재확인 시 원본은 v3.5.1, 루트 배포본은 v3.5로 불일치했다. 변경 원인은 확정하지 않았다. v3.5.2로 재빌드하고 팝업 제목에 실행 버전을 표시했다. 브라우저 회귀는 개별 소스 조각 대신 실제 루트 배포 파일을 실행한다. [버전 고정 전달 파일](releases/cat-tool-lookup-v3.5.2.user.js)과 [해시/검증 기록](releases/cat-tool-lookup-v3.5.2.receipt.json)을 생성하고 루트 배포본과 바이트 일치를 확인했다.

### 나라 검사 결과와 TMS 세그먼트 연결 — v1.5 / 단축키 v7.2

현재 세그먼트를 `Alt+S`로 검사할 때 파일/세그먼트 식별자, 원문, 편집 중 번역문과 나라 결과를 로컬 기록으로 연결한다. CLI는 JSON/CSV/Markdown 표를 출력한다. `Alt+Shift+S`는 기존 전체 검사이며 세그먼트별 결과 연결은 지원하지 않는다. [설치·실행·검증 안내](docs/nara-segment-review.md), [실제 사이트 시험 결과 예시](docs/nara-review-example.md).

기존 정상 동작 버전은 [v1.4 / 단축키 v7.1 백업](releases/nara-segment-review-baseline-v1.4-20261105/receipt.json)에 배포 파일과 원본 34개를 해시 검증해 보관했다. 기존 v1.4의 첫 로딩 재입력 처리는 v1.5에도 유지한다.
