# Userscript Inventory

이 문서는 `chat/` 허브 밖에 있는 루트 userscript까지 포함해, 저장소 전체 스크립트의 관리 기준을 한눈에 보기 위한 기준표다.

공통 helper와 UI theme 적용 작업의 중단/재개 맥락은 `docs/shared-common-elements-handoff.md`를 함께 본다.

## 스크립트 목록

| 파일 | 역할 | 현재 관리 방식 | 분리 기준 |
|---|---|---|---|
| `cat-nara-review.user.js` | **[기본 · v2.5.1]** TMS 단축키 + 나라 맞춤법 자동 검사/기록 브라우저 통합 | `src/cat-nara-review/` (`shortcuts/`·`nara/` 포함 자급형 chunk) + `src/shared/` 1차 helper(`tms-dom.js` 포함)와 UI theme에서 조립 | 기본 통합본(`@updateURL`/`@downloadURL` 자동 업데이트 지원). 레거시 분리 세트는 Git 외부 로컬 아카이브로 이관 완료 |
| `cat-tool-chat.user.js` | AI 번역 워크플로우 모달 | `src/cat-tool-chat/` + `src/shared/ui-theme.js` token bridge에서 조립 후 빌드 | 이미 분리 완료. UI theme는 `--tw-*` 토큰이 `--tms-ui-*`를 참조하는 브리지 단계 |
| `cat-tool-tb.user.js` | TB 목록/검수/정규식 QA 팝업 (v6.0) | `src/cat-tool-tb/` DOM/panel/list-validation/regex-QA/clipboard/log chunk + `src/shared/` 1차 helper(`tms-dom.js` 포함)와 UI theme에서 조립 | shared 적용, source split, UI theme 적용 완료. v6.0에서 AI 검수/API 모듈 제거(로컬 아카이브 보관) 후 순수 TB·정규식 QA 전용으로 경량화 |
| `cat-tool-lookup.user.js` | 마크다운 표 기반 번역 조회/삽입 | `src/cat-tool-lookup/` parser/storage/UI/actions/hotkeys/log chunk + `src/shared/` 1차 helper(`tms-dom.js` 포함)와 UI theme에서 조립 | shared 적용 예시, 경량 섹션 분리, UI theme 1차 적용 완료 |
| `tms-api-logger-debug.user.js` | TMS API 호출 디버깅 로그 수집 | `src/tms-api-logger-debug/` fetch/XHR/WebSocket/logger helper chunk에서 조립 | 디버그 전용 스크립트. 평상시 설치 필수 아님 |

## 조립 준비 상태

현재 루트 userscript 5개는 모두 `src/<스크립트명>/manifest.json` 기준으로 자급형 조립한다(외부 형제 폴더 참조 없이 각자 폴더와 `../shared/`만 참조).

- 루트 `.user.js`는 Tampermonkey 설치/배포용 결과물이다.
- 실제 수정 원본은 각 `src/<스크립트명>/manifest.json`에 등록된 chunk 파일이다.
- 다음 단계에서 공통 함수나 섹션을 분리할 때는 manifest의 `files` 배열에 새 파일을 추가한다.
- 공통 helper 보관함은 `src/shared/`다. manifest에서는 `../shared/<파일명>.js` 형태로 포함한다.
- `cat-nara-review`는 `dom-value.js`, `tms-dom.js`, `panel.js`, `hotkeys.js`, `ui-theme.js`, `clipboard.js`, `log.js`를 manifest로 포함하고, 자체 `shortcuts/`(단축키·검색·CAT 목록·태그·토스트·도움말·로그), TB 추가, `nara/`(준비 대기·자동 실행), 브라우저 저장/내보내기/결과 파싱 chunk로 나뉜다.
- `cat-tool-lookup`은 1차 shared helper와 UI theme 적용 예시다. `html.js`, `dom-value.js`, `tms-dom.js`, `panel.js`, `ui-theme.js`를 manifest로 포함하고 parser/storage/UI/actions/hotkeys/log chunk로 나뉜다.
- `cat-tool-tb`는 `html.js`, `tms-dom.js`, `panel.js`, `hotkeys.js`, `clipboard.js`, `log.js`, `ui-theme.js`를 manifest로 포함하고, DOM/panel/list-validation/regex-QA/clipboard/log chunk로 나뉜다. v6.0부터 AI 검수/TMS API 호출 모듈을 제거하고 순수 TB 목록·검수 및 정규식 QA만 유지한다.
- `cat-tool-chat`은 `ui-theme.js`를 manifest로 포함하되, 대형 모달 구조를 한 번에 바꾸지 않고 `sections/16-modal/02-styles.js`의 `--tw-*` 토큰을 `--tms-ui-*` 토큰에 연결하는 브리지로 시작한다.
- `tms-api-logger-debug`는 shared helper 없이 fetch/XHR/WebSocket 로깅 chunk로 나뉜다. 콘솔 헬퍼는 `window.tmsLogs`로 노출하며, 디버깅 목적 외 상시 설치는 권장하지 않는다.
- 비-chat 구조 정리 계획은 `docs/plans/`에 둔다. 진행 완료된 단계 계획은 `docs/plans/completed/`로 옮긴다.

