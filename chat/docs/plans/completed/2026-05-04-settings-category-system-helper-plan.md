# Settings Category / System Helper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** v0.8.6에서 카테고리 가이드라인 handler를 분리하고, v0.8.7에서 시스템 프롬프트 list/editor handler를 분리해 §20 설정 패널의 남은 큰 함수 의존을 줄인다.

**Status:** 완료. v0.8.6은 카테고리 handler 분리와 빠른 카드 클릭 lock을 적용했고, v0.8.7은 시스템 프롬프트 list/editor handler 분리를 적용했다.

**Architecture:** 기존 manifest 기반 `src/cat-tool-chat/sections/20-settings/*` 구조를 유지한다. `showSettingsPanel()` 안의 lexical scope는 보존하되, UI 이벤트 연결과 실제 click/input 처리만 named helper로 분리한다. 저장 schema, UI 레이아웃, prompt/category 데이터 포맷은 바꾸지 않는다.

**Tech Stack:** Tampermonkey userscript, manifest 기반 userscript build, Node.js `node:test` 구조 테스트, local ignored regression tests.

---

## Direction

| 버전 | 목표 | 범위 | 제외 |
|---|---|---|---|
| v0.8.6 | category guideline helper 분리 | toolbar, search, card expand, textarea save, close, resize handler 분리 + 빠른 카드 클릭 lock | 카테고리 저장 포맷 변경, UI 재설계 |
| v0.8.7 | system prompt editor helper 분리 | prompt list selection, close/new/save/delete handler 분리 | prompt schema 변경, Phase slot editor 변경 |

---

## v0.8.6 Task List

### Task 1: category 구조 테스트 추가

**Files:**
- Modify: `tools/source-layout.tests.js`

- [ ] **Step 1: source reader 추가**

`src/cat-tool-chat/sections/20-settings/03-category-guidelines.js`를 읽는 `settingsCategoryPath`와 `readSettingsCategorySource()`를 추가한다.

- [ ] **Step 2: failing structure test 추가**

검증할 helper:
- `attachCategoryGuidelineHandlers`
- `attachCategoryToolbarHandlers`
- `onCategoryEnableToggleChange`
- `onCategorySearchInput`
- `attachCategoryCardHandlers`
- `onCategoryCardClick`
- `attachCategoryExpandPanelHandlers`
- `commitCategoryGuidelineEdit`
- `onCategoryExpandCloseClick`
- `scheduleCategoryExpandPanelPosition`

기대:
- `refreshCategoryGuidelines()`가 handler를 직접 inline 하지 않는다.
- inline 패턴 `card.addEventListener('click', () => {`, `enableToggle.addEventListener('change', () => {`, `searchEl.addEventListener('input', () => refreshCategoryGuidelines())`가 남지 않는다.

- [ ] **Step 3: RED 확인**

Run: `npm test`

Expected: 새 helper가 없어서 구조 테스트 실패.

### Task 2: category helper 구현

**Files:**
- Modify: `src/cat-tool-chat/sections/20-settings/03-category-guidelines.js`

- [ ] **Step 1: attach entrypoint 추가**

`refreshCategoryGuidelines()` 끝부분에서 아래 순서로 호출한다.

```js
attachCategoryGuidelineHandlers({
    listEl,
    expandedPanel,
    filledChip,
});
```

- [ ] **Step 2: toolbar handler 분리**

`attachCategoryToolbarHandlers()`는 `_toolbarBound` 가드를 유지하고 enable toggle, search input, resize handler를 한 번만 연결한다.

- [ ] **Step 3: card click helper 분리**

`attachCategoryCardHandlers(listEl)`와 `onCategoryCardClick(card)`를 추가한다. 빠른 연속 클릭으로 재렌더가 겹치지 않도록 `categoriesTab._categoryExpandLock`을 짧게 걸고 `setTimeout(..., 0)`에서 해제한다.

- [ ] **Step 4: expanded panel helper 분리**

`attachCategoryExpandPanelHandlers(expandedPanel, listEl, filledChip)`와 `commitCategoryGuidelineEdit(ta, expandedPanel, listEl, filledChip)`를 추가한다. 기존 400ms debounce, blur flush, `registerSettingsCommit`/`unregisterSettingsCommit`, chip/token meter 갱신을 유지한다.

- [ ] **Step 5: GREEN 확인**

Run: `npm test`

Expected: category 구조 테스트 포함 전체 통과.

### Task 3: v0.8.6 문서/버전/빌드

