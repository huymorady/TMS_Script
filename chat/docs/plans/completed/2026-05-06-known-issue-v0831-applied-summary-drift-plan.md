# v0.8.31 Known Issue Plan — Applied Summary Drift

Status: Completed
Date: 2026-05-06

## Target Issue

- Source: `chat/docs/known-issues.md`
- Section: Low §16 / §17
- File: `src/cat-tool-chat/sections/17-handlers/04-batch-render.js`
- Problem: `computeAppliedStats()` still compares applied records with the removed v2 `text` field, so the batch summary card can show false drift counts.

## Goal

Make the batch summary card use the same applied-record comparison contract as the review table.

The current applied record format stores `hash` + `textLength` instead of full text. Summary stats should call `getAppliedFromBatchTextState(record, currentText)` for both textarea and segment fallback comparisons.

## Scope

- Update `computeAppliedStats()` only where needed.
- Add regression coverage so summary stats cannot compare `a.text` directly again.
- Bump chat script version to `0.8.31`.
- Update known issue and navigation/history docs.

## Plan

- [x] Add a local behavior test proving `computeAppliedStats()` treats a v2 applied record as `ok` when the current segment result has the same text.
- [x] Add a committed structure test proving `computeAppliedStats()` uses `getAppliedFromBatchTextState()`.
- [x] Run the focused tests and confirm they fail before the fix.
- [x] Replace direct `a.text` comparisons in `computeAppliedStats()`.
- [x] Expose `computeAppliedStats()` only through the existing node test hook.
- [x] Build the generated userscript.
- [x] Update docs and move this issue to the resolved section.
- [x] Run full verification and push.

## Verification

- `node --test tools/source-layout.tests.js`
- `npm run test:local`
- `npm run verify`
- `git diff --check`
