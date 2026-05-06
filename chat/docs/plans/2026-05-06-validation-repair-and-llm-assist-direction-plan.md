# Validation Repair and LLM Assist Direction Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Define a safe follow-up direction for batch validation failures caused by model-generated IDs, over-broad note metadata, and potentially ambiguous repair cases.

**Architecture:** Use deterministic local validation and repair as the first line of defense. Keep LLM re-validation as an optional fallback only for suspicious cases, and require local validators to make the final pass/fail decision.

**Tech Stack:** Tampermonkey userscript source chunks, TMS `prefix_prompt_tran/`, local Node tests, manifest build via `tools/build-userscript.js`.

---

## Status

Patch A implemented as `v0.8.33`. Patch B remains a future design option and should not be implemented until the storage overwrite strategy is chosen.

## Context From Recent Logs

Two adjacent issues were observed in the 2026-05-06 batch logs.

### 1. Note count overstates current-page scope

Observed log:

```text
세그먼트 200개 수집 (data.items[], count=768)
备注 있는 세그먼트 800개 수집
```

Current finding:

- The actual prompt contained 200 segment blocks, not 800.
- `fetchBatchNotes(expectedIds)` requested current-page IDs, but `mergeBatchNotes()` stored every ID returned in each `note.strings` array.
- This inflates `notesByStringId` and the log count.
- Prompt rendering still iterates over `run.segments`, so external IDs are not directly rendered as segment blocks.
- LocalStorage can still grow unnecessarily, and the log wording is misleading.

### 2. Phase 1 generated one extra ID

Observed validation:

```json
{
  "coverage": {
    "missing": [],
    "extra": [6070194],
    "duplicates": [],
    "expectedCount": 200,
    "actualCount": 201
  }
}
```

Current finding:

- `6070194` was not in `Allowed IDs`.
- It was not in the 200 prompt segment blocks.
- The model output added `6070194` as a new group ID.
- Readback itself was healthy: `attempt_id` matched and JSON parsed.
- Failure happened during `validatePhase12Compact()`.

---

## Guiding Principles

1. **Final authority stays local.**
   - LLM output can suggest a repair, but only local validators decide whether a result is accepted.

2. **Deterministic repair comes first.**
   - If the code can repair a shape safely, do that without another model call.

3. **LLM assist is a fallback, not the default.**
   - It adds cost, time, and another storage-cell overwrite.

4. **Never repair freshness failures.**
   - `attempt_id` mismatch, wrong phase, parse failure, or stale readback must remain hard failures.

5. **Do not hide repairs.**
   - Every repair must be logged and stored as metadata on the phase result.

6. **Repair only if revalidation passes.**
   - A repaired object is accepted only after the same validator returns `ok: true`.

---

## Proposed Patch Split

### Patch A: v0.8.33 Local Scope Cleanup and Deterministic Repair

Goal:

- Fix current-page note filtering and misleading TB/note wording.
- Add local auto-repair for simple extra-only coverage failures.

This patch should not perform any LLM re-call.

### Patch B: Future LLM Assist Validation Fallback

Goal:

- Add an optional fallback path for suspicious validation failures that local repair cannot safely resolve.
- Keep it behind an explicit internal policy, initially disabled or `strict/safe` by default.

This patch requires more discussion before implementation because `prefix_prompt_tran/` writes the model response back into the storage cell.

---

## Patch A File Map

| File | Future Role |
|---|---|
| `src/cat-tool-chat/sections/15-batch-state.js` | Filter `string_notes` merge to current-page IDs and report ignored external note IDs |
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Add phase repair helpers near validators |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Run repair after validation failure, revalidate, and store repair metadata |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Export pure repair helpers for local tests |
| `tests/cat-tool-chat-pure.test.js` | Local behavior tests for repair helpers |
| `tools/source-layout.tests.js` | Tracked structure tests for repair wiring |
| `chat/docs/known-issues.md` | Move note filtering and extra-only repair into resolved section after implementation |
| `chat/docs/section-reference.md` / `source-navigation.md` / `architecture-overview.md` | Document new repair flow after implementation |

## Patch A Candidate Behavior

### A-1. Current-page note filtering

Future behavior:

```text
세그먼트 200개 수집 (data.items[], count=768)
备注 있는 현재 페이지 세그먼트 200개 수집 (외부 연결 ID 600개 무시)
```

