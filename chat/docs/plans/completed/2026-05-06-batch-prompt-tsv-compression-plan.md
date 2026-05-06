# Batch Prompt TSV Compression Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reduce batch workflow prompt size by replacing repeated Markdown segment/result blocks with compact TSV input blocks while keeping strict local validation and JSON output contracts.

**Architecture:** Keep the external workflow unchanged: TMS still receives one `prefix_prompt` per phase and the model still returns compact JSON. Only the prompt input formatting changes inside `src/cat-tool-chat/sections/15-batch-state.js` and shared formatting helpers in `05-batch-compact-helpers.js`.

**Tech Stack:** Tampermonkey userscript source chunks, TMS `prefix_prompt_tran/`, local Node tests, `tools/build-userscript.js`, `npm run verify`, `npm run test:local`.

---

## Status

Implemented as `v0.8.34`. Real-page follow-up should compare prompt lengths and validation results before removing the separate `Allowed IDs` guard.

## Background

`체크용 문서/chat 배치 로그3` shows a stable run through Phase 1, Phase 2, and Phase 3 for 50 segments:

```text
Phase 1 prompt length=8674  -> OK (50/50)
Phase 2 prompt length=22800 -> OK (50/50)
Phase 3 prompt length=17226 -> OK (50/50)
```

The successful result means the current format is functionally valid, but several repeated input sections are larger than necessary.

Measured from the log:

| Section | Current chars | TSV estimate | Estimated saving |
|---|---:|---:|---:|
| Segment list, 50 rows | 5,727 | 2,121 | ~63% |
| File TB summary, 37 rows | 489 | 297 | ~39% |
| Confirmed Phase 1 result | 2,469 | 764 | ~69% |
| Confirmed Phase 2 translations | 4,388 | 1,567 | ~64% |

## Non-Goals

- Do not change the model output format in this patch. Output remains compact JSON.
- Do not remove `Allowed IDs` yet. Recent logs showed an out-of-scope ID, so the explicit ID guard stays until TSV stability is proven.
- Do not compress category guideline prose in this patch. That is a separate prompt-policy task, not a TSV formatting task.
- Do not change single-segment chat prompt formatting unless a later discussion explicitly asks for it.

## Formatting Policy

### Cell escaping

All TSV cell values must be normalized before joining:

```javascript
function normalizePromptTableCell(value) {
    const text = String(value ?? '').trim();
    if (!text) return '-';
    return text
        .replace(/\t/g, ' ')
        .replace(/\r?\n/g, '\\n')
        .replace(/[ ]{2,}/g, ' ');
}
```

Reason:

- Tabs would break columns.
- Literal newlines would break rows.
- Empty values should remain visible as `-`.
- `\n` inside source/notes preserves useful line-break meaning without breaking the table.

### Segment TSV shape

Recommended block:

```text
# SEGMENTS_TSV
Columns: no, id, limit, src, tb, notes
no	id	limit	src	tb	notes
1	6070404	60	在尋物儀使用%d1次英雄召喚卡	尋物儀=>탐색기	c4=配合關鍵字替換任務中的道具名; c7=Use Hero Summon Card %d1 times in the Finder
```

Rules:

- Omit `Context` from batch prompts.
- `limit` is `seg.char_limit` or `-`.
- `tb` uses `source=>target`, multiple terms separated by `; `.
- `notes` uses `c{col}=content`, multiple notes separated by `; `.
- Keep `id` exactly equal to the normalized TMS string ID.

### File TB TSV shape

Recommended block:

```text
# BATCH_TB_TSV
Columns: src, ko
src	ko
尋物儀	탐색기
幽鬼	서리귀
```

The current wording `파일 전체 TB 용어` is misleading because `buildBatchTbSummary(segments)` combines current batch API `match_terms` and visible DOM TB terms, not a separate file-wide API result. Rename the prompt/log wording to `배치 TB 용어`.

### Phase 1 result TSV shape

Phase 2 and Phase 3 only need the confirmed grouping contract, not pretty JSON:

```text
# PHASE1_GROUPS_TSV
cats	1,4,5,13,14
global_rules	preserve_value_tokens

gid	ids	cats	tone	rules
G1	5840062	1,13	formal_mail	use_tb_terms
G2	5840065,5840068	5,14	system_terse	use_tb_terms
```

Keep `run.phase12.parsed` in storage as JSON. TSV is only for prompt rendering.

### Phase 2 translation TSV shape

Phase 3 review only needs the confirmed translation rows:

```text
# PHASE2_TRANSLATIONS_TSV
Columns: id, gid, t
id	gid	t
5840062	G1	장인의 선물
5840065	G2	현재 선택한 가축의 사육 횟수를 최대로 설정했습니다.
```

