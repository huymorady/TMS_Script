# Known Issue v0.8.30 TB Extractor Multi-Target Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve multiple Korean targets for the same source term from both API match terms and visible TB tooltip terms.

**Status:** Completed.

**Architecture:** Change `extractBatchApiTerms()` and `extractVisibleTbTerms()` from `Map<src,target>` to row arrays of `{source,target}`. Keep `buildBatchTbSummary()` as the single merge/de-dup/sort point so duplicate exact rows collapse there, while alternate targets survive.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, local pure tests, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add structure checks that TB extractors return row arrays, not `Map<src,target>` |
| `tests/cat-tool-chat-pure.test.js` | Add local behavior tests for API and visible duplicate-source TB terms |
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Add `normalizeTbTermRow()` and switch both extractors to row arrays |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Update fallback TB map builder to consume row arrays |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Expose TB extractor helpers for local tests |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.30` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.30` and refresh anchors if needed |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.30` |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move the active TB extractor row to resolved |
| `chat/docs/patch-history.md` | Add the `0.8.30` patch row |
| `chat/docs/source-navigation.md`, `section-reference.md`, `architecture-overview.md` | Document TB extractor row-array contract |

## Task 1: RED Tests

**Files:**
- Modify: `tools/source-layout.tests.js`
- Modify: `tests/cat-tool-chat-pure.test.js`

- [x] **Step 1: Add structure checks**

Check that:
- `normalizeTbTermRow()` exists
- `extractVisibleTbTerms()` and `extractBatchApiTerms()` use `const terms = []`
- extractor bodies do not use `new Map()`
- `buildBatchTbSummary()` consumes `term.source` / `term.target`
- `17-handlers/07-batch-actions.js` fallback consumes visible row objects

- [x] **Step 2: Add local behavior tests**

Add tests for:
- API `match_terms` with same source and different Korean targets returns both rows
- exact duplicate API rows collapse only in `buildBatchTbSummary()`
- visible tooltip terms with same source and different tooltip targets return both rows
- build summary preserves API-internal and visible-internal alternate targets

- [x] **Step 3: Verify RED**

Run:

```powershell
node --test --test-name-pattern "TB extractor|buildBatchTbSummary" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
```

Expected: fail because the extractors still return `Map<src,target>`.

## Task 2: GREEN Implementation

**Files:**
- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`

- [x] **Step 1: Add row normalization**

Add:

```js
function normalizeTbTermRow(source, target) {
    const s = String(source || '').trim();
    const t = String(target || '').trim();
    return s && t ? { source: s, target: t } : null;
}
```

- [x] **Step 2: Return row arrays from extractors**

Use `terms.push(row)` in both extractors. Do not de-duplicate inside extractors.

- [x] **Step 3: Keep merge/de-dup in `buildBatchTbSummary()`**

Update summary merge loops to read row objects. Exact duplicate target for the same source should still be de-duplicated by `_push()`.

- [x] **Step 4: Update fallback TB warning builder**

In `17-handlers/07-batch-actions.js`, change the fallback visible extractor loop from tuple destructuring to row object access.

- [x] **Step 5: Expose test hook exports**

Add `normalizeTbTermRow`, `extractVisibleTbTerms`, `extractBatchApiTerms`, and `buildBatchTbSummary` to `__TMS_TEST_EXPORTS__`.

## Task 3: Version, Docs, Build

**Files:**
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `chat/docs/known-issues.md`
- Modify: `chat/docs/patch-history.md`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/architecture-overview.md`
- Generated: `cat-tool-chat.user.js`

- [x] **Step 1: Bump version strings**

Update:

```text
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.30
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.30
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.30'
```

- [x] **Step 2: Move the known issue to resolved**

Move the active low severity `§4/§5 TB 요약` row to the resolved section.

- [x] **Step 3: Add patch history and reference notes**

Document that extractors return raw row arrays and only `buildBatchTbSummary()` owns merge/de-dup/sort.

- [x] **Step 4: Build generated userscript**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated with `0.8.30`.

## Task 4: Verification, Archive, Commit

**Files:**
- Move: `chat/docs/plans/2026-05-06-known-issue-v0830-tb-extractor-multitarget-plan.md` to `chat/docs/plans/completed/2026-05-06-known-issue-v0830-tb-extractor-multitarget-plan.md`

- [x] **Step 1: Run full verification**

Run:

```powershell
node --test --test-name-pattern "TB extractor|buildBatchTbSummary" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
npm run verify
npm run test:local
git diff --check
```

Expected:
- focused tests pass
- `npm run verify` passes
- `npm run test:local` passes
- `git diff --check` exits `0`, allowing only line-ending warnings

- [x] **Step 2: Archive the plan**

Move the plan to `chat/docs/plans/completed/`, set `Status: Completed`, and mark every checkbox complete.

- [x] **Step 3: Commit and push**

Run:

```powershell
git add -- cat-tool-chat.user.js src/cat-tool-chat tools/source-layout.tests.js chat/docs
git diff --cached --check
git commit -m "fix: preserve duplicate tb targets"
git push origin main
```
