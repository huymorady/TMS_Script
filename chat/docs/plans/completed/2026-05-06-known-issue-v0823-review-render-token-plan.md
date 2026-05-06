# Known Issue v0.8.23 Review Render Token Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent stale async review-table chunks from appending rows after `renderReviewTable()` returns early because the run became empty, invalid, or switched to compare mode.

**Status:** Completed.

**Architecture:** Keep the fix inside `sections/17-handlers/07-batch-actions.js`. Add one small invalidation helper that increments the render token and clears the pending flush hook at the start of every `renderReviewTable()` call. Pin the contract with a structure test so future early-return paths cannot skip cancellation.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add a structure regression test for review-table chunk invalidation |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Add `invalidateReviewTablePendingChunks()` and call it before early returns |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.23` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.23` |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.23` |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move the resolved `renderReviewTable` row to the resolved section |
| `chat/docs/patch-history.md` | Add `0.8.23` patch row |

## Task 1: RED Structure Test

**Files:**
- Modify: `tools/source-layout.tests.js`

- [x] **Step 1: Add the failing test**

Add this test near the existing review/render structure tests:

```js
test("review table render invalidates pending chunks before early returns", () => {
  const source = readBatchActionsSource();
  const renderStart = source.indexOf("    function renderReviewTable() {");
  assert.notEqual(renderStart, -1, "renderReviewTable should exist");

  const helperIndex = source.indexOf("    function invalidateReviewTablePendingChunks()");
  assert.notEqual(helperIndex, -1, "review render invalidation helper should be defined near renderReviewTable");
  assert.ok(
    helperIndex < renderStart,
    "review render invalidation helper should be defined before renderReviewTable",
  );

  const renderEnd = source.indexOf("    async function onBatchCollect()", renderStart);
  assert.notEqual(renderEnd, -1, "renderReviewTable should end before batch collect");
  const renderSource = source.slice(renderStart, renderEnd);
  const modalEarlyReturnIndex = renderSource.indexOf("if (!modalEl) return;");
  assert.notEqual(modalEarlyReturnIndex, -1, "renderReviewTable should still guard missing modal");
  const firstEarlyReturnIndex = renderSource.indexOf("if (!run?.phase3?.parsed)");
  assert.notEqual(firstEarlyReturnIndex, -1, "renderReviewTable should still guard missing Phase 2 data");
  const beforeModalEarlyReturn = renderSource.slice(0, modalEarlyReturnIndex);
  const beforeFirstEarlyReturn = renderSource.slice(0, firstEarlyReturnIndex);

  assert.match(
    beforeModalEarlyReturn,
    /const\s+myToken\s*=\s*invalidateReviewTablePendingChunks\(\);/,
    "renderReviewTable should invalidate pending chunks before modal-state early returns",
  );
  assert.match(
    beforeFirstEarlyReturn,
    /const\s+myToken\s*=\s*invalidateReviewTablePendingChunks\(\);/,
    "renderReviewTable should invalidate pending chunks before data-state early returns",
  );
  assert.ok(
    renderSource.includes("renderReviewTable._pendingFlush = null;"),
    "invalidation should clear any pending synchronous flush hook",
  );
  assert.ok(
    !renderSource.includes("renderReviewTable._token = (renderReviewTable._token || 0) + 1;\n        const myToken = renderReviewTable._token;"),
    "token creation should not remain inside the first chunk render block",
  );
});
```

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "review table render invalidates" tools\source-layout.tests.js
```

Observed: failed because `invalidateReviewTablePendingChunks()` did not exist yet and token creation still happened inside the first chunk render block.

## Task 2: GREEN Implementation

**Files:**
- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

- [x] **Step 1: Add the helper**

Add this helper before `renderReviewTable()`:

```js
function invalidateReviewTablePendingChunks() {
    renderReviewTable._token = (renderReviewTable._token || 0) + 1;
    renderReviewTable._pendingFlush = null;
    return renderReviewTable._token;
}
```

- [x] **Step 2: Call it at the start of `renderReviewTable()`**

Change the start of `renderReviewTable()` to this shape:

```js
function renderReviewTable() {
    const myToken = invalidateReviewTablePendingChunks();
    if (!modalEl) return;
    reviewView.needsRender = false;
    reviewView.hasRendered = true;
    renderReviewTable._t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const summaryEl = $('.tw-review-summary', modalEl);
    const tableEl = $('.tw-review-table', modalEl);
    if (!summaryEl || !tableEl) return;
    const run = batchRun || restoreActiveBatchRun();
```

This makes all later `return` paths cancel older async chunks.

- [x] **Step 3: Remove duplicate token creation near the first chunk**

Replace:

```js
// 첫 청크는 동기 렌더 (50행 또는 전체) — 이전 토큰의 비동기 청크를 무효화
renderReviewTable._token = (renderReviewTable._token || 0) + 1;
const myToken = renderReviewTable._token;
```

with:

```js
// 첫 청크는 동기 렌더 (50행 또는 전체). token은 함수 시작에서 이미 갱신했다.
```

Keep all `renderNextChunk` and `_pendingFlush` comparisons using `myToken`.

- [x] **Step 4: Verify GREEN**

Run:

```powershell
node --test --test-name-pattern "review table render invalidates" tools\source-layout.tests.js
```

Observed: pass.

## Task 3: Version, Docs, Build

**Files:**
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `chat/docs/known-issues.md`
- Modify: `chat/docs/patch-history.md`
- Generated: `cat-tool-chat.user.js`

- [x] **Step 1: Bump version strings**

Update:

```text
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.23
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.23
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.23'
```

- [x] **Step 2: Move the known issue to resolved**

Remove the active High row:

```text
§17 / renderReviewTable early return token invalidation
```

Add this resolved row:

```markdown
| §17 0.8.23 | 렌더 정합성 | `renderReviewTable()` 시작 시 pending chunk token을 무효화해 run 전환/초기화/비교 모드 진입 뒤 stale review row가 다시 붙는 위험을 차단 |
```

- [x] **Step 3: Add patch history row**

Under `v0.8.0 ~ v0.8.22`, extend the latest range to `v0.8.23` and add:

```markdown
| `0.8.23` / 이번 커밋 | 2026-05-06 | known issue burn-down: review table chunk render token을 함수 시작에서 무효화해 early return 뒤 stale row append를 차단 |
```

- [x] **Step 4: Build generated userscript**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated with `0.8.23`.

## Task 4: Verification, Archive, Commit

**Files:**
- Move: `chat/docs/plans/2026-05-06-known-issue-v0823-review-render-token-plan.md` to `chat/docs/plans/completed/2026-05-06-known-issue-v0823-review-render-token-plan.md`

- [x] **Step 1: Run full verification**

Run:

```powershell
node --test --test-name-pattern "review table render invalidates" tools\source-layout.tests.js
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

Move:

```text
chat/docs/plans/2026-05-06-known-issue-v0823-review-render-token-plan.md
```

to:

```text
chat/docs/plans/completed/2026-05-06-known-issue-v0823-review-render-token-plan.md
```

Then update `Status: Completed` at the top if needed.

- [x] **Step 3: Commit and push**

Run:

```powershell
git add -- cat-tool-chat.user.js src/cat-tool-chat tools/source-layout.tests.js chat/docs
git commit -m "fix: cancel stale review render chunks"
git push origin main
```
