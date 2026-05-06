# Known Issue v0.8.28 Poll Task Traceback Mask Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent `pollTask()` task failure tracebacks from leaking raw server details into user-visible errors, batch logs, `lastError`, or toast text.

**Status:** Completed.

**Architecture:** Add a small §4 formatter that converts task failure traceback text into a forced `maskSensitive()` summary with raw preview disabled. `pollTask()` uses that formatter for the thrown Error message, while optional raw traceback inspection remains limited to verbose console logging.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, local pure tests, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add structure checks that `pollTask()` does not interpolate raw traceback directly |
| `tests/cat-tool-chat-pure.test.js` | Add local behavior tests for traceback masking helper |
| `src/cat-tool-chat/sections/04-api.js` | Add traceback formatter and use it in `pollTask()` failure branch |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Expose the formatter under `__TMS_TEST_EXPORTS__` only for local tests |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.28` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.28` and refresh anchors if build drift changes |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.28` |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move the active `§4` traceback row to the resolved section |
| `chat/docs/patch-history.md` | Add the `0.8.28` patch row |
| `chat/docs/source-navigation.md`, `section-reference.md`, `architecture-overview.md` | Document the task failure masking contract |

## Task 1: RED Tests

**Files:**
- Modify: `tools/source-layout.tests.js`
- Modify: `tests/cat-tool-chat-pure.test.js`

- [x] **Step 1: Add the failing structure test**

Add a test named `pollTask failure tracebacks are masked before user-visible errors`:

```js
test("pollTask failure tracebacks are masked before user-visible errors", () => {
  const api = readApiSource();
  const hotkeys = readHotkeysSource();

  assert.ok(api.includes("function formatTaskFailureTraceback("), "task failure traceback formatter should exist");
  assert.ok(api.includes("maskSensitive(text"), "formatter should use maskSensitive on traceback text");
  assert.ok(api.includes("force: true"), "user-visible failure errors must stay masked even in verbose mode");
  assert.ok(api.includes("headChars: 0"), "user-visible failure errors should not include raw traceback preview text");
  assert.ok(api.includes("formatTaskFailureTraceback(data.data.traceback)"));
  assert.ok(!api.includes("작업 실패: ${data.data.traceback || '알 수 없음'}"));
  assert.ok(hotkeys.includes("formatTaskFailureTraceback"));
});
```

- [x] **Step 2: Add local behavior tests**

Add to `tests/cat-tool-chat-pure.test.js`:

```js
test('formatTaskFailureTraceback: masks raw traceback text', () => {
    const raw = 'secret-token=abc123\ninternal/path/file.py\nTraceback line';
    const summary = api.formatTaskFailureTraceback(raw);
    assert.match(summary, /len=\d+ hash=[0-9a-f]{8} head="/);
    assert.doesNotMatch(summary, /secret-token=abc123/);
    assert.doesNotMatch(summary, /internal\/path\/file\.py/);
});

test('formatTaskFailureTraceback: empty traceback uses Korean fallback', () => {
    assert.equal(api.formatTaskFailureTraceback(''), '알 수 없음');
    assert.equal(api.formatTaskFailureTraceback('   \n\t'), '알 수 없음');
    assert.equal(api.formatTaskFailureTraceback(null), '알 수 없음');
});
```

- [x] **Step 3: Verify RED**

Run:

```powershell
node --test --test-name-pattern "pollTask failure tracebacks|formatTaskFailureTraceback" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
```

Expected: fail because `formatTaskFailureTraceback` and its test export do not exist yet.

## Task 2: GREEN Implementation

**Files:**
- Modify: `src/cat-tool-chat/sections/04-api.js`
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`

- [x] **Step 1: Add the formatter**

Add near `formatTaskProgress()`:

```js
function formatTaskFailureTraceback(traceback) {
    const text = traceback == null ? '' : String(traceback);
    if (!text.trim()) return '알 수 없음';
    return maskSensitive(text, { headChars: 0, force: true });
}
```

- [x] **Step 2: Use the formatter in `pollTask()`**

Replace the failure branch with:

```js
if (status === 'FAILURE') {
    if (data.data.traceback) dverbose('pollTask FAILURE traceback raw', { taskId, traceback: data.data.traceback });
    throw new Error(`작업 실패: ${formatTaskFailureTraceback(data.data.traceback)}`);
}
```

- [x] **Step 3: Expose test hook export**

Add `formatTaskFailureTraceback` to `__TMS_TEST_EXPORTS__` under API helpers.

- [x] **Step 4: Verify GREEN**

Run:

```powershell
node --test --test-name-pattern "pollTask failure tracebacks|formatTaskFailureTraceback" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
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
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.28
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.28
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.28'
```

- [x] **Step 2: Move the known issue to resolved**

Remove the active High row for `§4 pollTask traceback`.

Add:

```markdown
| §4 0.8.28 | 민감 로그 | `pollTask()` FAILURE traceback을 `formatTaskFailureTraceback()` + `maskSensitive(..., {headChars:0, force:true})` 경로로 요약해 사용자 표시 오류에 원문 traceback preview가 노출되지 않도록 수정 |
```

- [x] **Step 3: Add patch history and reference notes**

Document that task failure errors are always masked and raw preview is disabled, even when verbose mode would normally allow raw `maskSensitive()` output.

- [x] **Step 4: Build generated userscript**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated with `0.8.28`.

## Task 4: Verification, Archive, Commit

**Files:**
- Move: `chat/docs/plans/2026-05-06-known-issue-v0828-poll-task-traceback-mask-plan.md` to `chat/docs/plans/completed/2026-05-06-known-issue-v0828-poll-task-traceback-mask-plan.md`

- [x] **Step 1: Run full verification**

Run:

```powershell
node --test --test-name-pattern "pollTask failure tracebacks|formatTaskFailureTraceback" tools\source-layout.tests.js tests\cat-tool-chat-pure.test.js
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
git commit -m "fix: mask task failure tracebacks"
git push origin main
```
