# Known Issue v0.8.25 Chat Session Save Failure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stop chat sends from continuing as if persisted when `setSession()` fails.

**Status:** Completed.

**Architecture:** Keep the existing `setSession()` boolean contract in `sections/07-sessions.js`. Update `onSend()` so user-message save failure stops before UI append, input clearing, and API calls, while AI-response save failure keeps the received response visible as an explicitly unsaved message. Pin the behavior with structure tests and document the new caller-visible failure contract.

**Tech Stack:** Tampermonkey userscript source chunks, Node `node:test` structure checks, existing `npm run build` / `npm run verify` pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add a structure regression test for chat session save failure guards |
| `src/cat-tool-chat/sections/19-chat-flow.js` | Gate `onSend()` user save before API calls and mark AI response save failures as unsaved |
| `src/cat-tool-chat/sections/16-modal/02-styles.js` | Add a small visual style for unsaved AI response notes |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.25` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.25` and refresh anchors if build drift changes |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.25` |
| `cat-tool-chat.user.js` | Generated build output |
| `chat/docs/known-issues.md` | Move the active `§19` session persistence row to the resolved section |
| `chat/docs/patch-history.md` | Add the `0.8.25` patch row |
| `chat/docs/source-navigation.md` | Document the chat send persistence guard map |
| `chat/docs/section-reference.md` | Document `onSend()` save failure behavior and helper |
| `chat/docs/architecture-overview.md` | Update the chat flow persistence summary |

## Task 1: RED Structure Test

**Files:**
- Modify: `tools/source-layout.tests.js`

- [x] **Step 1: Add the failing structure test**

Add a test named `chat send session save failures stop unsafe progress` near the existing chat flow tests:

```js
test("chat send session save failures stop unsafe progress", () => {
  const chat = readChatFlowSource();
  const onSendStart = chat.indexOf("    async function onSend() {");
  assert.notEqual(onSendStart, -1, "onSend should exist");
  const onResetStart = chat.indexOf("    async function onResetSession()", onSendStart);
  assert.notEqual(onResetStart, -1, "onSend should end before onResetSession");
  const onSendSource = chat.slice(onSendStart, onResetStart);

  const userSaveIndex = onSendSource.indexOf("const userSessionSaved = setSession(requestStringId, session);");
  const appendUserIndex = onSendSource.indexOf("appendMessage('user', userMessage);");
  const inputClearIndex = onSendSource.indexOf("input.value = '';");
  const apiCallIndex = onSendSource.indexOf("const taskId = await callPrefixPromptTran");
  assert.ok(userSaveIndex > -1, "user message save should be assigned to a boolean");
  assert.ok(appendUserIndex > userSaveIndex, "user UI append should happen after save check");
  assert.ok(inputClearIndex > userSaveIndex, "input clearing should happen after save check");
  assert.ok(apiCallIndex > userSaveIndex, "API call should happen after save check");
  const userFailureGuard = onSendSource.slice(userSaveIndex, appendUserIndex);
  assert.ok(userFailureGuard.includes("if (!userSessionSaved)"), "user save failure should be checked before UI append");
  assert.ok(userFailureGuard.includes("return;"), "user save failure should stop before API call");

  const aiSaveIndex = onSendSource.indexOf("const aiSessionSaved = setSession(requestStringId, freshSession);");
  assert.ok(aiSaveIndex > -1, "AI response save should be assigned to a boolean");
  const aiSaveGuard = onSendSource.slice(aiSaveIndex, onSendSource.indexOf("            // UI/segment 변경", aiSaveIndex));
  assert.ok(aiSaveGuard.includes("if (!aiSessionSaved)"), "AI save failure should be checked");
  assert.ok(aiSaveGuard.includes("markChatResponseUnsaved(progressMsg);"), "AI save failure should mark visible response as unsaved");
  assert.ok(chat.includes("function markChatResponseUnsaved(msgEl)"), "unsaved chat response marker helper should exist");
});
```

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "chat send session save failures" tools\source-layout.tests.js
```

Expected: fail because `onSend()` currently ignores both `setSession()` return values and has no unsaved response marker.

## Task 2: GREEN Implementation

**Files:**
- Modify: `src/cat-tool-chat/sections/19-chat-flow.js`

- [x] **Step 1: Add an unsaved AI response marker helper**

Add this helper after `updateProgressMessage()`:

```js
function markChatResponseUnsaved(msgEl) {
    if (!isChatProgressMessageConnected(msgEl)) return false;
    msgEl.classList.add('tw-msg-unsaved');
    msgEl.dataset.unsaved = '1';
    msgEl.title = '대화 이력 저장 실패: 이 응답은 새로고침 후 사라질 수 있습니다. 복사하거나 다시 시도하세요.';
    if (!$('.tw-msg-unsaved-note', msgEl)) {
        const note = document.createElement('div');
        note.className = 'tw-msg-unsaved-note';
        note.textContent = '저장 실패 — 새로고침 전 복사하거나 다시 시도하세요.';
        const actions = $('.tw-msg-actions', msgEl);
        msgEl.insertBefore(note, actions || null);
    }
    return true;
}
```

