# Known Issues Burn-Down Master Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Resolve every active row in `chat/docs/known-issues.md` through repeated small, documented, tested patches.

**Architecture:** Treat `known-issues.md` as the burn-down source, but verify each row against current `src/cat-tool-chat/` before coding. Each patch gets its own plan document, RED/GREEN verification where behavior changes, version bump when deployed script behavior changes, and a solved-row update with evidence.

**Tech Stack:** Tampermonkey userscript source chunks, `tools/build-userscript.js`, Node.js built-in test runner, local ignored `tests/*.test.js`, tracked `tools/*.tests.js`, Markdown docs.

---

## Burn-Down Rules

- [x] **Step 1: Keep completed plans archived**

Completed plan documents live in `chat/docs/plans/completed/`.

- [x] **Step 2: For each active issue, re-check current source**

Use `rg` against `src/cat-tool-chat/`, `tools/`, and `tests/` before assuming the row is still active.

- [x] **Step 3: Prefer small patch batches**

Group rows only when they touch the same source boundary and can share tests.

- [x] **Step 4: Close stale rows with evidence**

If the code already solves the issue, add or point to a regression test and move the row to the solved section instead of rewriting working code.

- [x] **Step 5: Keep version and generated artifact aligned**

Behavior changes bump `SCRIPT_VERSION`, userscript header, IIFE banner, and `cat-tool-chat.user.js` via `npm run build`.

- [x] **Step 6: Verify each patch**

Run `npm run verify`, targeted local tests, and `git diff --check`.

## Patch Waves

| Wave | Target | Issue Rows | Patch Shape |
|---|---|---|---|
| `v0.8.12` | Small correctness + stale-row cleanup | `§4 normalizeId`, `§6 data-key`, `§11 hash collision`, `§19 requestSegment/fetchOk`, stale `§14 Context ID`, stale `§5 duplicate token order`, stale `§15 activeCategoryIds` | Low-risk helper hardening and evidence tests |
| `v0.8.13` | IDB and workspace maintenance | `§8 transaction timeout`, `§8 savedAt sort`, `§8 includeRaw`, `§7 stats error flag`, `§18 open maintenance cache` | Completed: backup reliability helpers, stats visibility, modal maintenance cache |
| `v0.8.14` | Batch run retention/settings | `§15 BATCH_RUNS_LIMIT`, `§15 skipGc contract`, `§1 SESSION_BACKUP_THRESHOLD`, `§7 SESSION_TTL_DAYS`, `§18 poll interval` | Completed: workspace storage tuning controls and explicit `skipGc === true` contract |
| `v0.8.15` | API and retry behavior | `§15 fetchBatchNotes adaptive`, `§15 stale phase retry`, `§4 fetchOk caller contract` | Completed: adaptive note fetch chunks, snapshot `fetchOk` fail-closed polling, stale-confirm retry |
| `v0.8.16` | Token and language validation | `§5 TOKEN_PATTERN composer`, `§5 Han script boundary`, `§10 finalCandidate status` | Completed: token pattern builder, CJK ideograph helper, final candidate status/source |
| `v0.8.17` | DOM targeting and responsive UI | `§6 textarea data attribute`, `§6 nested editor fallback`, `§10 grid fallback`, `§16 mobile header`, `§16 lazy tab render` | Completed: selector/depth textarea lookup, visible item top/left fallback, lazy review render, narrow header clamp |
| `v0.8.18` | Applied/override migrations | `§11 legacy migration`, `§11 pruneOrphans Set`, `§11 rid null`, `§12 migration`, `§12 GC cross-check`, `§12 stale activeRunId`, `§12 re-run guard`, `§1 schema step` | Completed: schema migration v2, applied signature-only records, review override v2 entries, stale activeRunId-aware GC |
| `v0.8.19` | Prompt/config externalization | High `§9 BATCH_PHASE_FRAME`, `§9 category ID version`, `§14 workflow mode flag`, `§13 allowFallback` | Completed: schema migration v3, LS-backed prompt config, category catalog snapshot meta, allowFallback import, explicit workflow flag |
| `v0.8.20` | Workspace trust + hotkey policy | `§20 stats recompute`, `§20 backup flush wording`, `§21 policy A/B/C` | Completed: workspace stats cache/invalidation, verified pre-reset backup toast, Alt+Z focus policy helper |
| `v0.8.21` | Chat lifecycle safety | `§18 watcher token overflow`, `§18 segment context render`, `§19 runId DOM tag`, `§19 requestStringId snapshot comment` | Completed: BigInt lifecycle token, segment context renderer, DOM runId tag insertion, chat action/adopt stringId snapshots |

## Current Patch Pointer

Completed through `chat/docs/plans/completed/2026-05-05-known-issues-v0821-chat-lifecycle-plan.md`.

Next planned wave: none. `known-issues.md` has no active rows as of `v0.8.21`.
