# Known Issues v0.8.16 Token Language Final Status Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the token/language/final-candidate known issues by decomposing token matching, making CJK ideograph detection explicit, and exposing a clear final-candidate status.

**Architecture:** Keep current behavior compatible, but move the monolithic token regex into named parts and a builder. Hanja detection uses a named helper so tests can prove Hangul/Hiragana/Katakana are excluded while Han ideographs are detected. `getSegmentWorkState` keeps the legacy `status` field and adds `finalCandidateStatus`/`finalCandidateSource` for explicit final-candidate provenance.

**Tech Stack:** Tampermonkey userscript source chunks, Unicode property regex, Node.js VM helper tests, source-layout structure tests, Markdown docs.

---

## File Structure

| File | Role |
|---|---|
| `chat/docs/plans/completed/2026-05-05-known-issues-v0816-token-language-final-status-plan.md` | This implementation plan after completion |
| `tests/cat-tool-chat-pure.test.js` | Local tests for token builder, CJK ideograph helper, final-candidate resolver |
| `tools/source-layout.tests.js` | Tracked source checks for token parts, Han helper, final status helper |
| `src/cat-tool-chat/00-userscript-header.js` | Userscript version bump |
| `src/cat-tool-chat/01-iife-open.js` | ToC/banner version bump |
| `src/cat-tool-chat/sections/01-constants.js` | `SCRIPT_VERSION` bump |
| `src/cat-tool-chat/sections/05-batch-compact-helpers.js` | Token regex parts/builder and CJK ideograph helper |
| `src/cat-tool-chat/sections/10-active-segment.js` | `resolveFinalCandidate` and explicit final status fields |
| `src/cat-tool-chat/sections/21-hotkeys-debug.js` | Test exports for new helpers |
| `chat/docs/known-issues.md` | Move resolved rows to solved section |
| `chat/docs/patch-history.md` | Add `v0.8.16` row |
| `chat/docs/section-reference.md` | Document helper roles |
| `chat/docs/source-navigation.md` | Add v0.8.16 helper map |
| `chat/docs/verification-matrix.md` | Add validation coverage |
| `cat-tool-chat.user.js` | Generated artifact |

## Task 1: RED Tests

- [x] **Step 1: Add pure helper tests**

Add tests proving:
- `buildTokenPattern()` still matches placeholders, printf variants, escaped newline, rich text, and BBCode tokens.
- `containsCjkIdeograph()` returns true for Han ideographs and false for Hangul, Hiragana, and Katakana.
- `resolveFinalCandidate()` distinguishes `phase45_revision`, `phase45_keep`, `phase3`, `chat`, and `none`.

- [x] **Step 2: Add tracked source-layout checks**

Add one test proving the source contains:

```js
const TOKEN_PATTERN_PARTS = Object.freeze
function buildTokenPattern(
const TOKEN_PATTERN = buildTokenPattern()
function containsCjkIdeograph(
containsCjkIdeograph(stripProtectedTokens
function resolveFinalCandidate(
finalCandidateStatus
finalCandidateSource
```

- [x] **Step 3: Run RED tests**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
```

Expected: tests fail before the helpers exist.

## Task 2: Implement Token and Final Status Helpers

- [x] **Step 1: Bump source version to `0.8.16`**

Update userscript header, IIFE ToC version, and `SCRIPT_VERSION`.

- [x] **Step 2: Split token regex**

Replace the inline `new RegExp(...)` union with `TOKEN_PATTERN_PARTS`, `buildTokenPattern(parts)`, and `const TOKEN_PATTERN = buildTokenPattern()`.

- [x] **Step 3: Add CJK ideograph helper**

Add `containsCjkIdeograph(text)` and replace inline `\p{Script=Han}` checks in Phase 3 and Phase 4+5 validation with that helper.

- [x] **Step 4: Add final candidate resolver**

Add `resolveFinalCandidate({chat, batch})` in `sections/10-active-segment.js`. It returns `{ text, status, source }`, where status/source distinguish revision, keep, phase3, chat, and none.

- [x] **Step 5: Wire `getSegmentWorkState`**

Return:

```js
{
  finalCandidate,
  finalCandidateStatus,
  finalCandidateSource,
  status
}
```

where `status` remains the existing broad presence status for compatibility.

- [x] **Step 6: Export helpers**

Expose `TOKEN_PATTERN_PARTS`, `buildTokenPattern`, `containsCjkIdeograph`, and `resolveFinalCandidate` in `__TMS_TEST_EXPORTS__`.

## Task 3: Docs and Version

- [x] **Step 1: Build generated userscript**

Run `npm run build`.

- [x] **Step 2: Update known issues**

Move `TOKEN_PATTERN composer`, `Han script boundary`, and `finalCandidate status` rows into solved.

- [x] **Step 3: Update reference docs**

Update `section-reference.md`, `source-navigation.md`, `verification-matrix.md`, and `patch-history.md`.

- [x] **Step 4: Update master plan**

Mark v0.8.16 complete and point the next wave to v0.8.17 DOM/responsive UI.

## Task 4: Verify and Commit

- [x] **Step 1: Verify**

Run:

```powershell
node --test tests\cat-tool-chat-pure.test.js
node --test tools\source-layout.tests.js
npm run verify
npm run test:local
git diff --check
```

- [x] **Step 2: Commit**

Move this plan to `chat/docs/plans/completed/`, then commit:

```powershell
git add --all
git commit -m "v0.8.16: clarify token and final candidate validation"
```
