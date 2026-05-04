# cat-tool-chat Comment Separation Wave 3 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. This plan finishes the section-by-section cleanup started in waves 1 and 2.

**Goal:** Extend the comment cleanup rule to `§16~§21`: move old UI/handler/settings/hotkey patch-version anchors out of source comments, keep only short safety rationale near code, and update the rationale map to cover the full userscript source.

**Architecture:** Source chunks remain the editable truth, `cat-tool-chat.user.js` remains a generated artifact, and durable comment rationale is documented in `chat/docs/comment-rationale-map.md`, `section-reference.md`, and `patch-history.md`.

**Tech Stack:** Tampermonkey userscript source chunks, Node test runner, `npm run build`, `npm run verify`.

---

## Scope

Included:
- `src/cat-tool-chat/sections/16-modal/01-template.js`
- `src/cat-tool-chat/sections/16-modal/02-styles.js`
- `src/cat-tool-chat/sections/16-modal/03-selects.js`
- `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`
- `src/cat-tool-chat/sections/17-handlers/02-review-controls.js`
- `src/cat-tool-chat/sections/17-handlers/03-modal-interaction.js`
- `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- `src/cat-tool-chat/sections/17-handlers/05-review-history.js`
- `src/cat-tool-chat/sections/17-handlers/06-final-edit-and-review-apply.js`
- `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js`
- `src/cat-tool-chat/sections/18-modal-lifecycle.js`
- `src/cat-tool-chat/sections/19-chat-flow.js`
- `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- `src/cat-tool-chat/sections/20-settings/02-phase-prompts.js`
- `src/cat-tool-chat/sections/20-settings/03-category-guidelines.js`
- `src/cat-tool-chat/sections/20-settings/04-system-prompts.js`
- `src/cat-tool-chat/sections/20-settings/05-workspace.js`
- `src/cat-tool-chat/sections/20-settings/06-export-import.js`
- `src/cat-tool-chat/sections/21-hotkeys-debug.js`
- `tools/source-layout.tests.js`
- `chat/docs/comment-rationale-map.md`
- `chat/docs/patch-history.md`
- `cat-tool-chat.user.js` via build only

Excluded:
- Userscript header policy block and `SCRIPT_VERSION`/ToC version text.
- Runtime behavior changes, version bump, and new user-facing features.

---

## Task 1: Regression Tests

**Files:**
- Modify: `tools/source-layout.tests.js`

- [x] **Step 1: Expand rationale-map coverage**

Update `comment rationale map is documented and linked` so it requires section rows through `§21`.

- [x] **Step 2: Add wave-3 version-anchor guard**

Add a focused test for all manifest files in `§16~§21`. The test should reject old `v0.x.x` anchors anywhere in those source chunks, because this wave includes JavaScript `//`, CSS `/* */`, and HTML `<!-- -->` comment forms.

- [x] **Step 3: Confirm RED**

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected first result: FAIL because `§16~§21` still contain old inline version anchors and the rationale map only covers `§1~§15`.

---

## Task 2: Section Workers

**Files:**
- Worker A: `16-modal/*`, `17-handlers/01-attach-handlers.js`, `17-handlers/02-review-controls.js`, `17-handlers/03-modal-interaction.js`
- Worker B: `17-handlers/04-batch-render.js`, `17-handlers/05-review-history.js`, `17-handlers/06-final-edit-and-review-apply.js`, `17-handlers/07-batch-actions.js`
- Worker C: `18-modal-lifecycle.js`, `19-chat-flow.js`, `20-settings/*`, `21-hotkeys-debug.js`

- [x] **Step 1: Remove version-only anchors**

Replace comments that only say which patch added UI or handler behavior with either no comment or a short behavior/risk comment.

- [x] **Step 2: Preserve safety rationale**

Keep concise rationale for:
- modal responsive/narrow behavior and visible state badges
- review chunk rendering and render token consistency
- batch lock, storage overwrite guard, fetchOk fail-closed, stale baseline, prompt logging
- history compare/delete/activate safeguards
- chat stringId/currentSegment snapshots and strict textarea lookup
- workspace restore/import pre-backup and user confirmation
- debug surface opt-in and exposed version diagnostics

- [x] **Step 3: Avoid behavior or UI copy changes**

Do not rewrite user-visible labels, selectors, CSS class names, or test-visible DOM markers unless the change is only a comment cleanup.

---

## Task 3: Documentation Integration

**Files:**
- Modify: `chat/docs/comment-rationale-map.md`
- Modify: `chat/docs/patch-history.md`

- [x] **Step 1: Extend rationale map**

Change the map scope from `§1~§15` to `§1~§21`, then add compact rows for `§16~§21`.

- [x] **Step 2: Record patch history**

Add a maintenance entry explaining that wave 3 moved UI/handler/settings/hotkey version anchors into docs while retaining safety comments in source.

---

## Task 4: Build And Verify

**Files:**
- Generated: `cat-tool-chat.user.js`
- Move completed plan to: `chat/docs/plans/completed/2026-05-05-comment-separation-wave3-plan.md`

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