Rules:

- `fetchBatchNotes(expectedIds)` should only store buckets whose ID is in `expectedIds`.
- The helper may count ignored external IDs for diagnostics.
- External note IDs should not be persisted in `run.notesByStringId`.

Candidate helper shape:

```js
function mergeBatchNotes(notesByStringId, noteData, allowedIdSet) {
    const stats = { keptStringIds: 0, ignoredStringIds: 0 };
    for (const note of (noteData?.data || [])) {
        for (const sid of (note.strings || [])) {
            const id = String(normalizeId(sid));
            if (allowedIdSet && !allowedIdSet.has(id)) {
                stats.ignoredStringIds += 1;
                continue;
            }
            const bucket = (notesByStringId[id] ||= []);
            if (note.id != null && bucket.some(n => n._id === note.id)) continue;
            bucket.push({ col: note.col, content: note.content, _id: note.id });
            stats.keptStringIds += 1;
        }
    }
    return stats;
}
```

### A-2. TB wording cleanup

Future wording:

```text
배치 TB 용어 78개 준비
```

Prompt heading:

```text
# 배치 TB 용어
아래 TB 용어는 현재 배치 범위에서 반드시 동일하게 적용하세요.
```

Reason:

- `buildBatchTbSummary(segments)` does not call a file-wide TB endpoint.
- It merges current batch API `match_terms` and visible DOM TB spans.

### A-3. Local extra-only repair

Repairable case:

```text
missing=[]
duplicates=[]
extra=[...]
phase and attempt_id are correct
JSON structure is valid
```

Phase-specific actions:

| Phase | Repair Action |
|---|---|
| Phase 1 internal `phase1` | Remove extra IDs from `groups[].ids`; remove empty groups; preserve existing group order |
| Phase 2 internal `phase2` | Remove `translations[]` entries whose ID is not allowed |
| Phase 3 internal `phase3` | Remove `revisions[]` entries whose ID is not allowed |

Non-repairable cases:

- Missing IDs
- Duplicate IDs with conflicting objects
- Wrong phase
- `attempt_id` mismatch
- Parse failure
- Invalid schema shape
- Empty or malformed arrays
- Extra IDs over a conservative threshold

Recommended threshold:

```text
extra.length <= max(3, ceil(expectedCount * 0.02))
```

For 200 IDs, this allows up to 4 extra IDs.

### A-4. Repair metadata

Future phase result shape:

```js
run.phase1 = {
    raw,
    parsed,
    validation,
    repair: {
        applied: true,
        kind: 'coverage_extra_only',
        removedIds: [6070194],
        removedGroups: ['G54'],
        revalidated: true,
        repairedAt: '2026-05-06T...Z',
    },
    updatedAt,
};
```

Log example:

```text
Phase 1 검증 보정: extra ID 1개 제거 후 통과 (6070194)
```

If repair fails:

```text
Phase 1 검증 보정 실패: extra ID 제거 후에도 coverage 불일치 유지
```

---

## Patch A Task Outline

### Task A1: Note Filtering Test and Implementation

- [ ] Add a local test proving `mergeBatchNotes()` ignores `note.strings` IDs outside `expectedIds`.
- [ ] Track ignored external IDs in a small stats object.
- [ ] Update `onBatchCollect()` log wording.
- [ ] Run `npm run test:local`.

### Task A2: TB Wording Cleanup

- [ ] Rename prompt heading from `파일 전체 TB 용어` to `배치 TB 용어`.
- [ ] Rename log from `파일 전체 TB 용어 N개 준비` to `배치 TB 용어 N개 준비`.
- [ ] Add/update structure test that checks the wording.

### Task A3: Phase Extra-Only Repair Helpers

- [ ] Add pure helper tests for Phase 1 extra-only repair.
- [ ] Add pure helper tests for Phase 2/3 extra-only entry removal.
- [ ] Add negative tests for missing IDs, wrong phase, duplicates, and parse/freshness failures.
- [ ] Implement minimal helpers.

Candidate helper names:

```js
function classifyCoverageRepair(validation) {}
function repairPhase12ExtraIds(parsed, allowedIds) {}
function repairPhase3ExtraIds(parsed, allowedIds) {}
function repairPhase45ExtraIds(parsed, allowedIds) {}
function tryRepairParsedPhase(run, phaseTag, parsed, validation) {}
```

