# cat-tool-chat Comment Separation Wave 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move durable explanation for `§1~§8` out of inline userscript comments, keep short safety comments near code, and block newly found Korean typo regressions.

**Architecture:** This is a documentation-first cleanup wave. Source files keep section markers and risk rationale, while patch history/version anchors move to `chat/docs/section-reference.md`, `chat/docs/comment-policy.md`, and this completed plan. The generated `cat-tool-chat.user.js` is rebuilt from `src/cat-tool-chat/`.

**Tech Stack:** Tampermonkey userscript source chunks, Node test runner, `npm run build`, `npm run verify`.

---

## Scope

Included:
- `src/cat-tool-chat/sections/01-constants.js`
- `src/cat-tool-chat/sections/02-utils.js`
- `src/cat-tool-chat/sections/03-activity.js`
- `src/cat-tool-chat/sections/04-api.js`
- `src/cat-tool-chat/sections/05-batch-compact-helpers.js`
- `src/cat-tool-chat/sections/06-textarea-dom.js`
- `src/cat-tool-chat/sections/07-sessions.js`
- `src/cat-tool-chat/sections/08-idb-backup.js`
- `tools/source-layout.tests.js`
- `chat/docs/comment-policy.md`
- `chat/docs/section-reference.md`
- `chat/docs/patch-history.md`
- `cat-tool-chat.user.js` via build only

Excluded:
- `§9~§21` broad cleanup. These sections have heavier UI/handler coupling and will be handled in later waves.
- Behavior changes, version bump, and new runtime features.

---

## Task 1: Regression Tests

**Files:**
- Modify: `tools/source-layout.tests.js`

- [ ] **Step 1: Expand Korean typo regression coverage**

Change `userscript comments avoid known Korean typo regressions` so its haystack includes the generated userscript and all manifest-listed source chunks under `src/cat-tool-chat/`.

Add these bad phrases to the assertion list:

```js
"잘주 광쭐",
"한근",
"TB 매칭 옥션",
"caseSensitive/minLen 옥션",
"더팝",
"원소실",
"괄아서",
"워래된",
```

- [ ] **Step 2: Add wave-1 version-anchor guard**

Add a focused test that reads the `§1~§8` files and rejects old patch-version comments in inline source comments:

```js
test("core source comments keep wave-1 version history in docs", () => {
  const wave1Files = [
    constantsPath,
    utilsPath,
    activityPath,
    apiPath,
    compactHelpersPath,
    textareaDomPath,
    sessionsPath,
    backupPath,
  ];

  for (const file of wave1Files) {
    const source = fs.readFileSync(file, "utf8");
    const offenders = source
      .split(/\r?\n/)
      .filter((line) => /^\s*\/\//.test(line) && /v0\.[78]\./.test(line));
    assert.deepEqual(offenders, [], `${path.relative(repoRoot, file)} should not keep old patch-version inline comments`);
  }
});
```

- [ ] **Step 3: Run the focused test and confirm RED**

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected first result: FAIL because `§1~§8` still contain old `v0.7.x` / `v0.8.x` inline comment anchors and newly found wording issues.

---

## Task 2: Section Workers

**Files:**
- Worker A: `01-constants.js`, `02-utils.js`, `03-activity.js`, `04-api.js`
- Worker B: `05-batch-compact-helpers.js`, `06-textarea-dom.js`
- Worker C: `07-sessions.js`, `08-idb-backup.js`

- [ ] **Step 1: Remove version-only anchors in assigned source files**

Replace comments that only explain "which patch added this" with either:
- no comment, when the variable/function name already explains the behavior
- a short risk comment, when deleting the rationale would make a safety guard unclear

Examples:

```js
// Before
// v0.7.21 (#B4): parseInt는 "123abc"도 123으로 통과시킨다. URL param 검증은 엄격하게.

// After
// parseInt는 "123abc"도 123으로 통과시키므로 URL param은 정규식으로 검증한다.
```

```js
// Before
COMPACT_MODE: 'tms_workflow_compact_mode_v1', // v0.7.6 (#4): 배치 패널 컴팩트 모드 (stepper + 카드 접기)

// After
COMPACT_MODE: 'tms_workflow_compact_mode_v1',
```

- [ ] **Step 2: Preserve safety rationale**

Keep or rewrite short comments for:
- schema migrations and storage key contracts
- backup/restore/rollback fail-closed behavior
- corrupted localStorage quarantine
- strict URL/string ID validation
- protected token and placeholder counting edge cases
- prompt/log masking and debug opt-in

- [ ] **Step 3: Clean odd Korean wording in assigned files**

Replace:
- `잘주 광쭐` -> `잔여 흔적`
- `한근` -> `한 번`
- `TB 매칭 옥션` -> `TB 매칭 옵션`
- `caseSensitive/minLen 옥션` -> `caseSensitive/minLen 옵션`
- `더팝` / `원소실` / `괄아서` / `워래된` -> 자연스러운 한국어 표현

---

## Task 3: Documentation Integration

**Files:**
- Modify: `chat/docs/comment-policy.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/patch-history.md`

- [ ] **Step 1: Record wave-1 cleanup policy**

In `comment-policy.md`, add a short "정리 진행 방식" note:
- cleanup is section-by-section
- old version anchors are moved to docs
- safety rationale remains inline
- `§1~§8` are the first wave

- [ ] **Step 2: Preserve moved rationale in section reference**

In `section-reference.md`, add a compact note near `§1~§8` explaining that inline patch-version comments were reduced and durable rationale now lives in the section reference. Do not duplicate every old version number; keep behavior contracts.

- [ ] **Step 3: Update patch history**

Add a documentation/maintenance entry for this cleanup wave.

---

## Task 4: Build And Verify

**Files:**
- Generated: `cat-tool-chat.user.js`
- Move completed plan to: `chat/docs/plans/completed/2026-05-05-comment-separation-wave1-plan.md`

- [ ] **Step 1: Build**

Run:

```powershell
npm run build
```

- [ ] **Step 2: Verify**

Run:

```powershell
node --test tools\source-layout.tests.js
npm run verify
npm run test:local
git diff --check
```

- [ ] **Step 3: Move the completed plan**

After verification, move this plan into `chat/docs/plans/completed/`.

- [ ] **Step 4: Commit**

Commit source, docs, generated script, and tests. Do not commit ignored local-only test files unless explicitly requested.