Keep `run.phase3.parsed` in storage as JSON. TSV is only for prompt rendering.

## File Map

| File | Role |
|---|---|
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Add prompt TSV cell normalization and table formatting helpers. Update TB summary formatter. |
| `src/cat-tool-chat/sections/15-batch-state.js` | Use TSV blocks in `formatBatchSegmentList()`, `buildPhase3CompactPrompt()`, and `buildPhase45CompactPrompt()`. |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Rename misleading TB log wording from `파일 전체 TB 용어` to `배치 TB 용어`. |
| `tools/source-layout.tests.js` | Add structure checks so TSV helpers stay wired into batch prompt builders. |
| `tests/cat-tool-chat-pure.test.js` | Add pure formatting tests for escaping, segment TSV, Phase 1 TSV, and Phase 2 TSV. |
| `chat/docs/section-reference.md` | Document prompt TSV blocks and Context omission. |
| `chat/docs/source-navigation.md` | Add/adjust helper entries for TSV formatting helpers. |
| `chat/docs/known-issues.md` | Move related prompt-size concern to resolved or add a follow-up note for `Allowed IDs` duplication. |
| `cat-tool-chat.user.js` | Rebuilt output only via `npm run build`; do not edit directly. |

## Rollout Recommendation

Use two small patches rather than one large compression patch.

### Patch A: Segment and TB TSV

Scope:

- Omit `Context` from batch segment prompt input.
- Convert segment list to `SEGMENTS_TSV`.
- Convert batch TB summary to `BATCH_TB_TSV`.
- Rename log wording to `배치 TB 용어`.
- Keep Phase 1/2 previous results as JSON for now.

Reason:

- This reduces all phase prompts immediately.
- It is the safest change because validators already rely on JSON output, not prompt input Markdown.
- If a model has trouble reading TSV, the failure surface is small and easy to revert.

### Patch B: Previous Phase TSV

Scope:

- Convert Phase 1 confirmed result JSON block to `PHASE1_GROUPS_TSV` in later phase prompts.
- Convert Phase 2 confirmed translations JSON block to `PHASE2_TRANSLATIONS_TSV` in review prompts.
- Keep compact JSON examples in the output contract.

Reason:

- This is a larger prompt-shape change.
- It affects Phase 2 and Phase 3 behavior more directly than segment formatting.
- It should be tested after Patch A works on a real page.

## Task 1: Add Pure TSV Helpers

**Files:**

- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Test: `tests/cat-tool-chat-pure.test.js`

- [ ] **Step 1: Write failing tests for TSV cell normalization**

Add tests that verify:

```javascript
assert.equal(normalizePromptTableCell(''), '-');
assert.equal(normalizePromptTableCell(null), '-');
assert.equal(normalizePromptTableCell('a\tb'), 'a b');
assert.equal(normalizePromptTableCell('a\nb'), 'a\\nb');
assert.equal(normalizePromptTableCell(' a   b '), 'a b');
```

- [ ] **Step 2: Add `normalizePromptTableCell()`**

Add a helper near existing batch compact formatting helpers:

```javascript
function normalizePromptTableCell(value) {
    const text = String(value ?? '').trim();
    if (!text) return '-';
    return text
        .replace(/\t/g, ' ')
        .replace(/\r?\n/g, '\\n')
        .replace(/[ ]{2,}/g, ' ');
}
```

- [ ] **Step 3: Expose the helper to pure tests**

Follow the existing pure-test export pattern in `21-hotkeys-debug.js` or the current test harness. Do not add a new runtime global unless the existing test pattern requires it.

