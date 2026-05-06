# Batch Phase Normalization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the current Phase 3 label regression first, then replace the remaining legacy internal phase tags with a clean Phase 1/2/3 internal contract.

**Architecture:** Split the work into two patches. Patch A is a narrow bugfix for display and rerun safety, with no storage schema churn. Patch B removes the old `1+2 / 3 / 4+5` runtime contract and standardizes internal tags, run fields, validation keys, prompt builders, parser wrappers, docs, and tests around Phase 1/2/3.

**Tech Stack:** Tampermonkey userscript source in `src/cat-tool-chat/`, Node.js source-layout tests in `tools/source-layout.tests.js`, build output `cat-tool-chat.user.js`, docs under `chat/docs/`.

---

## Context

The UI has already moved to `Phase 1 / Phase 2 / Phase 3`, but the runtime still uses legacy tags:

| UI label | Current internal tag | Current state key |
|---|---|---|
| Phase 1 | `1+2` | `phase12` |
| Phase 2 | `3` | `phase3` |
| Phase 3 | `4+5` | `phase45` |

This was originally intentional for localStorage compatibility. That compatibility is no longer needed because active batch records have been cleared and old batch records are not used.

The immediate visible bug is different: `phaseDisplayText()` rewrites already-normalized text. In the current code, `Phase 3 실행` is interpreted as if the `3` were the old internal tag, so it becomes `Phase 2 실행`.

Desired direction:

1. Fix the visible label regression first.
2. Add a completed-phase confirmation before accidental reruns.
3. After the bugfix is stable, migrate runtime internals to clean canonical tags.
4. Do not preserve old batch-run compatibility as runtime architecture.

---

## Canonical Phase Contract

Use these internal tags after Patch B:

```js
const PHASE_TAGS = Object.freeze({
  PHASE1: 'phase1',
  PHASE2: 'phase2',
  PHASE3: 'phase3',
});
```

Use these state fields after Patch B:

```js
run.phase1
run.phase2
run.phase3
run.validations.phase1
run.validations.phase2
run.validations.phase3
```

Do not use new numeric string tags such as `'1'`, `'2'`, `'3'`. They are too easy to confuse with displayed labels and old compact phase numbers.

Model-facing contract after Patch B:

| Phase | Model output | Parsed internal shape |
|---|---|---|
| Phase 1 | compact JSON | `{ phase: 'phase1', groups: [...] }` |
| Phase 2 | TSV `id<TAB>t` | `{ phase: 'phase2', translations: [...] }` |
| Phase 3 | changed-only TSV or `NO_CHANGES` | `{ phase: 'phase3', revisions: [...] }` |

---

## Files

Patch A modifies:

- `src/cat-tool-chat/sections/01-constants.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- `src/cat-tool-chat/sections/15-batch-state.js`
- `tools/source-layout.tests.js`
- `cat-tool-chat.user.js` after `npm run build`

Patch B modifies:

- `src/cat-tool-chat/sections/01-constants.js`
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/09-prompts.js`
- `src/cat-tool-chat/sections/10-active-segment.js`
- `src/cat-tool-chat/sections/13-batch-to-chat.js`
- `src/cat-tool-chat/sections/15-batch-state.js`
- `src/cat-tool-chat/sections/16-modal/01-template.js`
- `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- `src/cat-tool-chat/sections/18-modal-lifecycle.js`
- `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- `src/cat-tool-chat/sections/20-settings/02-phase-prompts.js`
- `src/cat-tool-chat/sections/20-settings/03-category-guidelines.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`
- `chat/docs/architecture-overview.md`
- `chat/docs/source-navigation.md`
- `chat/docs/section-reference.md`
- `chat/docs/state-data-map.md`
- `chat/docs/modal-ui-map.md`
- `chat/docs/known-issues.md`
- `chat/docs/patch-history.md`
- `tools/source-layout.tests.js`
- `cat-tool-chat.user.js` after `npm run build`

---

### Task 1: Patch A, Lock The Display Regression With A Test

**Files:**
- Modify: `tools/source-layout.tests.js`

- [ ] **Step 1: Add a source-layout regression test**

Add this test near the existing batch phase tests:

```js
test("phase display text does not rewrite normalized Phase 3 labels", () => {
  const constants = readConstantsSource();

  assert.match(
    constants,
    /function phaseDisplayText\(text\)/,
    "phaseDisplayText should stay centralized in constants",
  );
  assert.doesNotMatch(
    constants,
    /Phase \(1\\\+2\|4\\\+5\|3\)/,
    "phaseDisplayText must not treat displayed 'Phase 3' as legacy internal tag 3",
  );
  assert.match(
    constants,
    /phase=\(1\\\+2\|4\\\+5\|3\)/,
    "legacy raw phase=... diagnostics can still be normalized in the bugfix patch",
  );
});
```