## 헤더 기준

모든 `.user.js`는 아래 항목 순서를 유지한다.

```text
// @name
// @namespace
// @version
// @description
// @match
// @updateURL
// @downloadURL
// @run-at
// @grant
```

- `@namespace`는 `https://github.com/huymorady/TMS_Script`로 통일한다.
- `@updateURL`과 `@downloadURL`은 `https://raw.githubusercontent.com/huymorady/TMS_Script/main/<파일명>` 형식을 사용한다.
- TMS CAT 대상 스크립트는 `@match https://tms.skyunion.net/*`를 사용한다.
- 브라우저 통합본(`cat-nara-review.user.js`)은 TMS(`https://tms.skyunion.net/*`)와 나라(`https://nara-speller.co.kr/*`) 두 `@match`와 `GM.getValue`/`GM.setValue`/`GM.listValues`/`GM.deleteValue` 권한만 사용한다.
- `@run-at`은 의도적으로 다를 수 있다. 예를 들어 `tms-api-logger-debug.user.js`는 초기 요청 캡처를 위해 `document-start`를 유지한다.
- `cat-nara-review.user.js` 외 4개 스크립트의 `@grant`는 모두 `none`이다. Tampermonkey 권한을 추가할 때는 README와 이 문서를 함께 갱신한다.

## 버전 기준

- `@version`을 바꾸면 같은 파일 안의 `SCRIPT_VERSION`도 같은 값으로 맞춘다.
- 로드 완료 로그는 하드코딩 버전 문자열 대신 `SCRIPT_VERSION`을 사용한다.
- 배포 대상 `.user.js` 내용이 바뀌면 Tampermonkey 자동 업데이트를 위해 `@version`을 올린다.
- 문서/검증 파일만 바뀐 경우에는 userscript 버전을 올리지 않는다.

## 공통 유지 후보

아래 항목은 여러 스크립트에 반복된다. 지금은 `src/shared/`에 낮은 위험도의 공통 helper를 먼저 만들고, 실제 스크립트 적용은 별도 패치에서 하나씩 진행한다.

| 후보 | 포함 스크립트 | 유지 기준 |
|---|---|---|
| DOM 값 주입 | `chat`, `lookup`, `cat-nara-review` | native setter와 `input/change` 이벤트를 함께 고려 |
| 드래그 가능한 팝업 | `lookup`, `cat-nara-review`, `tb`, `chat` | 버튼 클릭은 드래그 시작에서 제외 |
| HTML escape | `chat`, `lookup`, `tb` | 사용자/서버 문자열을 HTML에 넣기 전 escape |
| UI 테마 토큰 | `lookup`, `cat-nara-review`, `tb`, `chat` | 색상, 패널, 버튼, 입력, 표 스타일을 class 기반 CSS 조각으로 점진 적용 |
| TMS API 호출 | `chat` | CSRF, `X-Requested-With`, task polling 실패 처리 문서화 |
| 단축키 처리 | `chat`, `lookup`, `cat-nara-review`, `tb` | `Alt` 조합은 `preventDefault`와 `stopImmediatePropagation` 사용 여부를 명시 |
| 클립보드 처리 | `chat`, `cat-nara-review`, `tb` | 실패 시 사용자에게 수동 대체 경로 제공 |

