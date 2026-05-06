# Known Issue v0.8.29 Preservation Warnings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add warn-only validation for escaped HTML/XML tags, URLs, and number sequences promised by the phase prompt contract, without promoting those tokens into hard placeholder gates.

**Status:** Completed.

**Architecture:** Keep `TOKEN_PATTERN_PARTS` focused on hard placeholder/protected-token validation. Add separate preservation warning extractors under §5 and surface their results through existing validation warnings, summary cards, review filters, and row chips.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, local pure tests, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add structure checks that preservation warnings exist and remain outside hard token pattern |
| `tests/cat-tool-chat-pure.test.js` | Add local behavior tests for escaped tag, URL, and number sequence warn-only behavior |
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Add preservation token extractors and warning arrays in `computeTranslationWarnings()` |
| `src/cat-tool-chat/sections/16-modal/01-template.js` | Add review filter option for preservation warnings |
| `src/cat-tool-chat/sections/16-modal/02-styles.js` | Add a preserve warning chip style if needed |
| `src/cat-tool-chat/sections/17-handlers/02-review-controls.js` | Name preserve warning chips in click toast details |
| `src/cat-tool-chat/sections/17-handlers/04-batch-render.js` | Count preserve warnings in batch summary stats |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Add row descriptor, filter, summary chip, and row chip for preserve warnings |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Expose preservation helpers under `__TMS_TEST_EXPORTS__` for local tests |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.29` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.29` and refresh anchors after build |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.29` |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move the active preservation warning issue to resolved |
| `chat/docs/patch-history.md` | Add the `0.8.29` patch row |
| `chat/docs/source-navigation.md`, `section-reference.md`, `architecture-overview.md` | Document hard token vs warn-only preservation boundary |

## Task 1: RED Tests

**Files:**
- Modify: `tools/source-layout.tests.js`
- Modify: `tests/cat-tool-chat-pure.test.js`

- [x] **Step 1: Add structure checks**

Add checks that `listEscapedMarkupTags`, `listUrls`, `listNumberSequences`, `escapedTagMismatch`, `urlMismatch`, and `numberSequenceMismatch` exist, and that the hard `TOKEN_PATTERN_PARTS` block does not contain the new preservation helper names.

- [x] **Step 2: Add local behavior tests**

Add tests for:
- escaped tag omission produces `warnings.escapedTagMismatch` while `validatePhase3Compact().ok` remains `true`
- URL omission produces `warnings.urlMismatch`
- number sequence change/order produces `warnings.numberSequenceMismatch`
- `buildTokenPattern()` does not match a bare URL or plain number
- Phase 4+5 `t: null` fallback still computes preservation warnings from the Phase 3 final text
- URL 끝 괄호 false positive와 실패한 Phase 4+5 warning source fallback

- [x] **Step 3: Verify RED**

Run:

```powershell
node --test --test-name-pattern "preservation|token pattern" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
```

Expected: fail because the new helpers and warning fields do not exist yet.

## Task 2: GREEN Implementation

**Files:**
- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`

- [x] **Step 1: Add warn-only preservation extractors**

Add helpers near the hard token helpers:

```js
function listEscapedMarkupTags(text) { ... }
function listUrls(text) { ... }
function listNumberSequences(text) { ... }
function buildOrderedPreservationMismatch(id, expected, actual, kind) { ... }
```

The number extractor must strip hard tokens, escaped tags, and URLs first so URL query numbers and placeholder indices are not double-counted as standalone number warnings.

- [x] **Step 2: Add warning arrays**

Extend `computeTranslationWarnings()` with:

```js
const escapedTagMismatch = [];
const urlMismatch = [];
const numberSequenceMismatch = [];
```

Push ordered mismatches for each item and return them alongside existing warnings. These warning arrays must not affect `ok`.

- [x] **Step 3: Expose test hook exports**

Add the new helpers to `__TMS_TEST_EXPORTS__`.

- [x] **Step 4: Verify GREEN**

Run the focused test command again and confirm it passes.

## Task 3: Review UI Surfacing

**Files:**
- Modify: `src/cat-tool-chat/sections/16-modal/01-template.js`
- Modify: `src/cat-tool-chat/sections/16-modal/02-styles.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/02-review-controls.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

- [x] **Step 1: Add preserve warning aggregation helpers**

Add helpers that collect preserve warning IDs and format row-level details from `escapedTagMismatch`, `urlMismatch`, and `numberSequenceMismatch`.

- [x] **Step 2: Add UI filter and summary count**

Add a `warn-preserve` review filter, include preserve warning IDs in `buildBatchSummaryStats()`, and add a `Warn 보존` summary card.

- [x] **Step 3: Add row chip and toast label**

- [x] **Step 4: Apply review corrections**

After subagent review, add two small corrections:
- `trimUrlToken()` trims only surrounding punctuation / unbalanced closing brackets so `(https://...)` does not produce a false URL mismatch.
- Review warning source falls back to Phase 3 when Phase 4+5 validation failed, matching the actual review row render source.

Rows with any preserve warning get a `tw-review-warn-preserve` chip with a tooltip summarizing expected/actual preserved tokens. Clicking it should show a `보존 토큰` toast.

## Task 4: Version, Docs, Build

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
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.29
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.29
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.29'
```

- [x] **Step 2: Move the known issue to resolved**

Move the active High severity `§5/§9` preservation row to the resolved section. The review correction also resolves the low severity `§17` warning filter row.

- [x] **Step 3: Add patch history and reference notes**

Document the key boundary: hard `TOKEN_PATTERN_PARTS` still drives placeholder pass/fail, while escaped tag/URL/number sequence checks are warn-only.

- [x] **Step 4: Build generated userscript**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated with `0.8.29`.

## Task 5: Verification, Archive, Commit

**Files:**
- Move: `chat/docs/plans/2026-05-06-known-issue-v0829-preservation-warnings-plan.md` to `chat/docs/plans/completed/2026-05-06-known-issue-v0829-preservation-warnings-plan.md`

- [x] **Step 1: Run full verification**

Run:

```powershell
node --test --test-name-pattern "preservation|token pattern" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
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
git commit -m "fix: warn on preserved token drift"
git push origin main
```
