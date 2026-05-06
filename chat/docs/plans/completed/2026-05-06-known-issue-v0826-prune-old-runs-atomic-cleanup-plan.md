# Known Issue v0.8.26 Prune Old Runs Atomic Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `pruneOldRuns()` remove old batch runs atomically before deleting related override/session/applied records.

**Status:** Completed.

**Architecture:** Keep candidate selection inside `sections/07-sessions.js`, but split related cleanup into a named helper. `pruneOldRuns()` first saves the `remaining` run map with `saveBatchRuns(remaining, {skipGc:true})`; only after that save succeeds does it clean review overrides, dangling chat session imports, and applied-from-batch records. Workspace UI reports save failure separately and includes applied cleanup counts on success.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add a structure regression test for `pruneOldRuns()` save-before-cleanup order |
| `src/cat-tool-chat/sections/07-sessions.js` | Add cleanup helper and make `pruneOldRuns()` save first, cleanup second |
| `src/cat-tool-chat/sections/20-settings/05-workspace.js` | Surface prune save failure and applied cleanup count in Workspace UI |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.26` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.26` and refresh anchors if build drift changes |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.26` |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move the active `§7` prune atomicity row to the resolved section |
| `chat/docs/patch-history.md` | Add the `0.8.26` patch row |
| `chat/docs/source-navigation.md` | Document the prune cleanup order map |
| `chat/docs/section-reference.md` | Document `cleanupPrunedBatchRunReferences()` and the prune return shape |
| `chat/docs/architecture-overview.md` | Update GC/orphan safety summary |

## Task 1: RED Structure Test

**Files:**
- Modify: `tools/source-layout.tests.js`

- [x] **Step 1: Add the failing structure test**

Add a test named `pruneOldRuns saves remaining runs before related cleanup` near the existing storage and migration tests:

```js
test("pruneOldRuns saves remaining runs before related cleanup", () => {
  const sessions = readSessionsSource();
  const helperIndex = sessions.indexOf("    function cleanupPrunedBatchRunReferences(");
  const pruneStart = sessions.indexOf("    function pruneOldRuns(");
  assert.notEqual(helperIndex, -1, "pruned run cleanup helper should be defined");
  assert.notEqual(pruneStart, -1, "pruneOldRuns should exist");
  assert.ok(helperIndex < pruneStart, "cleanup helper should be defined before pruneOldRuns");
  const pruneEnd = sessions.indexOf("    // import diff/preview", pruneStart);
  assert.notEqual(pruneEnd, -1, "pruneOldRuns should end before import diff preview");
  const pruneSource = sessions.slice(pruneStart, pruneEnd);

  const saveIndex = pruneSource.indexOf("const saved = saveBatchRuns(remaining, { skipGc: true });");
  const cleanupIndex = pruneSource.indexOf("cleanupPrunedBatchRunReferences(c.id)");
  assert.ok(saveIndex > -1, "pruneOldRuns should save with skipGc:true");
  assert.ok(cleanupIndex > saveIndex, "related cleanup should happen after saveBatchRuns succeeds");
  assert.match(
    pruneSource.slice(saveIndex, cleanupIndex),
    /if\s*\(!saved\)[\s\S]{0,240}saveFailed:\s*true/,
    "save failure should return before related cleanup",
  );
  assert.ok(
    !pruneSource.slice(0, saveIndex).includes("clearOverridesForRun("),
    "pruneOldRuns should not clear overrides before the run map is saved",
  );
  assert.ok(
    !pruneSource.slice(0, saveIndex).includes("nullifyDanglingImportedFromRunId("),
    "pruneOldRuns should not nullify sessions before the run map is saved",
  );
  assert.ok(
    !pruneSource.slice(0, saveIndex).includes("clearAppliedFromBatchByRunId("),
    "pruneOldRuns should not clear applied records before the run map is saved",
  );

  const helperSource = sessions.slice(helperIndex, pruneStart);
  assert.ok(helperSource.includes("clearOverridesForRun(runId)"), "cleanup helper should clear related overrides");
  assert.ok(helperSource.includes("nullifyDanglingImportedFromRunId(runId)"), "cleanup helper should clear dangling importedFromRunId");
  assert.ok(helperSource.includes("clearAppliedFromBatchByRunId(runId)"), "cleanup helper should clear applied-from-batch records");
});
```

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "pruneOldRuns saves remaining runs" tools\source-layout.tests.js
```

Expected: fail because `pruneOldRuns()` currently clears override/session references before calling `saveBatchRuns(remaining)` and does not clear applied-from-batch records.

## Task 2: GREEN Implementation

