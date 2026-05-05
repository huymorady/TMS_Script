# TB Large Function Split Implementation Plan

Status: Completed

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cat-tool-tb` 안에 남은 큰 함수를 역할별 helper로 나눠, 다음 TB 패치 때 수정 위치를 빠르게 찾을 수 있게 한다.

**Architecture:** 파일 단위 조립 구조는 유지한다. 동작 변경 없이 `runQAChecks`, `runAICheck`, `buildQAPrompt`, `displayQA`, `displayValidation`의 내부 책임만 작은 helper로 분리한다. 새 테스트는 helper 존재와 큰 함수 길이 제한을 함께 확인한다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript IIFE, manifest-based build chunks, Node test runner

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | TB 큰 함수 분리 구조 테스트 추가 |
| `src/cat-tool-tb/40-ai-prompt.js` | TB/segment/prompt template helper 분리 |
| `src/cat-tool-tb/60-tb-list-validation.js` | TB 검수 수집/렌더/이벤트 helper 분리 |
| `src/cat-tool-tb/70-regex-qa.js` | 정규식 QA 규칙별 helper와 QA 렌더 helper 분리 |
| `src/cat-tool-tb/80-ai-check.js` | AI 검수 준비/API/매핑/복구 helper 분리 |
| `cat-tool-tb.user.js` | `npm run build` 결과 |
| `docs/plans/completed/2026-05-05-tb-large-function-split-master-plan.md` | 완료 후 이동 |

## Task 1: RED Test

- [x] **Step 1: Add structure guard test**

Add a test that expects:
- `buildQAPrompt`, `displayValidation`, `runQAChecks`, `displayQA`, `runAICheck` are short coordinator functions.
- Prompt helper names exist: `buildTbPromptBlock`, `buildSegmentPromptBlock`, `getQaPromptTemplate`.
- Validation helper names exist: `collectValidationIssues`, `renderValidationIssues`, `wireValidationIssueRows`.
- Regex QA helper names exist for whitespace/number/bracket/quote/tag/newline/period/repeat/placeholder checks.
- AI helper names exist for target collection, backup creation, execution, report mapping, restore, and error handling.

- [x] **Step 2: Verify RED**

Run:

```powershell
node --test --test-name-pattern "cat-tool-tb keeps large functions split" tools\userscript-standards.tests.js
```

Expected: FAIL because the current TB files still keep the large coordinator bodies.

## Task 2: Regex QA Split

- [x] **Step 1: Split `runQAChecks`**

Keep `runQAChecks()` as a loop coordinator. Move each rule into focused helpers:
- `collectRegexQaIssuesForSegment`
- `checkRequiredTranslation`
- `checkWhitespaceIssues`
- `checkNumberMismatch`
- `checkPairMismatches`
- `checkTagMismatches`
- `checkNewlineMismatch`
- `checkPeriodMismatch`
- `checkRepeatCharacters`
- `checkPlaceholderSpacing`

- [x] **Step 2: Split `displayQA`**

Move merge/render/click wiring into:
- `mergeQaIssues`
- `formatQaIssueDetail`
- `renderQaIssuesTable`
- `wireQaIssueRows`
- `handleQaIssueClick`

## Task 3: AI Flow Split

- [x] **Step 1: Split `runAICheck` preparation**

Move DOM/model/target/confirm work into:
- `getSelectedAiModel`
- `collectAiCheckTargets`
- `confirmLargeAiCheck`
- `createAiCheckBackup`
- `confirmAiCheckRun`

- [x] **Step 2: Split execution and recovery**

Move task/report/restore/error logic into:
- `startAiCheckUi`
- `finishAiCheckUi`
- `persistAiBackup`
- `executeAiCheckTask`
- `extractAndValidateAiReport`
- `mapAiReportToIssues`
- `restoreAndVerifyBackup`
- `clearAiBackup`
- `handleAiCheckError`

## Task 4: Prompt and Validation UI Split

- [x] **Step 1: Split prompt builder**

Move prompt blocks into:
- `buildTbPromptBlock`
- `buildSegmentPromptBlock`
- `getQaPromptTemplate`

- [x] **Step 2: Split TB validation UI**

Move validation collection/render/wiring into:
- `collectValidationIssues`
- `renderValidationIssues`
- `wireValidationIssueRows`
- `handleValidationIssueClick`

## Task 5: Build, Verify, Commit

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
docs/plans/completed/2026-05-05-tb-large-function-split-master-plan.md
```

Then commit:

```powershell
git add -- cat-tool-tb.user.js docs/plans src/cat-tool-tb tools/userscript-standards.tests.js
git commit -m "refactor: split tb large functions"
```
