# Shared Common Elements Handoff

Status: Paused
Last updated: 2026-05-06
Current branch baseline: `main` at `775641d feat: add chat UI theme bridge`

이 문서는 공통 helper와 공통 UI theme 적용 작업을 잠시 멈추기 위한 인계 노트다. 다음에 재시작할 때는 이 문서로 현재 상태를 먼저 확인하고, 실제 코드 상태는 `src/shared/README.md`, `docs/scripts-inventory.md`, 각 `src/<script>/manifest.json`로 다시 검증한다.

## 현재 결론

공통화 작업은 1차 기반까지는 안정적으로 진행됐다.

- 모든 루트 userscript는 `src/<script>/manifest.json`에서 조립하고, 루트 `.user.js`는 빌드 결과물로 관리한다.
- 낮은 위험도의 공통 helper는 `src/shared/`에 모았다.
- `lookup`, `shortcuts`, `tb`, `nara`에는 실제 helper 적용이 들어갔다.
- 공통 UI theme는 `lookup`, `shortcuts`, `tb`에 class 기반으로 적용했고, `chat`에는 token bridge 방식으로만 적용했다.
- `chat`의 `0.8.22` UI theme bridge는 `npm run verify`, `npm run test:local`, `git diff --check`를 통과했고, 사용자 화면 테스트에서도 큰 문제가 없었다.

아직 2차 공통화는 시작하지 않았다. 특히 TMS API, prompt, storage schema, batch phase, chat modal DOM 구조는 실패 영향이 커서 각 스크립트 내부에 남기는 것이 현재 기준이다.

## 공통 요소 목록

| 파일 | 공개 함수/상수 | 역할 | 현재 적용 |
|---|---|---|---|
| `src/shared/html.js` | `escapeHtml` | 사용자/서버 문자열을 HTML에 넣기 전 escape | `lookup`, `tb` |
| `src/shared/dom-value.js` | `setNativeValue`, `setTextareaValue`, `setInputValue` | Vue/React 계열 입력창 값 주입과 `input/change` 이벤트 발행 | `lookup`, `shortcuts`, `nara` |
| `src/shared/panel.js` | `makeDraggable` | 팝업/모달 헤더 드래그 이동 | `lookup`, `shortcuts`, `tb` |
| `src/shared/clipboard.js` | `copyTextToClipboard`, `readClipboardText` | 클립보드 읽기/쓰기와 fallback | `shortcuts`, `tb`, `nara` |
| `src/shared/hotkeys.js` | `isPlainAltKey`, `isAltShiftKey`, `consumeShortcut` | 낮은 수준의 단축키 판정과 이벤트 소비 | `shortcuts`, `tb` |
| `src/shared/log.js` | `logLoaded`, `logInfo` | `SCRIPT_VERSION` 기반 로드 로그 | `tb`, `nara` |
| `src/shared/ui-theme.js` | `TMS_UI_THEME`, `buildTmsUiThemeVars`, `buildTmsUiBaseStyles`, `injectTmsUiThemeStyles` | 공통 색상/반경/그림자/font 토큰과 기본 panel/button/input/table/toast CSS | `lookup`, `shortcuts`, `tb`, `chat` token bridge |

## 적용 방식

공통 helper는 함수 단위가 아니라 파일 단위로 조립한다. 필요한 파일만 각 manifest에 골라 담는다.

기본 순서:

1. `src/<script>/manifest.json`에서 `01-iife-open.js` 바로 뒤, 실제 사용 chunk 앞에 `../shared/<file>.js`를 추가한다.
2. 같은 역할의 local helper를 제거한다.
3. 해당 스크립트의 업무 규칙은 local chunk에 남긴다.
4. 배포 파일을 `npm run build`로 다시 만든다.
5. `tools/userscript-standards.tests.js`, `src/shared/README.md`, `docs/scripts-inventory.md`를 갱신한다.
6. 검증 후 커밋한다.

주의할 점:

- `src/shared/`에는 TMS 업무 로직을 넣지 않는다.
- 특정 스크립트의 localStorage key, API endpoint, prompt phase, UI 문구에 의존하지 않는다.
- 공통 helper가 먼저 조립되고, local chunk가 그 뒤에서 추가 규칙을 얹는 구조는 괜찮다.
- helper가 조금 넓은 기능을 포함해도 현재 규모에서는 큰 문제가 없다. 지나치게 잘게 쪼개면 manifest가 복잡해지고 조립 순서 관리가 어려워진다.