- [ ] **Step 2: Run the focused test**

Run:

```powershell
node --test tools\source-layout.tests.js --test-name-pattern "phase display text"
```

Expected before the implementation:

```text
not ok ... phaseDisplayText must not treat displayed 'Phase 3' as legacy internal tag 3
```

---

### Task 2: Patch A, Fix `phaseDisplayText()`

**Files:**
- Modify: `src/cat-tool-chat/sections/01-constants.js`

- [ ] **Step 1: Replace the unsafe display rewrite**

Change `phaseDisplayText()` so it no longer rewrites already-normalized `Phase 1`, `Phase 2`, or `Phase 3` labels.

Use this shape:

```js
function phaseDisplayText(text) {
    return String(text == null ? '' : text)
        .replace(/\bphase=(1\+2|4\+5|3)\b/g, (_, tag) => `phase=${phaseDisplayLabel(tag)}`)
        .replace(/\[CURRENT_PHASE: (1\+2|4\+5|3)\]/g, (_, tag) => `[CURRENT_PHASE: ${phaseDisplayLabel(tag)}]`);
}
```

This keeps the narrow legacy diagnostic conversion for Patch A, while avoiding the bad `Phase 3 -> Phase 2` rewrite.

- [ ] **Step 2: Run the focused test**

Run:

```powershell
node --test tools\source-layout.tests.js --test-name-pattern "phase display text"
```

Expected:

```text
ok ... phase display text does not rewrite normalized Phase 3 labels
```

---

### Task 3: Patch A, Add Completed-Phase Confirmation Before Rerun

**Files:**
- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

- [ ] **Step 1: Add a helper for completed phase detection**

Add near the other phase helper functions:

```js
function getPhaseResultForTag(run, phaseTag) {
    if (phaseTag === '1+2') return run.phase12 || null;
    if (phaseTag === '3') return run.phase3 || null;
    if (phaseTag === '4+5') return run.phase45 || null;
    return null;
}

function isBatchPhaseCompleted(run, phaseTag) {
    return !!getPhaseResultForTag(run, phaseTag)?.validation?.ok;
}
```

- [ ] **Step 2: Add a confirmation helper**

Add this helper before `onRunBatchPhase()`:

```js
async function confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel) {
    if (!isBatchPhaseCompleted(run, phaseTag)) return true;
    return twConfirm({
        title: `${phaseLabel} 이미 완료됨`,
        message: `${phaseLabel}는 이미 검증을 통과했습니다.\n\n닫기를 누르면 기존 결과를 유지합니다. 재실행하면 같은 결과가 저장될 경우 변경 없음으로 판정될 수 있습니다.`,
        okText: '재실행',
        cancelText: '닫기',
        danger: false,
    });
}
```

- [ ] **Step 3: Call it before overwrite confirmation**

In `onRunBatchPhase(phaseTag)`, add the check after `validateBatchPhaseStart()`:

```js
if (!await confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel)) return;
```

The order should be:

```js
if (!validateBatchPhaseStart(run, phaseTag, phaseLabel)) return;
if (!await confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel)) return;
if (!await confirmBatchStorageOverwrite(run, phaseTag, phaseLabel)) return;
if (!await confirmBatchOverridePreservation(run, phaseTag, phaseLabel)) return;
```

- [ ] **Step 4: Add source-layout checks**

Add a test that checks `confirmCompletedBatchPhaseRerun` exists and is called before `confirmBatchStorageOverwrite`.

```js
test("completed batch phase rerun asks for explicit confirmation before overwrite", () => {
  const batchActions = readBatchActionsSource();
  const completedConfirmIndex = batchActions.indexOf("confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel)");
  const overwriteConfirmIndex = batchActions.indexOf("confirmBatchStorageOverwrite(run, phaseTag, phaseLabel)");

  assert.notEqual(completedConfirmIndex, -1, "completed phase rerun confirmation should exist");
  assert.notEqual(overwriteConfirmIndex, -1, "storage overwrite confirmation should still exist");
  assert.ok(
    completedConfirmIndex < overwriteConfirmIndex,
    "completed phase confirmation should appear before storage overwrite confirmation",
  );
});
```

---

### Task 4: Patch A, Treat Identical Rerun Result As Existing OK When Safe

**Files:**
- Modify: `src/cat-tool-chat/sections/15-batch-state.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`

