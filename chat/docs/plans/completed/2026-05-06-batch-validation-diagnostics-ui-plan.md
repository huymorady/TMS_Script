# Batch Validation Diagnostics UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** 배치 Phase 검증 실패 시 작업자가 실패 ID, 위치, 실행 맥락을 UI에서 바로 확인하고 검토 리포트를 복사할 수 있게 한다.

**Architecture:** 기존 자동 보정 로직은 그대로 두고, 실패한 validation 결과를 읽기 전용 진단 패널로 확장한다. 진단은 `run.phase12/phase3/phase45`의 `parsed + validation`에서 계산하고, 자동 수정이나 LLM 재호출은 이번 패치에 넣지 않는다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript, localStorage-backed batch run state, Node `node:test`, manifest userscript build.

---

## Scope

- 포함:
  - 검증 실패 Phase의 누락/외부/중복 ID를 위치와 함께 표시.
  - `문제 ID 보기`, `검증 리포트 복사`, `로그에서 보기` 버튼 추가.
  - 사이드바에 수집 시각을 표시해 이전 active run 재사용 여부를 더 쉽게 알아차리게 함.
  - 문서와 버전 `0.8.35` 갱신.
- 제외:
  - 중복 ID 자동 제거.
  - LLM 재호출 또는 재실행 프롬프트 생성.
  - TMS storage string의 기존 JSON 삭제.

## Files

- Modify: `src/cat-tool-chat/sections/01-constants.js`
  - `SCRIPT_VERSION`을 `0.8.35`로 갱신한다.
- Modify: `src/cat-tool-chat/00-userscript-header.js`
  - userscript `@version`을 `0.8.35`로 갱신한다.
- Modify: `src/cat-tool-chat/01-iife-open.js`
  - generated ToC 버전 표시를 `v0.8.35`로 갱신한다.
- Modify: `src/cat-tool-chat/sections/16-modal/01-template.js`
  - 배치 사이드바에 `.tw-batch-validation-panel` 컨테이너를 추가한다.
- Modify: `src/cat-tool-chat/sections/16-modal/02-styles.js`
  - 검증 진단 패널, 액션 버튼 행, 상세 행 스타일을 추가한다.
- Modify: `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
  - 검증 진단 패널 클릭 위임 핸들러를 연결한다.
- Modify: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
  - 진단 pure helper와 패널 렌더러, 복사/로그 이동 핸들러를 추가한다.
  - `renderBatchConfigRow()`에 수집 시각을 표시한다.
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`
  - Node 테스트 hook에 진단 helper를 노출한다.
- Modify: `tests/cat-tool-chat-pure.test.js`
  - 중복/외부 ID 위치 진단과 복사용 리포트 테스트를 추가한다.
- Modify: `tests/cat-tool-chat-html.test.js`
  - 신규 UI 클래스/버튼/핸들러 마커가 빌드 결과에 포함되는지 확인한다.
- Modify: `chat/docs/architecture-overview.md`, `chat/docs/section-reference.md`, `chat/docs/source-navigation.md`, `chat/docs/known-issues.md`, `chat/docs/patch-history.md`
  - v0.8.35 변경점을 문서화한다.
- Generated: `cat-tool-chat.user.js`
  - `npm run build`로만 갱신한다.

---

## Task 1: RED Tests For Diagnostics

**Files:**
- Modify: `tests/cat-tool-chat-pure.test.js`
- Modify: `tests/cat-tool-chat-html.test.js`

- [x] **Step 1: Add pure diagnostic tests**

Add a test that builds a Phase 1 result with one external ID and duplicated allowed IDs:

```js
test('buildBatchValidationDiagnostics: reports extra and duplicate IDs with group locations', () => {
    const phase = {
        parsed: {
            phase: '1+2',
            groups: [
                { gid: 'G1', ids: [6070419], cats: [2], rules: ['use_tb_terms'] },
                { gid: 'G4', ids: [6070188, 6070965, 6070968], cats: [2], rules: ['use_tb_terms'] },
                { gid: 'G5', ids: [6070419, 6070965, 6070968, 6070188], cats: [2], rules: ['use_tb_terms'] },
                { gid: 'G33', ids: [6070419], cats: [2], rules: ['use_tb_terms'] },
            ],
        },
        validation: {
            ok: false,
            coverage: {
                missing: [],
                extra: [6070188, 6070188],
                duplicates: [6070419, 6070965, 6070968, 6070188],
                expectedCount: 200,
                actualCount: 206,
            },
        },
    };

    const diagnostic = api.buildBatchValidationDiagnostics('phase12', phase);

    assert.equal(diagnostic.ok, false);
    assert.match(diagnostic.summary, /Phase 1 검증 실패/);
    assert.match(diagnostic.summary, /206\/200/);
    assert.deepEqual(host(diagnostic.sections.map(s => s.key)), ['extra', 'duplicates']);
    assert.deepEqual(host(diagnostic.sections[0].items[0]), {
        id: 6070188,
        count: 2,
        locations: ['G4#1', 'G5#4'],
    });
    assert.deepEqual(host(diagnostic.sections[1].items[0]), {
        id: 6070419,
        count: 3,
        locations: ['G1#1', 'G5#1', 'G33#1'],
    });
});
```

- [x] **Step 2: Add copy report test**

```js
test('formatBatchValidationDiagnosticReport: produces compact operator report', () => {
    const diagnostic = {
        label: 'Phase 1',
        summary: 'Phase 1 검증 실패 (206/200) - 추가 2, 중복 4',
        sections: [
            { title: '외부 ID', items: [{ id: 6070188, count: 2, locations: ['G4#1', 'G5#4'] }] },
            { title: '중복 ID', items: [{ id: 6070419, count: 3, locations: ['G1#1', 'G5#1', 'G33#1'] }] },
        ],
    };
    const text = api.formatBatchValidationDiagnosticReport(diagnostic);
    assert.match(text, /Phase 1 검증 실패/);
    assert.match(text, /외부 ID/);
    assert.match(text, /6070188 x2 @ G4#1, G5#4/);
    assert.match(text, /중복 ID/);
});
```

- [x] **Step 3: Add HTML marker test**

```js
test('v0.8.35: batch validation diagnostics panel and actions exist', () => {
    assert.match(source, /tw-batch-validation-panel/);
    assert.match(source, /tw-btn-validation-toggle/);
    assert.match(source, /tw-btn-validation-copy/);
    assert.match(source, /tw-btn-validation-log/);
    assert.match(source, /function buildBatchValidationDiagnostics\b/);
    assert.match(source, /function onBatchValidationPanelClick\b/);
});
```

- [x] **Step 4: Verify RED**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js --test-name-pattern "buildBatchValidationDiagnostics|formatBatchValidationDiagnosticReport"
node --test tests\cat-tool-chat-html.test.js --test-name-pattern "v0.8.35"
```

Expected: both commands fail because the new helper/UI does not exist yet.

---

## Task 2: Implement Diagnostics Helpers

**Files:**
- Modify: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`

- [x] **Step 1: Add helper functions before `summarizeValidationIssues()`**

Add pure helpers that:

- map `phase12` to `groups[].ids`
- map `phase3` to `translations[].id`
- map `phase45` to `revisions[].id`
- summarize missing, extra, duplicates, and schema issues

The helper API must be:

```js
function buildBatchValidationDiagnostics(phaseKey, phaseResult) { /* returns diagnostic or null */ }
function formatBatchValidationDiagnosticReport(diagnostic) { /* returns text */ }
function buildBatchValidationDiagnosticsForRun(run) { /* returns failed diagnostics[] */ }
```

- [x] **Step 2: Export helpers in the test hook**

Add to `globalThis.__TMS_TEST_EXPORTS__`:

```js
buildBatchValidationDiagnostics,
formatBatchValidationDiagnosticReport,
buildBatchValidationDiagnosticsForRun,
```

- [x] **Step 3: Verify GREEN for pure tests**

Run:

```powershell
npm run build
node --test tests\cat-tool-chat-pure.test.js --test-name-pattern "buildBatchValidationDiagnostics|formatBatchValidationDiagnosticReport"
```

Expected: PASS.

---

## Task 3: Render Operator UI

**Files:**
- Modify: `src/cat-tool-chat/sections/16-modal/01-template.js`
- Modify: `src/cat-tool-chat/sections/16-modal/02-styles.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`

- [x] **Step 1: Add panel container**

Insert after `.tw-batch-summary-cards`:

```html
<div class="tw-batch-validation-panel tw-hidden"></div>
```

- [x] **Step 2: Render diagnostics in `renderBatchRun()`**

Call:

```js
renderBatchValidationPanel(run);
```

The panel must:

- hide when there is no failed validation
- show a compact warning card when any phase validation failed
- show detail rows only when `batchValidationView.expanded === true`
- include buttons with classes:
  - `.tw-btn-validation-toggle`
  - `.tw-btn-validation-copy`
  - `.tw-btn-validation-log`

- [x] **Step 3: Add click handler**

`onBatchValidationPanelClick(e)` must:

- toggle details for `data-action="toggle"`
- copy `formatBatchValidationDiagnosticReport(diagnostic)` for `data-action="copy"`
- set `logView.query` to the phase label and switch to the logs tab for `data-action="log"`

- [x] **Step 4: Add CSS**

Style the panel as a compact warning area with stable line wrapping and no layout jump.

- [x] **Step 5: Verify HTML marker test**

Run:

```powershell
npm run build
node --test tests\cat-tool-chat-html.test.js --test-name-pattern "v0.8.35"
```

Expected: PASS.

---

## Task 4: Collection Context Display

**Files:**
- Modify: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`

- [x] **Step 1: Add collected time to config row**

In `renderBatchConfigRow(run)`, append:

```js
if (run.createdAt) items.push({ k: '수집', v: formatBatchCollectedAt(run.createdAt) });
```

Add a small helper:

```js
function formatBatchCollectedAt(value) {
    if (!value) return '';
    try {
        return new Date(value).toLocaleTimeString('ko-KR', { hour12: false });
    } catch (_) {
        return String(value).slice(0, 19).replace('T', ' ');
    }
}
```

- [x] **Step 2: Keep previous page/storage badges unchanged**

Do not change `pageBadge`, `storageBadge`, or `restoredBadge` behavior.

---

## Task 5: Docs, Version, Build, Verification

**Files:**
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `chat/docs/architecture-overview.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/known-issues.md`
- Modify: `chat/docs/patch-history.md`
- Generated: `cat-tool-chat.user.js`

- [x] **Step 1: Bump version**

Set all source version markers to `0.8.35`.

- [x] **Step 2: Update docs**

Document:

- validation diagnostics panel
- copyable operator report
- collection time display for active run clarity
- no automatic duplicate repair

- [x] **Step 3: Build and verify**

Run:

```powershell
npm run build
npm run verify
npm run test:local
git diff --check
```

Expected:

- `npm run verify` PASS
- `npm run test:local` PASS
- `git diff --check` has no whitespace errors; CRLF warnings are acceptable if they match the repo's existing line-ending pattern.

---

## Self-Review

- Spec coverage:
  - 실패 로그 상세 표시: Task 2, Task 3
  - 버튼 배치: Task 3
  - 작업자가 직접 확인할 수 있는 리포트: Task 3
  - 이전 run 혼동 완화: Task 4
  - 자동 수정 제외: Scope, Task 3
- Placeholder scan:
  - No TBD/TODO/later placeholders are used.
- Type consistency:
  - `phaseKey` is always one of `phase12`, `phase3`, `phase45`.
  - diagnostic objects use `{label, summary, sections}` consistently.