**Files:**
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/known-issues.md`
- Generated: `cat-tool-chat.user.js`

- [ ] **Step 1: version bump**

`0.8.5`를 `0.8.6`으로 올린다.

- [ ] **Step 2: docs update**

`source-navigation.md`와 `section-reference.md`에 v0.8.6 category helper 지도를 추가한다.

- [ ] **Step 3: known issue update**

§20 high severity 행에서 category helper 완료를 반영하고, `§20 L8995–9005` 빠른 클릭 race를 해결됨으로 이동한다.

- [ ] **Step 4: build/verify**

Run:

```powershell
npm run build
npm run verify
```

Expected: 배포 파일 fresh, syntax, source layout tests 통과.

- [ ] **Step 5: commit**

```powershell
git add -- cat-tool-chat.user.js chat/docs/source-navigation.md chat/docs/section-reference.md chat/docs/known-issues.md src/cat-tool-chat/00-userscript-header.js src/cat-tool-chat/01-iife-open.js src/cat-tool-chat/sections/01-constants.js src/cat-tool-chat/sections/20-settings/03-category-guidelines.js tools/source-layout.tests.js chat/docs/plans/2026-05-04-settings-category-system-helper-plan.md
git commit -m "v0.8.6: split category settings handlers"
```

---

## v0.8.7 Task List

### Task 4: system prompt 구조 테스트 추가

**Files:**
- Modify: `tools/source-layout.tests.js`

- [ ] **Step 1: source reader 추가**

`src/cat-tool-chat/sections/20-settings/04-system-prompts.js`를 읽는 `settingsSystemPromptsPath`와 `readSettingsSystemPromptsSource()`를 추가한다.

- [ ] **Step 2: failing structure test 추가**

검증할 helper:
- `attachSystemPromptHandlers`
- `refreshSystemPrompts`
- `selectSystemPromptForEdit`
- `onSettingsCloseClick`
- `onSettingsNewPromptClick`
- `onSettingsSavePromptClick`
- `onSettingsDeletePromptClick`

기대:
- prompt list item click, close/new/save/delete 버튼 click handler가 named helper로 분리된다.
- inline 패턴 `item.addEventListener('click', () => {`, `$('.tw-btn-settings-new', overlay).addEventListener('click', () => {`, `$('.tw-btn-settings-save', overlay).addEventListener('click', () => {`, `$('.tw-btn-settings-delete', overlay).addEventListener('click', async () => {`가 남지 않는다.

- [ ] **Step 3: RED 확인**

Run: `npm test`

Expected: system prompt helper가 없어서 구조 테스트 실패.

### Task 5: system prompt helper 구현

**Files:**
- Modify: `src/cat-tool-chat/sections/20-settings/04-system-prompts.js`

- [ ] **Step 1: refresh 함수 이름 고정**

기존 `refresh()`를 `refreshSystemPrompts()`로 바꾸고, 내부 호출도 모두 새 이름으로 맞춘다.

- [ ] **Step 2: prompt list 선택 helper 분리**

`selectSystemPromptForEdit(id, prompts)`가 `currentEditingId`, `nameInput`, `contentTextarea`, active class를 갱신한다.

- [ ] **Step 3: 버튼 handler 분리**

`attachSystemPromptHandlers()`가 close/new/save/delete 버튼을 연결한다. 각 handler는 기존 동작을 그대로 유지하고 `refreshSystemPrompts()`를 호출한다.

- [ ] **Step 4: GREEN 확인**

Run: `npm test`

Expected: system prompt 구조 테스트 포함 전체 통과.

### Task 6: v0.8.7 문서/버전/빌드

**Files:**
- Modify: `src/cat-tool-chat/00-userscript-header.js`
- Modify: `src/cat-tool-chat/01-iife-open.js`
- Modify: `src/cat-tool-chat/sections/01-constants.js`
- Modify: `chat/docs/source-navigation.md`
- Modify: `chat/docs/section-reference.md`
- Modify: `chat/docs/known-issues.md`
- Generated: `cat-tool-chat.user.js`

- [ ] **Step 1: version bump**

`0.8.6`을 `0.8.7`로 올린다.

- [ ] **Step 2: docs update**

`source-navigation.md`와 `section-reference.md`에 v0.8.7 system prompt helper 지도를 추가한다.

- [ ] **Step 3: known issue update**

§20 high severity 행을 제거하거나 남은 §20 이슈를 더 좁은 항목으로 재작성하고, 해결됨에 v0.8.7 행을 추가한다.

- [ ] **Step 4: build/final verify**

Run:

```powershell
npm run build
npm run verify
npm run test:local
git diff --check -- .
```

Expected: 모든 검증 통과. ignored local regression의 version assertion이 깨지면 `tests/`의 로컬 expectation만 `0.8.7`로 맞춘다.

- [ ] **Step 5: completed archive + commit**

작업 완료 뒤 이 계획 문서를 `chat/docs/plans/completed/`로 이동한다.

```powershell
git mv -- chat/docs/plans/2026-05-04-settings-category-system-helper-plan.md chat/docs/plans/completed/2026-05-04-settings-category-system-helper-plan.md
git add -- cat-tool-chat.user.js chat/docs/source-navigation.md chat/docs/section-reference.md chat/docs/known-issues.md chat/docs/plans/completed/2026-05-04-settings-category-system-helper-plan.md src/cat-tool-chat/00-userscript-header.js src/cat-tool-chat/01-iife-open.js src/cat-tool-chat/sections/01-constants.js src/cat-tool-chat/sections/20-settings/04-system-prompts.js tools/source-layout.tests.js
git commit -m "v0.8.7: split system prompt settings handlers"
```

---

## Final Push

- [ ] **Step 1: fetch and status**

Run:

```powershell
git fetch origin
git status --short --branch
```

Expected: local `main` has the two new commits and no unexpected unstaged tracked edits.

- [ ] **Step 2: push**

Run:

```powershell
git push origin main
git rev-parse HEAD
git rev-parse origin/main
git status --short --branch
```

Expected: `HEAD` and `origin/main` match.