- [ ] **Step 1: Add a rerun option path**

Extend `waitForExpectedBatchResultWithStaleConfirm()` to accept an optional `opts` object:

```js
async function waitForExpectedBatchResultWithStaleConfirm(run, expectedPhase, previousRaw, expectedAttemptId, opts = {}) {
```

Pass `opts` through to `waitForExpectedBatchResult()` in both the first attempt and stale confirmation call.

- [ ] **Step 2: Allow same raw only when previous validation is already OK**

In `waitForExpectedBatchResult()`, before throwing the `lastParsed?.phase === expectedPhase` stale error, add:

```js
if (opts.acceptSameRawWhenAlreadyValid && lastParsed?.phase === expectedPhase && lastRaw === previousRaw) {
    return { raw: lastRaw, parsed: lastParsed, sameRaw: true };
}
```

Do not apply this path when `lastParsed.phase` differs from `expectedPhase`.

- [ ] **Step 3: Pass the option from phase execution only for completed reruns**

In `executeBatchPhaseTask()`, compute:

```js
const alreadyCompleted = isBatchPhaseCompleted(run, phaseTag);
```

Then call:

```js
const { raw, parsed, sameRaw } = await waitForExpectedBatchResultWithStaleConfirm(run, phaseTag, previousRaw, attemptId, {
    acceptSameRawWhenAlreadyValid: alreadyCompleted,
});
```

Include `sameRaw` in the returned execution object:

```js
return { raw, parsed: acceptedParsed, validation, repair, sameRaw };
```

- [ ] **Step 4: Log same-result reruns as a kept result**

In `handleBatchPhaseSuccess()`:

```js
if (execution.sameRaw) {
    appendBatchLog(`${phaseLabel} 재실행 결과가 기존 저장본과 동일해 기존 결과를 유지합니다.`, 'warn');
}
```

Then continue storing and rendering as usual.

---

### Task 5: Patch A, Build And Verify

**Files:**
- Modify: `cat-tool-chat.user.js`

- [ ] **Step 1: Build**

Run:

```powershell
npm run build
```

Expected:

```text
cat-tool-chat.user.js
```

is regenerated from `src/cat-tool-chat/`.

- [ ] **Step 2: Verify**

Run:

```powershell
npm run verify
node --test tools\source-layout.tests.js
npm run test:local
git diff --check
```

Expected:

```text
npm run verify: pass
node --test tools\source-layout.tests.js: pass
npm run test:local: pass
git diff --check: no whitespace errors
```

- [ ] **Step 3: Commit Patch A**

Run:

```powershell
git add src/cat-tool-chat cat-tool-chat.user.js tools/source-layout.tests.js chat/docs
git commit -m "fix(chat): correct phase labels and completed rerun handling"
```

---

### Task 6: Patch B, Introduce Canonical Phase Tags

**Files:**
- Modify: `src/cat-tool-chat/sections/01-constants.js`

- [ ] **Step 1: Replace legacy display maps**

Use canonical tags:

```js
const PHASE_TAGS = Object.freeze({
    PHASE1: 'phase1',
    PHASE2: 'phase2',
    PHASE3: 'phase3',
});

const PHASE_DISPLAY_LABELS = Object.freeze({
    phase1: 'Phase 1',
    phase2: 'Phase 2',
    phase3: 'Phase 3',
});

const PHASE_KEY_DISPLAY_LABELS = Object.freeze({
    phase1: PHASE_DISPLAY_LABELS.phase1,
    phase2: PHASE_DISPLAY_LABELS.phase2,
    phase3: PHASE_DISPLAY_LABELS.phase3,
});

function phaseDisplayLabel(phaseTag) {
    const key = String(phaseTag || '');
    return PHASE_DISPLAY_LABELS[key] || (key ? `Phase ${key}` : 'Phase');
}
```

- [ ] **Step 2: Remove legacy text conversion from runtime**

After Patch B, `phaseDisplayText()` should not rewrite legacy tags at all:

```js
function phaseDisplayText(text) {
    return String(text == null ? '' : text);
}
```

Historical docs can mention old tags. Runtime should not depend on them.

---

### Task 7: Patch B, Rename Runtime State Fields

