# Userscript Section Second Split Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Split the largest `cat-tool-chat` source sections into smaller feature-oriented files without changing runtime behavior.

**Architecture:** Keep `cat-tool-chat.user.js` as the only Tampermonkey deployment file. Keep `src/cat-tool-chat/manifest.json` as the single source of build order, and move large source chunks into subfolders under `src/cat-tool-chat/sections/`. The rebuild must preserve the deployed userscript except for the explicit version bump from `0.8.0` to `0.8.1`.

**Tech Stack:** Windows PowerShell, Node.js built-in test runner, `tools/build-userscript.js`, Tampermonkey userscript source files.

---

## File Structure

- Create: `src/cat-tool-chat/sections/16-modal/01-template.js`
- Create: `src/cat-tool-chat/sections/16-modal/02-styles.js`
- Create: `src/cat-tool-chat/sections/16-modal/03-selects.js`
- Delete: `src/cat-tool-chat/sections/16-modal-template-css.js`
- Create: `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- Create: `src/cat-tool-chat/sections/20-settings/02-phase-prompts.js`
- Create: `src/cat-tool-chat/sections/20-settings/03-category-guidelines.js`
- Create: `src/cat-tool-chat/sections/20-settings/04-system-prompts.js`
- Create: `src/cat-tool-chat/sections/20-settings/05-workspace.js`
- Create: `src/cat-tool-chat/sections/20-settings/06-export-import.js`
- Delete: `src/cat-tool-chat/sections/20-settings-panel.js`
- Create: `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- Create: `src/cat-tool-chat/sections/17-handlers/02-review-controls.js`
- Create: `src/cat-tool-chat/sections/17-handlers/03-modal-interaction.js`
- Create: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- Create: `src/cat-tool-chat/sections/17-handlers/05-review-history.js`
- Create: `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js`
- Create: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- Delete: `src/cat-tool-chat/sections/17-event-handlers.js`
- Modify: `src/cat-tool-chat/manifest.json`
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `cat-tool-chat.user.js`
- Modify: `chat/docs/build-workflow.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/known-issues.md`
- Modify: `tests/cat-tool-chat-batch-tabs.test.js`

## Task 1: Add Structure Regression Test

**Files:**
- Modify: `tests/cat-tool-chat-batch-tabs.test.js`

- [x] **Step 1: Write the failing structure test**

Add a test that reads `src/cat-tool-chat/manifest.json` and asserts:

```js
assert.ok(files.includes('sections/16-modal/01-template.js'));
assert.ok(files.includes('sections/16-modal/02-styles.js'));
assert.ok(files.includes('sections/16-modal/03-selects.js'));
assert.ok(files.includes('sections/17-handlers/01-attach-handlers.js'));
assert.ok(files.includes('sections/17-handlers/07-batch-actions.js'));
assert.ok(files.includes('sections/20-settings/01-shell-and-tabs.js'));
assert.ok(files.includes('sections/20-settings/06-export-import.js'));
assert.ok(!files.includes('sections/16-modal-template-css.js'));
assert.ok(!files.includes('sections/17-event-handlers.js'));
assert.ok(!files.includes('sections/20-settings-panel.js'));
```

- [x] **Step 2: Verify the test fails before implementation**

Run:

```powershell
node --test tests\cat-tool-chat-batch-tabs.test.js
```

Expected: FAIL because the new subfolder files are not listed in the manifest yet.

- [x] **Step 3: Keep the test unchanged until the source split is complete**

The implementation must satisfy this test by changing source structure and manifest order, not by weakening the assertions.

## Task 2: Split Section 16

**Files:**
- Create: `src/cat-tool-chat/sections/16-modal/01-template.js`
- Create: `src/cat-tool-chat/sections/16-modal/02-styles.js`
- Create: `src/cat-tool-chat/sections/16-modal/03-selects.js`
- Delete: `src/cat-tool-chat/sections/16-modal-template-css.js`
- Modify: `src/cat-tool-chat/manifest.json`

- [x] **Step 1: Capture a pre-split hash**

Run:

```powershell
npm run build:check
Get-FileHash .\cat-tool-chat.user.js -Algorithm SHA256
```

Record the hash in working notes.

- [x] **Step 2: Split by existing function anchors**

Use these boundaries:

```text
01-template.js: from the `// §16 모달 UI` section header through the end of `createModal()`
02-styles.js: from `function injectStyles()` through the end of `injectStyles()`
03-selects.js: from `function populateSelects(el)` through `renderChatPromptSelect(selectEl)`
```

- [x] **Step 3: Update manifest order**

Replace:

```json
"sections/16-modal-template-css.js"
```

with:

```json
"sections/16-modal/01-template.js",
"sections/16-modal/02-styles.js",
"sections/16-modal/03-selects.js"
```

- [x] **Step 4: Rebuild and compare behavior surface**

Run:

```powershell
npm run build
git diff -- cat-tool-chat.user.js
```

Expected: no runtime diff from the split itself. If version has not been bumped yet, the deployed file should be byte-equivalent after line-ending normalization.

## Task 3: Split Section 20

**Files:**
- Create: `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- Create: `src/cat-tool-chat/sections/20-settings/02-phase-prompts.js`
- Create: `src/cat-tool-chat/sections/20-settings/03-category-guidelines.js`
- Create: `src/cat-tool-chat/sections/20-settings/04-system-prompts.js`
- Create: `src/cat-tool-chat/sections/20-settings/05-workspace.js`
- Create: `src/cat-tool-chat/sections/20-settings/06-export-import.js`
- Delete: `src/cat-tool-chat/sections/20-settings-panel.js`
- Modify: `src/cat-tool-chat/manifest.json`

