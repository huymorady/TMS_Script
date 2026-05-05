# Nara Speller Shared Source Split Implementation Plan

Status: Completed

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `nara-speller-auto`를 단일 원본에서 manifest 조립 구조로 바꾸고, clipboard/DOM value/log shared helper를 적용한다.

**Architecture:** 동작 변경은 최소화한다. 자동 실행 조건, DOM 대기, 클립보드 읽기, textarea 값 주입, 버튼 클릭을 작은 chunk로 나누고, 기존 native setter와 clipboard 직접 호출은 shared helper로 대체한다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript IIFE, manifest-based build chunks, Node test runner

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | nara manifest/shared helper 구조 테스트 추가 |
| `src/nara-speller-auto/manifest.json` | chunk 조립 순서 갱신 |
| `src/nara-speller-auto/00-userscript-header.js` | `@version 1.2` |
| `src/nara-speller-auto/01-iife-open.js` | IIFE 시작부 |
| `src/nara-speller-auto/10-main.js` | 상수와 auto mode 판정 |
| `src/nara-speller-auto/20-ready.js` | textarea/button 대기 |
| `src/nara-speller-auto/30-auto-run.js` | 클립보드 읽기, textarea 주입, 검사 클릭 |
| `src/nara-speller-auto/90-startup.js` | auto mode guard와 시작 로그 |
| `src/nara-speller-auto/99-iife-close.js` | IIFE 종료부 |
| `nara-speller-auto.user.js` | `npm run build` 결과 |
| `docs/scripts-inventory.md` | nara 상태 갱신 |
| `src/shared/README.md` | nara shared helper 적용 사례 추가 |

## Task 1: RED Test

- [x] **Step 1: Add failing nara split test**

Expect:
- manifest includes `../shared/dom-value.js`, `../shared/clipboard.js`, `../shared/log.js`.
- legacy `00-userscript.js` is removed.
- local source uses `readClipboardText`, `setTextareaValue`, `logLoaded`.
- local source no longer directly calls `navigator.clipboard.readText` or defines native textarea setter logic.

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "nara-speller-auto" tools\userscript-standards.tests.js
```

Expected: FAIL because current nara manifest still uses only `00-userscript.js`.

## Task 2: GREEN Implementation

- [x] **Step 1: Split source chunks**

Create header/IIFE/main/ready/auto-run/startup/close chunks and remove `00-userscript.js`.

- [x] **Step 2: Apply shared helpers**

Use:
- `readClipboardText` from `../shared/clipboard.js`
- `setTextareaValue` from `../shared/dom-value.js`
- `logLoaded` from `../shared/log.js`

- [x] **Step 3: Bump version**

Set:
- `src/nara-speller-auto/00-userscript-header.js`: `@version 1.2`
- `src/nara-speller-auto/10-main.js`: `const SCRIPT_VERSION = '1.2';`

## Task 3: Build, Verify, Commit

- [x] **Step 1: Build**

Run:

```powershell
npm run build
```

- [x] **Step 2: Verify**

Run:

```powershell
npm run verify
npm run test:local
git diff --check
```

- [x] **Step 3: Archive plan and commit**

Move this file to:

```text
docs/plans/completed/2026-05-05-nara-speller-shared-source-split-plan.md
```

Then commit:

```powershell
git add -- nara-speller-auto.user.js docs/plans docs/scripts-inventory.md src/nara-speller-auto src/shared/README.md tools/userscript-standards.tests.js
git commit -m "refactor: split nara speller source chunks"
```