**Files:**
- Modify: `src/cat-tool-chat/sections/15-batch-state.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- Modify: `src/cat-tool-chat/sections/18-modal-lifecycle.js`

- [ ] **Step 1: Replace run field names**

Replace:

```js
run.phase12 -> run.phase1
run.phase3 -> run.phase2
run.phase45 -> run.phase3
```

Replace validation keys:

```js
run.validations['1+2'] -> run.validations.phase1
run.validations['3'] -> run.validations.phase2
run.validations['4+5'] -> run.validations.phase3
```

- [ ] **Step 2: Replace status keys**

Use:

```js
phase1_running
phase1_ready
phase2_running
phase2_ready
phase3_running
phase3_ready
```

Remove:

```js
phase12_running
phase12_ready
phase45_running
phase45_ready
```

- [ ] **Step 3: Update downstream invalidation**

Use this behavior:

```js
if (phaseTag === 'phase1') {
    run.phase1 = phaseResult;
    run.phase2 = null;
    run.phase3 = null;
    delete run.validations.phase2;
    delete run.validations.phase3;
}
if (phaseTag === 'phase2') {
    run.phase2 = phaseResult;
    run.phase3 = null;
    delete run.validations.phase3;
}
if (phaseTag === 'phase3') {
    run.phase3 = phaseResult;
}
```

---

### Task 8: Patch B, Rename Prompt Builders And Parsed Shapes

**Files:**
- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Modify: `src/cat-tool-chat/sections/09-prompts.js`
- Modify: `src/cat-tool-chat/sections/15-batch-state.js`
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`

- [ ] **Step 1: Rename functions to match UI phases**

Use these names:

```js
buildPhase1CompactPrompt
buildPhase2CompactPrompt
buildPhase3CompactPrompt
validatePhase1Compact
validatePhase2Compact
validatePhase3Compact
wrapPhase2TsvOutput
wrapPhase3TsvOutput
formatPhase1ResultTsv
formatPhase2ResultTsv
```

Remove misleading old names:

```js
buildPhase12CompactPrompt
buildPhase45CompactPrompt
validatePhase12Compact
validatePhase45Compact
formatPhase12ResultTsv
formatPhase3ResultTsv
```

- [ ] **Step 2: Change parsed phase fields**

Use:

```js
{ phase: 'phase1' }
{ phase: 'phase2' }
{ phase: 'phase3' }
```

Remove:

```js
{ phase: '1+2' }
{ phase: '3' }
{ phase: '4+5' }
```

- [ ] **Step 3: Update TSV wrappers**

`wrapPhase2TsvOutput()` returns:

```js
{
    parsed: {
        attempt_id: String(context.attemptId ?? context.attempt_id ?? ''),
        phase: 'phase2',
        translations,
    },
    sourceFormat: 'tsv',
    diagnostics,
}
```

`wrapPhase3TsvOutput()` returns:

```js
{
    parsed: {
        attempt_id: String(context.attemptId ?? context.attempt_id ?? ''),
        phase: 'phase3',
        revisions,
    },
    sourceFormat: 'tsv',
    diagnostics,
}
```

---

### Task 9: Patch B, Update Event Wiring And Settings Slots

**Files:**
- Modify: `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- Modify: `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- Modify: `src/cat-tool-chat/sections/20-settings/02-phase-prompts.js`
- Modify: `src/cat-tool-chat/sections/20-settings/03-category-guidelines.js`
- Modify: `src/cat-tool-chat/sections/09-prompts.js`

- [ ] **Step 1: Update button handlers**

Use:

```js
$('.tw-btn-phase1', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE1));
$('.tw-btn-phase2', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE2));
$('.tw-btn-phase3', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE3));
```

If class renaming is too broad for one patch, keep CSS classes temporarily and only change the handler phase tags:

```js
$('.tw-btn-phase12', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE1));
$('.tw-btn-phase3', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE2));
$('.tw-btn-phase45', el).addEventListener('click', () => onRunBatchPhase(PHASE_TAGS.PHASE3));
```

Prefer the second option if the patch is already large.

- [ ] **Step 2: Update settings slots**

Use:

```js
phase1
phase2
phase3
```

for prompt slots.

Remove:

```js
phase12
phase45
```

Because current saved prompt slots are not required, do not add a broad migration path. Default seeds can repopulate the new slots.

---

### Task 10: Patch B, Update Tests To Ban Legacy Runtime Tags

**Files:**
- Modify: `tools/source-layout.tests.js`

- [ ] **Step 1: Add a ban-list test**

Add:

```js
test("chat batch runtime no longer uses legacy compact phase tags", () => {
  const runtimeSources = [
    readConstantsSource(),
    readCompactHelpersSource(),
    readPromptsSource(),
    readBatchStateSource(),
    readBatchActionsSource(),
    readAttachHandlersSource(),
    readBatchRenderSource(),
  ].join("\n");

  assert.doesNotMatch(runtimeSources, /['"]1\+2['"]/);
  assert.doesNotMatch(runtimeSources, /['"]4\+5['"]/);
  assert.doesNotMatch(runtimeSources, /phase12/);
  assert.doesNotMatch(runtimeSources, /phase45/);
});
```