- [x] **Step 1: Split by existing inner-function blocks**

Use these boundaries:

```text
01-shell-and-tabs.js: `// §20 시스템 프롬프트 설정 패널`, `function showSettingsPanel()`, overlay shell HTML, settings tab switching, and variables used by later blocks
02-phase-prompts.js: `function refreshPhasePromptSlots()`
03-category-guidelines.js: `function refreshCategoryGuidelines()` through `function refreshCategoryTokenMeter()`
04-system-prompts.js: `function refresh()`, prompt list rendering, prompt CRUD button handlers
05-workspace.js: `function refreshSessionStats()` through danger-section handlers and session prune
06-export-import.js: export matrix helpers, export buttons, import handler, clear-all handler, and the closing brace of `showSettingsPanel()`
```

- [x] **Step 2: Preserve lexical scope**

Do not move functions outside `showSettingsPanel()`. Each split file remains a text continuation of the same function body.

- [x] **Step 3: Update manifest order**

Replace:

```json
"sections/20-settings-panel.js"
```

with the six `sections/20-settings/*.js` files in numeric order.

- [x] **Step 4: Rebuild and inspect deployed diff**

Run:

```powershell
npm run build
git diff -- cat-tool-chat.user.js
```

Expected: no behavior diff from the split itself.

## Task 4: Split Section 17

**Files:**
- Create: `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- Create: `src/cat-tool-chat/sections/17-handlers/02-review-controls.js`
- Create: `src/cat-tool-chat/sections/17-handlers/03-modal-interaction.js`
- Create: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- Create: `src/cat-tool-chat/sections/17-handlers/05-review-history.js`
- Create: `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js`
- Create: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- Delete: `src/cat-tool-chat/sections/17-event-handlers.js`
- Modify: `src/cat-tool-chat/manifest.json`

- [x] **Step 1: Split by top-level function anchors**

Use these boundaries:

```text
01-attach-handlers.js: section header through the end of `attachHandlers(el)`
02-review-controls.js: `updateReviewApplyStatus` through `refreshFailedChips`
03-modal-interaction.js: `scrollToReviewRow` through `withBatchLock`
04-batch-render.js: `summarizeValidationIssues` through `renderLogOutput`
05-review-history.js: `onCopyLogOutput` through `onCompareWithRun`
06-final-edit-and-review-apply.js: `getBatchFinalText` through `onChatRefineFromReview`
07-batch-actions.js: `renderReviewTable` through `onBatchRefetchResult`
```

- [x] **Step 2: Preserve function order**

Do not reorder functions. The generated userscript must match the previous order exactly apart from the version bump.

- [x] **Step 3: Update manifest order**

Replace:

```json
"sections/17-event-handlers.js"
```

with the seven `sections/17-handlers/*.js` files in numeric order.

- [x] **Step 4: Rebuild and inspect deployed diff**

Run:

```powershell
npm run build
git diff -- cat-tool-chat.user.js
```

Expected: no behavior diff from the split itself.

## Task 5: Bump Version and Update Docs

**Files:**
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `chat/docs/build-workflow.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/known-issues.md`

- [x] **Step 1: Bump userscript version**

Change:

```text
0.8.0
```

to:

```text
0.8.1
```

in the userscript header, ToC line, and `SCRIPT_VERSION`.

- [x] **Step 2: Update docs**

Document that 0.8.1 completed second-level physical splitting for `§16`, `§17`, and `§20`, while deeper function extraction remains a future refactor.

- [x] **Step 3: Rebuild**

Run:

```powershell
npm run build
```

Expected: root `cat-tool-chat.user.js` updates only for version markers after the split has already been validated.

## Task 6: Verify and Commit

**Files:**
- All files touched in Tasks 1-5

- [x] **Step 1: Run full verification**

Run:

```powershell
npm run verify
node --test tests\*.test.js
git diff --check -- cat-tool-chat.user.js src tools package.json docs tests
```

Expected:

```text
npm run verify exits 0
node --test tests\*.test.js exits 0
git diff --check exits 0
```

- [x] **Step 2: Smoke test watch mode**

Run:

```powershell
npm run watch
```

Expected output includes:

```text
cat-tool-chat.user.js already fresh.
Watching src\cat-tool-chat for changes...
```

Stop the watch process after the output appears.

- [x] **Step 3: Inspect deployed userscript diff**

Run:

```powershell
git diff -- cat-tool-chat.user.js
```

Expected: only `0.8.0` to `0.8.1` version marker changes.

- [x] **Step 4: Commit**

Run:

```powershell
git add -- cat-tool-chat.user.js src docs tests
git commit -m "v0.8.1: split large userscript sections"
```

Expected: commit succeeds. Leave unrelated untracked files uncommitted.

## Self-Review

- Spec coverage: covers structure test, all three target section splits, manifest order, docs, version bump, and verification.
- Placeholder scan: no `TBD`, `TODO`, or unresolved task placeholders remain.
- Type consistency: all paths use the existing `src/cat-tool-chat` manifest build flow and current Node test commands.
