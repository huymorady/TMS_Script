# Known Issues v0.8.13 Storage Backup Maintenance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the storage and modal-maintenance known issues by making IndexedDB backup operations timeout-aware, making backup ordering deterministic, exposing backup raw-payload choice, surfacing workspace stat partial failures, and avoiding expensive maintenance on every modal open.

**Architecture:** Keep `cat-tool-chat.user.js` generated. Edit source under `src/cat-tool-chat/`, add RED/GREEN tests first, update docs, then rebuild. This patch keeps data formats backward-compatible: backup snapshots remain readable, and raw backup data stays excluded unless explicitly requested.

**Tech Stack:** Tampermonkey userscript source chunks, browser `localStorage`, IndexedDB, Node.js VM tests, `node:test`, `tools/build-userscript.js`, Markdown docs.

---

## File Structure

| File | Role |
|---|---|
| `chat/docs/plans/completed/2026-05-05-known-issues-v0812-small-correctness-plan.md` | Archive completed `v0.8.12` plan |
| `chat/docs/plans/2026-05-05-known-issues-v0813-storage-backup-maintenance-plan.md` | This implementation plan |
| `tests/cat-tool-chat-pure.test.js` | Local RED/GREEN backup behavior tests |
| `tools/source-layout.tests.js` | Tracked source checks for timeout/cache/error helpers |
| `src/cat-tool-chat/00-userscript-header.js` | Userscript version bump |
| `src/cat-tool-chat/01-iife-open.js` | ToC/banner version bump |
| `src/cat-tool-chat/sections/01-constants.js` | Version bump and timeout constants |
| `src/cat-tool-chat/sections/07-sessions.js` | Workspace stat partial-failure reporting |
| `src/cat-tool-chat/sections/08-idb-backup.js` | IDB request/transaction timeout, backup sort, raw option |
| `src/cat-tool-chat/sections/18-modal-lifecycle.js` | Modal-open maintenance cache |
| `src/cat-tool-chat/sections/20-settings/05-workspace.js` | Workspace stat warning display |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Test exports for backup/stat helpers |
| `chat/docs/known-issues.md` | Move resolved rows to solved section |
| `chat/docs/patch-history.md` | Add `v0.8.13` row |
| `chat/docs/section-reference.md` | Document changed helper contracts |
| `chat/docs/source-navigation.md` | Add helper map updates |
| `chat/docs/state-data-map.md` | Clarify IDB backup raw option and maintenance cadence |
| `cat-tool-chat.user.js` | Generated artifact |

## Task 1: RED Tests

- [x] **Step 1: Add backup raw-option behavior test**

Add a test proving `buildBackupSnapshot()` strips `segments`, `promptLog`, and phase `raw` by default, while `{ includeRaw: true }` keeps them.

- [x] **Step 2: Add tracked source-layout checks**

Add checks proving IDB request/transaction timeout helpers, timestamp backup sort, workspace stats error flags, and modal-open maintenance cache exist.

- [x] **Step 3: Run RED tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
```

Expected: tests fail because the new export/helpers/contracts do not exist yet.

## Task 2: Implement Storage and Maintenance Fixes

- [x] **Step 1: Add IDB timeout constants**

Add request and transaction timeout constants near the IDB backup settings.

- [x] **Step 2: Harden IDB request/transaction promises**

Wrap IDB request and transaction completion paths with single-settle guards, error fallback messages, and timeouts.

- [x] **Step 3: Sort backup snapshots by parsed timestamp**

Parse `savedAt` with `Date.parse()`, fall back to `0`, and sort numerically so invalid strings never win by lexicographic accident.

- [x] **Step 4: Add backup `includeRaw` option**

Keep raw data excluded by default, but allow explicit raw snapshot construction for manual debugging/export paths.

- [x] **Step 5: Report workspace stat partial failures**

Return `errors` and `hasErrors` from `getWorkspaceStats()` and display a compact warning in the workspace stats card.

- [x] **Step 6: Cache modal-open maintenance**

Run schema/auto-restore once per userscript session and corrupted-storage/session pruning at most once per day while preserving first-open behavior.

- [x] **Step 7: Export helpers for tests**

Expose `buildBackupSnapshot`, `_stripRunForBackup`, `getWorkspaceStats`, and `runModalOpenMaintenance` in the test hook.

## Task 3: Docs and Version

- [x] **Step 1: Bump to `0.8.13`**

Update userscript header, IIFE banner, and `SCRIPT_VERSION`.

- [x] **Step 2: Update `known-issues.md`**

Move `§7 getWorkspaceStats`, three `§8` backup rows, and `§18` modal maintenance cache row into the solved section.

- [x] **Step 3: Update navigation docs**

Update `section-reference.md`, `source-navigation.md`, and `state-data-map.md` with the new helper contracts.

- [x] **Step 4: Update patch history and master plan**

Add `v0.8.13` to `patch-history.md` and mark the burn-down master plan's current wave as complete/next.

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

Expected: all pass.

- [x] **Step 3: Commit**

Commit the patch after verification:

```powershell
git add --all
git commit -m "v0.8.13: harden storage backup maintenance"
```