### `src/shared/` 1차 helper

| 파일 | 역할 | 적용 상태 |
|---|---|---|
| `src/shared/html.js` | `escapeHtml` 공통 escape | `cat-tool-lookup`, `cat-tool-tb` 적용 |
| `src/shared/dom-value.js` | native setter 기반 입력값 주입 | `cat-tool-lookup`, `cat-nara-review` 적용 |
| `src/shared/tms-dom.js` | `.string-item` 행 단위 원문/번역칸 조회 및 `.translation-note` 제외 | `cat-tool-lookup`, `cat-tool-tb`, `cat-nara-review` 적용 |
| `src/shared/panel.js` | 드래그 가능한 패널 | `cat-tool-lookup`, `cat-tool-tb`, `cat-nara-review` 적용 |
| `src/shared/clipboard.js` | 클립보드 읽기/쓰기와 fallback | `cat-tool-tb`, `cat-nara-review` 적용 |
| `src/shared/hotkeys.js` | 낮은 수준의 단축키 판정과 이벤트 소비 | `cat-tool-tb`, `cat-nara-review` 적용 |
| `src/shared/log.js` | `SCRIPT_VERSION` 기반 로드 로그 | `cat-tool-tb`, `cat-nara-review` 적용 |
| `src/shared/ui-theme.js` | TMS UI 토큰과 패널/버튼/입력/테이블/토스트 기본 CSS 조각 | `cat-tool-lookup`, `cat-tool-tb`, `cat-nara-review` 적용, `cat-tool-chat` token bridge 적용 |

`src/shared/`에는 업무 로직을 넣지 않는다. batch phase, prompt, TMS API read/write, storage schema처럼 실패 영향이 큰 항목은 각 스크립트 테스트가 준비된 뒤 2차 공통화에서 다룬다.

## 검증 명령

기본 검증은 아래 순서로 본다.

```powershell
npm run verify
```

`npm run verify`에는 다음 검증이 포함된다.

- `npm run build:check`: 모든 루트 `.user.js`가 각 `src/<스크립트명>/` 기준 최신인지 확인
- `npm run check:syntax`: 루트의 모든 `.user.js`와 `src/shared/*.js`에 `node --check` 실행
- `npm test`: `tools/*.tests.js` 실행

로컬 전용 테스트까지 확인할 때만 아래 명령을 추가로 사용한다.

```powershell
npm run test:local
```

## 브라우저 통합본 (기본)

`cat-nara-review.user.js` v2.5.1은 CAT 단축키와 나라 검사를 한 Tampermonkey 저장소로 연결하는 **기본 통합 스크립트**이며, `@updateURL`/`@downloadURL` 자동 업데이트를 지원한다. 두 사이트 match와 `GM.getValue`/`GM.setValue`/`GM.listValues`/`GM.deleteValue`만 사용하며 localhost 및 네트워크 권한은 없다. `src/cat-nara-review/manifest.json`은 `src/shared/` 공통 helper와 자체 `shortcuts/`·`nara/` chunk만으로 100% 자급형 조립한다. JSON/CSV 내보내기는 브라우저 Blob 다운로드다.

통합본의 TB 키 선처리는 `31-tb-hotkey.js`, TB 팝업 처리는 `35-tb-actions.js`가 담당한다.

> 참고: 레거시 분리형 스크립트(`cat-tool-shortcuts.user.js` v7.3, `nara-speller-auto.user.js` v1.5), `src/shared/local-json.js`, 로컬 수신기 CLI(`tools/nara-review-cli.js`)는 Git 저장소에서 제거되었으며, Git 외부의 로컬 전용 아카이브에 참고용으로 보관되어 있다.
