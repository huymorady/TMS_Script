# Shortcuts Stage 2 Feature Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cat-tool-shortcuts`의 큰 `10-main.js`를 기능별 source chunk로 나눠 이후 패치 위치를 빠르게 찾을 수 있게 만든다.

**Architecture:** IIFE와 shared helper 조립 순서는 유지한다. `10-main.js`에는 상수, 상태, 공통 DOM/selection utility만 남기고, shortcut router, TB, TM search, CAT list, tag insertion, speller, UI/startup code를 별도 파일로 이동한다. 함수 선언은 같은 IIFE scope에 남기므로 런타임 동작은 바꾸지 않는다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript IIFE, manifest-based build chunks, Node test runner

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | Stage 2 manifest/source split 구조 테스트 추가 및 기존 shortcut manifest 기대값 갱신 |
| `src/cat-tool-shortcuts/manifest.json` | `20-shortcuts.js` ~ `80-ui.js` source chunk 추가 |
| `src/cat-tool-shortcuts/00-userscript-header.js` | `@version 6.8` |
| `src/cat-tool-shortcuts/10-main.js` | 상수, 상태, 공통 utility만 유지 |
| `src/cat-tool-shortcuts/20-shortcuts.js` | keydown listener와 shortcut router |
| `src/cat-tool-shortcuts/30-tb.js` | TB 추가/context menu/popup fill |
| `src/cat-tool-shortcuts/40-search.js` | TM/global search |
| `src/cat-tool-shortcuts/50-cat-list.js` | CAT list check button click |
| `src/cat-tool-shortcuts/60-tags.js` | source tag insertion |
| `src/cat-tool-shortcuts/70-speller.js` | current/all speller copy/open |
| `src/cat-tool-shortcuts/80-ui.js` | toast/help panel/startup log |
| `cat-tool-shortcuts.user.js` | `npm run build` 결과 |
| `docs/scripts-inventory.md` | shortcut chunk 구조 갱신 |
| `docs/plans/2026-05-05-shortcuts-structure-master-plan.md` | Stage 2 완료 상태 갱신 |

## Status

Completed. `cat-tool-shortcuts` now builds from focused feature chunks: shortcuts, TB, search, CAT list, tags, speller, and UI/startup.

## Task 1: RED Test

- [x] **Step 1: Add failing split test**

Add this test to `tools/userscript-standards.tests.js`:

```js
test("cat-tool-shortcuts splits feature chunks", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-shortcuts");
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
    "70-speller.js",
    "80-ui.js",
    "99-iife-close.js",
  ]);

  const mainSource = fs.readFileSync(path.join(sourceRoot, "10-main.js"), "utf8");
  assert.doesNotMatch(mainSource, /document\.addEventListener\('keydown'/);
  assert.doesNotMatch(mainSource, /function\s+handleTbAdd\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+triggerGlobalSearch\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+clickCatCheckButton\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+insertNextTag\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+spellCheckCurrent\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+initHelpPanel\s*\(/);

  const chunks = {
    "20-shortcuts.js": [/document\.addEventListener\('keydown', handleCtrlEnterSaveShortcut, true\)/, /function\s+runNumberShortcut\s*\(/],
    "30-tb.js": [/function\s+handleTbAdd\s*\(/, /function\s+fillTbPopup\s*\(/],
    "40-search.js": [/function\s+triggerGlobalSearch\s*\(/, /function\s+fillTmSearch\s*\(/],
    "50-cat-list.js": [/function\s+clickCatCheckButton\s*\(/],
    "60-tags.js": [/function\s+insertNextTag\s*\(/],
    "70-speller.js": [/function\s+spellCheckCurrent\s*\(/, /function\s+spellCheckAll\s*\(/],
    "80-ui.js": [/function\s+initToast\s*\(/, /function\s+initHelpPanel\s*\(/, /window\.catToast\s*=\s*showToast/],
  };
  for (const [file, patterns] of Object.entries(chunks)) {
    const source = fs.readFileSync(path.join(sourceRoot, file), "utf8");
    for (const pattern of patterns) assert.match(source, pattern, `${file} includes ${pattern}`);
  }
});
```

- [x] **Step 2: Verify RED**

Run:
```powershell
node --test --test-name-pattern "cat-tool-shortcuts splits feature chunks" tools\userscript-standards.tests.js
```

Expected:
```text
not ok ... cat-tool-shortcuts splits feature chunks
```

The failure should be caused by missing chunk files or old manifest order.

## Task 2: GREEN Split

- [x] **Step 1: Split source chunks**

Move the current `10-main.js` sections as follows:

| Source range | Destination |
|---|---|
| constants/state/common utility | `10-main.js` |
| `document.addEventListener`, `handleCtrlEnterSaveShortcut`, `handleAltShortcut`, `runNumberShortcut` | `20-shortcuts.js` |
| `handleTbAdd`, `triggerContextMenu`, `fillTbPopup` | `30-tb.js` |
| `triggerGlobalSearch`, `fillTmSearch` | `40-search.js` |
| `clickCatCheckButton` | `50-cat-list.js` |
| `insertNextTag` | `60-tags.js` |
| `spellCheckCurrent`, `spellCheckAll` | `70-speller.js` |
| toast, help panel, init, load logs | `80-ui.js` |

- [x] **Step 2: Update manifest**

Use this exact order in `src/cat-tool-shortcuts/manifest.json`:

```json
{
  "files": [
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
    "70-speller.js",
    "80-ui.js",
    "99-iife-close.js"
  ]
}
```

- [x] **Step 3: Bump shortcut version**

Change:
- `src/cat-tool-shortcuts/00-userscript-header.js`: `@version 6.8`
- `src/cat-tool-shortcuts/10-main.js`: `const SCRIPT_VERSION = '6.8';`

- [x] **Step 4: Verify focused GREEN**

Run:
```powershell
node --test --test-name-pattern "cat-tool-shortcuts splits feature chunks|cat-tool-shortcuts hotkey router|cat-tool-shortcuts uses shared" tools\userscript-standards.tests.js
```

Expected: all selected tests pass.

## Task 3: Docs And Build

- [x] **Step 1: Update docs**

Update:
- `docs/scripts-inventory.md`: `cat-tool-shortcuts` now uses feature chunks.
- `docs/plans/2026-05-05-shortcuts-structure-master-plan.md`: Stage 2 completed, Stage 3 next.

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
docs/plans/completed/2026-05-05-shortcuts-stage2-feature-split-plan.md
```

Then run:
```powershell
git add -- cat-tool-shortcuts.user.js docs/plans docs/scripts-inventory.md src/cat-tool-shortcuts tools/userscript-standards.tests.js
git commit -m "refactor: split shortcuts feature sections"
```

Expected:
```text
[main <hash>] refactor: split shortcuts feature sections
```
