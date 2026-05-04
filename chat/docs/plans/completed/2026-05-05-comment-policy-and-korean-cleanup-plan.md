# Comment Policy and Korean Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move durable explanation out of inline userscript comments, keep only necessary safety comments, and clean obvious Korean typos in comments and user-facing text.

**Architecture:** Add a dedicated comment policy document under `chat/docs/` and link it from the docs hub/playbook/navigation docs. Add structure tests that keep the policy visible and block known typo regressions. Apply a small wording cleanup in `src/cat-tool-chat/`, then rebuild `cat-tool-chat.user.js`.

**Tech Stack:** Tampermonkey userscript source chunks, Markdown documentation, Node.js built-in test runner, `tools/source-layout.tests.js`, `tools/build-userscript.js`.

---

## Scope

### In Scope
- Document the rule: prefer external docs for history/rationale, keep inline comments only for safety contracts and navigation.
- Add a regression test for the new policy document and known bad Korean spellings.
- Fix the currently observed obvious Korean issues:
  - `프로프트` -> `프롬프트`
  - `접고는 테스트 주기 용도` -> clearer storage warning text
  - `챕` -> `칩`
  - `덼어쓰기` -> `덮어쓰기`
- Rebuild the generated userscript.

### Out of Scope
- Mass-removing every `v0.7.x` inline history comment in one pass.
- Rewriting large comments whose safety intent is still useful.
- Changing runtime logic beyond wording.

## Files

| Path | Change |
|---|---|
| `chat/docs/comment-policy.md` | New comment/documentation policy |
| `chat/docs/README.md` | Link the new policy |
| `chat/docs/patch-playbook.md` | Add comment rules to implementation flow |
| `chat/docs/source-navigation.md` | Point source readers to the policy |
| `tools/source-layout.tests.js` | Add doc/policy and Korean typo checks |
| `src/cat-tool-chat/sections/01-constants.js` | Fix comment wording |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Fix comment and user-facing overwrite wording |
| `cat-tool-chat.user.js` | Rebuilt generated artifact |

## Tasks

- [x] **Task 1: Add failing structure tests**

Add tests to `tools/source-layout.tests.js`:
- `comment policy is documented and linked`
- `userscript comments avoid known Korean typo regressions`

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected first result: FAIL because `chat/docs/comment-policy.md` is not present yet and typo strings still exist.

- [x] **Task 2: Add the comment policy document**

Create `chat/docs/comment-policy.md` with:
- Inline comments to keep
- Inline comments to avoid
- Where long explanations belong
- Korean wording cleanup rules
- Patch checklist

Update:
- `chat/docs/README.md`
- `chat/docs/patch-playbook.md`
- `chat/docs/source-navigation.md`

- [x] **Task 3: Clean obvious Korean wording**

Update source comments/text:
- `프로프트` -> `프롬프트`
- `기본 false. 용량 압박 시 즉시 OFF 해서 접고는 테스트 주기 용도.` -> `기본 false. 용량 압박이 있으면 즉시 OFF로 되돌리는 테스트/디버깅용 설정.`
- `요약을 챕으로 시각화` -> `요약을 칩으로 시각화`
- `덼어쓰기` -> `덮어쓰기`

Run:

```powershell
rg -n "프로프트|접고는|챕|덼어쓰기" src\cat-tool-chat cat-tool-chat.user.js
```

Expected: no matches after rebuild.

- [x] **Task 4: Build and verify**

Run:

```powershell
npm run build
node --test tools\source-layout.tests.js
npm run verify
git diff --check
```

Expected: all pass.

- [x] **Task 5: Archive plan and commit**

Move this plan to `chat/docs/plans/completed/`.

Commit:

```powershell
git add cat-tool-chat.user.js src/cat-tool-chat tools/source-layout.tests.js chat/docs
git commit -m "docs: add comment policy and clean Korean wording"
```