## 패치 노트

| 커밋 | 내용 | 의미 |
|---|---|---|
| `24b8385 chore: add shared userscript helper foundation` | `src/shared/` 1차 helper 기반 추가 | 공통 부품 상자 시작 |
| `f198899 refactor: apply shared helpers to lookup script` | lookup에 `html`, `dom-value`, `panel` 적용 | 첫 shared 적용 사례 |
| `5b0ac46 refactor: apply shared helpers to shortcuts script` | shortcuts에 DOM/panel/hotkey/clipboard 계열 적용 시작 | 단축키 스크립트 공통화 진입 |
| `36a5f71 refactor: split shortcuts hotkey router` | shortcuts 단축키 라우터 분리 | 공통 hotkey helper와 local 업무 분기 경계 정리 |
| `a810e9b refactor: split shortcuts feature sections` | shortcuts 기능 chunk 분리 | TB/search/CAT list/tags/speller 역할 분리 |
| `37b36ef refactor: apply clipboard helper to shortcuts` | shortcuts 클립보드 helper 적용 | 클립보드 처리 중복 축소 |
| `1ca7c6c refactor: split shortcuts ui helpers` | shortcuts toast/help panel 분리 | UI theme 적용 준비 |
| `bd2d4a6 refactor: split lookup source chunks` | lookup parser/storage/UI/actions/hotkeys/log 분리 | lookup 단일 main 축소 |
| `38e0781 refactor: split tb source chunks` | TB manifest 조립과 shared helper 적용 | TB 단일 원본 분리 |
| `ff322b5 refactor: split tb large functions` | TB 대형 함수 추가 분리 | QA/AI/UI 유지보수성 개선 |
| `596ff3b refactor: split nara speller source chunks` | nara source split와 shared DOM/clipboard/log 적용 | 작은 스크립트도 조립 구조에 편입 |
| `1a6da98 chore: wire tms api logger script` | debug logger를 manifest 조립 구조에 편입 | 디버그 전용 스크립트 관리 편입 |
| `71b0fa5 feat: add shared UI theme for lookup` | `ui-theme.js` 추가와 lookup 첫 적용 | 공통 스타일 기준 시작 |
| `8e90b28 feat: apply shared UI theme to shortcuts` | shortcuts toast/help panel에 UI theme 적용 | 도움말/토스트 시각 기준 통일 |
| `ca0c0a1 feat: apply shared UI theme to tb` | TB panel/table/select/button에 UI theme 적용 | TB 팝업 시각 기준 통일 |
| `775641d feat: add chat UI theme bridge` | chat `--tw-*` 토큰을 `--tms-ui-*`에 연결 | 대형 chat 모달을 안전한 token bridge로 연결 |

## 스크립트별 현재 상태

| 스크립트 | 상태 | 다음에 볼 부분 |
|---|---|---|
| `cat-tool-lookup` | shared helper, source split, UI theme 적용 완료 | 남은 local CSS가 정말 lookup 전용인지 가볍게 점검 |
| `cat-tool-shortcuts` | helper 적용, 기능/UI chunk 분리, UI theme 적용 완료 | 단축키 정책은 local 유지. 추가 공통화보다 동작 회귀 방지가 우선 |
| `cat-tool-tb` | helper 적용, source split, large function split, UI theme 적용 완료 | API/AI 정책은 local 유지. 큰 함수가 다시 커지면 섹션별로만 분리 |
| `nara-speller-auto` | source split, DOM/clipboard/log helper 적용 완료 | 별도 패널 UI가 없어 UI theme 적용 우선순위 낮음 |
| `tms-api-logger-debug` | manifest 조립 구조 편입 완료 | 디버그 전용이라 shared 적용보다 독립성과 안전성이 우선 |
| `cat-tool-chat` | 기존 모듈 구조 유지, `ui-theme.js` token bridge 적용 완료 | class 대량 치환은 아직 하지 않음. 다음 단계도 먼저 token/local CSS audit부터 |

## 중단 지점

작업을 멈춘 지점은 `cat-tool-chat`의 공통 UI theme token bridge 검증 직후다.

