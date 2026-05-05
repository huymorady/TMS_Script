# Shortcuts Structure Cleanup Master Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cat-tool-shortcuts`를 공통 helper 규칙에 맞춰 단계적으로 정리하되, 캡처 단계 단축키 동작과 현장 사용 흐름은 유지한다.

**Architecture:** 4개의 작은 패치로 나눈다. 먼저 단축키 라우터를 명명된 함수로 분리하고 `src/shared/hotkeys.js`를 적용한다. 그 다음 기능별 파일 분리, 클립보드 helper 적용, 토스트/도움말 UI 분리를 순서대로 진행한다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript IIFE 조립, `tools/build-userscript.js`, `node --test`, `npm run verify`, `npm run test:local`

---

## Scope

대상:
- `src/cat-tool-shortcuts/`
- `cat-tool-shortcuts.user.js`
- `src/shared/`
- `docs/scripts-inventory.md`
- `src/shared/README.md`
- `tools/userscript-standards.tests.js`

비대상:
- `cat-tool-chat.user.js`와 `chat/docs/`
- `cat-tool-lookup.user.js`
- `cat-tool-tb.user.js`
- 실제 단축키 조합 변경
- TMS API 호출 방식 변경

## Current Baseline

- `src/cat-tool-shortcuts/manifest.json`은 이미 split source를 사용한다.
- 현재 공유 helper 적용 상태는 `dom-value.js`, `panel.js`다.
- 단축키 캡처 정책은 `document-start`와 capture-phase `keydown` listener를 유지해야 한다.
- `Alt+1`은 선택 텍스트가 있으면 TM 검색, 선택이 없으면 CAT 1번 체크라는 로컬 규칙을 유지한다.

## Four-Stage Roadmap

| Stage | Patch Goal | Main Files | Version |
|---|---|---|---|
| 1 | 단축키 라우터 분리 + `shared/hotkeys.js` 적용 | `manifest.json`, `10-main.js`, shared docs, standards test | `6.7` |
| 2 | 기능별 source chunk 분리 | `20-shortcuts.js`, `30-tb.js`, `40-search.js`, `50-cat-list.js`, `60-tags.js`, `manifest.json` | `6.8` |
| 3 | 맞춤법 검사 클립보드 경로에 `shared/clipboard.js` 적용 | `60-speller.js` 또는 현재 speller chunk, shared docs, standards test | `6.9` |
| 4 | 토스트/도움말 UI chunk 분리 | `80-toast.js`, `81-help-panel.js`, `90-load-log.js`, `manifest.json`, docs | `7.0` |

## Stage 1: Hotkey Router Split

Status: completed in `docs/plans/completed/2026-05-05-shortcuts-stage1-hotkey-router-plan.md`.

Acceptance:
- `src/cat-tool-shortcuts/manifest.json` includes `../shared/hotkeys.js` before `10-main.js`.
- `10-main.js` defines named entrypoints:
  - `handleCtrlEnterSaveShortcut(event)`
  - `handleAltShortcut(event)`
  - `runNumberShortcut(event, num, active, hasSelection)`
- keydown listeners only delegate to the named entrypoints.
- direct repeated `preventDefault(); stopImmediatePropagation();` blocks are replaced with `consumeShortcut(event)`.
- `cat-tool-shortcuts.user.js` is rebuilt and versioned to `6.7`.

Verification:
```powershell
node --test --test-name-pattern "cat-tool-shortcuts hotkey router" tools\userscript-standards.tests.js
npm run verify
npm run test:local
git diff --check
```

## Stage 2: Feature Source Split

Status: completed in `docs/plans/completed/2026-05-05-shortcuts-stage2-feature-split-plan.md`.

Proposed source order:
```json
{
  "files": [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "10-main.js",
    "20-shortcuts.js",
    "30-tb.js",
    "40-search.js",
    "50-cat-list.js",
    "60-tags.js",
    "70-speller.js",
    "80-ui.js",
    "99-iife-close.js"
  ]
}
```

Acceptance:
- `10-main.js` keeps constants/state/shared DOM utility only.
- shortcut listener registration lives in `20-shortcuts.js`.
- TB, TM search, CAT list click, tag insertion, spelling, UI code each move to their own chunk.
- runtime behavior stays unchanged.

Verification:
```powershell
node --test tools\userscript-standards.tests.js
npm run verify
npm run test:local
git diff --check
```

## Stage 3: Clipboard Helper Apply

Status: completed in `docs/plans/completed/2026-05-05-shortcuts-stage3-clipboard-helper-plan.md`.

Acceptance:
- `manifest.json` includes `../shared/clipboard.js` before the spelling chunk.
- `spellCheckCurrent()` and `spellCheckAll()` use `copyTextToClipboard()`.
- clipboard failure path shows a toast and does not open the speller tab as if copying succeeded.
- `src/shared/README.md` and `docs/scripts-inventory.md` mark `clipboard.js` as applied to `cat-tool-shortcuts`.

Verification:
```powershell
node --test --test-name-pattern "cat-tool-shortcuts clipboard" tools\userscript-standards.tests.js
npm run verify
npm run test:local
git diff --check
```

## Stage 4: UI Chunk Split

Status: completed in `docs/plans/completed/2026-05-05-shortcuts-stage4-ui-chunk-plan.md`.

Acceptance:
- toast code lives in `80-toast.js`.
- help panel code lives in `81-help-panel.js`.
- load completion logs live in `90-load-log.js`.
- `window.catToast = showToast` remains available for other scripts.
- help panel still initializes on `document.body` or `DOMContentLoaded`.
- `makeDraggable()` remains the shared panel helper.

Verification:
```powershell
node --test tools\userscript-standards.tests.js
npm run verify
npm run test:local
git diff --check
```

## Documentation Rules

- After every stage, update `docs/scripts-inventory.md`.
- If shared helper application status changes, update `src/shared/README.md`.
- Stage plans stay in `docs/plans/` while active.
- Completed stage plans can move to `docs/plans/completed/` after all commands pass and the commit is made.

## Rollback Criteria

Rollback the current stage before commit if:
- built `cat-tool-shortcuts.user.js` is stale after `npm run verify`;
- any key shortcut path loses capture-phase handling;
- the stage changes user-facing shortcut behavior without an explicit plan update;
- `npm run test:local` fails from this patch.

## Commit Plan

Use one commit per stage.

Stage 1:
```text
refactor: split shortcuts hotkey router
```

Stage 2:
```text
refactor: split shortcuts feature sections
```

Stage 3:
```text
refactor: apply clipboard helper to shortcuts
```

Stage 4:
```text
refactor: split shortcuts ui helpers
```
