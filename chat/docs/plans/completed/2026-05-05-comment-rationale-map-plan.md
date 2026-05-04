# cat-tool-chat Comment Rationale Map Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a lightweight comment cleanup map that explains where rationale moved after inline comments were reduced, without preserving deleted comments verbatim.

**Architecture:** Create `chat/docs/comment-rationale-map.md` as a temporary-but-useful navigation layer between source comments, `section-reference.md`, `patch-history.md`, and completed plans. Link it from the docs hub and comment policy. Add a structure test so the map remains discoverable and carries retention/deletion guidance.

**Tech Stack:** Markdown docs, Node test runner, existing `tools/source-layout.tests.js`.

---

## Scope

Included:
- Create `chat/docs/comment-rationale-map.md`
- Modify `chat/docs/README.md`
- Modify `chat/docs/comment-policy.md`
- Modify `chat/docs/patch-history.md`
- Modify `tools/source-layout.tests.js`
- Move this plan to `chat/docs/plans/completed/` after verification

Excluded:
- No userscript source behavior changes
- No generated userscript rebuild unless a source file unexpectedly changes
- No verbatim archive of removed comments

---

## Task 1: Structure Test

**Files:**
- Modify: `tools/source-layout.tests.js`

- [ ] **Step 1: Add map path and reader**

Add a constant:

```js
const commentRationaleMapPath = path.join(repoRoot, "chat", "docs", "comment-rationale-map.md");
```

Add a helper:

```js
function readCommentRationaleMapSource() {
  return fs.readFileSync(commentRationaleMapPath, "utf8");
}
```

- [ ] **Step 2: Add a failing map discoverability test**

Add a test that requires:
- the map file to exist
- README to link `[comment-rationale-map.md](comment-rationale-map.md)`
- comment policy to mention `comment-rationale-map.md`
- map to include `§1` through `§8`
- map to include `유지 여부`, `폐기 기준`, `보관 기준`, `원문 아카이브가 아님`

- [ ] **Step 3: Run RED**

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected: fail because the map file and links do not exist yet.

---

## Task 2: Map Document

**Files:**
- Create: `chat/docs/comment-rationale-map.md`

- [ ] **Step 1: Draft the map with clear status**

The document must state:
- it is not a deleted-comment archive
- it exists to help find the current rationale after inline comment cleanup
- it may be kept, trimmed, or removed after later waves

- [ ] **Step 2: Add a retention policy**

Include:
- keep when it prevents repeated source archaeology
- trim when entries duplicate `section-reference.md`
- delete when it becomes a stale parallel reference

- [ ] **Step 3: Add wave-1 table**

Include rows for `§1` through `§8` with:
- 정리한 주석 유형
- 코드에 남긴 이유
- 상세 근거 위치
- 추후 판단

---

## Task 3: Link And History

**Files:**
- Modify: `chat/docs/README.md`
- Modify: `chat/docs/comment-policy.md`
- Modify: `chat/docs/patch-history.md`

- [ ] **Step 1: Link from docs hub**

Add `comment-rationale-map.md` near `comment-policy.md`.

- [ ] **Step 2: Link from comment policy**

Add a short note that the map is the preferred place for cleanup rationale summaries, while deleted comment original text remains in git history / git 이력.

- [ ] **Step 3: Record in patch history**

Add a documentation-maintenance entry for the map.

---

## Task 4: Verify And Commit

**Files:**
- Move: `chat/docs/plans/2026-05-05-comment-rationale-map-plan.md` to `chat/docs/plans/completed/2026-05-05-comment-rationale-map-plan.md`

- [ ] **Step 1: Run verification**

Run:

```powershell
node --test tools\source-layout.tests.js
npm run verify
git diff --check
```

- [ ] **Step 2: Move completed plan**

Move this plan to `chat/docs/plans/completed/`.

- [ ] **Step 3: Commit**

Commit docs and tests. Do not commit ignored local-only `tests/` files.
