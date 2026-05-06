# Batch Read-Only Validation Procedure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the current `검증 절차 시작` checklist into a real read-only validation procedure that fetches the saved phase result again, reruns local validation, and tells the worker what changed without mutating TMS saved data.

**Architecture:** Reuse the existing batch readback, parser, shape-summary, and validator helpers. Add a small orchestration layer behind the sidebar button, keep all TMS data changes out of this patch, and render the result as a diagnostic report in the existing validation card.

**Tech Stack:** Tampermonkey userscript source chunks, TMS read API via existing `fetchSegmentDetail`, localStorage-backed batch run state, manifest build via `tools/build-userscript.js`, Node local regression tests.

---

## Current State

Implemented before this plan:

- `v0.8.33`: current-page `备注` filtering and deterministic extra-only local repair.
- `v0.8.34`: TSV prompt compaction for batch segment/TB/phase context.
- `v0.8.35`: validation failure sidebar diagnostics, problem ID report, copy action, and log filtering.
- `v0.8.36`: `검증 절차 시작` button, but it only expands the issue list and records that the worker started a manual check.

Remaining items from the active plans and known issues:

- The current button still behaves like a checklist starter, not a real validation runner.
- Failed phase result readback should be refetched read-only and revalidated locally.
- The UI should clearly distinguish “same failure still present”, “saved result changed”, “now passes”, “parse/shape problem”, and “readback failed”.
- LLM repair/revalidation remains a later discussion because the current TMS model call path writes into the storage cell.
- `SEGMENTS_TSV.id` and separate `Allowed IDs` are still duplicated intentionally; remove or shrink only after more stable live logs.

## Non-Goals

This patch should not:

- overwrite the TMS storage string;
- rerun a phase automatically;
- call an LLM;
- auto-apply a repair;
- remove the `Allowed IDs` guard;
- change prompt contracts or output schemas.

The only allowed persistent side effect is local UI/run logging, the same class of local diagnostic state already used by the batch modal.

## Target User Flow

1. A phase validation failure appears in the batch sidebar.
2. The worker clicks `검증 절차 시작`.
3. The button switches to a running state, for example `검증 중...`.
4. The script fetches the current storage string result with `fetchSavedResultSnapshot(run.storageStringId)`.
5. The script summarizes the saved JSON shape without exposing raw output in the sidebar.
6. The script parses the result with the expected phase.
7. The script reruns the existing local validator.
8. The sidebar shows a report:
   - what failed originally;
   - what is currently saved in TMS;
   - whether the fresh local validation still fails;
   - which next action is safest.

## Result States

| State | Meaning | UI Recommendation |
|---|---|---|
| `running` | Read-only check is in progress | Disable the start button and show short progress text |
| `same_failure` | Fresh readback still fails in the same way | Recommend manual review, same phase rerun, or future repair path |
| `changed_failure` | Fresh readback fails, but details differ from the old diagnostic | Ask worker to inspect the new report before rerun |
| `passed_now` | Fresh readback now passes local validation | Recommend using `결과 다시 읽기` or refreshing the batch run state |
| `shape_error` | Fetch succeeded, but JSON parse or phase extraction failed | Show shape summary and point to JSON/log tab |
| `fetch_error` | Storage string could not be read | Recommend retrying collection/readback before rerun |
| `unsupported` | No active run, missing storage ID, or missing phase dependency | Explain the missing prerequisite |

## File Map

| File | Planned Role |
|---|---|
| `src/cat-tool-chat/sections/17-handlers/04-batch-render.js` | Own sidebar click flow, procedure state, and validation procedure rendering |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Keep existing `validateParsedPhase` as the final local validator; avoid storage writes in this patch |
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Add pure classification helpers only if the comparison logic grows beyond simple UI state |
| `src/cat-tool-chat/sections/16-modal/02-styles.js` | Add small styles for running/result/error report states |
| `tools/source-layout.tests.js` | Lock procedure helper names and prevent accidental storage-write coupling |
| `chat/docs/known-issues.md` | Update the failure-recovery row after implementation |
| `chat/docs/section-reference.md` / `chat/docs/source-navigation.md` | Document the new read-only validation procedure |
| `chat/docs/patch-history.md` | Record the patch after implementation |