### Task A4: Validation Flow Wiring

- [ ] In `executeBatchPhaseTask()`, validate once.
- [ ] If validation fails, call `tryRepairParsedPhase()`.
- [ ] If repair returns a candidate, re-run `validateParsedPhase()`.
- [ ] Accept only if revalidation passes.
- [ ] Store repair metadata.
- [ ] Log repair status.

### Task A5: Docs and Verification

- [ ] Update docs for the repair flow.
- [ ] Run `npm run build`.
- [ ] Run `npm run verify`.
- [ ] Run `npm run test:local`.
- [ ] Run `git diff --check`.

---

## Patch B File Map

| File | Future Role |
|---|---|
| `src/cat-tool-chat/sections/15-batch-state.js` | Optional repair prompt builder and readback helper |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Policy gate and assist fallback orchestration |
| `src/cat-tool-chat/sections/01-constants.js` | Repair policy defaults if needed |
| `chat/docs/section-reference.md` | Document strict/safe/assist mode |
| `chat/docs/known-issues.md` | Track unresolved assist-mode design risks |

## Patch B Policy Model

Proposed modes:

| Mode | Behavior |
|---|---|
| `strict` | No repair. Validation failure remains failure. |
| `safe` | Deterministic local repair only. Recommended default. |
| `assist` | Local repair first, then LLM assist only for suspicious but potentially recoverable cases. |

Initial recommendation:

```text
Default = safe
assist = documented but disabled until storage overwrite and cost behavior are settled
```

## Patch B LLM Assist Gate

LLM assist may be considered when:

- Local repair cannot decide group placement for missing IDs.
- A group has impossible `cats/tone/rules` after local cleanup.
- Phase 2 has empty translation entries that require semantic judgment.
- Phase 3 has suspicious over-editing or invalid reason codes.

LLM assist should not run when:

- `attempt_id` mismatch
- Wrong phase
- Raw JSON parse failure
- Storage snapshot failure
- API task failure
- Too many IDs are missing or extra
- The phase result appears unrelated to the prompt

## Patch B Critical Risk

`prefix_prompt_tran/` writes the model result to `storageStringId`.

That means LLM assist is not a harmless read-only validator if it uses the same TMS API path. It is another write into the storage cell.

Before implementation, decide one of these strategies:

1. **Use existing storage cell with full readback guards.**
   - Pros: reuses current infrastructure.
   - Cons: overwrites storage cell again.

2. **Use a separate scratch string if one can be safely selected.**
   - Pros: keeps original workflow result visible.
   - Cons: needs UI/API support and cleanup rules.

3. **Use an external non-TMS LLM path.**
   - Pros: read-only validation possible.
   - Cons: new dependency, auth, model selection, and privacy questions.

Current recommendation:

```text
Do not implement Patch B until strategy 1/2/3 is chosen.
```

## Patch B Assist Prompt Contract

If strategy 1 or 2 is chosen, the assist prompt should be small and schema-bound.

Input:

- Phase tag
- Allowed IDs
- Validation issue summary
- Original parsed JSON
- Only affected segment snippets when needed

Output:

```json
{
  "attempt_id": "repair_att_xxx",
  "phase": "phase1",
  "repair_action": "remove_extra_ids",
  "repaired": {
    "phase": "phase1",
    "groups": []
  }
}
```

Final acceptance:

- Parse assist response.
- Extract `repaired`.
- Run the same local validator.
- Accept only if local validation passes.

---

## Open Discussion Points

1. Should local extra-only repair be automatic, or require a small UI confirmation?
2. What threshold should cap extra-only auto repair?
3. Should repaired phase results preserve the original raw separately?
4. Should repair metadata be shown in the batch sidebar summary?
5. Should `assist` ever run automatically, or only after a user clicks `검증 보정 재시도`?
6. If `assist` uses `prefix_prompt_tran/`, which storage cell should it write to?
7. Should Phase 1 repair remove empty groups only, or also renumber group IDs?
8. Should `备注` be included in Phase 1 at all when it is very large, or should it be summarized?

## Current Recommendation

Proceed in this order:

1. Implement Patch A only.
2. Keep Patch B as a documented future option.
3. After Patch A is tested on real logs, revisit whether LLM assist is still needed.
