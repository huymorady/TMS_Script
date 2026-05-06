# Batch TSV Output Contract Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop asking the LLM to produce strict Phase 2/3 JSON wrappers, accept simple TSV-like translation/review output instead, and let the userscript convert that output into the existing internal JSON structure for validation and storage.

**Architecture:** Keep the internal run shape unchanged: Phase 2 still stores `{ phase: "3", translations: [...] }`, and Phase 3 still stores `{ phase: "4+5", revisions: [...] }`. Only the model-facing output contract changes. The readback layer parses TSV or legacy JSON, wraps TSV into canonical JSON, then runs the existing validators.

**Tech Stack:** Tampermonkey userscript, plain JavaScript, Node test runner, manifest-based userscript build.

---

## Implementation Status

- Plan-first requirement satisfied: this document was created before code edits.
- Subagents used:
  - Worker A handled pure TSV parser helpers and pure tests.
  - Worker B handled prompt/readback integration and structure tests.
  - Coordinator handled shared prompt frame migration, version bump, docs, build, and final verification.
- Current target version: `0.8.39`.
- Core behavior implemented:
  - Phase 2/3 model-facing output is TSV or `NO_CHANGES`.
  - Legacy compact JSON is still accepted as a transition fallback.
  - Internal run storage remains canonical JSON so existing validation/review/apply logic stays intact.
  - Legacy JSON-only Phase 2/3 saved prompt slots are ignored so old localStorage instructions do not override the new TSV contract.
- Follow-up kept out of scope: aggressive repair for actual multiline TSV rows.

---

## Current Problem

Recent 100-segment logs show repeated failures before normal validation:

- Phase 2 task succeeds in TMS.
- Saved result is changed.
- The saved result is not the expected JSON wrapper.
- The first parsed JSON object has keys like `id|gid|t`, with no `phase`, no `attempt_id`, and no `translations`.
- The script correctly blocks this as a saved-result shape error, but the workflow is unusable because the LLM keeps failing the wrapper contract.

The failure is not mainly translation quality. It is a model-facing output contract problem.

---

## Target Model-Facing Contracts

### Phase 2 UI / Internal Phase `3`

Model output should be simple TSV:

```tsv
id	t
6070704	장비 강화석
6070707	장비 제련 두루마리
```

Rules:

- Required columns: `id`, `t`.
- `gid` is not required from the model. The script derives it from the confirmed Phase 1 group map.
- Output should contain one row per allowed ID.
- If a translation needs a line break, write literal `\n`. Actual multiline TSV repair is out of scope for this patch.
- Markdown fences are tolerated by the parser, but the prompt should ask for plain TSV.

The script converts this to:

```json
{
  "attempt_id": "script_supplied_attempt_id",
  "phase": "3",
  "translations": [
    {"id": 6070704, "gid": "G1", "t": "장비 강화석"}
  ]
}
```

### Phase 3 UI / Internal Phase `4+5`

Model output should list only changed rows:

```tsv
id	t	r
6070980	서리귀를 처치해 거대곰의 흔적을 획득하고, 흔적을 따라 거대곰을 처치해 시련을 완료하세요!	style
```

Rules:

- Required columns: `id`, `t`.
- Optional column: `r`, comma-separated short reason codes.
- Rows not present in TSV mean "keep Phase 2 translation".
- If there are no changes, model may output exactly `NO_CHANGES`.
- `gid` is not required from the model. The script derives it from Phase 2 translations.
- If a revision needs a line break, write literal `\n`. Actual multiline TSV repair is out of scope for this patch.

The script converts this to full internal revisions:

```json
{
  "attempt_id": "script_supplied_attempt_id",
  "phase": "4+5",
  "revisions": [
    {"id": 6070704, "gid": "G1", "t": null, "r": []},
    {"id": 6070980, "gid": "G22", "t": "수정 번역문", "r": ["style"]}
  ]
}
```

---

## Non-Goals

- Do not change Phase 1 output in this patch. Phase 1 grouping JSON has been stable enough and has more structured data.
- Do not solve actual newline-in-TSV repair yet. Prompts should say to write literal `\n`.
- Do not remove `Allowed IDs` yet. It stays as a safety rail until TSV output has enough real-page success logs.
- Do not change review table storage shape, final candidate logic, override logic, or applied-from-batch records.
- Do not add an LLM self-repair loop in this patch.

---

## Files And Responsibilities

