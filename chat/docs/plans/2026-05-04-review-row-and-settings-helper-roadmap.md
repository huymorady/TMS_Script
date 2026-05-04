# Review Row / Settings Helper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** v0.8.4에서 review row 액션을 `attachHandlers()` 밖으로 분리하고, v0.8.5에서 설정 패널 helper 분리로 이어갈 기준을 고정한다.

**Architecture:** `attachHandlers()`는 이벤트 연결만 담당하게 줄이고, review row 클릭/키보드/선택 변경 처리는 `sections/17-handlers/02-review-controls.js`의 named helper가 맡는다. v0.8.5는 같은 방식으로 `sections/20-settings/*` 안의 큰 설정 흐름을 entry point와 helper로 나눈다.

**Tech Stack:** Tampermonkey userscript, manifest 기반 `src/cat-tool-chat/` build, Node.js `node:test` 구조 테스트.

---

## Direction

| 버전 | 목표 | 범위 | 제외 |
|---|---|---|---|
| v0.8.4 | review row 액션 분리 | 검토 표 click/keydown/change handler를 named helper로 이동 | review table 렌더 구조 변경, virtual scroll |
| v0.8.5 | settings helper 분리 | 설정 패널의 workspace/category/system prompt handler를 더 작은 helper로 나누기 | 설정 UI 재설계, LS schema 변경 |

---

## v0.8.4 Task List

### Task 1: 구조 테스트 추가

**Files:**
- Modify: `tools/source-layout.tests.js`

- [x] **Step 1: review controls source reader 추가**

`sections/17-handlers/02-review-controls.js`를 읽는 path/helper를 추가한다.

- [x] **Step 2: failing structure test 추가**

검증할 항목:
- `attachReviewTableHandlers`
- `onReviewTableClick`
- `onReviewTableKeydown`
- `onReviewTableSelectionChange`
- `copyReviewFinalText`
- `handleReviewRevertFinal`

기대:
- `attachHandlers()`는 `attachReviewTableHandlers(el)`만 호출한다.
- `attachHandlers()` 안에는 `.tw-btn-copy-final`, `.tw-btn-apply-final`, `.tw-btn-chat-refine`, `.tw-btn-revert-final`, `tw-review-select-all` 분기문이 남지 않는다.

- [x] **Step 3: RED 확인**

Run: `npm test`

Expected: 새 helper가 아직 없어서 구조 테스트가 실패한다.

### Task 2: review row helper 구현

**Files:**
- Modify: `src/cat-tool-chat/sections/17-handlers/02-review-controls.js`
- Modify: `src/cat-tool-chat/sections/17-handlers/01-attach-handlers.js`

- [x] **Step 1: attach helper 추가**

`attachReviewTableHandlers(el)`에서 `.tw-review-table`을 한 번 찾아 click/keydown/change handler를 연결한다.

- [x] **Step 2: click handler 이동**

`onReviewTableClick(e)`는 기존 동작을 유지한다.
- warn chip toast
- copy final
- apply final
- chat refine
- edit/save/cancel
- revert override
- row focus

- [x] **Step 3: keydown handler 이동**

`onReviewTableKeydown(e)`는 기존 단축키를 유지한다.
- ArrowUp/ArrowDown
- `E` edit
- `A` apply
- `C` copy

- [x] **Step 4: selection change handler 통합**

`onReviewTableSelectionChange(e)`는 select-all과 individual select 변경을 한 함수에서 처리한다.

- [x] **Step 5: GREEN 확인**

Run: `npm test`

Expected: 구조 테스트 통과.

### Task 3: 문서와 버전 갱신

