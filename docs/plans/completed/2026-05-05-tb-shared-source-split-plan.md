# TB Shared Source Split Implementation Plan

Status: Completed

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cat-tool-tb`를 단일 원본에서 manifest 조립 구조로 바꾸고, 이미 검증된 shared helper를 적용한다.

**Architecture:** 동작 변경은 최소화한다. 헤더/IIFE/상수/DOM/API/프롬프트/UI/검수/AI/클립보드/로그 chunk로 나누고, local `escapeHtml`, `makeDraggable`는 shared helper로 대체한다. 단축키/클립보드/로드 로그도 shared helper 사용 패턴을 남긴다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript IIFE, manifest-based build chunks, Node test runner

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | TB manifest, shared helper, chunk ownership 테스트 추가 |
| `src/cat-tool-tb/manifest.json` | TB chunk 조립 순서 갱신 |
| `src/cat-tool-tb/00-userscript-header.js` | `@version 5.3` |
| `src/cat-tool-tb/01-iife-open.js` | IIFE 시작부 |
| `src/cat-tool-tb/10-main.js` | 상수와 정규식 설정 |
| `src/cat-tool-tb/20-dom-text-utils.js` | 세그먼트/텍스트 helper |
| `src/cat-tool-tb/30-api.js` | TMS API helper |
| `src/cat-tool-tb/40-ai-prompt.js` | AI QA prompt/parser/validator |
| `src/cat-tool-tb/50-panel.js` | 패널 template/style/event/router |
| `src/cat-tool-tb/60-tb-list-validation.js` | TB 목록/검수 탭 |
| `src/cat-tool-tb/70-regex-qa.js` | 정규식 QA 및 QA 표시 |
| `src/cat-tool-tb/80-ai-check.js` | AI 검수 실행/복구 |
| `src/cat-tool-tb/90-clipboard.js` | 탭별 복사 |
| `src/cat-tool-tb/98-load-log.js` | 로드 로그 |
| `src/cat-tool-tb/99-iife-close.js` | IIFE 종료부 |
| `cat-tool-tb.user.js` | `npm run build` 결과 |
| `docs/scripts-inventory.md` | TB source split 상태 갱신 |
| `src/shared/README.md` | TB shared helper 적용 사례 추가 |

## Task 1: RED Test

- [x] **Step 1: Add failing TB split test**

Expect:
- TB manifest includes shared `html.js`, `panel.js`, `hotkeys.js`, `clipboard.js`, `log.js`.
- TB source no longer keeps `00-userscript.js`.
- `10-main.js` no longer owns UI/API/QA/copy functions.
- Target chunks contain their expected functions.

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "cat-tool-tb" tools\userscript-standards.tests.js
```

Expected: TB split test fails because current manifest still uses only `00-userscript.js`.

## Task 2: GREEN Implementation

- [x] **Step 1: Split source chunks**

Move current `00-userscript.js` content into role-based chunks without changing business logic.

- [x] **Step 2: Apply shared helpers**

Use:
- `escapeHtml` from `../shared/html.js`
- `makeDraggable` from `../shared/panel.js`
- `isPlainAltKey` / `consumeShortcut` from `../shared/hotkeys.js`
- `copyTextToClipboard` from `../shared/clipboard.js`
- `logLoaded` from `../shared/log.js`

- [x] **Step 3: Bump version**

Set:
- `src/cat-tool-tb/00-userscript-header.js`: `@version 5.3`
- `src/cat-tool-tb/10-main.js`: `const SCRIPT_VERSION = '5.3';`

- [x] **Step 4: Verify focused GREEN**

Run:

```powershell
node --test --test-name-pattern "cat-tool-tb" tools\userscript-standards.tests.js
```

Expected: TB split tests pass.

## Task 3: Docs, Build, Verification

- [x] **Step 1: Update docs**

Update `docs/scripts-inventory.md` and `src/shared/README.md`.

- [x] **Step 2: Build and verify**

Run:

```powershell
npm run build
npm run verify
npm run test:local
git diff --check
```

Expected:
- build refreshes `cat-tool-tb.user.js`.
- all checks pass.

- [x] **Step 3: Archive plan and commit**

Move this file to:

```text
docs/plans/completed/2026-05-05-tb-shared-source-split-plan.md
```

Then commit:

```powershell
git add -- cat-tool-tb.user.js docs/plans docs/scripts-inventory.md src/cat-tool-tb src/shared/README.md tools/userscript-standards.tests.js
git commit -m "refactor: split tb source chunks"
```
