# Known Issues v0.8.14 Storage Tuning Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the retention/settings known issues by moving session TTL, session backup threshold, batch run keep count, old-run age, and segment watcher polling interval behind a small localStorage-backed tuning contract with workspace UI controls.

**Architecture:** Defaults remain unchanged for compatibility. Runtime behavior reads sanitized values from `LS_KEYS.STORAGE_TUNING`, and invalid values clamp back into documented ranges. `skipGc` stays an explicit save contract: only `skipGc === true` bypasses automatic run GC.

**Tech Stack:** Tampermonkey userscript source chunks, browser `localStorage`, workspace settings UI, Node.js VM tests, `tools/build-userscript.js`, Markdown docs.

---

## File Structure

| File | Role |
|---|---|
| `chat/docs/plans/completed/2026-05-05-known-issues-v0814-storage-tuning-plan.md` | This implementation plan after completion |
| `tests/cat-tool-chat-pure.test.js` | Local RED/GREEN storage tuning behavior tests |
| `tools/source-layout.tests.js` | Tracked source checks for tuning hooks and `skipGc` contract |
| `src/cat-tool-chat/00-userscript-header.js` | Userscript version bump |
| `src/cat-tool-chat/01-iife-open.js` | ToC/banner version bump |
| `src/cat-tool-chat/sections/01-constants.js` | Version, LS key, tuning defaults/ranges |
| `src/cat-tool-chat/sections/02-utils.js` | Tuning load/save/sanitize helpers |
| `src/cat-tool-chat/sections/07-sessions.js` | Session TTL and old-run retention policy use tuning |
| `src/cat-tool-chat/sections/08-idb-backup.js` | Session backup threshold uses tuning |
| `src/cat-tool-chat/sections/15-batch-state.js` | Batch run GC limit and `skipGc` contract hardening |
| `src/cat-tool-chat/sections/18-modal-lifecycle.js` | Segment watcher polling interval uses tuning |
| `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js` | Workspace tuning UI markup |
| `src/cat-tool-chat/sections/20-settings/05-workspace.js` | Workspace tuning handlers |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Test exports for tuning helpers |
| `chat/docs/known-issues.md` | Move resolved rows to solved section |
| `chat/docs/patch-history.md` | Add `v0.8.14` row |
| `chat/docs/section-reference.md` | Document tuning contract |
| `chat/docs/source-navigation.md` | Add v0.8.14 helper map |
| `chat/docs/state-data-map.md` | Add `STORAGE_TUNING` key |
| `cat-tool-chat.user.js` | Generated artifact |

## Task 1: RED Tests

- [x] **Step 1: Add storage tuning behavior test**

Add a local VM test proving tuning values load defaults, clamp invalid input, persist valid input, and reset to defaults.

- [x] **Step 2: Add tracked source-layout checks**

Add checks proving runtime call sites use tuning helpers and `saveBatchRuns` normalizes `skipGc`.

- [x] **Step 3: Run RED tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
```

Expected: tests fail before the new helpers and call-site rewiring exist.

## Task 2: Implement Storage Tuning

- [x] **Step 1: Add tuning constants**

Add `LS_KEYS.STORAGE_TUNING`, default values, and min/max ranges.

- [x] **Step 2: Add sanitize/load/save helpers**

Implement `normalizeStorageTuning`, `loadStorageTuning`, `saveStorageTuning`, `resetStorageTuning`, `getStorageTuningValue`, and `getBatchRunRetentionPolicy`.

- [x] **Step 3: Rewire runtime call sites**

Use tuning values for session TTL, session backup threshold, batch run GC keep count, old-run manual prune age, and segment watcher interval.

- [x] **Step 4: Harden `skipGc` contract**

Normalize `saveBatchRuns` options so only explicit `skipGc === true` bypasses GC, and warn on invalid values.

- [x] **Step 5: Add workspace UI controls**

Add a compact workspace settings section with numeric inputs, save, and reset buttons.

- [x] **Step 6: Export helpers for tests**

Expose tuning helpers in `__TMS_TEST_EXPORTS__`.

## Task 3: Docs and Version

- [x] **Step 1: Bump to `0.8.14`**

Update userscript header, IIFE banner, and `SCRIPT_VERSION`.

- [x] **Step 2: Update `known-issues.md`**

Move `SESSION_BACKUP_THRESHOLD`, `SESSION_TTL_DAYS`, `BATCH_RUNS_LIMIT`, `skipGc`, and polling interval rows into solved.

- [x] **Step 3: Update navigation/reference docs**

Update `section-reference.md`, `source-navigation.md`, `state-data-map.md`, and related version headers.

- [x] **Step 4: Update patch history and master plan**

Add `v0.8.14` to `patch-history.md` and point the master plan to the completed plan.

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
git commit -m "v0.8.14: add storage tuning controls"
```
