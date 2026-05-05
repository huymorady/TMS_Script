# TB Shared UI Theme Application Plan

Status: Completed

**Goal:** `cat-tool-tb`를 `src/shared/ui-theme.js`의 세 번째 실제 적용 사례로 만들고, TB 목록/검수/QA 팝업의 기본 패널/버튼/입력/표 스타일을 공통 class 기반으로 맞춘다.

**Scope:** TB manifest에 `ui-theme.js` 추가, TB 패널/헤더 버튼/AI select/AI 실행 버튼/표에 `tms-ui-*` class 연결, local CSS를 위치/크기/탭/AI 의미 색/복구 경고/애니메이션 전용으로 축소, TB 버전 갱신, 문서와 테스트 갱신, 배포 파일 재빌드.

**Non-goals:** TB 추출/검수/QA/AI API 로직 변경, AI 검수 보라색 의미 색 제거, chat/lookup/shortcuts 추가 UI 변경, `ui-theme.js` 토큰 재설계.

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | TB가 `ui-theme.js`와 `tms-ui-*` class를 사용하는지 계약 테스트 추가 |
| `src/cat-tool-tb/manifest.json` | `../shared/ui-theme.js`를 TB shared helper 묶음에 추가 |
| `src/cat-tool-tb/00-userscript-header.js` | `@version 5.5`로 갱신 |
| `src/cat-tool-tb/10-main.js` | `SCRIPT_VERSION = '5.5'`로 갱신 |
| `src/cat-tool-tb/50-panel.js` | 공통 theme style 주입, panel/header/button/select/body/status class 연결, local layout CSS만 유지 |
| `src/cat-tool-tb/60-tb-list-validation.js` | 목록/검수 표에 `tms-ui-table` class 추가 |
| `src/cat-tool-tb/70-regex-qa.js` | QA 표에 `tms-ui-table` class 추가 |
| `cat-tool-tb.user.js` | `npm run build` 결과 갱신 |
| `src/shared/README.md` | `ui-theme.js`의 세 번째 적용 사례를 TB로 갱신 |
| `docs/scripts-inventory.md` | TB와 shared helper 적용 상태 갱신 |

## Tasks

- [x] Add a failing TB UI theme contract test
- [x] Add `../shared/ui-theme.js` to TB manifest
- [x] Apply `tms-ui-*` classes to TB panel, header actions, AI controls, and tables
- [x] Keep TB-only CSS for placement, tabs, AI semantic colors, recovery warning, and copy flash animation
- [x] Bump TB version to `5.5`
- [x] Update shared/inventory docs
- [x] Rebuild root userscript output
- [x] Run focused and full verification
- [x] Move this plan to `docs/plans/completed/`

## Verification

```powershell
node --test --test-name-pattern "cat-tool-tb.*shared UI theme|cat-tool-tb uses shared helpers and splits source chunks" tools\userscript-standards.tests.js
npm run build
npm run verify
npm run test:local
git diff --check
```