- [ ] **Step 2: Add canonical tag checks**

Add:

```js
test("chat batch runtime uses canonical phase1 phase2 phase3 tags", () => {
  const constants = readConstantsSource();
  const batchActions = readBatchActionsSource();
  const compactHelpers = readCompactHelpersSource();

  assert.match(constants, /PHASE1: 'phase1'/);
  assert.match(constants, /PHASE2: 'phase2'/);
  assert.match(constants, /PHASE3: 'phase3'/);
  assert.match(batchActions, /PHASE_TAGS\.PHASE1/);
  assert.match(batchActions, /PHASE_TAGS\.PHASE2/);
  assert.match(batchActions, /PHASE_TAGS\.PHASE3/);
  assert.match(compactHelpers, /phase: 'phase2'/);
  assert.match(compactHelpers, /phase: 'phase3'/);
});
```

---

### Task 11: Patch B, Update Docs

**Files:**
- Modify: `chat/docs/architecture-overview.md`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/state-data-map.md`
- Modify: `chat/docs/modal-ui-map.md`
- Modify: `chat/docs/known-issues.md`
- Modify: `chat/docs/patch-history.md`

- [ ] **Step 1: Replace current-state docs**

Replace active-current statements like:

```text
internal `1+2 / 3 / 4+5`
```

with:

```text
internal `phase1 / phase2 / phase3`
```

- [ ] **Step 2: Keep old tags only as history**

Historical completed plans may keep old tags. Current docs should only mention old tags in one short migration note:

```text
v0.8.40 이전에는 내부 tag가 `1+2 / 3 / 4+5`였지만, 현재 runtime은 `phase1 / phase2 / phase3`만 사용한다.
```

- [ ] **Step 3: Update known issues**

Add a resolved row:

```text
| §1/§5/§15/§17 0.8.41 | Phase 내부 태그 정리 | 런타임 phase tag와 상태 키를 `phase1 / phase2 / phase3`로 통일하고, `Phase 3` 표시가 `Phase 2`로 재변환되는 회귀를 테스트로 고정 |
```

---

### Task 12: Patch B, Build And Verify

**Files:**
- Modify: `cat-tool-chat.user.js`

- [ ] **Step 1: Build**

Run:

```powershell
npm run build
```

- [ ] **Step 2: Full verification**

Run:

```powershell
npm run verify
node --test tools\source-layout.tests.js
npm run test:local
git diff --check
```

Expected:

```text
npm run verify: pass
node --test tools\source-layout.tests.js: pass
npm run test:local: pass
git diff --check: no whitespace errors
```

- [ ] **Step 3: Manual smoke checklist**

In TMS:

```text
1. Open chat modal.
2. Collect current page.
3. Run Phase 1.
4. Confirm log says Phase 1.
5. Run Phase 2.
6. Confirm log says Phase 2 and TSV rows match target count.
7. Run Phase 3.
8. Confirm log says Phase 3, not Phase 2.
9. Click Phase 3 again.
10. Confirm already-completed modal appears before rerun.
11. Choose 닫기 and confirm no task is started.
12. Choose 재실행 during a follow-up smoke and confirm identical output is not shown as a confusing Phase 2 failure.
```

- [ ] **Step 4: Commit Patch B**

Run:

```powershell
git add src/cat-tool-chat cat-tool-chat.user.js tools/source-layout.tests.js chat/docs
git commit -m "refactor(chat): normalize batch phase tags"
```

---

## Risks And Guardrails

- The biggest risk is renaming `run.phase3`: it currently means UI Phase 2. After Patch B it must mean UI Phase 3. Search carefully before editing.
- Do not migrate old localStorage batch runs. The user confirmed they are cleared and not used.
- Do not remove TSV output support. Phase 2 and Phase 3 should keep model-facing TSV because logs show it is faster and more reliable.
- Do not reintroduce strict JSON output for Phase 2/3.
- Do not use numeric internal tags `'1'`, `'2'`, `'3'`.
- Do not let `phaseDisplayText()` rewrite already-normalized `Phase 1/2/3` strings.

---

## Recommended Execution Order

1. Patch A first: display regression, completed-phase confirmation, identical rerun handling.
2. Push Patch A and let the user smoke test on real TMS.
3. Patch B after Patch A is confirmed: canonical internal tags and state keys.
4. Push Patch B and run a clean batch from collection through Phase 3.