- [ ] **Step 4: Run targeted tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
```

Expected:

```text
pass
```

## Task 2: Convert Segment Prompt Block to TSV

**Files:**

- Modify: `src/cat-tool-chat/sections/15-batch-state.js`
- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Test: `tests/cat-tool-chat-pure.test.js`
- Test: `tools/source-layout.tests.js`

- [ ] **Step 1: Write failing tests for segment TSV formatting**

Use a sample run with:

- one segment with `char_limit`, TB, and two notes
- one segment without `char_limit`, TB, or notes
- a source string containing a newline

Expected TSV shape:

```text
# SEGMENTS_TSV
Columns: no, id, limit, src, tb, notes
no	id	limit	src	tb	notes
1	6070404	60	在尋物儀使用%d1次英雄召喚卡	尋物儀=>탐색기	c4=配合關鍵字替換任務中的道具名; c7=Use Hero Summon Card %d1 times in the Finder
2	6070407	-	已成功討伐幽鬼統帥	-	-
```

- [ ] **Step 2: Replace Markdown segment formatting**

Replace `formatBatchSegmentList(run)` output with TSV. Keep the function name for a small patch, or rename to `formatBatchSegmentsTsv(run)` only if all call sites and docs are updated in the same patch.

Implementation detail:

```javascript
function formatBatchSegmentList(run) {
    const rows = ['no\tid\tlimit\tsrc\ttb\tnotes'];
    (run.segments || []).forEach((seg, index) => {
        const id = normalizeId(seg.id);
        const tb = (seg.match_terms || [])
            .map(term => {
                const src = term.trans?.['zh-Hans'] || term.trans?.zh || '';
                const dst = term.trans?.ko || '';
                return src && dst ? `${src}=>${dst}` : null;
            })
            .filter(Boolean)
            .join('; ');
        const notes = (run.notesByStringId?.[id] || [])
            .sort((a, b) => a.col - b.col)
            .map(note => `c${note.col}=${note.content}`)
            .join('; ');
        rows.push([
            index + 1,
            id,
            Number(seg.char_limit) > 0 ? seg.char_limit : '-',
            normalizePromptTableCell(seg.origin_string || ''),
            normalizePromptTableCell(tb),
            normalizePromptTableCell(notes),
        ].join('\t'));
    });
    return [
        '# SEGMENTS_TSV',
        'Columns: no, id, limit, src, tb, notes',
        rows.join('\n'),
    ].join('\n');
}
```

- [ ] **Step 3: Ensure `Context` is absent from batch prompts**

Add a test assertion:

```javascript
assert.ok(!prompt.includes('Context:'));
assert.ok(!prompt.includes('[Context ID]'));
```

This applies only to batch phase prompts. Do not remove context rendering from the single-segment chat panel.

- [ ] **Step 4: Run targeted tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
```

Expected:

```text
pass
```

## Task 3: Convert Batch TB Summary to TSV and Rename Wording

**Files:**

- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- Test: `tests/cat-tool-chat-pure.test.js`
- Test: `tools/source-layout.tests.js`

- [ ] **Step 1: Write failing tests for TB TSV**

Expected block:

```text
# BATCH_TB_TSV
Columns: src, ko
src	ko
部落	부족
采矿厂	철광산
```

- [ ] **Step 2: Update `formatBatchTbSummary(tbSummary)`**

Keep duplicate source rows if the same source has multiple valid Korean targets. Do not collapse terms with `Map.set()`.

Expected implementation shape:

```javascript
function formatBatchTbSummary(tbSummary) {
    if (!tbSummary || !tbSummary.length) return '';
    const rows = ['src\tko'];
    for (const term of tbSummary) {
        rows.push([
            normalizePromptTableCell(term.source),
            normalizePromptTableCell(term.target),
        ].join('\t'));
    }
    return [
        '# BATCH_TB_TSV',
        'Columns: src, ko',
        '아래 용어는 현재 배치에서 동일하게 적용하세요.',
        rows.join('\n'),
    ].join('\n');
}
```

- [ ] **Step 3: Rename misleading collection log**

Change:

```javascript
appendBatchLog(`파일 전체 TB 용어 ${tbSummary.length}개 준비`);
```

To:

```javascript
appendBatchLog(`배치 TB 용어 ${tbSummary.length}개 준비`);
```

- [ ] **Step 4: Run targeted tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
```

Expected:

```text
pass
```

## Task 4: Convert Previous Phase Results to TSV

**Files:**

- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Modify: `src/cat-tool-chat/sections/15-batch-state.js`
- Test: `tests/cat-tool-chat-pure.test.js`
- Test: `tools/source-layout.tests.js`

- [ ] **Step 1: Write failing tests for Phase 1 group TSV**

Expected block:

```text
# PHASE1_GROUPS_TSV
cats	1,4,5,13,14
global_rules	preserve_value_tokens