| File | Responsibility |
|---|---|
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Add pure TSV output parsing and canonical wrapping helpers. Keep validation input shape unchanged. |
| `src/cat-tool-chat/sections/09-prompts.js` | Relax the shared Phase frame so Phase 2/3 can follow TSV output contracts instead of a global JSON-only rule. |
| `src/cat-tool-chat/sections/15-batch-state.js` | Replace Phase 2/3 model output contract text from compact JSON to simple TSV. |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Use the new readback parser for Phase 2/3 before validation. Preserve legacy JSON fallback. |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Export new pure helpers for local tests. |
| `tools/source-layout.tests.js` | Update structure tests from "JSON output contract remains" to "TSV output contract is used for Phase 2/3". |
| `tests/cat-tool-chat-pure.test.js` | Add behavior tests for Phase 2 TSV wrapping and Phase 3 partial-review TSV wrapping. |
| `tests/cat-tool-chat-batch-tabs.test.js` | Update static prompt/version checks if needed. |
| `cat-tool-chat.user.js` | Build output only. Do not edit directly. |
| `chat/docs/known-issues.md` | Mark output-wrapper instability as addressed, and leave actual multiline TSV repair as follow-up. |
| `chat/docs/section-reference.md` | Document new helper roles and unchanged internal JSON storage. |
| `chat/docs/source-navigation.md` | Add parser/converter helper map. |
| `chat/docs/patch-history.md` | Add patch note. |

---

## Subagent Strategy

Use subagents after this plan is saved. Keep write scopes disjoint where possible.

1. **Worker A: Pure Parser Layer**
   - Owns `05-batch-compact-helpers.js`, `21-hotkeys-debug.js`, and `tests/cat-tool-chat-pure.test.js`.
   - Adds tests first, then helper implementation.

2. **Worker B: Prompt And Readback Integration**
   - Owns `15-batch-state.js`, `17-handlers/07-batch-actions.js`, `tools/source-layout.tests.js`, and any prompt-focused local tests.
   - Uses Worker A helper signatures.

3. **Coordinator**
   - Reviews both worker patches, resolves integration conflicts, bumps version, rebuilds, updates docs, and runs full verification.

If Worker A and Worker B need the same helper signature, use this contract:

```js
parseBatchPhaseOutput(rawText, phaseTag, context)
```

Where:

- `rawText`: saved result string from TMS.
- `phaseTag`: internal phase tag, currently `'3'` or `'4+5'`.
- `context.attemptId`: script-generated attempt ID to put into canonical parsed output.
- `context.phase12`: confirmed Phase 1 parsed object.
- `context.phase3`: confirmed Phase 2 parsed object.
- `context.expectedIds`: ordered allowed IDs.

Return:

```js
{
  parsed,
  sourceFormat: 'tsv' | 'json',
  diagnostics: {
    rowsCount,
    extraIds,
    duplicateIds,
    missingIds,
    malformedRows
  }
}
```

The caller should pass `parsed` into existing `validateParsedPhase()`.

---

## Task 1: Write Failing Pure Tests For TSV Output Parsing

**Files:**

- Modify: `tests/cat-tool-chat-pure.test.js`

- [ ] **Step 1: Add Phase 2 TSV wrapping test**

Add a test that proves a plain `id\tt` TSV becomes canonical Phase 2 parsed JSON:

```js
test('parseBatchPhaseOutput: Phase 2 TSV wraps id/t rows into canonical translations', () => {
  const phase12 = {
    groups: [
      { gid: 'G1', ids: [6070704, 6070707] },
    ],
  };
  const raw = [
    'id\tt',
    '6070704\t장비 강화석',
    '6070707\t장비 제련 두루마리',
  ].join('\n');

  const result = host.parseBatchPhaseOutput(raw, '3', {
    attemptId: 'att_demo',
    phase12,
    expectedIds: ['6070704', '6070707'],
  });

  assert.equal(result.sourceFormat, 'tsv');
  assert.deepEqual(result.parsed, {
    attempt_id: 'att_demo',
    phase: '3',
    translations: [
      { id: 6070704, gid: 'G1', t: '장비 강화석' },
      { id: 6070707, gid: 'G1', t: '장비 제련 두루마리' },
    ],
  });
  assert.equal(result.diagnostics.rowsCount, 2);
});
```

- [ ] **Step 2: Add Phase 3 partial TSV wrapping test**

Add a test that proves omitted IDs become keep revisions:

```js
test('parseBatchPhaseOutput: Phase 3 TSV treats omitted rows as keep revisions', () => {
  const phase3 = {
    translations: [
      { id: 6070704, gid: 'G1', t: '장비 강화석' },
      { id: 6070707, gid: 'G1', t: '장비 제련 두루마리' },
    ],
  };
  const raw = [
    'id\tt\tr',
    '6070707\t장비 제련 스크롤\tterm,style',
  ].join('\n');

  const result = host.parseBatchPhaseOutput(raw, '4+5', {
    attemptId: 'att_review',
    phase3,
    expectedIds: ['6070704', '6070707'],
  });

  assert.equal(result.sourceFormat, 'tsv');
  assert.deepEqual(result.parsed, {
    attempt_id: 'att_review',
    phase: '4+5',
    revisions: [
      { id: 6070704, gid: 'G1', t: null, r: [] },
      { id: 6070707, gid: 'G1', t: '장비 제련 스크롤', r: ['term', 'style'] },
    ],
  });
});
```

- [ ] **Step 3: Add Phase 3 NO_CHANGES test**

```js
test('parseBatchPhaseOutput: Phase 3 NO_CHANGES keeps every translation', () => {
  const phase3 = {
    translations: [
      { id: 6070704, gid: 'G1', t: '장비 강화석' },
    ],
  };

  const result = host.parseBatchPhaseOutput('NO_CHANGES', '4+5', {
    attemptId: 'att_review',
    phase3,
    expectedIds: ['6070704'],
  });

  assert.deepEqual(result.parsed.revisions, [
    { id: 6070704, gid: 'G1', t: null, r: [] },
  ]);
});
```

- [ ] **Step 4: Run tests and verify RED**

Run:

```powershell
npm run test:local -- tests/cat-tool-chat-pure.test.js
```

Expected: tests fail because `parseBatchPhaseOutput` is not exported or not implemented.

---

## Task 2: Implement Pure TSV Parsing And Canonical Wrapping

**Files:**

- Modify: `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`

- [ ] **Step 1: Add helper functions in §5**

Add focused helpers near existing JSON parse helpers:

```js
function stripTsvCodeFence(text) {
  return String(text || '')
    .trim()
    .replace(/^```(?:tsv|text)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
}

function parseSimpleTsvRows(rawText) {
  const text = stripTsvCodeFence(rawText);
  if (/^NO_CHANGES\s*$/i.test(text)) {
    return { rows: [], noChanges: true, malformedRows: [] };
  }
  const lines = text.split(/\r?\n/).map(line => line.trimEnd()).filter(line => line.trim());
  const dataLines = lines.filter(line => !line.trimStart().startsWith('#'));
  if (!dataLines.length) return { rows: [], noChanges: false, malformedRows: [] };

  const first = dataLines[0].split('\t').map(cell => cell.trim().toLowerCase());
  const hasHeader = first.includes('id') && first.includes('t');
  const header = hasHeader ? first : ['id', 't', 'r'];
  const body = hasHeader ? dataLines.slice(1) : dataLines;
  const idIndex = header.indexOf('id');
  const tIndex = header.indexOf('t');
  const rIndex = header.indexOf('r');
  const rows = [];
  const malformedRows = [];

  body.forEach((line, index) => {
    const cols = line.split('\t');
    const id = normalizeId(cols[idIndex] || '');
    const t = tIndex >= 0 ? String(cols[tIndex] ?? '') : '';
    const r = rIndex >= 0 ? String(cols[rIndex] ?? '') : '';
    if (!id || tIndex < 0) {
      malformedRows.push({ line: index + 1, text: limitDiagnosticText(line, 120) });
      return;
    }
    rows.push({ id, t, r });
  });

  return { rows, noChanges: false, malformedRows };
}
```

- [ ] **Step 2: Add group lookup helpers**

```js
function buildPhase12GroupById(phase12) {
  const out = new Map();
  for (const group of (phase12?.groups || [])) {
    for (const id of (group?.ids || [])) {
      out.set(normalizeId(id), String(group.gid || ''));
    }
  }
  return out;
}

