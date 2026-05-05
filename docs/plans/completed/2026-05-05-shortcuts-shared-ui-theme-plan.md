# Shortcuts Shared UI Theme Application Plan

Status: Completed

**Goal:** `cat-tool-shortcuts`를 `src/shared/ui-theme.js`의 두 번째 실제 적용 사례로 만들고, 단축키 동작은 유지하면서 도움말 패널과 토스트의 기본 UI를 공통 class 기반으로 맞춘다.

**Scope:** shortcuts manifest에 `ui-theme.js` 추가, 도움말 패널과 토스트에 `tms-ui-*` class 연결, local CSS를 위치/크기/스크롤/애니메이션 전용으로 축소, shortcuts 버전 갱신, 문서와 테스트 갱신, 배포 파일 재빌드.

**Non-goals:** 단축키 라우팅 변경, TB/search/speller 동작 변경, lookup/TB/chat 추가 UI 변경, `ui-theme.js` 토큰 재설계.

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | shortcuts가 `ui-theme.js`와 `tms-ui-*` class를 사용하는지 계약 테스트 추가 |
| `src/cat-tool-shortcuts/manifest.json` | `../shared/ui-theme.js`를 shortcuts shared helper 묶음에 추가 |
| `src/cat-tool-shortcuts/00-userscript-header.js` | `@version 7.1`로 갱신 |
| `src/cat-tool-shortcuts/10-main.js` | `SCRIPT_VERSION = '7.1'`로 갱신 |
| `src/cat-tool-shortcuts/80-toast.js` | 공통 theme style 주입, toast class 연결, local animation CSS만 유지 |
| `src/cat-tool-shortcuts/81-help-panel.js` | 공통 theme style 주입, panel/header/button/table class 연결, local layout CSS만 유지 |
| `cat-tool-shortcuts.user.js` | `npm run build` 결과 갱신 |
| `src/shared/README.md` | `ui-theme.js`의 두 번째 적용 사례를 shortcuts로 갱신 |
| `docs/scripts-inventory.md` | shortcuts와 shared helper 적용 상태 갱신 |

## Tasks

- [x] Add a failing shortcuts UI theme contract test
- [x] Add `../shared/ui-theme.js` to shortcuts manifest
- [x] Apply `tms-ui-*` classes to shortcuts help panel and toast
- [x] Keep shortcuts-only CSS for placement, sizing, scroll, and toast animation
- [x] Bump shortcuts version to `7.1`
- [x] Update shared/inventory docs
- [x] Rebuild root userscript output
- [x] Run focused and full verification
- [x] Move this plan to `docs/plans/completed/`

## Verification

```powershell
node --test --test-name-pattern "cat-tool-shortcuts.*shared UI theme|cat-tool-shortcuts uses shared DOM value and panel helpers|cat-tool-shortcuts splits UI helpers" tools\userscript-standards.tests.js
npm run build
npm run verify
npm run test:local
git diff --check
```
