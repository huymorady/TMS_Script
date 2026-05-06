# Known Issue v0.8.27 Phase 1 Cats Union Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve Phase 1 category IDs when the model returns them under `groups[].cats` instead of only top-level `cats`.

**Status:** Completed.

**Architecture:** Add a small Phase 1 category collector in `sections/05-batch-compact-helpers.js` that unions top-level `cats` and every `groups[].cats`. `validatePhase12Compact()` uses that collector plus a catalog-valid ID check to fail only when no valid category source exists, while `storePhaseResult()` uses the same collector before `normalizeActiveCategoryIdsWithMeta()`. This keeps `activeCategoryIds` in sync with either valid output shape.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, local pure tests, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add structure checks that Phase 1 category collection is shared by validation and storage |
| `tests/cat-tool-chat-pure.test.js` | Add local behavioral tests for category union and missing cats rejection |
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Add `collectPhase12CategoryIds()`, `collectKnownPhase12CategoryIds()`, and validate category contract |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Use `collectPhase12CategoryIds()` when storing Phase 1 active categories |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Expose `validatePhase12Compact` and `collectPhase12CategoryIds` only under the test hook |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.27` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.27` and refresh anchors if build drift changes |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.27` |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move the active `§5/§17` Phase cats row to the resolved section |
| `chat/docs/patch-history.md` | Add the `0.8.27` patch row |
| `chat/docs/source-navigation.md`, `section-reference.md`, `architecture-overview.md` | Document the shared category collection contract |

## Task 1: RED Tests

**Files:**
- Modify: `tools/source-layout.tests.js`
- Modify: `tests/cat-tool-chat-pure.test.js`

- [x] **Step 1: Add the failing structure test**

Add a test named `phase12 category ids are collected from top-level and group cats`:

```js
test("phase12 category ids are collected from top-level and group cats", () => {
  const compact = readCompactHelpersSource();
  const batchActions = readBatchActionsSource();
  const hotkeys = readHotkeysSource();

  assert.ok(compact.includes("function collectPhase12CategoryIds("), "Phase 1 category collector should exist");
  assert.ok(compact.includes("const categoryIds = collectPhase12CategoryIds(phase12Compact);"));
  assert.ok(compact.includes("const knownCategoryIds = collectKnownPhase12CategoryIds(categoryIds);"), "Phase 1 validation should count catalog-valid category ids");
  assert.ok(compact.includes("knownCategoryIds.length > 0"), "validation should reject Phase 1 output without valid cats");
  assert.ok(compact.includes("groupsMissingCats"), "validation should report groups missing cats when top-level cats is absent");
  assert.ok(batchActions.includes("const rawCats = collectPhase12CategoryIds(parsed);"));
  assert.ok(!batchActions.includes("Array.isArray(parsed?.cats) ? parsed.cats : []"));
  assert.ok(hotkeys.includes("validatePhase12Compact, validatePhase3Compact"));
  assert.ok(hotkeys.includes("collectPhase12CategoryIds"));
});
```

- [x] **Step 2: Add local behavioral tests**

Add to `tests/cat-tool-chat-pure.test.js`:

```js
test('validatePhase12Compact: groups cats can supply active category ids', () => {
    const phase12 = {
        phase: '1+2',
        groups: [
            { gid: 'G1', ids: [1], cats: [4, 13], rules: ['keep_tags'] },
            { gid: 'G2', ids: [2], cats: [5], rules: ['use_tb'] },
        ],
    };
    const segs = [{ id: 1 }, { id: 2 }];
    const v = api.validatePhase12Compact(phase12, segs);
    assert.equal(v.ok, true);
    assert.deepEqual(host(api.collectPhase12CategoryIds(phase12)), [4, 13, 5]);
});

