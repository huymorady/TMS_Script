# Known Issues v0.8.20 Workspace Trust Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the remaining `§20/§21` known issues by reducing unnecessary workspace stats recomputation, making reset backups visibly verified, and documenting Alt+Z focus policies A/B/C in code and reference docs.

**Architecture:** Keep behavior local to the settings workspace and hotkey modules. Add a small stats cache with explicit invalidation points in `05-workspace.js`, wrap reset pre-backup in a verified helper, and replace inline Alt+Z focus branching with a named policy helper in `21-hotkeys-debug.js`.

**Tech Stack:** Tampermonkey userscript source modules, Node `node:test` structure checks, existing `npm run build` / `npm run verify` build pipeline.

---

## File Map

| Path | Responsibility |
|---|---|
| `tools/source-layout.tests.js` | Add structure checks for stats cache, verified reset backup, and Alt+Z policy helpers |
| `src/cat-tool-chat/00-userscript-header.js` | Bump userscript version to `0.8.20` |
| `src/cat-tool-chat/01-iife-open.js` | Bump ToC version comment to `v0.8.20` |
| `src/cat-tool-chat/sections/01-constants.js` | Bump `SCRIPT_VERSION` to `0.8.20` |
| `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js` | Update danger-zone button titles and hint to verified-backup wording |
| `src/cat-tool-chat/sections/20-settings/05-workspace.js` | Add workspace stats cache, invalidation, forced refresh points, and verified pre-reset backup helper |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Add `HOTKEY_FOCUS_POLICIES` and `shouldHandleAltZForTarget()` helper, export them for tests |
| `chat/docs/known-issues.md` | Move `§20/§21` resolved rows to the resolved section and update baseline version |
| `chat/docs/source-navigation.md` | Add helper entries for workspace cache/reset and hotkey policies |
| `chat/docs/section-reference.md` | Update `§20` and `§21` helper tables and notes |
| `chat/docs/modal-ui-map.md` | Update workspace danger interaction and version baseline |
| `chat/docs/architecture-overview.md` | Update version baseline and settings/hotkey notes |
| `chat/docs/patch-history.md` | Add `0.8.20` patch history row |
| `chat/docs/verification-matrix.md` | Update version baseline and add workspace/hotkey verification note |

---

## Task 1: Add Structure Tests First

**Files:**
- Modify: `tools/source-layout.tests.js`

- [ ] **Step 1: Add a failing structure test**

Add a `node:test` case near the existing storage tuning and prompt config tests:

```js
test("workspace stats reset and hotkey policies are explicit", () => {
  const shell = readSettingsShellSource();
  const workspace = readSettingsWorkspaceSource();
  const hotkeys = fs.readFileSync(
    path.join(repoRoot, "src", "cat-tool-chat", "sections", "21-hotkeys-debug.js"),
    "utf8",
  );

  [
    "let _workspaceStatsCache = null",
    "function invalidateWorkspaceStatsCache(",
    "function getCachedWorkspaceStats(",
    "function refreshSessionStats(options = {})",
    "getCachedWorkspaceStats(options)",
  ].forEach((snippet) => {
    assert.ok(workspace.includes(snippet), `workspace stats cache should include ${snippet}`);
  });

  [
    "refreshSessionStats({ force: true",
    "invalidateWorkspaceStatsCache('",
  ].forEach((snippet) => {
    assert.ok(workspace.includes(snippet), `workspace mutation paths should include ${snippet}`);
  });

  [
    "function createVerifiedPreResetBackup(",
    "await createVerifiedPreResetBackup(label)",
    "초기화 전 백업",
  ].forEach((snippet) => {
    assert.ok(workspace.includes(snippet) || shell.includes(snippet), `verified reset backup should include ${snippet}`);
  });

  assert.ok(
    !shell.includes("사전 백업 자동"),
    "danger zone copy should not imply an unchecked automatic backup",
  );

  [
    "const HOTKEY_FOCUS_POLICIES = Object.freeze",
    "function shouldHandleAltZForTarget(",
    "const hotkeyDecision = shouldHandleAltZForTarget(tgt)",
    "HOTKEY_FOCUS_POLICIES, shouldHandleAltZForTarget",
  ].forEach((snippet) => {
    assert.ok(hotkeys.includes(snippet), `hotkey policy code should include ${snippet}`);
  });
});
```

- [ ] **Step 2: Run the structure test and confirm RED**

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected: fail because the new helpers do not exist yet.

---

## Task 2: Implement Workspace Stats Cache

**Files:**
- Modify: `src/cat-tool-chat/sections/20-settings/05-workspace.js`

- [ ] **Step 1: Add cache helpers above `refreshSessionStats()`**

Add:

```js
let _workspaceStatsCache = null;
function invalidateWorkspaceStatsCache(reason = 'manual') {
    _workspaceStatsCache = null;
    dverbose('workspace stats cache invalidated:', reason);
}
function getCachedWorkspaceStats(options = {}) {
    const force = options.force === true;
    if (!force && _workspaceStatsCache) return _workspaceStatsCache;
    const value = {
        ws: getWorkspaceStats(),
        sStats: getSessionStats(),
        cachedAt: Date.now(),
        reason: String(options.reason || (force ? 'forced' : 'initial')),
    };
    _workspaceStatsCache = value;
    return value;
}
```

- [ ] **Step 2: Make `refreshSessionStats()` cache-aware**

Change the signature and first reads:

```js
function refreshSessionStats(options = {}) {
    const { ws, sStats } = getCachedWorkspaceStats(options);
```

