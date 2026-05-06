# Known Issue v0.8.24 Review Override Save Failure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop review override save/delete failures from being reported as successful edits.

**Status:** Completed.

**Architecture:** Keep the storage contract in `sections/12-review-overrides.js`: `setReviewOverride()` and `clearReviewOverride()` return a boolean and only bump the backup counter after a successful `saveReviewOverrides()`. Update final-edit, inline-edit, revert, and chat override callers to check that boolean before success logs, toast, close, or render refresh. Pin the behavior with structure tests because the local UI helpers are mostly DOM-bound.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add structure checks for override save failure propagation |
| `src/cat-tool-chat/sections/12-review-overrides.js` | Make set/clear return boolean and gate backup counter bump on save success |
| `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js` | Stop final edit success logs/render/close when override save/delete fails |
| `src/cat-tool-chat/sections/17-handlers/02-review-controls.js` | Stop revert success log/render when override delete fails |
| `src/cat-tool-chat/sections/17-handlers/05-review-history.js` | Stop override import success logs/render when `saveReviewOverrides()` fails |
| `src/cat-tool-chat/sections/19-chat-flow.js` | Stop chat override success toast/render when override save fails |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.24` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.24` |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.24` |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move the resolved `§12` row to the resolved section |
| `chat/docs/patch-history.md` | Add `0.8.24` patch row |
| `chat/docs/source-navigation.md`, `chat/docs/section-reference.md`, `chat/docs/architecture-overview.md` | Document the caller-visible failure contract |

## Task 1: RED Structure Test

**Files:**
- Modify: `tools/source-layout.tests.js`

- [x] **Step 1: Add the failing structure test**

Add a test named `review override save failures block success paths` near the existing override storage test:

```js
test("review override save failures block success paths", () => {
  const reviewOverrides = readReviewOverridesSource();
  const reviewApply = readReviewApplySource();
  const reviewControls = readReviewControlsSource();
  const reviewHistory = readReviewHistorySource();
  const chatFlow = readChatFlowSource();

  const setStart = reviewOverrides.indexOf("    function setReviewOverride(");
  const clearStart = reviewOverrides.indexOf("    function clearReviewOverride(");
  assert.notEqual(setStart, -1, "setReviewOverride should exist");
  assert.notEqual(clearStart, -1, "clearReviewOverride should exist");
  const setSource = reviewOverrides.slice(setStart, clearStart);
  const clearSource = reviewOverrides.slice(clearStart, reviewOverrides.indexOf("    // 활성 run의 override 개수 계산", clearStart));

  assert.match(setSource, /const\s+ok\s*=\s*saveReviewOverrides\(all\);[\s\S]{0,120}if\s*\(!ok\)\s*return\s+false;/);
  assert.match(clearSource, /const\s+ok\s*=\s*saveReviewOverrides\(all\);[\s\S]{0,120}if\s*\(!ok\)\s*return\s+false;/);
  assert.match(setSource, /_bumpOverrideWriteCounter\(\);[\s\S]{0,120}return\s+true;/);
  assert.match(clearSource, /_bumpOverrideWriteCounter\(\);[\s\S]{0,120}return\s+true;/);

  assert.ok(reviewApply.includes("function reportReviewOverrideSaveFailure("));
  assert.ok(reviewApply.includes("return reportReviewOverrideSaveFailure(id, '저장');"));
  assert.ok(reviewApply.includes("return reportReviewOverrideSaveFailure(id, '삭제');"));
  assert.ok(reviewApply.includes("if (commitFinalEditModal(id, ta ? ta.value : '')) close();"));
  assert.ok(reviewControls.includes("if (!clearReviewOverride(run.runId, normalizedId))"));
  assert.ok(reviewHistory.includes("const saved = saveReviewOverrides(current);"));
  assert.ok(reviewHistory.includes("if (!saved) throw new Error('override 저장 실패"));
  assert.ok(chatFlow.includes("if (!setReviewOverride(runId, actionStringId, text))"));
});
```

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "review override save failures" tools\source-layout.tests.js
```

Expected: fail because `setReviewOverride()` / `clearReviewOverride()` still ignore the `saveReviewOverrides()` boolean and callers do not gate success paths.

## Task 2: GREEN Implementation

**Files:**
- Modify: `src/cat-tool-chat/sections/12-review-overrides.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/02-review-controls.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/05-review-history.js`
- Modify: `src/cat-tool-chat/sections/19-chat-flow.js`

- [x] **Step 1: Return boolean from override setters**