gid	ids	cats	tone	rules
G1	5840062	1,13	formal_mail	use_tb_terms
G2	5840065,5840068	5,14	system_terse	use_tb_terms
```

- [ ] **Step 2: Add `formatPhase12ResultTsv(parsed)`**

Implementation shape:

```javascript
function formatPhase12ResultTsv(parsed) {
    const rows = [
        `cats\t${normalizePromptTableCell((parsed?.cats || []).join(','))}`,
        `global_rules\t${normalizePromptTableCell((parsed?.global_rules || []).join(','))}`,
        '',
        'gid\tids\tcats\ttone\trules',
    ];
    for (const group of (parsed?.groups || [])) {
        rows.push([
            normalizePromptTableCell(group.gid),
            normalizePromptTableCell((group.ids || []).join(',')),
            normalizePromptTableCell((group.cats || []).join(',')),
            normalizePromptTableCell(group.tone),
            normalizePromptTableCell((group.rules || []).join(',')),
        ].join('\t'));
    }
    return [
        '# PHASE1_GROUPS_TSV',
        'Columns: gid, ids, cats, tone, rules',
        rows.join('\n'),
    ].join('\n');
}
```

- [ ] **Step 3: Write failing tests for Phase 2 translation TSV**

Expected block:

```text
# PHASE2_TRANSLATIONS_TSV
Columns: id, gid, t
id	gid	t
5840062	G1	장인의 선물
5840065	G2	현재 선택한 가축의 사육 횟수를 최대로 설정했습니다.
```

- [ ] **Step 4: Add `formatPhase3ResultTsv(parsed)`**

Implementation shape:

```javascript
function formatPhase3ResultTsv(parsed) {
    const rows = ['id\tgid\tt'];
    for (const item of (parsed?.translations || [])) {
        rows.push([
            normalizePromptTableCell(item.id),
            normalizePromptTableCell(item.gid),
            normalizePromptTableCell(item.t),
        ].join('\t'));
    }
    return [
        '# PHASE2_TRANSLATIONS_TSV',
        'Columns: id, gid, t',
        rows.join('\n'),
    ].join('\n');
}
```

- [ ] **Step 5: Replace pretty JSON input blocks**

In `buildPhase3CompactPrompt()` replace:

```javascript
JSON.stringify(run.phase12.parsed, null, 2)
```

With:

```javascript
formatPhase12ResultTsv(run.phase12.parsed)
```

In `buildPhase45CompactPrompt()` replace both previous result blocks:

```javascript
formatPhase12ResultTsv(run.phase12.parsed)
formatPhase3ResultTsv(run.phase3.parsed)
```

Keep output contract examples as JSON.

- [ ] **Step 6: Run targeted tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
```

Expected:

```text
pass
```

## Task 5: Update Docs and Build Output

**Files:**

- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/known-issues.md`
- Modify: `cat-tool-chat.user.js` via build only

- [ ] **Step 1: Update section reference**

Document these prompt input blocks under the batch prompt section:

```text
SEGMENTS_TSV
BATCH_TB_TSV
PHASE1_GROUPS_TSV
PHASE2_TRANSLATIONS_TSV
```

Also document that batch prompts intentionally omit `seg.context`.

- [ ] **Step 2: Update source navigation**

Add entries for:

```text
normalizePromptTableCell
formatBatchSegmentList / formatBatchSegmentsTsv
formatBatchTbSummary
formatPhase12ResultTsv
formatPhase3ResultTsv
```

- [ ] **Step 3: Update known issues**

Record:

- Segment/TB/previous phase prompt input compression resolved.
- `Allowed IDs` duplication remains intentionally unresolved until real-page TSV validation is confirmed.
- Category guideline compression remains a separate future task.

- [ ] **Step 4: Build**

Run:

```powershell
npm run build
```

Expected:

```text
cat-tool-chat.user.js rebuilt
```

## Task 6: Full Verification and Real-Log Follow-Up

**Files:**

- No new source files.

- [ ] **Step 1: Run full local verification**

Run:

```powershell
npm run verify
npm run test:local
git diff --check
```

Expected:

```text
verify pass
test:local pass
git diff --check has no errors
```

Line-ending warnings can be noted if they match the repository's existing CRLF/LF behavior and do not indicate whitespace errors.

- [ ] **Step 2: Compare prompt lengths on a real page**

After user-side live testing, compare before/after:

```text
Phase 1 prompt length
Phase 2 prompt length
Phase 3 prompt length
validation result
extra/missing/duplicate ID counts
```

Expected:

```text
Prompt length decreases.
Validation remains OK.
No increase in extra/missing IDs.
```

- [ ] **Step 3: Decide next compression target**

If TSV prompts are stable, consider a later patch for one of:

- Remove explicit `Allowed IDs` list and derive IDs from `SEGMENTS_TSV`.
- Summarize category guidelines into a compact profile.
- Add a prompt length diagnostics panel to show per-section size.

## Risk Notes

- TSV can be less readable for humans, so logs should still be downloadable and inspectable.
- TSV input may make malformed tabs/newlines more dangerous; cell normalization is required before rollout.
- Removing `Context` is low risk for numeric or opaque values, but if future projects use meaningful context keys, a conditional opt-in may be worth discussing.
- Compressing previous phase JSON into TSV is safe only if output contracts remain JSON and validators remain unchanged.

## Acceptance Criteria

- Batch prompts contain `SEGMENTS_TSV` and no `Context:` lines.
- Batch TB prompt block says `BATCH_TB_TSV`, not `파일 전체 TB 용어`.
- Phase 2 and Phase 3 prompt inputs can use TSV summaries of previous phase results.
- All model outputs remain compact JSON.
- Existing local validation still decides success/failure.
- `npm run verify`, `npm run test:local`, and `git diff --check` pass before any push.
