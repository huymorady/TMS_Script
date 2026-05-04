# Known Issues v0.8.12 Small Correctness Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Burn down the smallest active known issues by hardening ID normalization, DOM string-id extraction, applied-from-batch records, and chat result fetch failure handling while closing rows that are already solved in current source.

**Architecture:** Keep `cat-tool-chat.user.js` generated and edit only `src/cat-tool-chat/` first. Add local behavioral tests in `tests/cat-tool-chat-pure.test.js`, add tracked source-layout tests where browser DOM behavior is hard to exercise, then update docs and build as `v0.8.12`.

**Tech Stack:** Tampermonkey userscript source chunks, browser `localStorage`, Node.js VM tests, `node:test`, `tools/build-userscript.js`, Markdown docs.

---

## File Structure

| File | Role |
|---|---|
| `chat/docs/plans/completed/2026-05-05-storage-activity-infra-plan.md` | Archive completed `v0.8.11` plan |
| `chat/docs/plans/2026-05-05-known-issues-burn-down-master-plan.md` | Master burn-down order |
| `chat/docs/plans/2026-05-05-known-issues-v0812-small-correctness-plan.md` | This implementation plan |
| `tests/cat-tool-chat-pure.test.js` | Local RED/GREEN behavior tests |
| `tools/source-layout.tests.js` | Tracked source checks for new named helpers |
| `src/cat-tool-chat/sections/01-constants.js` | Version bump |
| `src/cat-tool-chat/00-userscript-header.js` | Userscript version bump |
| `src/cat-tool-chat/01-iife-open.js` | ToC/banner version bump |
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | `normalizeId` hardening |
| `src/cat-tool-chat/sections/10-active-segment.js` | Strict `stringItem` id extraction |
| `src/cat-tool-chat/sections/11-applied-from-batch.js` | Add `textLength` beside short hash |
| `src/cat-tool-chat/sections/04-api.js` | Add `fetchActiveResultSnapshot` |
| `src/cat-tool-chat/sections/19-chat-flow.js` | Fail closed on missing request segment id and failed result read |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Test exports for helpers |
| `chat/docs/known-issues.md` | Move resolved/stale rows to solved section |
| `chat/docs/patch-history.md` | Add `v0.8.12` row and keep reference-doc history |
| `chat/docs/section-reference.md` | Document changed helper contracts |
| `chat/docs/source-navigation.md` | Add v0.8.12 helper map |
| `cat-tool-chat.user.js` | Generated artifact |

## Task 1: RED Tests

- [x] **Step 1: Add `normalizeId` test**

Add a test proving numeric values normalize to number and non-scalar values normalize to safe strings.

- [x] **Step 2: Add `extractStringIdFromItem` test**

Add a test proving `abc-stringItem123` returns `123`, while `row-999` returns `null`.

- [x] **Step 3: Add applied-from-batch length test**

Add a test proving `recordAppliedFromBatch()` stores both `hash` and `textLength`.

- [x] **Step 4: Add chat result fetch source test**

Add a tracked source-layout test proving `fetchActiveResultSnapshot` exists and `onSend` checks `fetchOk`.

- [x] **Step 5: Run RED tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
```

Expected: tests fail because the new helper/export/field/guard do not exist yet.

## Task 2: Implement Small Correctness Fixes

- [x] **Step 1: Harden `normalizeId`**

Return a number for numeric input; otherwise return a trimmed string. Nullish input returns an empty string, and objects never leak as objects.

- [x] **Step 2: Remove tail-number fallback from `extractStringIdFromItem`**

Only accept `stringItem(\d+)`, because arbitrary trailing digits can point at the wrong TMS row.

- [x] **Step 3: Add `textLength` to applied-from-batch records**

Keep the existing short hash for compatibility and add `textLength` as a secondary collision check.

- [x] **Step 4: Add `fetchActiveResultSnapshot`**

Return `{ fetchOk: false, result: '' }` when `fetchSegmentDetail()` returns null, and `{ fetchOk: true, result }` on a successful segment read.

- [x] **Step 5: Fail closed in `onSend`**

Before API calls, require the request segment to expose an id. During result read, throw if `fetchOk` is false instead of treating it as an empty translation.

- [x] **Step 6: Export helpers for tests**

Expose `extractStringIdFromItem`, `recordAppliedFromBatch`, `getAppliedFromBatch`, and `fetchActiveResultSnapshot` in `__TMS_TEST_EXPORTS__`.

## Task 3: Docs and Version

- [x] **Step 1: Bump to `0.8.12`**

Update userscript header, IIFE banner, and `SCRIPT_VERSION`.

- [x] **Step 2: Update `known-issues.md`**

Move resolved rows for `normalizeId`, `data-key`, `applied hash textLength`, `chat request id`, `chat result fetchOk`, `Context ID`, duplicate token order, and `activeCategoryIds` into the solved section.

- [x] **Step 3: Update navigation docs**

Add the new helper contracts to `section-reference.md` and `source-navigation.md`.

- [x] **Step 4: Update patch history**

Add `v0.8.12` to the patch history, preserving the reference-doc history additions.

## Task 4: Build and Verify

- [x] **Step 1: Build**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated.

- [x] **Step 2: Verify**

Run:

```powershell
npm run verify
npm run test:local
git diff --check
```

Expected: all pass.

- [x] **Step 3: Commit**

Commit the patch after verification:

```powershell
git add --all
git commit -m "v0.8.12: burn down small known issues"
```