- [x] **Step 2: Stop user-message save failures before API calls**

Replace the user message save block in `onSend()` with:

```js
const session = getSession(requestStringId);
session.messages.push({ role: 'user', content: userMessage });
const userSessionSaved = setSession(requestStringId, session);
if (!userSessionSaved) {
    toast('대화 이력 저장 실패 — 입력은 보존했습니다. localStorage 용량 또는 권한을 확인하세요.', 'error');
    if (isModalOwnedNode(sendBtn)) sendBtn.disabled = false;
    return;
}
appendMessage('user', userMessage);
input.value = '';
```

This preserves the input value and avoids creating the progress message or API task when the request cannot be persisted.

- [x] **Step 3: Mark AI-response save failures as nonpersistent**

Replace the AI response save block with:

```js
const freshSession = getSession(requestStringId);
freshSession.messages.push({ role: 'ai', content: result });
const aiSessionSaved = setSession(requestStringId, freshSession);
if (!aiSessionSaved) {
    markChatResponseUnsaved(progressMsg);
    toast('AI 응답은 받았지만 대화 이력 저장에 실패했습니다. 새로고침 전 복사하거나 다시 시도하세요.', 'warn');
}
```

Keep the visible result and inline copy/apply buttons available. Use `freshSession` for `updateAdoptButton()` so the visible state reflects the received AI response.

- [x] **Step 4: Keep changed-segment toast truthful**

Change the changed-segment branch so it only says "세션에 저장" when `aiSessionSaved` is true:

```js
if (currentStringId === requestStringId) {
    requestSegment.active_result = { ...requestSegment.active_result, result };
    loadSegmentInfo(requestStringId);
    updateAdoptButton(freshSession);
} else if (aiSessionSaved) {
    try { toast(`다른 세그먼트(${requestStringId})의 결과가 도착해 세션에 저장만 했습니다.`, 'info'); } catch (_) {}
    dinfo('onSend: segment changed during await — store only', { requested: requestStringId, current: currentStringId });
} else {
    try { toast(`다른 세그먼트(${requestStringId})의 결과가 도착했지만 세션 저장에 실패했습니다.`, 'warn'); } catch (_) {}
    dwarn('onSend: segment changed during await and session save failed', { requested: requestStringId, current: currentStringId });
}
```

- [x] **Step 5: Verify GREEN**

Run:

```powershell
node --test --test-name-pattern "chat send session save failures" tools\source-layout.tests.js
```

Expected: pass.

## Task 3: Version, Docs, Build

**Files:**
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `src/cat-tool-chat/sections/16-modal/02-styles.js`
- Modify: `chat/docs/known-issues.md`
- Modify: `chat/docs/patch-history.md`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/architecture-overview.md`
- Generated: `cat-tool-chat.user.js`

- [x] **Step 1: Bump version strings**

Update:

```text
src/cat-tool-chat/00-userscript-header.js  -> @version 0.8.25
src/cat-tool-chat/01-iife-open.js          -> ToC v0.8.25
src/cat-tool-chat/sections/01-constants.js -> SCRIPT_VERSION = '0.8.25'
```

- [x] **Step 2: Move the known issue to resolved**

Remove the active High row for `§19 세션 영속화`.

Add this resolved row:

```markdown
| §19 0.8.25 | 세션 영속화 | `onSend()`가 사용자 메시지 저장 실패 시 입력을 보존하고 API 호출 전 중단하며, AI 응답 저장 실패 시 비영속 응답으로 표시해 새로고침 전 복사/재시도 가능성을 남김 |
```

- [x] **Step 3: Add patch history and reference notes**

Add a `0.8.25` patch-history row and document the `onSend()` persistence rule in source navigation, section reference, and architecture overview.

- [x] **Step 4: Build generated userscript**

Run:

```powershell
npm run build
```

Expected: `cat-tool-chat.user.js` is regenerated with `0.8.25`.

## Task 4: Verification, Archive, Commit

**Files:**
- Move: `chat/docs/plans/2026-05-06-known-issue-v0825-chat-session-save-failure-plan.md` to `chat/docs/plans/completed/2026-05-06-known-issue-v0825-chat-session-save-failure-plan.md`

- [x] **Step 1: Run full verification**

Run:

```powershell
node --test --test-name-pattern "chat send session save failures" tools\source-layout.tests.js
npm run verify
npm run test:local
git diff --check
```

Expected:
- focused structure test passes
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
git commit -m "fix: guard chat session save failures"
git push origin main
```
