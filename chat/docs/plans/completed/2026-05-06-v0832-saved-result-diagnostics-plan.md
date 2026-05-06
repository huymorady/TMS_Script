# v0.8.32 Saved Result Diagnostics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Phase result readback failures explain the saved result shape without logging raw model output.

**Status:** Completed on 2026-05-06.

**Architecture:** Keep the readback fail-closed contract. Add a small pure diagnostic helper near the JSON parsing helpers, use it in `waitForExpectedBatchResult()` log lines, and strengthen the Phase 2 compact prompt example so models see the exact `attempt_id + phase:"3"` contract.

**Tech Stack:** Tampermonkey userscript source chunks, Node test runner, manifest build via `tools/build-userscript.js`.

---

## File Map

| File | Role |
|---|---|
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Add safe saved-result diagnostics helper beside `inspectSavedJson()` |
| `src/cat-tool-chat/sections/15-batch-state.js` | Add diagnostic summary to result polling logs and strengthen Phase 2 prompt schema |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Expose diagnostics helper to local node tests only |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.32` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version text to `v0.8.32` |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.32` |
| `tools/source-layout.tests.js` | Add committed structure tests for readback diagnostics and prompt schema |
| `tests/cat-tool-chat-pure.test.js` | Add ignored local behavior tests for diagnostic helper |
| `chat/docs/*` | Update source navigation, section reference, architecture overview, known issues, patch history |

## Task 1: Safe Saved Result Diagnostics

- [x] **Step 1: Write failing behavior tests**

Add local tests to `tests/cat-tool-chat-pure.test.js`:

```js
test('summarizeSavedResultShape: reports object keys and compact counts without raw text', () => {
    const summary = api.summarizeSavedResultShape(JSON.stringify({
        attempt_id: 'att_demo',
        translations: [{ id: 1, gid: 'G1', t: '번역문' }],
    }), '3');
    assert.equal(summary.topLevelType, 'object');
    assert.deepEqual(host(summary.keys), ['attempt_id', 'translations']);
    assert.equal(summary.phase, null);
    assert.equal(summary.attemptId, 'att_demo');
    assert.equal(summary.translationsCount, 1);
    assert.equal(summary.candidateCount, 1);
    assert.equal(summary.expectedPhase, '3');
    assert.equal(summary.matchesExpectedPhase, false);
    assert.equal(summary.preview, undefined);
});

test('formatSavedResultShapeSummary: stays short and includes parse clues', () => {
    const text = api.formatSavedResultShapeSummary(api.summarizeSavedResultShape(
        '{"translations":[{"id":1,"gid":"G1","t":"x"}]}',
        '3',
    ));
    assert.match(text, /json=object/);
    assert.match(text, /keys=translations/);
    assert.match(text, /phase=없음/);
    assert.match(text, /translations=1/);
    assert.doesNotMatch(text, /"t":"x"/);
});
```

- [x] **Step 2: Run local tests and verify RED**

Run:

```powershell
npm run test:local
```

Expected: fail because `summarizeSavedResultShape` and `formatSavedResultShapeSummary` are not exported/defined.

- [x] **Step 3: Implement helper**

Add helpers in `05-batch-compact-helpers.js`:

```js
function getJsonTopLevelType(value) {
    if (Array.isArray(value)) return 'array';
    if (value && typeof value === 'object') return 'object';
    return value === null ? 'null' : typeof value;
}

function summarizeSavedResultShape(rawText, expectedPhase) {
    const text = String(rawText || '');
    const candidates = extractAllJsonCandidates(stripCodeFence(text));
    let parsed = null;
    let parseError = null;
    try {
        parsed = parseWorkflowJson(text, expectedPhase);
    } catch (error) {
        parseError = error;
        try {
            parsed = candidates.length ? JSON.parse(candidates[0]) : null;
        } catch (_) {}
    }
    const type = getJsonTopLevelType(parsed);
    const keys = type === 'object' ? Object.keys(parsed).slice(0, 12) : [];
    return {
        expectedPhase: expectedPhase || null,
        topLevelType: type,
        candidateCount: candidates.length,
        keys,
        phase: type === 'object' && parsed.phase != null ? String(parsed.phase) : null,
        attemptId: type === 'object' ? (parsed.attempt_id || parsed.attemptId || null) : null,
        groupsCount: Array.isArray(parsed?.groups) ? parsed.groups.length : null,
        translationsCount: Array.isArray(parsed?.translations) ? parsed.translations.length : null,
        revisionsCount: Array.isArray(parsed?.revisions) ? parsed.revisions.length : null,
        matchesExpectedPhase: !!(expectedPhase && parsed?.phase === expectedPhase),
        parseError: parseError ? String(parseError.message || parseError).slice(0, 120) : null,
    };
}
```

