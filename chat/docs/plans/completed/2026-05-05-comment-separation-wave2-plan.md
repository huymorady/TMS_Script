# cat-tool-chat Comment Separation Wave 2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. This plan continues the section-by-section cleanup model from wave 1.

**Goal:** Extend the comment cleanup rule to `§9~§15`: move old patch-version anchors out of source comments, keep only short safety rationale near code, and update the rationale map so future workers can find the reason without reading git history first.

**Architecture:** Source chunks remain the editable truth, `cat-tool-chat.user.js` remains a generated artifact, and durable comment rationale is documented in `chat/docs/comment-rationale-map.md`, `section-reference.md`, and `patch-history.md`.

**Tech Stack:** Tampermonkey userscript source chunks, Node test runner, `npm run build`, `npm run verify`.

---

## Scope

Included:
- `src/cat-tool-chat/sections/09-prompts.js`
- `src/cat-tool-chat/sections/10-active-segment.js`
- `src/cat-tool-chat/sections/11-applied-from-batch.js`
- `src/cat-tool-chat/sections/12-review-overrides.js`
- `src/cat-tool-chat/sections/13-batch-to-chat.js`
- `src/cat-tool-chat/sections/14-context-and-prompts.js`
- `src/cat-tool-chat/sections/15-batch-state.js`
- `tools/source-layout.tests.js`
- `chat/docs/comment-rationale-map.md`
- `chat/docs/patch-history.md`
- `cat-tool-chat.user.js` via build only

Excluded:
- `§16~§21` UI/handler/hotkey cleanup. These are larger UI-facing sections and will be handled in a later wave.
- Runtime behavior changes, version bump, and new user-facing features.

---

## Task 1: Regression Tests

**Files:**
- Modify: `tools/source-layout.tests.js`

- [x] **Step 1: Expand rationale-map coverage**

Update `comment rationale map is documented and linked` so it requires section rows through `§15`.

- [x] **Step 2: Add wave-2 version-anchor guard**

Add a focused test for `§9~§15` source files. The test should reject inline comment lines that still contain old `v0.7.x` or `v0.8.x` patch anchors.

- [x] **Step 3: Add Korean typo guard**

Add `추소의` to the typo regression list. The expected replacement is a natural phrase such as `최소한의`.

- [x] **Step 4: Confirm RED**

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected first result: FAIL because `§9~§15` still contain old inline version anchors and the rationale map only covers `§1~§8`.

---

## Task 2: Section Workers

**Files:**
- Worker A: `09-prompts.js`, `10-active-segment.js`, `11-applied-from-batch.js`
- Worker B: `12-review-overrides.js`, `13-batch-to-chat.js`, `14-context-and-prompts.js`
- Worker C: `15-batch-state.js`

- [x] **Step 1: Remove version-only anchors**

Replace comments that only say which patch added behavior with either no comment or a short behavior/risk comment.

- [x] **Step 2: Preserve safety rationale**

Keep concise rationale for:
- prompt/config fallback and storage migration
- category ID normalization and dropped ID metadata
- applied/orphan cleanup after run deletion or restore
- review override object migration and save result propagation
- explicit workflow-mode handling
- batch run ID uniqueness, active run hijack guard, backup triggers, fetchOk fail-closed, attempt_id echo, stale result rejection

- [x] **Step 3: Clean odd Korean wording**

Replace awkward or typo-like phrases in touched comments. Do not rewrite user-visible UI copy unless needed for this cleanup.

---

## Task 3: Documentation Integration

**Files:**
- Modify: `chat/docs/comment-rationale-map.md`
- Modify: `chat/docs/patch-history.md`

- [x] **Step 1: Extend rationale map**

Change the map scope from `§1~§8` to `§1~§15`, then add compact rows for `§9~§15`.

- [x] **Step 2: Record patch history**

Add a maintenance entry explaining that wave 2 moved prompt/batch-core version anchors into docs while retaining safety comments in source.

---

## Task 4: Build And Verify

**Files:**
- Generated: `cat-tool-chat.user.js`
- Move completed plan to: `chat/docs/plans/completed/2026-05-05-comment-separation-wave2-plan.md`

- [x] **Step 1: Build**

Run:

```powershell
npm run build
```

- [x] **Step 2: Verify**

Run:

```powershell
node --test tools\source-layout.tests.js
npm run verify
npm run test:local
git diff --check
```

- [x] **Step 3: Move the completed plan**

After verification, move this plan into `chat/docs/plans/completed/`.

- [x] **Step 4: Commit**

Commit source, docs, generated script, and tests. Do not commit ignored local-only test files unless explicitly requested.