- 버전: `cat-tool-chat` `0.8.22`
- 마지막 커밋: `775641d feat: add chat UI theme bridge`
- 원격 푸시: 완료
- 로컬 상태: 마지막 확인 기준 `main...origin/main` 동기화
- 검증: `npm run verify`, `npm run test:local`, `git diff --check` 통과
- 사용자 화면 테스트: 설정, 시스템 프롬프트, 카테고리 가이드라인, 워크스페이스, 배치 실행 UI 모두 큰 문제 없음

## 아직 하지 않은 일

- `chat` 모달에 `tms-ui-*` class를 대량 적용하지 않았다.
- `chat`의 세부 CSS 전체를 공통 class 구조로 재작성하지 않았다.
- `TMS API`, `prompt phase`, `batch execution`, `storage schema`는 공통 helper로 묶지 않았다.
- 자동 시각 회귀 테스트는 아직 없다. 실제 화면 테스트는 사용자가 직접 확인한 상태다.
- `ui-theme.js`는 1차 디자인 토큰이다. 완성된 디자인 시스템으로 보지는 않는다.
- `nara-speller-auto`는 UI theme 대상이 아니다. 현재는 DOM/clipboard/log 공통화만 적용됐다.

## 재시작 순서

다음에 이어갈 때는 바로 구현하지 말고 아래 순서로 확인한다.

1. 최신 원격 상태를 가져온다.

```powershell
git pull --ff-only
```

2. 빌드 산출물이 최신인지 확인한다.

```powershell
npm run verify
```

3. 로컬 보조 테스트까지 필요하면 실행한다.

```powershell
npm run test:local
```

4. 현재 기준 문서를 먼저 읽는다.

- `src/shared/README.md`
- `docs/scripts-inventory.md`
- `docs/shared-common-elements-handoff.md`
- 다음 작업 대상의 `src/<script>/manifest.json`
- `tools/userscript-standards.tests.js`

5. UI 쪽을 계속할 경우 첫 작업은 `chat` class 치환이 아니라 audit 문서화가 좋다.

추천 순서:

1. `chat`의 남은 `--tw-*` 토큰과 local CSS를 목록화한다.
2. `lookup`, `shortcuts`, `tb`에서 남은 local CSS가 전용 규칙인지 확인한다.
3. `ui-theme.js`에 새 토큰이 정말 필요한지 판단한다.
4. 필요한 경우 한 스크립트씩 작은 패치로 적용한다.
5. 각 패치마다 실제 화면 확인 또는 최소한 focused test를 남긴다.

## 향후 방향성

가장 안전한 방향은 "공통 부품은 낮은 수준으로 유지하고, 업무 규칙은 각 스크립트에 남기는 방식"이다.

좋은 다음 패치 후보:

1. **UI theme audit 문서화**
   - 각 스크립트에 남은 local CSS가 공통화 대상인지 전용 규칙인지 분류한다.
   - 구현보다 위험이 낮고, 다음 패치 선택이 쉬워진다.

2. **chat token bridge 2차 정리**
   - 현재 검증된 token bridge를 유지하면서, 남은 직접 색상/반경/그림자 값을 `--tw-*` 또는 `--tms-ui-*` 기준으로 정리한다.
   - HTML 구조와 class 대량 변경은 피한다.

3. **shared helper 적용 잔여 점검**
   - `chat` 내부의 DOM 값 주입, escape, clipboard 등에서 이미 shared와 같은 기능이 반복되는지 확인한다.
   - 단, chat은 규모가 커서 바로 제거하지 말고 문서화 후 작은 단위로 처리한다.

4. **시각 회귀 확인 루틴**
   - 자동화가 가능하면 Browser/Playwright 캡처 기준을 만든다.
   - 당장 어렵다면 수동 체크리스트부터 만든다.

당장 피하는 것이 좋은 작업:

- TMS API 공통 wrapper를 성급히 만들기
- prompt phase 로직을 shared로 이동하기
- `chat` HTML 전체에 `tms-ui-*` class를 한 번에 붙이기
- `ui-theme.js`를 큰 디자인 시스템으로 급격히 확장하기

## 재개 시 한 줄 요약

현재는 공통 helper와 UI theme의 1차 적용이 끝났고, `chat`은 안전한 token bridge까지 검증됐다. 다음 단계는 추가 구현보다 먼저 남은 local CSS와 반복 helper를 audit한 뒤, 스크립트 하나씩 작은 패치로 이어가는 것이 좋다.
