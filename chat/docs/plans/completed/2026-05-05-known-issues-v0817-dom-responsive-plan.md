# Known Issues v0.8.17 DOM Responsive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve the DOM targeting and responsive UI known issues by making textarea lookup selector-driven, improving visible segment fallback, deferring review table rendering while hidden, and compressing the modal header on narrow widths.

**Architecture:** Keep the current modal HTML mostly stable, but add small named helpers around risky DOM decisions. Textarea lookup prefers explicit data/ARIA/class selectors before placeholder fallback and then chooses the shallowest writable textarea. Review table rendering is requested through a lazy gate so batch refreshes do not rebuild the hidden review table. Header CSS uses container queries to collapse segment info to a bounded second line on narrow modal widths.

**Tech Stack:** Tampermonkey userscript source chunks, DOM selector helpers, CSS container queries, Node.js source-layout tests, Markdown docs.

---

## File Structure

| File | Role |
|---|---|
| `tools/source-layout.tests.js` | Tracked source checks for DOM targeting, visible item fallback, lazy review render, and header responsive rules |
| `src/cat-tool-chat/00-userscript-header.js` | Userscript version bump |
| `src/cat-tool-chat/01-iife-open.js` | ToC/banner version bump |
| `src/cat-tool-chat/sections/01-constants.js` | `SCRIPT_VERSION` bump |
| `src/cat-tool-chat/sections/06-textarea-dom.js` | Selector-driven textarea helper and shallow fallback |
| `src/cat-tool-chat/sections/10-active-segment.js` | Visible `.string-item` fallback with `rect.left` tie-break |
| `src/cat-tool-chat/sections/16-modal/01-template.js` | Review view lazy render state flag |
| `src/cat-tool-chat/sections/16-modal/02-styles.js` | Narrow header / segment info responsive CSS |
| `src/cat-tool-chat/sections/17-handlers/03-modal-interaction.js` | `requestReviewRender` lazy gate |
| `src/cat-tool-chat/sections/17-handlers/04-batch-render.js` | Replace hidden `renderReviewTable()` refreshes with `requestReviewRender()` |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | Mark review render state when table actually renders |
| `chat/docs/known-issues.md` | Move v0.8.17 rows to solved |
| `chat/docs/patch-history.md` | Add v0.8.17 row |
| `chat/docs/section-reference.md` | Document helper roles |
| `chat/docs/source-navigation.md` | Add v0.8.17 DOM/UI helper map |
| `chat/docs/verification-matrix.md` | Add validation coverage |
| `cat-tool-chat.user.js` | Generated artifact |

## Task 1: RED Tests

- [x] **Step 1: Add source-layout checks**

Add a test named `DOM targeting and responsive review UI helpers are explicit` that checks:

```js
"const TRANSLATION_TEXTAREA_SELECTORS = Object.freeze"
"function isWritableTranslationTextarea("
"function getElementDepthWithin("
"function findPreferredTranslationTextarea("
"function getVisibleStringItemCandidates("
"rect.left"
"needsRender"
"function requestReviewRender("
"requestReviewRender('batch-run-render')"
".tw-seg-info"
"-webkit-line-clamp"
```

- [x] **Step 2: Run RED test**

Run:

```powershell
node --test tools\source-layout.tests.js
```

Expected: fail before the helpers exist.

## Task 2: DOM Targeting Helpers

- [x] **Step 1: Bump source version to `0.8.17`**

Update userscript header, IIFE ToC version, and `SCRIPT_VERSION`.

- [x] **Step 2: Add textarea selector helpers**

In `sections/06-textarea-dom.js`, add:

```js
const TRANSLATION_TEXTAREA_SELECTORS = Object.freeze([
    'textarea[data-tms-lang-input]',
    'textarea[data-tms-translation-input]',
    'textarea[data-role="translation"]',
    'textarea[aria-label*="译文"]',
    'textarea[aria-label*="translation" i]',
    'textarea[placeholder*="译文"]',
    'textarea[placeholder*="translation" i]',
    'textarea.translation-input',
]);
```

Then add `isWritableTranslationTextarea`, `getElementDepthWithin`, and `findPreferredTranslationTextarea(item)` so `findTranslationTextareaInItem()` no longer depends on exact `placeholder="请输入译文"`.

- [x] **Step 3: Add visible item fallback**

In `sections/10-active-segment.js`, add `getVisibleStringItemCandidates(items)` and make fallback sort by `rect.top`, then `rect.left`. This preserves current vertical behavior but avoids arbitrary choices in grid-like layouts.

## Task 3: Review Lazy Render and Header Responsiveness

- [x] **Step 1: Add review lazy render state**

Extend `reviewView` with:

```js
needsRender: true,
hasRendered: false,
```

- [x] **Step 2: Gate hidden review renders**

Add `isReviewTabActive()` and `requestReviewRender(reason)` near `setMainTab()`. `requestReviewRender()` should render immediately only when review is the active tab; otherwise it should set `reviewView.needsRender = true`.

- [x] **Step 3: Use the lazy gate from batch rendering**

In `renderBatchRun()` replace hidden review refresh calls with:

```js
requestReviewRender('batch-run-render');
```

In `onBatchSummaryCardClick()`, remove the duplicate direct render after `setMainTab('review')`.

- [x] **Step 4: Mark actual review render**

At the start of `renderReviewTable()`, set:

```js
reviewView.needsRender = false;
reviewView.hasRendered = true;
```

- [x] **Step 5: Add narrow header CSS**

Inside the existing `@container (max-width: 760px)` rule, make `.tw-header` wrap and `.tw-seg-info` occupy a bounded second line with `-webkit-line-clamp: 2`.

## Task 4: Docs, Build, Verify, Commit

- [x] **Step 1: Build generated userscript**

Run:

```powershell
npm run build
```

- [x] **Step 2: Update docs**

Move the `§6 textarea data attribute`, `§6 nested editor fallback`, `§10 grid fallback`, `§16 mobile header`, and `§16 lazy tab render` rows into solved. Update patch history, section reference, source navigation, verification matrix, and master plan.

- [x] **Step 3: Verify**

Run:

```powershell
node --test tools\source-layout.tests.js
npm run verify
npm run test:local
git diff --check
```

- [x] **Step 4: Commit**

Move this plan to `chat/docs/plans/completed/`, then commit:

```powershell
git add --all
git commit -m "v0.8.17: harden DOM targeting and review rendering"
```