**Files:**
- Modify: `src/cat-tool-chat/sections/07-sessions.js`
- Modify: `src/cat-tool-chat/sections/20-settings/05-workspace.js`

- [x] **Step 1: Add a named cleanup helper**

Add before `pruneOldRuns()`:

```js
function cleanupPrunedBatchRunReferences(runId) {
    const out = { removedOverrideRuns: 0, nullifiedSessions: 0, removedAppliedEntries: 0 };
    try {
        const n = clearOverridesForRun(runId);
        if (n > 0) out.removedOverrideRuns = 1;
    } catch (e) { dwarn(`pruneOldRuns override cleanup 실패 ${runId}`, e); }
    try {
        out.nullifiedSessions += nullifyDanglingImportedFromRunId(runId) || 0;
    } catch (e) { dwarn(`pruneOldRuns importedFromRunId cleanup 실패 ${runId}`, e); }
    try {
        out.removedAppliedEntries += clearAppliedFromBatchByRunId(runId) || 0;
    } catch (e) { dwarn(`pruneOldRuns appliedFromBatch cleanup 실패 ${runId}`, e); }
    return out;
}
```

- [x] **Step 2: Save remaining runs before cleanup**

Change `pruneOldRuns()` so non-dry runs:

```js
let removedOverrideRuns = 0;
let nullifiedSessions = 0;
let removedAppliedEntries = 0;
const remaining = { ...runs };
for (const c of candidates) {
    delete remaining[c.id];
}
if (candidates.length > 0) {
    const saved = saveBatchRuns(remaining, { skipGc: true });
    if (!saved) {
        return {
            candidates,
            removed: 0,
            removedOverrideRuns: 0,
            nullifiedSessions: 0,
            removedAppliedEntries: 0,
            saveFailed: true,
        };
    }
}
for (const c of candidates) {
    const cleanup = cleanupPrunedBatchRunReferences(c.id);
    removedOverrideRuns += cleanup.removedOverrideRuns;
    nullifiedSessions += cleanup.nullifiedSessions;
    removedAppliedEntries += cleanup.removedAppliedEntries;
}
return {
    candidates,
    removed: candidates.length,
    removedOverrideRuns,
    nullifiedSessions,
    removedAppliedEntries,
    saveFailed: false,
};
```

Also make the dry-run return include `removedAppliedEntries: 0` and `saveFailed: false`.

- [x] **Step 3: Surface prune save failure in Workspace UI**

In `onWorkspaceRunsClick`, after `const r = pruneOldRuns(...)`, add:

```js
if (r.saveFailed) {
    logActivity('error', '오래된 run 정리 실패', { candidates: r.candidates.length, reason: 'saveBatchRuns failed' });
    toast('정리 실패: batch run 저장에 실패해 관련 override/session/applied 정리를 건너뛰었습니다.', 'error');
    refreshWorkspaceUi({ force: true, reason: 'runs-prune-failed' });
    return;
}
```

Update the success log/toast to include `removedAppliedEntries`.

- [x] **Step 4: Verify GREEN**

Run:

```powershell
node --test --test-name-pattern "pruneOldRuns saves remaining runs" tools\source-layout.tests.js
```

Expected: pass.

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
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.26
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.26
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.26'
```

- [x] **Step 2: Move the known issue to resolved**

Remove the active High row for `§7 정리 원자성`.

Add this resolved row:

```markdown
| §7 0.8.26 | 정리 원자성 | `pruneOldRuns()`가 `saveBatchRuns(remaining, {skipGc:true})` 성공 후에만 override/session/applied cleanup을 수행하고, 저장 실패 시 관련 cleanup을 건너뛰도록 변경 |
```

- [x] **Step 3: Add patch history and reference notes**

Add a `0.8.26` patch-history row and document the prune cleanup helper and return fields in source navigation, section reference, and architecture overview.

- [x] **Step 4: Build generated userscript**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated with `0.8.26`.

## Task 4: Verification, Archive, Commit

**Files:**
- Move: `chat/docs/plans/2026-05-06-known-issue-v0826-prune-old-runs-atomic-cleanup-plan.md` to `chat/docs/plans/completed/2026-05-06-known-issue-v0826-prune-old-runs-atomic-cleanup-plan.md`

- [x] **Step 1: Run full verification**

Run:

```powershell
node --test --test-name-pattern "pruneOldRuns saves remaining runs" tools\source-layout.tests.js
npm run verify
npm run test:local
git diff --check
```

Expected:
- focused structure test passes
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
git commit -m "fix: prune old runs after save succeeds"
git push origin main
```