Keep the existing rendering logic unchanged after those reads.

- [ ] **Step 3: Force refresh after workspace mutations**

For mutation paths, either call `invalidateWorkspaceStatsCache('reason')` before a broader UI refresh, or call `refreshSessionStats({ force: true, reason: 'reason' })` when only the stats card is refreshed.

Minimum required mutation points:
- storage tuning save/reset
- run prune/delete
- override prune/clear
- reset success
- session prune
- restore success paths that call `refreshWorkspaceUi()`

For non-mutating tab switches and refresh buttons, allow cached refresh unless the button is specifically meant to reload stats.

---

## Task 3: Make Reset Backup Trust Visible

**Files:**
- Modify: `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- Modify: `src/cat-tool-chat/sections/20-settings/05-workspace.js`

- [ ] **Step 1: Update danger-zone wording**

Replace button titles and hint copy so they say the reset proceeds only after a successful pre-reset backup:

```html
title="초기화 전 백업 성공 확인 후 진행"
```

Hint text should include:

```text
초기화 전에 IDB 슬롯 백업을 먼저 만들고, 성공이 확인된 뒤에만 초기화를 진행합니다.
```

- [ ] **Step 2: Add verified pre-reset helper**

Add near `onWorkspaceDangerClick()`:

```js
async function createVerifiedPreResetBackup(label) {
    toast('초기화 전 백업을 만드는 중입니다...', 'info');
    const ok = await preActionBackup(label);
    if (!ok) throw new Error('초기화 전 백업을 만들지 못했습니다.');
    toast('초기화 전 백업 완료. 초기화를 진행합니다.', 'success');
    return true;
}
```

- [ ] **Step 3: Use the helper before factory reset**

Replace:

```js
await preActionBackup(label);
```

with:

```js
await createVerifiedPreResetBackup(label);
```

Update the confirmation message so it says backup failure stops reset.

---

## Task 4: Document Alt+Z Focus Policies in Code

**Files:**
- Modify: `src/cat-tool-chat/sections/21-hotkeys-debug.js`

- [ ] **Step 1: Add named policy constants and helper**

Add above the `keydown` listener:

```js
const HOTKEY_FOCUS_POLICIES = Object.freeze({
    A: '모달 내부 또는 일반 페이지 포커스에서는 Alt+Z를 허용한다.',
    B: '모달 밖 INPUT/contentEditable 포커스에서는 사용자의 입력을 보호하기 위해 차단한다.',
    C: '모달 밖 TEXTAREA 포커스는 TMS 번역 입력창으로 간주해 허용한다.',
});
function shouldHandleAltZForTarget(target) {
    const inOwnModal = !!(modalEl && modalEl.contains(target));
    if (inOwnModal) return { ok: true, policy: 'A', reason: 'own-modal' };
    const tagName = String(target && target.tagName || '').toUpperCase();
    if (tagName === 'INPUT' || !!(target && target.isContentEditable)) {
        return { ok: false, policy: 'B', reason: 'input-or-contenteditable' };
    }
    if (tagName === 'TEXTAREA') {
        return { ok: true, policy: 'C', reason: 'textarea' };
    }
    return { ok: true, policy: 'A', reason: 'page' };
}
```

- [ ] **Step 2: Replace inline target handling**

In the keydown listener:

```js
const hotkeyDecision = shouldHandleAltZForTarget(tgt);
if (!hotkeyDecision.ok) {
    dverbose(`Alt+Z - 정책 ${hotkeyDecision.policy} 차단:`, hotkeyDecision.reason);
    return;
}
if (hotkeyDecision.policy === 'C') {
    dverbose('Alt+Z - 정책 C 허용:', hotkeyDecision.reason);
}
```

- [ ] **Step 3: Export helpers for local tests**

Add to `globalThis.__TMS_TEST_EXPORTS__`:

```js
HOTKEY_FOCUS_POLICIES, shouldHandleAltZForTarget,
```

---

## Task 5: Version and Docs

**Files:**
- Modify: files listed in the file map

- [ ] **Step 1: Bump version strings**

Update:
- `src/cat-tool-chat/00-userscript-header.js`: `0.8.20`
- `src/cat-tool-chat/01-iife-open.js`: `v0.8.20`
- `src/cat-tool-chat/sections/01-constants.js`: `SCRIPT_VERSION = '0.8.20'`

- [ ] **Step 2: Move resolved known issues**

Remove the `§20/§21` active rows from Low severity and add a resolved row:

```markdown
| §20/§21 0.8.20 | 성능/신뢰/문서 | 워크스페이스 stats 캐시와 명시적 무효화, 초기화 전 백업 성공 확인 toast, Alt+Z 정책 A/B/C helper 문서화를 추가 |
```

- [ ] **Step 3: Update reference docs**

Add short entries for:
- `invalidateWorkspaceStatsCache`, `getCachedWorkspaceStats`
- `createVerifiedPreResetBackup`
- `HOTKEY_FOCUS_POLICIES`, `shouldHandleAltZForTarget`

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
- local ignored tests pass
- `git diff --check` exits `0` except possible CRLF warnings

- [ ] **Step 2: Move the plan to completed**

Move this plan to:

```text
chat/docs/plans/completed/2026-05-05-known-issues-v0820-workspace-policy-plan.md
```

- [ ] **Step 3: Commit tracked changes**

Run:

```powershell
git add src/cat-tool-chat cat-tool-chat.user.js tools/source-layout.tests.js chat/docs
git commit -m "v0.8.20: cache workspace stats and document hotkey policies"
```