**Files:**
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/known-issues.md`
- Modify: `chat/docs/architecture-overview.md` if flow description changes

- [x] **Step 1: version bump**

`0.8.3`을 `0.8.4`로 올린다.

- [x] **Step 2: docs update**

`source-navigation.md`와 `section-reference.md`에 v0.8.4 helper 지도를 추가한다.

- [x] **Step 3: known issue update**

`§17 / §20` high severity 행에서 review row 분리 완료를 반영하고, 해결됨에 v0.8.4 행을 추가한다.

### Task 4: 빌드와 검증

**Files:**
- Generated: `cat-tool-chat.user.js`

- [x] **Step 1: build**

Run: `npm run build`

Expected: root `cat-tool-chat.user.js`가 source에서 재생성된다.

- [x] **Step 2: verify**

Run: `npm run verify`

Expected: build freshness, syntax check, source layout tests pass.

- [x] **Step 3: local regression**

Run: `npm run test:local`

Expected: local regression tests pass. Version assertion이 깨지면 local ignored test expectation만 0.8.4로 맞춘다.

- [x] **Step 4: final hygiene**

Run: `git diff --check -- .`

Expected: whitespace error 없음.

---

## v0.8.5 Follow-up Shape

v0.8.5는 설정 패널을 같은 방식으로 정리한다.

후보 helper:
- `attachSettingsShellHandlers`
- `attachPhasePromptHandlers`
- `attachCategoryGuidelineHandlers`
- `attachWorkspaceHandlers`
- `refreshWorkspaceStatsCached`

우선순위:
1. Workspace tab handler 분리
2. Category card expand/search handler 분리
3. System prompt list/editor handler 분리

제외:
- 설정 스키마 변경
- UI 레이아웃 재설계
- 카테고리/프롬프트 저장 포맷 변경

---

## v0.8.5 Task List

### Task 1: 구조 테스트 추가

**Files:**
- Modify: `tools/source-layout.tests.js`

- [x] **Step 1: settings source reader 추가**

`sections/20-settings/01-shell-and-tabs.js`와 `sections/20-settings/05-workspace.js`를 읽는 path/helper를 추가한다.

- [x] **Step 2: failing structure test 추가**

검증할 항목:
- `attachSettingsTabHandlers`
- `attachWorkspaceHandlers`
- `onWorkspaceRunsClick`
- `onWorkspaceOverridesClick`
- `onWorkspaceSlotsClick`
- `onWorkspaceActivityClick`
- `onRunSessionsPopoverClick`
- `onWorkspaceDangerClick`
- `onSessionPruneClick`

기대:
- `showSettingsPanel()`은 탭 전환을 직접 inline 하지 않고 `attachSettingsTabHandlers`에 위임한다.
- 워크스페이스 섹션은 각 클릭 이벤트를 직접 inline 하지 않고 named helper로 위임한다.

- [x] **Step 3: RED/GREEN 확인**

Run: `npm test`

Expected:
- helper 추가 전에는 구조 테스트 실패.
- helper 분리 후 전체 구조 테스트 통과.

### Task 2: workspace handler helper 구현

**Files:**
- Modify: `src/cat-tool-chat/sections/20-settings/01-shell-and-tabs.js`
- Modify: `src/cat-tool-chat/sections/20-settings/05-workspace.js`

- [x] **Step 1: settings tab helper 추가**

`attachSettingsTabHandlers`가 탭 active/display 전환과 sessions/categories 진입 refresh callback을 맡는다.

- [x] **Step 2: workspace attach 묶음 추가**

`attachWorkspaceHandlers`가 run/override/slot/activity/session popover/danger/session prune attach helper를 순서대로 호출한다.

- [x] **Step 3: workspace click handler 분리**

각 섹션의 기존 동작은 유지하되 아래 named handler로 이동한다.
- `onWorkspaceRunsClick`
- `onWorkspaceOverridesClick`
- `onWorkspaceSlotsClick`
- `onWorkspaceActivityClick`
- `onRunSessionsPopoverClick`
- `onWorkspaceDangerClick`
- `onSessionPruneClick`

### Task 3: 문서와 버전 갱신

**Files:**
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/known-issues.md`
- Modify: `chat/docs/architecture-overview.md`

- [x] **Step 1: version bump**

`0.8.4`를 `0.8.5`로 올린다.

- [x] **Step 2: docs update**

`source-navigation.md`와 `section-reference.md`에 v0.8.5 settings helper 지도를 추가한다.

- [x] **Step 3: known issue update**

`§20` high severity 행을 남은 category/system prompt helper 분리로 좁히고, 해결됨에 v0.8.5 행을 추가한다.