Add `formatSavedResultShapeSummary(summary)` that emits a one-line bounded string such as:

```text
json=object, keys=attempt_id|translations, phase=없음, attempt=att_demo, translations=1, candidates=1
```

- [x] **Step 4: Export helper for local tests**

Add both helper names to `__TMS_TEST_EXPORTS__` in `21-hotkeys-debug.js`.

- [x] **Step 5: Run local tests and verify GREEN**

Run:

```powershell
npm run test:local
```

Expected: all local tests pass.

## Task 2: Readback Log and Phase 2 Prompt Contract

- [x] **Step 1: Write committed structure tests**

Add checks to `tools/source-layout.tests.js`:

```js
assert.ok(compact.includes("function summarizeSavedResultShape("));
assert.ok(compact.includes("function formatSavedResultShapeSummary("));
assert.ok(batchState.includes("formatSavedResultShapeSummary(summarizeSavedResultShape(raw, expectedPhase))"));
assert.ok(batchState.includes('"attempt_id": "att_xxx"'));
assert.ok(batchState.includes('UI 이름은 Phase 2이지만, JSON phase 필드는 반드시 "3"'));
```

- [x] **Step 2: Run structure tests and verify RED**

Run:

```powershell
node --test tools/source-layout.tests.js
```

Expected: fail before implementation.

- [x] **Step 3: Wire diagnostics into result polling**

In `waitForExpectedBatchResult()`, compute:

```js
const shapeSummary = formatSavedResultShapeSummary(summarizeSavedResultShape(raw, expectedPhase));
```

Then append it to the existing result log:

```js
appendBatchLog(`${logLabel} ${attempt}차: changed=${changed}, phase=${...}, length=${raw.length}, issue=${...}, ${shapeSummary}`);
```

- [x] **Step 4: Strengthen Phase 2 schema**

In `buildPhase3CompactPrompt()`, update the JSON example:

```json
{
  "attempt_id": "att_xxx",
  "phase": "3",
  "translations": [
    {"id": 5840062, "gid": "G1", "t": "번역문"}
  ]
}
```

Add an explicit line:

```text
UI 이름은 Phase 2이지만, JSON phase 필드는 반드시 "3"입니다.
```

- [x] **Step 5: Run structure tests and verify GREEN**

Run:

```powershell
node --test tools/source-layout.tests.js
```

Expected: all structure tests pass.

## Task 3: Version, Docs, Build, Verification

- [x] **Step 1: Version bump**

Update:

```text
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.32
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.32
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.32'
```

- [x] **Step 2: Update docs**

Update:

- `chat/docs/known-issues.md`: add resolved row for saved-result diagnostics / Phase 2 prompt contract.
- `chat/docs/patch-history.md`: add `0.8.32` row.
- `chat/docs/source-navigation.md`: add helper location and readback flow.
- `chat/docs/section-reference.md`: add §5/§15 note.
- `chat/docs/architecture-overview.md`: add safety contract row.

- [x] **Step 3: Build**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` regenerated as `0.8.32`.

- [x] **Step 4: Full verification**

Run:

```powershell
npm run verify
npm run test:local
git diff --check
```

Expected:

- `npm run verify`: pass
- `npm run test:local`: pass
- `git diff --check`: no errors; line-ending warnings only are acceptable

- [x] **Step 5: Archive plan, commit, push**

Move this plan to:

```text
chat/docs/plans/completed/2026-05-06-v0832-saved-result-diagnostics-plan.md
```

Commit and push:

```powershell
git add -- cat-tool-chat.user.js src/cat-tool-chat tools/source-layout.tests.js chat/docs
git commit -m "fix: add saved result diagnostics"
git push origin main
```
