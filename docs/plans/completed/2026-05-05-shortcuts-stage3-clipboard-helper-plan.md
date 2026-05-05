# Shortcuts Stage 3 Clipboard Helper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cat-tool-shortcuts`의 맞춤법 검사 복사 경로를 `src/shared/clipboard.js`로 옮기고, 복사 실패 시 성공처럼 맞춤법 검사 탭을 열지 않게 만든다.

**Architecture:** `src/shared/clipboard.js`는 브라우저 공통 클립보드 API와 textarea fallback만 담당한다. `70-speller.js`는 현재/전체 세그먼트 텍스트 수집, 성공 toast, 실패 toast, speller tab open 정책만 가진다. helper는 manifest에서 `70-speller.js`보다 먼저 조립한다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript IIFE, manifest-based build chunks, Node test runner

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | clipboard helper 적용 구조 테스트 추가 |
| `src/cat-tool-shortcuts/manifest.json` | `../shared/clipboard.js`를 `70-speller.js` 앞에 추가 |
| `src/cat-tool-shortcuts/00-userscript-header.js` | `@version 6.9` |
| `src/cat-tool-shortcuts/10-main.js` | `SCRIPT_VERSION = '6.9'` |
| `src/cat-tool-shortcuts/70-speller.js` | `copyTextToClipboard()` 사용, 실패 처리 추가 |
| `cat-tool-shortcuts.user.js` | `npm run build` 결과 |
| `docs/scripts-inventory.md` | `clipboard.js` 적용 상태 갱신 |
| `src/shared/README.md` | `cat-tool-shortcuts` clipboard 적용 예시 갱신 |
| `docs/plans/2026-05-05-shortcuts-structure-master-plan.md` | Stage 3 완료 상태 갱신 |

## Status

Completed. `cat-tool-shortcuts` now includes `../shared/clipboard.js` before `70-speller.js`; spelling copy paths use `copyTextToClipboard()` and show a failure toast without opening the speller tab when copying fails.

## Task 1: RED Test

- [x] **Step 1: Add failing clipboard test**

Add this test to `tools/userscript-standards.tests.js`:

```js
test("cat-tool-shortcuts uses shared clipboard helper for speller copy", () => {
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
    "../shared/clipboard.js",
    "70-speller.js",
    "80-ui.js",
    "99-iife-close.js",
  ]);

  const spellerSource = fs.readFileSync(path.join(sourceRoot, "70-speller.js"), "utf8");
  assert.match(spellerSource, /async\s+function\s+copyForSpellCheck\s*\(/);
  assert.match(spellerSource, /await\s+copyTextToClipboard\s*\(/);
  assert.match(spellerSource, /catch\s*\(/);
  assert.doesNotMatch(spellerSource, /navigator\.clipboard\.writeText/);
});
```

- [x] **Step 2: Verify RED**

Run:
```powershell
node --test --test-name-pattern "cat-tool-shortcuts uses shared clipboard" tools\userscript-standards.tests.js
```

Expected:
```text
not ok ... cat-tool-shortcuts uses shared clipboard helper for speller copy
```

The failure should be caused by missing `../shared/clipboard.js` manifest entry or direct `navigator.clipboard.writeText()`.

## Task 2: GREEN Implementation

- [x] **Step 1: Update manifest**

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
    "../shared/clipboard.js",
    "70-speller.js",
    "80-ui.js",
    "99-iife-close.js"
  ]
}
```

- [x] **Step 2: Bump shortcut version**

Change:
- `src/cat-tool-shortcuts/00-userscript-header.js`: `@version 6.9`
- `src/cat-tool-shortcuts/10-main.js`: `const SCRIPT_VERSION = '6.9';`

- [x] **Step 3: Replace direct clipboard writes**

Add this helper to `src/cat-tool-shortcuts/70-speller.js`:

```js
  async function copyForSpellCheck(text, successMessage, logMessage) {
    try {
      const copied = await copyTextToClipboard(text);
      if (!copied) throw new Error('clipboard fallback failed');
      showToast(successMessage);
      console.log(logMessage);
      window.open(SPELLER_URL, '_blank');
    } catch (error) {
      showToast('⚠ 클립보드 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
      console.log(`${LOG_PREFIX} 클립보드 복사 실패`, error);
    }
  }
```

Change `spellCheckCurrent()` to call:
```js
    copyForSpellCheck(
      text,
      `📝 맞춤법 검사: ${text.length}자 복사됨`,
      `${LOG_PREFIX} 현재 세그먼트 복사 완료 (${text.length}자)`
    );
```

Change `spellCheckAll()` to call:
```js
    copyForSpellCheck(
      combined,
      `📝 전체 맞춤법 검사: ${texts.length}개 세그먼트 복사됨`,
      `${LOG_PREFIX} 전체 세그먼트 복사 완료 (${texts.length}개, ${combined.length}자)`
    );
```

- [x] **Step 4: Verify focused GREEN**

Run:
```powershell
node --test --test-name-pattern "cat-tool-shortcuts uses shared clipboard|cat-tool-shortcuts splits feature chunks" tools\userscript-standards.tests.js
```

Expected: selected tests pass.

## Task 3: Docs And Build

- [x] **Step 1: Update docs**

Update:
- `docs/scripts-inventory.md`: `clipboard.js` applied to `cat-tool-shortcuts`.
- `src/shared/README.md`: shortcut example includes `clipboard.js` for speller copy.
- `docs/plans/2026-05-05-shortcuts-structure-master-plan.md`: Stage 3 completed, Stage 4 next.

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
docs/plans/completed/2026-05-05-shortcuts-stage3-clipboard-helper-plan.md
```

Then run:
```powershell
git add -- cat-tool-shortcuts.user.js docs/plans docs/scripts-inventory.md src/cat-tool-shortcuts src/shared/README.md tools/userscript-standards.tests.js
git commit -m "refactor: apply clipboard helper to shortcuts"
```

Expected:
```text
[main <hash>] refactor: apply clipboard helper to shortcuts
```