function buildPhase3TranslationById(phase3) {
  return new Map((phase3?.translations || []).map(item => [normalizeId(item.id), item]));
}
```

- [ ] **Step 3: Add `parseBatchPhaseOutput`**

Behavior:

- Try legacy JSON first with `parseWorkflowJson(rawText, phaseTag)`.
- If legacy JSON succeeds, return `{ parsed, sourceFormat: 'json', diagnostics }`.
- If JSON fails and `phaseTag === '3'`, parse TSV rows into `translations`.
- If JSON fails and `phaseTag === '4+5'`, parse TSV rows into full `revisions`.
- Do not repair actual multiline TSV in this patch.

- [ ] **Step 4: Export helper for tests**

Add `parseBatchPhaseOutput` to `window.__TMS_TEST_EXPORTS__` in `21-hotkeys-debug.js`.

- [ ] **Step 5: Run pure tests and verify GREEN**

Run:

```powershell
npm run test:local -- tests/cat-tool-chat-pure.test.js
```

Expected: new parser tests pass.

---

## Task 3: Change Phase 2/3 Prompts To TSV Output Contracts

**Files:**

- Modify: `src/cat-tool-chat/sections/09-prompts.js`
- Modify: `src/cat-tool-chat/sections/15-batch-state.js`
- Modify: `tools/source-layout.tests.js`
- Modify: `tests/cat-tool-chat-batch-tabs.test.js` if static prompt/version tests require it

- [ ] **Step 1: Relax the shared Phase frame**

Change the global frame so it no longer says every phase must output a single JSON object or echo `attempt_id`.

Recommended replacement for the hard output rules:

```js
const BATCH_PHASE_FRAME_FALLBACK = [
    '# 역할',
    '너는 중국어(zh-Hans) → 한국어(ko) 게임 번역 전문가다. 아래 단계 지시에 따라 작업한다.',
    '',
    '# 하드 출력 규칙 (모든 응답에 항상 적용)',
    '1. 현재 Phase의 output contract에 지정된 형식만 출력한다. JSON/TSV/NO_CHANGES 중 contract가 허용한 형식만 사용한다.',
    '2. 모든 id는 입력 "Allowed IDs" 안의 값과 정확히 일치해야 한다. 누락·추가·추정 ID 금지.',
    '3. placeholder, HTML/XML 태그, 변수 토큰, 숫자, URL은 원문을 1:1 보존한다.',
    '4. markdown 헤더, 설명문, 코드펜스, summary, notes, warnings, next_step 등 contract 밖의 자유 서술은 금지.',
    '5. 줄바꿈이 필요한 번역문은 실제 줄바꿈 대신 리터럴 \\\\n으로 쓴다.',
].join('\\n');
```

Phase 1 output contract still provides JSON and attempt_id instructions in its own block.

- [ ] **Step 2: Update Phase 2 prompt contract**

Replace the Phase 2 compact JSON output contract block with:

```text
# Phase 2 TSV output contract
아래 TSV만 출력하세요. JSON, markdown, 설명문, summary, notes는 출력하지 마세요.
첫 줄은 반드시 `id<TAB>t` 헤더를 사용하세요.
번역문 t에 줄바꿈이 필요하면 실제 줄바꿈이 아니라 리터럴 \n으로 쓰세요.

id	t
5840062	번역문
```

Keep `Allowed IDs` below it.

- [ ] **Step 3: Update Phase 3 prompt contract**

Replace the Phase 3 compact JSON output contract block with:

```text
# Phase 3 TSV output contract
수정이 필요한 행만 TSV로 출력하세요. 수정하지 않는 ID는 생략하세요.
수정이 하나도 없으면 NO_CHANGES만 출력하세요.
첫 줄은 `id<TAB>t<TAB>r` 헤더를 사용하세요.
r은 짧은 reason code를 comma로 구분합니다. 예: term,placeholder,style,char_limit,grammar
번역문 t에 줄바꿈이 필요하면 실제 줄바꿈이 아니라 리터럴 \n으로 쓰세요.

id	t	r
5840062	수정 번역문	style
```

Keep `Allowed IDs` below it.

- [ ] **Step 4: Update structure tests**

Replace tests that assert JSON output examples remain for Phase 2/3 with tests asserting:

- Phase 2 prompt includes `# Phase 2 TSV output contract`.
- Phase 2 prompt includes `id\tt`.
- Phase 3 prompt includes `# Phase 3 TSV output contract`.
- Phase 3 prompt includes `NO_CHANGES`.
- `SEGMENTS_TSV`, `BATCH_TB_TSV`, `PHASE1_GROUPS_TSV`, `PHASE2_TRANSLATIONS_TSV` remain present.

- [ ] **Step 5: Run structure tests and local prompt tests**

Run:

```powershell
npm run verify
npm run test:local -- tests/cat-tool-chat-batch-tabs.test.js
```

Expected: prompt/static tests pass after implementation.

---

## Task 4: Integrate TSV Parsing Into Readback

**Files:**

- Modify: `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- Modify: `src/cat-tool-chat/sections/15-batch-state.js` only if `waitForExpectedBatchResult` lives there in the current source

- [ ] **Step 1: Use `parseBatchPhaseOutput` after readback**

In the phase execution readback path, replace direct `parseWorkflowJson(raw, phaseTag)` for Phase 2/3 with:

```js
const parsedResult = parseBatchPhaseOutput(raw, phaseTag, {
  attemptId,
  phase12: run.phase12?.parsed,
  phase3: run.phase3?.parsed,
  expectedIds: getExpectedIdsForRepair(run, phaseTag),
});
const parsed = parsedResult.parsed;
```

Phase 1 may keep the existing JSON parser.

- [ ] **Step 2: Preserve validation path**

Do not create a new validator. Continue:

```js
let validation = validateParsedPhase(run, phaseTag, acceptedParsed);
```

The parser returns canonical JSON, so existing validation remains the source of truth.

- [ ] **Step 3: Adjust saved-result shape diagnostics**

If TSV parse fails, classify as an output parse issue with row counts/malformed rows instead of only `json=object`.

Minimum acceptable message:

```text
Phase 2 TSV 해석 실패: malformed rows N, parsed rows M
```

Keep the existing saved-result shape card for legacy JSON or total parse failure.

- [ ] **Step 4: Keep stale guard simple**

For Phase 2/3 TSV output, do not require the model to echo `attempt_id`. The script supplies `attempt_id` internally after readback. Keep existing `previousRaw` changed-result guard.

---

## Task 5: Version, Docs, Build, Verification

**Files:**

- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `chat/docs/known-issues.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/patch-history.md`
- Build: `cat-tool-chat.user.js`

- [ ] **Step 1: Bump version**

Use next patch version after current `0.8.38`, likely `0.8.39`.

- [ ] **Step 2: Update docs**

Document:

- Phase 2/3 model-facing output is TSV.
- Internal storage remains canonical JSON.
- Phase 2 `gid` is derived from Phase 1.
- Phase 3 omitted rows mean keep.
- Actual multiline TSV repair remains a follow-up.

- [ ] **Step 3: Build**

Run:

```powershell
npm run build
```

- [ ] **Step 4: Verify**

Run:

```powershell
npm run verify
npm run test:local
git diff --check
```

Expected:

- `npm run verify`: pass.
- `npm run test:local`: pass.
- `git diff --check`: pass or only normal Git line-ending warnings.

---

## Acceptance Criteria

- Phase 2 prompt no longer asks the LLM to output JSON.
- Phase 2 readback accepts plain `id<TAB>t` TSV and converts it to canonical `translations[]`.
- Phase 3 prompt no longer asks the LLM to output JSON.
- Phase 3 readback accepts changed-only TSV and converts omitted IDs to keep revisions.
- Legacy compact JSON output still works as fallback during transition.
- Existing validators still decide coverage, duplicate, placeholder, TB, char limit, and preservation warnings.
- `attempt_id` is no longer model-required for Phase 2/3 TSV outputs; the script attaches it internally.
- Actual newline repair is not expanded in this patch; prompts only instruct literal `\n`.

---

## Risks And Follow-Ups

| Risk | Mitigation |
|---|---|
| Model outputs spaces instead of tabs | Parser can report malformed rows clearly. Do not overfit fuzzy parsing in the first patch. |
| Model omits many Phase 2 IDs | Existing coverage validator catches missing IDs after canonical wrapping. |
| Phase 3 omission could hide needed edits | This is a review-quality issue, not a structure issue. The local validator still checks preservation warnings on final text. |
| Actual multiline translation breaks TSV rows | Out of scope. Keep literal `\n` instruction and track later. |
| Stale detection loses `attempt_id` echo for Phase 2/3 | Keep previousRaw changed-result guard. If stale issues reappear, add a script-side marker strategy later. |

---

## Subagent Execution Order

1. Dispatch Worker A for Task 1 and Task 2.
2. Review Worker A output for helper signature and test coverage.
3. Dispatch Worker B for Task 3 and Task 4, using Worker A helper signature.
4. Coordinator completes Task 5, resolves conflicts, runs verification.
5. If final verification passes, commit and push only after user asks or confirms push.