test('validatePhase12Compact: missing top-level and group cats is invalid', () => {
    const phase12 = {
        phase: '1+2',
        groups: [
            { gid: 'G1', ids: [1], rules: ['keep_tags'] },
        ],
    };
    const v = api.validatePhase12Compact(phase12, [{ id: 1 }]);
    assert.equal(v.ok, false);
    assert.equal(v.categoryIdsCount, 0);
});

test('validatePhase12Compact: partial group cats still preserve available categories', () => {
    // Some groups can omit cats if another category source provides a catalog-valid id.
});

test('validatePhase12Compact: unknown-only cats are invalid', () => {
    // Raw cats that normalize away should not silently collapse to [0].
});
```

- [x] **Step 3: Verify RED**

Run:

```powershell
node --test --test-name-pattern "phase12 category ids|validatePhase12Compact" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
```

Expected: fail because `collectPhase12CategoryIds` and test exports do not exist yet.

## Task 2: GREEN Implementation

**Files:**
- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`

- [x] **Step 1: Add the collector**

Add before `validatePhase12Compact()`:

```js
function collectPhase12CategoryIds(phase12Compact) {
    const out = [];
    if (Array.isArray(phase12Compact?.cats)) {
        out.push(...phase12Compact.cats);
    }
    const groups = Array.isArray(phase12Compact?.groups) ? phase12Compact.groups : [];
    for (const group of groups) {
        if (Array.isArray(group?.cats)) out.push(...group.cats);
    }
    return out;
}
```

- [x] **Step 2: Validate the category contract**

In `validatePhase12Compact()` add:

```js
const categoryIds = collectPhase12CategoryIds(phase12Compact);
const knownCategoryIds = collectKnownPhase12CategoryIds(categoryIds);
const hasTopLevelCats = Array.isArray(phase12Compact?.cats);
const groupsMissingCats = groups
    .map((group, index) => ({ group, index }))
    .filter(({ group }) => !Array.isArray(group?.cats))
    .map(({ group, index }) => ({ index, gid: group.gid || null }));
const categoryContractOk = knownCategoryIds.length > 0;
```

Then include `categoryContractOk` in `ok` and return `categoryIdsCount`, `knownCategoryIdsCount`, `hasTopLevelCats`, `groupsMissingCats`.

- [x] **Step 3: Store category union**

In `storePhaseResult()` replace:

```js
const rawCats = Array.isArray(parsed?.cats) ? parsed.cats : [];
```

with:

```js
const rawCats = collectPhase12CategoryIds(parsed);
```

- [x] **Step 4: Expose test hook exports**

In `21-hotkeys-debug.js`, add `validatePhase12Compact` and `collectPhase12CategoryIds` to `__TMS_TEST_EXPORTS__`.

- [x] **Step 5: Verify GREEN**

Run:

```powershell
node --test --test-name-pattern "phase12 category ids|validatePhase12Compact" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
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
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.27
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.27
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.27'
```

- [x] **Step 2: Move the known issue to resolved**

Remove the active High row for `§5/§17 Phase 검증`.

Add:

```markdown
| §5/§17 0.8.27 | Phase 검증 | Phase 1 category ids를 top-level `cats`와 `groups[].cats` union으로 수집하고, 카탈로그상 유효한 category source가 없는 Phase 1 결과를 invalid 처리해 활성 카테고리 `[0]` 축소를 방지 |
```

- [x] **Step 3: Add patch history and reference notes**

Document the shared collector and validation/storage connection.

- [x] **Step 4: Build generated userscript**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated with `0.8.27`.

## Task 4: Verification, Archive, Commit

**Files:**
- Move: `chat/docs/plans/2026-05-06-known-issue-v0827-phase12-cats-union-plan.md` to `chat/docs/plans/completed/2026-05-06-known-issue-v0827-phase12-cats-union-plan.md`

- [x] **Step 1: Run full verification**

Run:

```powershell
node --test --test-name-pattern "phase12 category ids|validatePhase12Compact" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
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
git commit -m "fix: collect phase cats from groups"
git push origin main
```