## Data Model

Use an in-memory view state first. Do not add a schema migration unless later patches need durable procedure history.

Suggested shape:

```js
batchValidationView.procedure = {
    phaseKey: 'phase1',
    status: 'running',
    startedAt: '2026-05-06T...',
    completedAt: '',
    originalSummary: 'Phase 1 검증 실패 (203/200) - 추가 2, 중복 1',
    shapeSummary: '',
    validationSummary: '',
    recommendation: '',
    error: '',
};
```

If local logging should survive a modal rerender, keep the compact result in `batchValidationView` and append a short `appendBatchLog()` entry. Avoid storing raw result text in this state.

## Phase Key Mapping

The sidebar uses validation keys, while validators use internal phase tags.

```js
function validationPhaseKeyToPhaseTag(phaseKey) {
    if (phaseKey === 'phase1') return PHASE_TAGS.PHASE1;
    if (phaseKey === 'phase2') return PHASE_TAGS.PHASE2;
    if (phaseKey === 'phase3') return PHASE_TAGS.PHASE3;
    return '';
}
```

This helper should stay near the existing `getBatchValidationPhaseMeta()` / `getPhaseResultForValidationKey()` helpers.

## Procedure Skeleton

The implementation should look roughly like this:

```js
async function runBatchValidationProcedure(phaseKey) {
    const run = batchRun || restoreActiveBatchRun();
    const diagnostic = getCurrentBatchValidationDiagnostic(phaseKey);
    const phaseTag = validationPhaseKeyToPhaseTag(phaseKey);

    if (!run || !diagnostic || !phaseTag) {
        setBatchValidationProcedureState({ phaseKey, status: 'unsupported' });
        return;
    }

    setBatchValidationProcedureState({
        phaseKey,
        status: 'running',
        originalSummary: diagnostic.summary,
    });

    const snapshot = await fetchSavedResultSnapshot(run.storageStringId);
    if (!snapshot.fetchOk) {
        setBatchValidationProcedureState({ phaseKey, status: 'fetch_error' });
        return;
    }

    const shapeSummary = formatSavedResultShapeSummary(
        summarizeSavedResultShape(snapshot.raw, phaseTag)
    );

    let parsed;
    try {
        parsed = parseWorkflowJson(snapshot.raw, phaseTag);
    } catch (error) {
        setBatchValidationProcedureState({
            phaseKey,
            status: 'shape_error',
            shapeSummary,
            error: error?.message || String(error),
        });
        return;
    }

    const freshValidation = validateParsedPhase(run, phaseTag, parsed);
    const status = classifyFreshValidationAgainstDiagnostic(freshValidation, diagnostic);
    setBatchValidationProcedureState({
        phaseKey,
        status,
        shapeSummary,
        validationSummary: formatValidationProcedureSummary(freshValidation),
        recommendation: getValidationProcedureRecommendation(status),
    });
}
```

## Classification Rules

Start simple and deterministic.

- If `freshValidation.ok === true`, classify as `passed_now`.
- If fresh coverage counts and issue ID sets match the original diagnostic, classify as `same_failure`.
- If fresh validation fails but issue counts or IDs differ, classify as `changed_failure`.
- If parse fails, classify as `shape_error`.
- If readback fails, classify as `fetch_error`.

Comparison does not need to be perfect in the first patch. It only needs to avoid falsely saying “same failure” when the current saved output is visibly different.

## UI Copy

Use clear wording so the feature does not pretend to repair anything.

Suggested labels:

- Button idle: `검증 절차 시작`
- Button running: `검증 중...`
- Result title: `read-only 검증 결과`
- Success: `현재 저장본은 로컬 검증을 통과했습니다.`
- Same failure: `현재 저장본에서도 같은 검증 문제가 확인됐습니다.`
- Changed failure: `현재 저장본의 실패 내용이 이전 진단과 다릅니다.`
- Parse failure: `저장본을 읽었지만 해당 Phase JSON으로 해석하지 못했습니다.`
- Fetch failure: `저장본을 다시 읽지 못했습니다.`

Avoid implying that the script repaired, accepted, or rewrote a result.

## Implementation Tasks

### Task 1: Preflight and Test Anchors

- [ ] Confirm `v0.8.36` is still the current baseline.
- [ ] Add or update structure tests for the new helper names.
- [ ] Add a guard test that `runBatchValidationProcedure` does not call `storePhaseResult` or `callPrefixPromptTran`.

### Task 2: Procedure State and Phase Mapping

- [ ] Replace `batchValidationView.procedurePhaseKey` with a richer `batchValidationView.procedure` object, or wrap the old key in the new object while preserving current behavior.
- [ ] Add `validationPhaseKeyToPhaseTag()`.
- [ ] Add `setBatchValidationProcedureState()` to centralize render/log side effects.

### Task 3: Read-Only Revalidation Flow

- [ ] Change the `start` click action to call `runBatchValidationProcedure(phaseKey)`.
- [ ] Use `fetchSavedResultSnapshot(run.storageStringId)` only for readback.
- [ ] Use `summarizeSavedResultShape()` for compact diagnostics.
- [ ] Use `parseWorkflowJson(raw, phaseTag)` with the mapped phase tag.
- [ ] Use `validateParsedPhase(run, phaseTag, parsed)` for the final local decision.
- [ ] Do not call `storePhaseResult()`.
- [ ] Do not call `executeBatchPhaseTask()` or `callPrefixPromptTran()`.

### Task 4: Result Rendering

- [ ] Render running, success, failure, parse-error, and fetch-error panels inside the existing validation card.
- [ ] Keep problem ID details and the existing copy/log buttons.
- [ ] Add a compact recommendation line for the next action.
- [ ] Keep raw JSON out of the sidebar; send workers to the JSON/log tab for raw inspection.

### Task 5: Documentation

- [ ] Update `known-issues.md`: mark `v0.8.36` as checklist-only and note the new patch when implemented.
- [ ] Update `section-reference.md` for the read-only validation procedure.
- [ ] Update `source-navigation.md` with the helper location.
- [ ] Update `patch-history.md`.

### Task 6: Version, Build, and Verification

- [ ] Bump the next behavior version, likely `v0.8.37`.
- [ ] Sync userscript header, ToC version, and `SCRIPT_VERSION`.
- [ ] Run `npm run build`.
- [ ] Run `npm run verify`.
- [ ] Run `npm run test:local`.
- [ ] Run `git diff --check`.

## Manual Live Test Checklist

- [ ] Use a run with a known Phase 1 failure.
- [ ] Click `검증 절차 시작`.
- [ ] Confirm the button enters a running state.
- [ ] Confirm the result panel appears without overwriting the storage cell.
- [ ] Confirm same-failure, changed-failure, and fetch-error wording is understandable.
- [ ] Confirm `문제 ID 보기`, `검증 리포트 복사`, and `로그에서 보기` still work.
- [ ] Confirm `결과 다시 읽기` remains the explicit action for accepting a now-passing saved result into the run state.

## Later Follow-Ups

Do these only after the read-only procedure works on real logs:

1. Add a `보정안 보기` preview for deterministic local repair cases.
2. Add a separate explicit `보정 적용` action only when local revalidation passes.
3. Revisit LLM assist after choosing a safe storage strategy.
4. Revisit `Allowed IDs` duplication after several Phase 1/2/3 TSV runs pass cleanly.

## Recommendation

Implement this as the next small patch before any LLM-assisted repair. It gives the worker a real diagnostic button while keeping the system safe: read, parse, validate, explain, then stop.
