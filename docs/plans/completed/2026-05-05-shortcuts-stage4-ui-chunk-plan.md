# Shortcuts Stage 4 UI Chunk Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cat-tool-shortcuts`의 마지막 큰 UI chunk를 토스트, 도움말 패널, 로드 로그 단위로 나누고 기존 단축키 동작은 유지한다.

**Architecture:** `80-ui.js`를 더 작은 런타임 chunk 3개로 나눈다. `80-toast.js`는 토스트 DOM과 `window.catToast`만 소유하고, `81-help-panel.js`는 도움말 패널 생성/초기화와 `makeDraggable()` 연결만 소유한다. `90-load-log.js`는 로드 완료 콘솔 안내만 담당한다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript IIFE, manifest-based build chunks, Node test runner

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | UI chunk 분리 구조 테스트 추가 및 shortcut manifest 기대값 갱신 |
| `src/cat-tool-shortcuts/manifest.json` | `80-ui.js`를 `80-toast.js`, `81-help-panel.js`, `90-load-log.js`로 교체 |
| `src/cat-tool-shortcuts/00-userscript-header.js` | `@version 7.0` |
| `src/cat-tool-shortcuts/10-main.js` | `SCRIPT_VERSION = '7.0'` |
| `src/cat-tool-shortcuts/80-toast.js` | 토스트 컨테이너, 스타일, 표시 함수, `window.catToast` 등록 |
| `src/cat-tool-shortcuts/81-help-panel.js` | 도움말 패널 생성, 닫기/접기/드래그, DOM 준비 초기화 |
| `src/cat-tool-shortcuts/90-load-log.js` | 로드 완료 콘솔 로그 |
| `src/cat-tool-shortcuts/80-ui.js` | 제거 |
| `cat-tool-shortcuts.user.js` | `npm run build` 결과 |
| `docs/scripts-inventory.md` | shortcut UI chunk 분리 완료 상태 반영 |
| `docs/plans/2026-05-05-shortcuts-structure-master-plan.md` | Stage 4 완료 상태 갱신 |

## Status

Completed. `cat-tool-shortcuts` now builds toast, help panel, and load log UI from separate chunks while keeping the same user-facing shortcut behavior.

## Task 1: RED Test

- [x] **Step 1: Add failing UI split test**

Add a test to `tools/userscript-standards.tests.js` that expects:

```js
const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
assert.deepEqual(manifest.files, [
  "00-userscript-header.js",
  "01-iife-open.js",
  "../shared/dom-value.js",
  "../shared/panel.js",
  "../shared/hotkeys.js",
  "10-main.js",
  "20-shortcuts.js",
  "30-tb.js",
  "40-search.js",
  "50-cat-list.js",
  "60-tags.js",
  "../shared/clipboard.js",
  "70-speller.js",
  "80-toast.js",
  "81-help-panel.js",
  "90-load-log.js",
  "99-iife-close.js",
]);
```

The same test should verify:
- `80-toast.js` defines `initToast()`, `showToast()`, and `window.catToast = showToast`.
- `81-help-panel.js` defines `initHelpPanel()`, uses `makeDraggable()`, and keeps `DOMContentLoaded` fallback.
- `90-load-log.js` logs with `SCRIPT_VERSION`.
- `80-ui.js` is no longer in the manifest.

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "cat-tool-shortcuts splits UI helpers" tools\userscript-standards.tests.js
```

Expected:

```text
not ok ... cat-tool-shortcuts splits UI helpers
```

The failure should be caused by the manifest still using `80-ui.js`.

## Task 2: GREEN Implementation

- [x] **Step 1: Split `80-ui.js`**

Create:
- `src/cat-tool-shortcuts/80-toast.js`
- `src/cat-tool-shortcuts/81-help-panel.js`
- `src/cat-tool-shortcuts/90-load-log.js`

Remove:
- `src/cat-tool-shortcuts/80-ui.js`

- [x] **Step 2: Update manifest**

Use this order near the end:

```json
    "../shared/clipboard.js",
    "70-speller.js",
    "80-toast.js",
    "81-help-panel.js",
    "90-load-log.js",
    "99-iife-close.js"
```

- [x] **Step 3: Bump shortcut version**

Change:
- `src/cat-tool-shortcuts/00-userscript-header.js`: `@version 7.0`
- `src/cat-tool-shortcuts/10-main.js`: `const SCRIPT_VERSION = '7.0';`

- [x] **Step 4: Verify focused GREEN**

Run:

```powershell
node --test --test-name-pattern "cat-tool-shortcuts splits UI helpers|cat-tool-shortcuts splits feature chunks" tools\userscript-standards.tests.js
```

Expected: selected tests pass.

## Task 3: Docs And Build

- [x] **Step 1: Update docs**

Update:
- `docs/scripts-inventory.md`: shortcut UI chunk split is completed.
- `docs/plans/2026-05-05-shortcuts-structure-master-plan.md`: Stage 4 completed.

- [x] **Step 2: Build**

Run:

```powershell
npm run build
```

Expected:

```text
Built cat-tool-shortcuts.user.js from src\cat-tool-shortcuts
```

## Task 4: Verification And Commit

- [x] **Step 1: Full verification**

Run:

```powershell
npm run verify
npm run test:local
git diff --check
```

Expected:
- `npm run verify` passes.
- `npm run test:local` passes.
- `git diff --check` reports no whitespace errors.

- [x] **Step 2: Archive completed plan and commit**

Move this file to:

```text
docs/plans/completed/2026-05-05-shortcuts-stage4-ui-chunk-plan.md
```

Then run:

```powershell
git add -- cat-tool-shortcuts.user.js docs/plans docs/scripts-inventory.md src/cat-tool-shortcuts tools/userscript-standards.tests.js
git commit -m "refactor: split shortcuts ui helpers"
```

Expected:

```text
[main <hash>] refactor: split shortcuts ui helpers
```
