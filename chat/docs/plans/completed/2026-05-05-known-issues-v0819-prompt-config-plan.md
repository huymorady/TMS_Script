# v0.8.19 Known Issues Patch Plan — Prompt Config & Category Snapshot Contracts

Date: 2026-05-05

## Goal

Resolve the remaining `§9` high/medium known issues and two adjacent low-risk prompt assembly issues in one contract patch:

- externalize batch phase frame/default prompt seeds behind a localStorage-backed config layer
- record category catalog version/dropped IDs when phase output category IDs are normalized
- make batch-to-chat import tolerate empty batch results with `allowFallback=true`
- add an explicit workflow-mode flag to `buildPrefixPrompt`

## Architecture

The userscript remains single-file at runtime. The default prompt frame and slot seeds still live in source as a safe fallback, but runtime code reads them through `LS_KEYS.BATCH_PHASE_PROMPT_CONFIG`. Schema migration `v3` seeds/normalizes that config once, so future prompt changes can be loaded from storage without depending on the old hardcoded constants directly.

Category normalization gets a metadata path:

- normal callers still receive the normalized category ID array
- phase storage can also capture `{ catalogVersion, droppedIds }`
- unknown future IDs are no longer silent in stored run snapshots

Batch-to-chat and chat prompt building get small defensive contracts without changing the normal UI flow.

## Scope

| File | Change |
|---|---|
| `src/cat-tool-chat/sections/01-constants.js` | bump version/schema, add `BATCH_PHASE_PROMPT_CONFIG`, category catalog version |
| `src/cat-tool-chat/sections/09-prompts.js` | prompt config normalize/load/save/migration helpers, category normalization metadata |
| `src/cat-tool-chat/sections/13-batch-to-chat.js` | `allowFallback` import behavior |
| `src/cat-tool-chat/sections/14-context-and-prompts.js` | explicit `options.isWorkflowMode` |
| `src/cat-tool-chat/sections/15-batch-state.js` | prompt builder uses config helpers, run base carries category meta |
| `src/cat-tool-chat/sections/17-handlers/07-batch-actions.js` | store phase category normalization meta |
| `src/cat-tool-chat/sections/19-chat-flow.js` | pass explicit chat workflow flag |
| `tools/source-layout.tests.js` | structure/contract tests |
| `chat/docs/*` | known issues, navigation/reference/history/state docs |

## Implementation Steps

1. Add source-layout tests for the new contracts.
2. Add schema `v3` and localStorage prompt config helpers.
3. Route prompt builders through `getBatchPhaseFrame()` and `getBatchPhasePromptDefault()`.
4. Add category normalization metadata and store it in run snapshots.
5. Add `allowFallback` to batch-to-chat import and explicit workflow mode option.
6. Update docs and generated userscript.
7. Run verification and move this plan to `completed/`.

## Verification

- `node --test tools\source-layout.tests.js`
- `node --test tests\cat-tool-chat-pure.test.js`
- `npm run verify`
- `npm run test:local`
- `git diff --check`

## Done Criteria

- `CURRENT_SCHEMA_VERSION` is `3` with `SCHEMA_MIGRATIONS[3]`.
- Batch phase frame/defaults are accessed through a normalized config layer.
- Phase category snapshots include catalog metadata and dropped IDs.
- Empty batch import no longer throws when fallback is allowed.
- Workflow-mode prompt assembly has an explicit option.
- Known issues table moves the resolved rows to the resolved section.
