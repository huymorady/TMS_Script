# Known Issues v0.8.15 API Retry Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the API/retry known issues by making batch note fetches adaptive and making phase result readback fail-closed with a documented stale-confirm retry.

**Architecture:** Keep API calls inside the existing userscript helpers. `fetchBatchNotes` owns adaptive chunk shrink on retryable server/URL failures, while batch phase execution uses a named result-read helper that checks `fetchOk` on every snapshot and performs a short stale confirmation pass before final failure. Defaults stay conservative and are documented as constants.

**Tech Stack:** Tampermonkey userscript source chunks, TMS REST API helpers, Node.js source-layout tests, local VM pure helper tests, Markdown docs.

---

## File Structure

| File | Role |
|---|---|
| `chat/docs/plans/completed/2026-05-05-known-issues-v0815-api-retry-plan.md` | This implementation plan after completion |
| `tests/cat-tool-chat-pure.test.js` | Local helper tests for batch note chunk normalization and retryable error classification |
| `tools/source-layout.tests.js` | Tracked source checks for adaptive note fetch and result readback contracts |
| `src/cat-tool-chat/00-userscript-header.js` | Userscript version bump |
| `src/cat-tool-chat/01-iife-open.js` | ToC/banner version bump |
| `src/cat-tool-chat/sections/01-constants.js` | Version and retry/chunk constants |
| `src/cat-tool-chat/sections/15-batch-state.js` | Adaptive `fetchBatchNotes`, snapshot fetchOk handling, stale-confirm result helper |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Phase execution uses stale-confirm result helper |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Test exports for pure helper tests |
| `chat/docs/known-issues.md` | Move resolved API/retry rows to solved section |
| `chat/docs/patch-history.md` | Add `v0.8.15` row |
| `chat/docs/section-reference.md` | Document API/retry helper roles |
| `chat/docs/source-navigation.md` | Add v0.8.15 helper map |
| `chat/docs/verification-matrix.md` | Add verification coverage |
| `cat-tool-chat.user.js` | Generated artifact |

## Task 1: RED Tests

- [x] **Step 1: Add pure helper tests**

Add tests proving `normalizeBatchNotesChunkSize` clamps invalid values and `isRetryableBatchNotesError` returns true for 502/504/414/431 style errors.

- [x] **Step 2: Add tracked source-layout checks**

Add one test proving:

```js
[
  "const BATCH_NOTES_CHUNK_SIZE = 100",
  "const BATCH_NOTES_CHUNK_MIN = 10",
  "function normalizeBatchNotesChunkSize(",
  "function isRetryableBatchNotesError(",
  "async function fetchBatchNotesChunk(",
  "function mergeBatchNotes(",
  "chunkSize = Math.max(BATCH_NOTES_CHUNK_MIN, Math.floor(chunkSize / 2))",
  "if (!snapshot.fetchOk)",
  "SNAPSHOT_FAIL",
  "async function waitForExpectedBatchResultWithStaleConfirm(",
  "BATCH_STALE_CONFIRM_ATTEMPTS",
  "waitForExpectedBatchResultWithStaleConfirm(run, phaseTag, previousRaw, attemptId)",
]
```

exist in the appropriate source files.

- [x] **Step 3: Run RED tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
```

Expected: tests fail before the helpers and call-site rewiring exist.

## Task 2: Implement API Retry Helpers

- [x] **Step 1: Add constants**

Add:

```js
const BATCH_NOTES_CHUNK_SIZE = 100;
const BATCH_NOTES_CHUNK_MIN = 10;
const BATCH_STALE_CONFIRM_ATTEMPTS = 3;
const BATCH_STALE_CONFIRM_INTERVAL_MS = 1000;
```

- [x] **Step 2: Split batch note helpers**

Add `normalizeBatchNotesChunkSize`, `isRetryableBatchNotesError`, `fetchBatchNotesChunk`, and `mergeBatchNotes`.

- [x] **Step 3: Make `fetchBatchNotes` adaptive**

Replace the fixed `CHUNK_SIZE` loop with a loop that retries the same offset at half chunk size on retryable failures until `BATCH_NOTES_CHUNK_MIN`, then throws.

- [x] **Step 4: Check `fetchOk` inside result polling**

Change `waitForExpectedBatchResult` so each loop reads:

```js
const snapshot = await fetchSavedResultSnapshot(run.storageStringId);
if (!snapshot.fetchOk) {
    appendBatchLog(..., 'warn');
    if (attempt < maxAttempts) { await sleep(intervalMs); continue; }
    throw makeWorkflowError(..., 'SNAPSHOT_FAIL');
}
const raw = snapshot.raw;
```

- [x] **Step 5: Add stale-confirm helper**

Add `waitForExpectedBatchResultWithStaleConfirm`. It calls `waitForExpectedBatchResult`, catches only `workflowCode === 'STALE_RESULT'`, appends a warning log, and retries with `BATCH_STALE_CONFIRM_ATTEMPTS` and `BATCH_STALE_CONFIRM_INTERVAL_MS`.

- [x] **Step 6: Rewire phase execution**

Change `executeBatchPhaseTask` to call `waitForExpectedBatchResultWithStaleConfirm(run, phaseTag, previousRaw, attemptId)`.

- [x] **Step 7: Export pure helpers**

Expose `normalizeBatchNotesChunkSize` and `isRetryableBatchNotesError` in `__TMS_TEST_EXPORTS__`.

## Task 3: Docs and Version

- [x] **Step 1: Bump to `0.8.15`**

Update userscript header, IIFE banner, `SCRIPT_VERSION`, and generated output.

- [x] **Step 2: Update known issues**

Move the active rows for `fetchBatchNotes` adaptive batching, stale phase retry, and `fetchOk` caller contract into the solved section.

- [x] **Step 3: Update reference docs**

Update `section-reference.md`, `source-navigation.md`, `verification-matrix.md`, and `patch-history.md` with the new helper names and behavior.

- [x] **Step 4: Update master plan**

Mark v0.8.15 complete and point the next wave to v0.8.16 token/language validation.

## Task 4: Build and Verify

- [x] **Step 1: Build**

Run:

```powershell
npm run build
```

- [x] **Step 2: Verify**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
npm run verify
npm run test:local
git diff --check
```

- [x] **Step 3: Commit**

Move this plan to `chat/docs/plans/completed/`, then commit:

```powershell
git add --all
git commit -m "v0.8.15: harden batch API retry contracts"
```