Change `setReviewOverride()` and `clearReviewOverride()` to this behavior:

```js
function setReviewOverride(runId, stringId, text) {
    if (!runId) return false;
    const all = loadReviewOverrides();
    const bucket = all[runId] || (all[runId] = {});
    bucket[normalizeId(stringId)] = {
        schemaVersion: REVIEW_OVERRIDE_ENTRY_VERSION,
        text: String(text ?? ''),
        updatedAt: Date.now(),
    };
    const ok = saveReviewOverrides(all);
    if (!ok) return false;
    try { _bumpOverrideWriteCounter(); } catch (e) { dwarn('backup counter bump 실패', e); }
    return true;
}
function clearReviewOverride(runId, stringId) {
    if (!runId) return false;
    const all = loadReviewOverrides();
    const bucket = all[runId];
    if (!bucket) return true;
    delete bucket[normalizeId(stringId)];
    if (!Object.keys(bucket).length) delete all[runId];
    const ok = saveReviewOverrides(all);
    if (!ok) return false;
    try { _bumpOverrideWriteCounter(); } catch (e) { dwarn('backup counter bump 실패', e); }
    return true;
}
```

- [x] **Step 2: Gate final edit success paths**

Add a small helper in `06-final-edit-and-review-apply.js`:

```js
function reportReviewOverrideSaveFailure(id, actionLabel) {
    const message = `#${id} override ${actionLabel} 실패 — localStorage 용량 또는 권한을 확인하세요.`;
    toast(message, 'error');
    appendBatchLog(message, 'error');
    return false;
}
```

Then make `commitFinalEditModal()` and `commitInlineFinalEditor()` return `true` only after successful save/delete, and change the modal save callback to:

```js
if (commitFinalEditModal(id, ta ? ta.value : '')) close();
```

- [x] **Step 3: Gate revert success path**

In `handleReviewRevertFinal()`, check:

```js
if (!clearReviewOverride(run.runId, normalizedId)) {
    toast(`#${normalizedId} override 삭제 실패 — localStorage 용량 또는 권한을 확인하세요.`, 'error');
    appendBatchLog(`#${normalizedId} 직접 수정 되돌리기 실패`, 'error');
    return;
}
```

- [x] **Step 4: Gate chat override success path**

In chat override action, check:

```js
if (!setReviewOverride(runId, actionStringId, text)) {
    throw new Error('localStorage 저장 실패 — 용량 또는 권한을 확인하세요.');
}
```

- [x] **Step 5: Gate override import success path**

In `onImportOverridesFile()`, check:

```js
const saved = saveReviewOverrides(current);
if (!saved) throw new Error('override 저장 실패 — localStorage 용량 또는 권한을 확인하세요.');
```

- [x] **Step 6: Verify GREEN**

Run:

```powershell
node --test --test-name-pattern "review override save failures" tools\source-layout.tests.js
```

Expected: pass.

- [x] **Step 7: Keep existing success behavior unchanged**

Success paths should keep the previous toast/log wording.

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
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.24
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.24
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.24'
```

- [x] **Step 2: Move the known issue to resolved**

Remove the active High row for `§12 저장소 실패 처리`.

Add this resolved row:

```markdown
| §12/§17/§19 0.8.24 | 저장소 실패 처리 | `setReviewOverride()` / `clearReviewOverride()`가 저장 실패를 boolean으로 전파하고, final edit/revert/chat override/override import 호출부가 실패 시 성공 로그·토스트·렌더 갱신을 중단 |
```

- [x] **Step 3: Add patch history and reference notes**

Add the `0.8.24` patch row and document that override setters are caller-visible boolean contracts.

- [x] **Step 4: Build generated userscript**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated with `0.8.24`.

## Task 4: Verification, Archive, Commit

**Files:**
- Move: `chat/docs/plans/2026-05-06-known-issue-v0824-review-override-save-failure-plan.md` to `chat/docs/plans/completed/2026-05-06-known-issue-v0824-review-override-save-failure-plan.md`

- [x] **Step 1: Run full verification**

Run:

```powershell
node --test --test-name-pattern "review override save failures" tools\source-layout.tests.js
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

Move the plan to `chat/docs/plans/completed/` and set `Status: Completed`.

- [x] **Step 3: Commit and push**

Run:

```powershell
git add -- cat-tool-chat.user.js src/cat-tool-chat tools/source-layout.tests.js chat/docs
git commit -m "fix: gate review override save failures"
git push origin main
```
