# Lookup Shared UI Theme Application Plan

Status: Completed

**Goal:** `cat-tool-lookup`을 `src/shared/ui-theme.js`의 첫 실제 적용 사례로 만들고, 기존 동작은 유지하면서 패널/버튼/입력/테이블 기본 스타일을 공통 class 기반으로 맞춘다.

**Scope:** lookup manifest에 `ui-theme.js` 추가, lookup UI template class 연결, local CSS를 배치 전용 스타일로 축소, lookup 버전 갱신, 문서와 테스트 갱신, 배포 파일 재빌드.

**Non-goals:** lookup 파싱/삽입 로직 변경, 단축키 정책 변경, chat/shortcuts/tb UI 적용, `ui-theme.js` 토큰 자체 재설계.

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | lookup이 `ui-theme.js`와 `tms-ui-*` class를 사용하는지 계약 테스트 추가 |
| `src/cat-tool-lookup/manifest.json` | `../shared/ui-theme.js`를 lookup UI chunk 앞에 추가 |
| `src/cat-tool-lookup/00-userscript-header.js` | `@version 3.1`로 갱신 |
| `src/cat-tool-lookup/10-main.js` | `SCRIPT_VERSION = '3.1'`로 갱신 |
| `src/cat-tool-lookup/40-ui.js` | 공통 theme style 주입, 패널/버튼/입력/테이블 class 연결, local CSS 축소 |
| `cat-tool-lookup.user.js` | `npm run build` 결과 갱신 |
| `src/shared/README.md` | `ui-theme.js`의 첫 실제 적용 사례를 lookup으로 갱신 |
| `docs/scripts-inventory.md` | lookup과 shared helper 적용 상태 갱신 |

## Tasks

- [x] Add a failing lookup UI theme contract test
- [x] Add `../shared/ui-theme.js` to lookup manifest
- [x] Apply `tms-ui-*` classes in lookup UI
- [x] Keep lookup-only CSS for position, size, scroll, and compatibility state classes
- [x] Bump lookup version to `3.1`
- [x] Update shared/inventory docs
- [x] Rebuild root userscript output
- [x] Run focused and full verification
- [x] Move this plan to `docs/plans/completed/`

## Verification

```powershell
node --test --test-name-pattern "cat-tool-lookup.*shared UI theme|cat-tool-lookup uses the first shared helper rollout pattern" tools\userscript-standards.tests.js
npm run build
npm run verify
npm run test:local
git diff --check
```
