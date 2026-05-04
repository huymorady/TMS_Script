# Known Issues v0.8.18 Applied Override Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the applied-from-batch and review override storage issues by adding explicit schema migration, normalizing legacy records in-place, removing full applied text snapshots from localStorage, and tightening override GC around known batch runs.

**Architecture:** Treat `CURRENT_SCHEMA_VERSION = 2` as the first real localStorage migration. The migration delegates to named helpers in `§11` and `§12`, so normal load paths and schema migration share one normalization contract. Applied records become signature-only (`hash` + `textLength`) with a record schema marker. Review override entries become `{schemaVersion, text, updatedAt}`. Override GC builds a single run index from `BATCH_RUNS`, clears stale active-run IDs only during confirmed GC, and prunes only against real known runs.

**Tech Stack:** Tampermonkey userscript source chunks, localStorage schema migration, Node.js source-layout tests, ignored local pure tests, Markdown docs.

---

## File Structure

| File | Role |
|---|---|
| `tools/source-layout.tests.js` | Tracked checks for schema migration, applied signature storage, Set-only orphan prune, override normalization, and GC index helpers |
| `src/cat-tool-chat/00-userscript-header.js` | Userscript version bump |
| `src/cat-tool-chat/01-iife-open.js` | ToC/banner version bump |
| `src/cat-tool-chat/sections/01-constants.js` | `SCRIPT_VERSION`, `CURRENT_SCHEMA_VERSION`, `SCHEMA_MIGRATIONS[2]` |
| `src/cat-tool-chat/sections/11-applied-from-batch.js` | Applied record v2 normalization, migration, text signature comparison, Set-only prune |
| `src/cat-tool-chat/sections/12-review-overrides.js` | Override entry v2 normalization, migration, GC run index, stale active-run handling |
| `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js` | Review GC preview uses the same GC index |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Applied drift checks use hash/length signatures |
| `src/cat-tool-chat/sections/07-sessions.js`, `08-idb-backup.js` | Update applied prune callers to pass `Set` contracts |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Test exports for new helpers |
| `chat/docs/*` | Known issue, reference, state, architecture, history, verification updates |
| `cat-tool-chat.user.js` | Generated artifact |

## Task 1: RED Tests

- [x] **Step 1: Add source-layout checks**

Add a test named `applied and override storage migrations are explicit` that checks:

```js
"const CURRENT_SCHEMA_VERSION = 2"
"2: function migrateTo2"
"migrateAppliedFromBatchStorage"
"migrateReviewOverridesStorage"
"const APPLIED_FROM_BATCH_RECORD_VERSION = 2"
"function normalizeAppliedFromBatchRecord("
"function getAppliedFromBatchTextState("
"function assertRunIdSet("
"throw new TypeError('pruneAppliedFromBatchOrphans requires a Set of allowed runIds.')"
"const REVIEW_OVERRIDE_ENTRY_VERSION = 2"
"function normalizeReviewOverrideEntry("
"function buildReviewOverrideGcIndex("
"function normalizeActiveRunIdForKnownRuns("
"staleActiveRunId"
"function getOverridePreservationPromptMeta("
```

- [x] **Step 2: Run RED test**

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected: fail before the helpers exist.

## Task 2: Schema and Applied Migration

- [x] **Step 1: Bump source version to `0.8.18`**

Update userscript header, IIFE ToC version, and `SCRIPT_VERSION`.

- [x] **Step 2: Register schema migration v2**

Set `CURRENT_SCHEMA_VERSION = 2` and add `SCHEMA_MIGRATIONS[2]` that calls the applied and override migration helpers.

- [x] **Step 3: Normalize applied records**

Add `APPLIED_FROM_BATCH_RECORD_VERSION = 2`, `normalizeAppliedFromBatchRecord`, and `migrateAppliedFromBatchStorage`.

Rules:
- string legacy records become signature records.
- object records preserve `runId`, `phase`, `appliedAt`, `hash`, `textLength`.
- old `text` snapshots are removed after computing `hash`/`textLength`.
- missing `runId` gets `runIdMissingReason` so `null` is no longer ambiguous.

- [x] **Step 4: Compare applied state by signature**

Add `getAppliedFromBatchTextState(record, currentText)` and replace direct `a.text` comparisons in review rendering.

- [x] **Step 5: Enforce Set-only orphan pruning**

Add `assertRunIdSet` and make `pruneAppliedFromBatchOrphans()` reject non-Set input. Update import/restore callers to pass `new Set(Object.keys(runs))`.

## Task 3: Review Override Migration and GC Contract

- [x] **Step 1: Normalize override entries**

Add `REVIEW_OVERRIDE_ENTRY_VERSION = 2`, `normalizeReviewOverrideEntry`, `normalizeReviewOverridesMap`, and `migrateReviewOverridesStorage`.

Rules:
- legacy string entries become `{schemaVersion: 2, text, updatedAt}`.
- invalid entries are dropped during migration.
- `setReviewOverride()` writes the v2 object shape.

- [x] **Step 2: Centralize override GC run index**

Add `buildReviewOverrideGcIndex({clearStaleActive})` and `normalizeActiveRunIdForKnownRuns()`. Only real `BATCH_RUNS` keys count as known. A stale active ID is preserved for preview but cleared during confirmed GC.

- [x] **Step 3: Reuse GC index in UI preview**

Update `onReviewOverrideGc()` so preview and actual GC use the same stale-active/known-run rule.

- [x] **Step 4: Clarify override re-run guard**

Add `getOverridePreservationPromptMeta()` and make `confirmBatchOverridePreservation()` call it. The helper documents that the warning applies to final-candidate-affecting phase reruns.

## Task 4: Docs, Build, Verify, Commit

- [x] **Step 1: Build generated userscript**

Run:

```powershell
npm run build
```

- [x] **Step 2: Update docs**

Move the `§1`, `§11`, and `§12` rows into solved. Update patch history, source navigation, section reference, architecture overview, state map, verification matrix, and master plan.

- [x] **Step 3: Verify**

Run:

```powershell
node --test tools\source-layout.tests.js
node --test tests\cat-tool-chat-pure.test.js
npm run verify
npm run test:local
git diff --check
```

- [x] **Step 4: Commit**

Move this plan to `chat/docs/plans/completed/`, then commit:

```powershell
git add --all
git commit -m "v0.8.18: migrate applied and override storage"
```
