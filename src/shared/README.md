# Userscript 공통 부품 상자

이 폴더는 여러 Tampermonkey 스크립트에서 반복되는 작은 helper를 모아두는 준비 공간이다. 아직 모든 스크립트가 이 파일들을 사용하지는 않는다. 실제 적용은 각 스크립트의 `manifest.json`에 `../shared/<file>.js`를 추가한 뒤, 중복 local helper를 제거하는 순서로 진행한다.

공통화 작업을 잠시 멈추거나 다시 시작할 때는 `docs/shared-common-elements-handoff.md`를 먼저 본다. 이 문서에는 현재 적용 범위, 패치 노트, 남은 작업, 재시작 순서가 정리되어 있다.

현재 첫 적용 예시는 `src/cat-tool-lookup/manifest.json`이다. `html.js`, `dom-value.js`, `tms-dom.js`, `panel.js`, `ui-theme.js`를 IIFE 안에 먼저 조립하고, `10-main.js`에서는 같은 이름의 local helper를 제거했다. lookup UI는 `tms-ui-*` class를 붙이고, 위치/크기/스크롤처럼 해당 팝업에만 필요한 CSS만 로컬 chunk에 남긴다.

두 번째 적용 예시는 `src/cat-nara-review/manifest.json`이다. `dom-value.js`, `tms-dom.js`, `panel.js`, `hotkeys.js`, `ui-theme.js`, `clipboard.js`, `log.js`를 공유하고, TMS 단축키 업무 분기(`shortcuts/`), TB 추가 처리, 나라 맞춤법 검사기 DOM 대기와 auto mode 실행 정책(`nara/`), 브라우저 저장/내보내기는 로컬 chunk에 남긴다. 도움말 패널, 토스트, 검사 기록 패널은 `tms-ui-*` class를 붙이고, 위치/크기/스크롤/애니메이션처럼 해당 스크립트에만 필요한 CSS만 로컬 chunk에 남긴다.

세 번째 적용 예시는 `src/cat-tool-tb/manifest.json`이다. `html.js`, `tms-dom.js`, `panel.js`, `hotkeys.js`, `clipboard.js`, `log.js`, `ui-theme.js`를 공유하고, TB 목록/다중 후보 검수 및 14개 정규식 QA 정책은 TB 로컬 chunk에 남긴다(v6.0에서 AI 검수/API 모듈 제거). TB 패널/표/아이콘 버튼은 `tms-ui-*` class를 붙이고, 탭 상태와 검수 강조 색상은 로컬 CSS에 남긴다.

chat 적용은 별도 브리지 방식이다. `src/cat-tool-chat/manifest.json`에서 `ui-theme.js`를 먼저 조립하고, 대형 모달의 기존 `--tw-*` 토큰이 `--tms-ui-*` 공통 토큰을 참조하게 한다. 이 단계에서는 `tms-ui-*` class를 대량으로 붙이지 않는다.

`ui-theme.js`는 UI 통일 패치를 위한 1차 디자인 부품이다. 현재 적용 대상은 `cat-tool-lookup`, `cat-nara-review`, `cat-tool-tb`, `cat-tool-chat`이며, 작은 팝업은 대상 패널/토스트에 `tms-ui-*` class를 붙이고 `injectTmsUiThemeStyles()` 또는 `buildTmsUiBaseStyles()`로 CSS를 주입한다. chat은 `buildTmsUiThemeVars('#tms-workflow-modal')`로 토큰만 먼저 연결한다.

## 포함 규칙

- `src/<script>/manifest.json`에서만 포함한다.
- 포함 경로는 `../shared/html.js`처럼 `src/shared/`를 가리킨다.
- IIFE를 쓰는 스크립트에서는 `01-iife-open.js` 뒤, helper를 쓰는 섹션 앞에 둔다.
- `src/shared/` 밖으로 나가는 경로는 빌드 도구가 막는다.

예시:

```json
{
  "files": [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/html.js",
    "sections/02-utils.js",
    "99-iife-close.js"
  ]
}
```

## 1차 helper 목록

| 파일 | 함수 | 역할 |
|---|---|---|
| `html.js` | `escapeHtml` | 서버/사용자 문자열을 HTML에 넣기 전 escape |
| `dom-value.js` | `setNativeValue`, `setTextareaValue`, `setInputValue` | Vue/React 계열 입력창 값 주입과 `input/change` 이벤트 발행 |
| `tms-dom.js` | `findTmsRow`, `findTmsOriginInRow`, `findTmsTextareaInRow`, `collectTmsSegmentRows`, `isTmsMemoTextarea` | `.string-item` 행 단위 원문/번역칸 조회 및 `.translation-note` 메모 입력창 제외 (`cat-tool-lookup`, `cat-tool-tb`, `cat-nara-review` 적용) |
| `panel.js` | `makeDraggable` | 팝업/모달 헤더 드래그 이동 (좌클릭 전용, 뷰포트 경계 클램프, 드래그 직후 제목 클릭 억제) |
| `clipboard.js` | `copyTextToClipboard`, `readClipboardText` | 클립보드 읽기/쓰기와 `writeText` 실패 시 textarea fallback |
| `hotkeys.js` | `isPlainAltKey`, `isAltShiftKey`, `consumeShortcut` | 낮은 수준의 단축키 판정(한글 IME `event.code` 대응, `event.repeat` 차단)과 이벤트 소비 |
| `log.js` | `logLoaded`, `logInfo` | `SCRIPT_VERSION` 기반 로드 로그 출력 |
| `ui-theme.js` | `TMS_UI_THEME`, `buildTmsUiThemeVars`, `buildTmsUiBaseStyles`, `injectTmsUiThemeStyles` | 공통 UI 토큰과 패널/버튼/입력/테이블/토스트 기본 CSS 조각 |

## 넣지 않는 것

- batch phase, prompt, category guideline 같은 업무 로직.
- TMS API read/write 정책.
- 스크립트별 UI template이나 CSS.
- 특정 localStorage/sessionStorage schema.

예외: `ui-theme.js`는 스크립트별 화면 문자열이나 업무 UI 구조를 넣지 않고, 여러 팝업이 공유할 수 있는 낮은 수준의 시각 토큰과 class 기반 CSS 조각만 제공한다.

위 항목은 스크립트마다 위험도가 달라서, 별도 테스트와 문서가 준비된 뒤 2차 공통화에서 다룬다.

> 참고: 레거시 분리형 스크립트(`cat-tool-shortcuts`, `nara-speller-auto`)와 `local-json.js`는 `cat-nara-review` 통합 완료 후 Git 저장소에서 제거되었으며, 로컬 전용 아카이브(Git 외부)에 참고용으로만 보관되어 있다.
