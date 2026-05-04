# Known Issues v0.8.21 Chat Lifecycle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the remaining `§18/§19` known issues by hardening modal lifecycle tokens, centralizing segment context rendering, rendering batch run tags with DOM nodes, and using string-id snapshots in chat action paths.

**Architecture:** Keep all changes inside `18-modal-lifecycle.js` and `19-chat-flow.js`. Use structure tests to pin named helpers and removed fragile patterns. No localStorage schema change is required.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add structure checks for lifecycle tokens, context renderer, DOM run tag rendering, and chat action snapshots |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.21` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.21` |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.21` |
| `src/cat-tool-chat/sections/18-modal-lifecycle.js` | Add monotonic lifecycle token helper and `renderSegmentContext()` |
| `src/cat-tool-chat/sections/19-chat-flow.js` | Add batch seed DOM helpers and string-id snapshots in chat action/adopt paths |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move `§18/§19` active rows to resolved |
| `chat/docs/source-navigation.md` | Add v0.8.21 helper map |
| `chat/docs/section-reference.md` | Update `§18` and `§19` helper tables and notes |
| `chat/docs/architecture-overview.md` | Update baseline and safety guard table |
| `chat/docs/modal-ui-map.md` | Update chat/lifecycle helper notes |
| `chat/docs/patch-history.md` | Add `0.8.21` patch row |
| `chat/docs/verification-matrix.md` | Update baseline and chat lifecycle verification row |

---

## Task 1: Add Structure Tests First

**Files:**
- Modify: `tools/source-layout.tests.js`

- [ ] **Step 1: Add a failing structure test**

Add a `node:test` case near the existing DOM/chat structure tests:

```js
test("chat lifecycle safety helpers are explicit", () => {
  const lifecycle = readLifecycleSource();
  const chat = readChatFlowSource();

  [
    "function nextSegmentLifecycleToken(",
    "let segmentWatcherEpoch = 0n",
    "const myEpoch = nextSegmentWatcherEpoch()",
    "loadSegmentInfo._token = 0n",
    "function renderSegmentContext(",
    "contentEl.innerHTML = renderSegmentContext(seg, stringId)",
  ].forEach((snippet) => {
    assert.ok(lifecycle.includes(snippet), `lifecycle should include ${snippet}`);
  });

  assert.ok(
    !lifecycle.includes("const sections = [];"),
    "loadSegmentInfo should delegate context HTML rendering",
  );

  [
    "function createChatRunIdTag(",
    "function appendBatchSeedMessage(",
    "appendBatchSeedMessage(runId)",
    "contentEl.appendChild(createChatRunIdTag(runId))",
  ].forEach((snippet) => {
    assert.ok(chat.includes(snippet), `chat seed DOM rendering should include ${snippet}`);
  });

  assert.ok(
    !chat.includes("indexOf('시드됨')"),
    "runId tag insertion should not depend on Korean seed text search",
  );

  [
    "const actionStringId = currentStringId;",
    "const session = getSession(actionStringId);",
    "setReviewOverride(runId, actionStringId, text)",
    "const requestStringId = currentStringId;",
    "const session = getSession(requestStringId);",
  ].forEach((snippet) => {
    assert.ok(chat.includes(snippet), `chat action snapshots should include ${snippet}`);
  });
});
```

- [ ] **Step 2: Run structure test and confirm RED**

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected: fail because the new helpers are not implemented yet.

---

## Task 2: Harden Lifecycle Tokens and Context Rendering

**Files:**
- Modify: `src/cat-tool-chat/sections/18-modal-lifecycle.js`

- [ ] **Step 1: Replace numeric token increments with BigInt helper**

Add near the watcher state:

```js
let segmentWatcherEpoch = 0n;
function nextSegmentLifecycleToken(current) {
    const base = typeof current === 'bigint' ? current : BigInt(Number.isSafeInteger(current) ? current : 0);
    return base + 1n;
}
function nextSegmentWatcherEpoch() {
    segmentWatcherEpoch = nextSegmentLifecycleToken(segmentWatcherEpoch);
    return segmentWatcherEpoch;
}
```

Update:
- `const myEpoch = ++segmentWatcherEpoch;` → `const myEpoch = nextSegmentWatcherEpoch();`
- `segmentWatcherEpoch++;` → `nextSegmentWatcherEpoch();`
- `const token = ++loadSegmentInfo._token;` → assign `loadSegmentInfo._token = nextSegmentLifecycleToken(loadSegmentInfo._token)` and use that token
- `loadSegmentInfo._token = 0;` → `0n`

- [ ] **Step 2: Add `renderContextSection()` and `renderSegmentContext()`**

Add helpers before `loadSegmentInfo()`:

```js
function renderContextSection(label, valueHtml) {
    return `...`;
}
function renderSegmentContext(seg, stringId) {
    const sections = [];
    ...
    return sections.join('');
}
```

All server/user-derived text must pass through `escapeHtml()` or `Number()` inside this helper.

- [ ] **Step 3: Delegate context rendering from `loadSegmentInfo()`**

Replace the inline `sections` array block with:

```js
contentEl.innerHTML = renderSegmentContext(seg, stringId);
```

Keep loading, failure, and catch messages as small escaped literals.

---

## Task 3: Render Batch Seed Run Tags with DOM Nodes

**Files:**
- Modify: `src/cat-tool-chat/sections/19-chat-flow.js`

- [ ] **Step 1: Add run tag helper**

Add above `renderChatHistory()`:

```js
function createChatRunIdTag(runId) {
    const tag = document.createElement('a');
    tag.className = 'tw-chat-runid-tag';
    tag.href = '#';
    tag.dataset.runId = String(runId);
    tag.title = 'review 탭에서 이 run을 활성화하고 해당 행으로 점프';
    tag.textContent = ` (run ${runId})`;
    return tag;
}
```

- [ ] **Step 2: Add batch seed message helper**

Add:

```js
function appendBatchSeedMessage(runId) {
    const sysMsg = appendMessage('system', '');
    const contentEl = $('.tw-msg-content', sysMsg);
    if (!contentEl) return sysMsg;
    contentEl.textContent = '';
    contentEl.appendChild(document.createTextNode('📦 배치 결과로 시드됨'));
    if (runId) contentEl.appendChild(createChatRunIdTag(runId));
    contentEl.appendChild(document.createTextNode(' — 아래 후보를 출발점으로 요청을 입력하세요.'));
    return sysMsg;
}
```

- [ ] **Step 3: Simplify `renderChatHistory()`**

Replace the `indexOf('시드됨')` insertion block with:

```js
appendBatchSeedMessage(runId);
```

This keeps visible text identical while removing dependency on Korean text search.

---

## Task 4: Snapshot Chat Action String IDs

**Files:**
- Modify: `src/cat-tool-chat/sections/19-chat-flow.js`

- [ ] **Step 1: Use `actionStringId` in message actions**

After the AI message text is read in `onChatMessageAction()`:

```js
const actionStringId = currentStringId;
```

Use `actionStringId` for:
- missing string ID checks
- `getSession(actionStringId)`
- `normalizeId(actionStringId)`
- `setReviewOverride(runId, actionStringId, text)`
- `findTranslationTextareaStrict(actionStringId)`
- `clearAppliedFromBatch(actionStringId)`

Add a short comment explaining that the action uses the string ID visible at click time.

- [ ] **Step 2: Use `requestStringId` in adopt path**

At the start of `onAdoptTranslation()`:

```js
const requestStringId = currentStringId;
const session = getSession(requestStringId);
```

Use `requestStringId` for textarea lookup and applied cleanup.

---

## Task 5: Version and Docs

**Files:**
- Modify: files listed in the file map

- [ ] **Step 1: Bump version strings**

Update:
- `src/cat-tool-chat/00-userscript-header.js`: `0.8.21`
- `src/cat-tool-chat/01-iife-open.js`: `v0.8.21`
- `src/cat-tool-chat/sections/01-constants.js`: `SCRIPT_VERSION = '0.8.21'`

- [ ] **Step 2: Move resolved known issues**

Remove the four active `§18/§19` rows and add:

```markdown
| §18/§19 0.8.21 | 생명주기/렌더/상태 | BigInt lifecycle token, `renderSegmentContext`, DOM 기반 batch seed run tag, chat action/adopt stringId snapshot으로 남은 Show/Hide·채팅 이슈를 정리 |
```

- [ ] **Step 3: Update reference docs**

Document:
- `nextSegmentLifecycleToken`, `nextSegmentWatcherEpoch`
- `renderSegmentContext`
- `createChatRunIdTag`, `appendBatchSeedMessage`
- `actionStringId`, `requestStringId` snapshot convention

---

## Task 6: Build, Verify, Commit

**Files:**
- Generated: `cat-tool-chat.user.js`

- [ ] **Step 1: Run focused and full checks**

Run:

```powershell
node --test tools\source-layout.tests.js
node --test tests\cat-tool-chat-pure.test.js
npm run build
npm run verify
npm run test:local
git diff --check
```

Expected:
- structure tests pass
- local pure tests pass
- build updates `cat-tool-chat.user.js`
- verify passes
- local ignored tests pass after version expectation update if needed
- `git diff --check` exits `0` except possible CRLF warnings

- [ ] **Step 2: Move the plan to completed**

Move this plan to:

```text
chat/docs/plans/completed/2026-05-05-known-issues-v0821-chat-lifecycle-plan.md
```

- [ ] **Step 3: Commit tracked changes**

Run:

```powershell
git add src/cat-tool-chat cat-tool-chat.user.js tools/source-layout.tests.js chat/docs
git commit -m "v0.8.21: harden chat lifecycle rendering"
```
