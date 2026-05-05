# Lookup Light Source Split Implementation Plan

Status: Completed

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cat-tool-lookup`을 TB 작업 전에 가볍게 역할별 chunk로 정리하고, 마크다운 표의 중간 빈 셀을 보존한다.

**Architecture:** 기존 shared helper 적용은 유지한다. `10-main.js`는 상수만 남기고, parser/storage/ui/actions/hotkeys/load-log chunk로 나눠 manifest에서 조립한다. 동작 변경은 `splitCells()`의 중간 빈 셀 보존만 포함한다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript IIFE, manifest-based build chunks, Node test runner

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | lookup split 구조와 `splitCells()` 빈 셀 보존 테스트 추가 |
| `src/cat-tool-lookup/manifest.json` | lookup chunk 조립 순서 갱신 |
| `src/cat-tool-lookup/00-userscript-header.js` | `@version 3.0` |
| `src/cat-tool-lookup/10-main.js` | 상수/공통 설정만 유지 |
| `src/cat-tool-lookup/20-parser.js` | 마크다운 셀/단락/줄바꿈 변환 helper |
| `src/cat-tool-lookup/30-storage.js` | sessionStorage, 인덱스, 검색 상태 |
| `src/cat-tool-lookup/40-ui.js` | 패널 마크업, 스타일, UI 이벤트, 미리보기 |
| `src/cat-tool-lookup/50-actions.js` | parse/insert 동작 |
| `src/cat-tool-lookup/60-hotkeys.js` | Alt+Q/W 단축키 |
| `src/cat-tool-lookup/90-load-log.js` | 로드 완료 로그 |
| `cat-tool-lookup.user.js` | `npm run build` 결과 |
| `docs/scripts-inventory.md` | lookup split 상태 갱신 |

## Task 1: RED Test

- [x] **Step 1: Add failing split tests**

Add tests that expect:
- manifest includes `20-parser.js`, `30-storage.js`, `40-ui.js`, `50-actions.js`, `60-hotkeys.js`, `90-load-log.js`.
- legacy `10-main.js` no longer owns parser/action/UI functions.
- `20-parser.js` `splitCells("| key | 원문 |  | 번역문 |")` returns `["key", "원문", "", "번역문"]`.

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "cat-tool-lookup" tools\userscript-standards.tests.js
```

Expected: lookup split test fails because the manifest still uses only `10-main.js`.

## Task 2: GREEN Implementation

- [x] **Step 1: Split source chunks**

Move code from `10-main.js` into:
- `20-parser.js`
- `30-storage.js`
- `40-ui.js`
- `50-actions.js`
- `60-hotkeys.js`
- `90-load-log.js`

- [x] **Step 2: Fix `splitCells()` empty-cell handling**

Use leading/trailing pipe trimming instead of filtering all empty cells.

- [x] **Step 3: Bump version**

Set:
- `src/cat-tool-lookup/00-userscript-header.js`: `@version 3.0`
- `src/cat-tool-lookup/10-main.js`: `const SCRIPT_VERSION = '3.0';`

- [x] **Step 4: Verify focused GREEN**

Run:

```powershell
node --test --test-name-pattern "cat-tool-lookup" tools\userscript-standards.tests.js
```

Expected: lookup tests pass.

## Task 3: Docs, Build, Verification

- [x] **Step 1: Update docs**

Update `docs/scripts-inventory.md` to mark lookup split complete.

- [x] **Step 2: Build and verify**

Run:

```powershell
npm run build
npm run verify
npm run test:local
git diff --check
```

Expected:
- build refreshes `cat-tool-lookup.user.js`.
- all checks pass.

- [x] **Step 3: Archive plan and commit**

Move this file to:

```text
docs/plans/completed/2026-05-05-lookup-light-source-split-plan.md
```

Then commit:

```powershell
git add -- cat-tool-lookup.user.js docs/plans docs/scripts-inventory.md src/cat-tool-lookup tools/userscript-standards.tests.js
git commit -m "refactor: split lookup source chunks"
```
