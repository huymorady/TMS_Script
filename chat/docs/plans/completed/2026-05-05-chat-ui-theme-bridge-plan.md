# Chat UI Theme Bridge Implementation Plan

Status: Completed

**Goal:** `cat-tool-chat`에 `src/shared/ui-theme.js`를 직접 적용하기 전, 기존 `--tw-*` 디자인 토큰을 공통 `--tms-ui-*` 토큰과 연결하는 1차 브리지를 만든다.

**Architecture:** chat 모달은 화면이 크고 상태가 많으므로 `tms-ui-*` class를 대량 치환하지 않는다. `manifest.json`에서 `../shared/ui-theme.js`를 먼저 조립하고, `sections/16-modal/02-styles.js`의 `#tms-workflow-modal` 토큰 레이어가 `buildTmsUiThemeVars('#tms-workflow-modal')`와 `var(--tms-ui-*, fallback)`를 참조하게 한다. 실제 화면 구조와 업무 로직은 그대로 유지한다.

**Scope:** shared UI theme manifest 연결, chat `--tw-*` 핵심 색/반경/그림자/font/input 토큰 매핑, 주요 shell/button/input 스타일의 토큰 사용 보강, 버전 `0.8.22` 갱신, 문서/테스트/빌드 갱신.

**Non-goals:** chat HTML 구조 변경, `tms-ui-*` class 대량 적용, 배치/채팅/설정 동작 변경, `ui-theme.js` 토큰 자체 재설계, 시각 회귀 브라우저 자동화 추가.

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | chat manifest와 토큰 브리지 계약 테스트 추가 |
| `src/cat-tool-chat/manifest.json` | `../shared/ui-theme.js`를 IIFE 시작 직후에 추가 |
| `src/cat-tool-chat/sections/16-modal/02-styles.js` | `buildTmsUiThemeVars` 주입과 `--tw-*` 토큰 fallback 매핑 |
| `src/cat-tool-chat/00-userscript-header.js` | `@version 0.8.22`로 갱신 |
| `src/cat-tool-chat/01-iife-open.js` | ToC 버전 `v0.8.22`로 갱신 |
| `src/cat-tool-chat/sections/01-constants.js` | `SCRIPT_VERSION = '0.8.22'`로 갱신 |
| `cat-tool-chat.user.js` | `npm run build` 결과 갱신 |
| `src/shared/README.md` | chat의 `ui-theme.js` 적용 상태를 token bridge로 문서화 |
| `docs/scripts-inventory.md` | chat UI theme 적용 상태 갱신 |
| `chat/docs/source-navigation.md` | §16 스타일 토큰 브리지 위치 안내 추가 |
| `chat/docs/section-reference.md` | §16 의존/주의사항에 shared theme bridge 추가 |
| `chat/docs/patch-history.md` | `0.8.22` 패치 기록 추가 |

## Tasks

- [x] Add a failing chat UI theme bridge contract test
- [x] Add `../shared/ui-theme.js` to chat manifest before chat sections
- [x] Map chat `--tw-*` tokens to shared `--tms-ui-*` variables with fallbacks
- [x] Convert only the modal shell, primary buttons, selects, and chat textarea to existing `--tw-*` tokens
- [x] Bump chat version to `0.8.22`
- [x] Update shared/inventory/chat docs
- [x] Rebuild `cat-tool-chat.user.js`
- [x] Run focused and full verification
- [x] Move this plan to `chat/docs/plans/completed/`

## Verification

```powershell
node --test --test-name-pattern "cat-tool-chat bridges shared UI theme tokens" tools\userscript-standards.tests.js
npm run build
npm run verify
npm run test:local
git diff --check
```
