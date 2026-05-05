# Shortcuts Stage 1 Hotkey Router Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans or follow this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `cat-tool-shortcuts`의 keydown 처리부를 명명된 라우터 함수로 나누고 `src/shared/hotkeys.js`를 실제 조립에 연결한다.

**Architecture:** `shared/hotkeys.js`는 낮은 수준의 키 판정과 이벤트 소비만 담당한다. `Alt+1`처럼 선택 상태에 따라 기능이 달라지는 업무 규칙은 `src/cat-tool-shortcuts/10-main.js`에 남긴다. listener는 capture-phase에 유지하되, 내부 로직은 `handleCtrlEnterSaveShortcut()`, `handleAltShortcut()`, `runNumberShortcut()`으로 위임한다.

**Tech Stack:** Tampermonkey userscript, plain JavaScript, manifest-based build chunks, Node test runner

---

## Files

| File | Change |
|---|---|
| `tools/userscript-standards.tests.js` | Stage 1 구조 테스트 추가 |
| `src/cat-tool-shortcuts/manifest.json` | `../shared/hotkeys.js` 추가 |
| `src/cat-tool-shortcuts/00-userscript-header.js` | `@version 6.7` |
| `src/cat-tool-shortcuts/10-main.js` | `SCRIPT_VERSION = '6.7'`, keydown router 분리 |
| `cat-tool-shortcuts.user.js` | `npm run build` 결과 |
| `docs/scripts-inventory.md` | `hotkeys.js` 적용 상태 갱신 |
| `src/shared/README.md` | `cat-tool-shortcuts` hotkeys 적용 예시 갱신 |
| `docs/plans/2026-05-05-shortcuts-structure-master-plan.md` | Stage 1 상태 갱신 |

## Status

Completed. `cat-tool-shortcuts` now includes `../shared/hotkeys.js`, delegates capture-phase keydown handlers through named router functions, and keeps shortcut branching policy local.

## Task 1: RED Test

- [x] **Step 1: Add failing structure test**

Add this test to `tools/userscript-standards.tests.js`:

```js
test("cat-tool-shortcuts hotkey router uses shared helper", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-shortcuts");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "10-main.js",
    "99-iife-close.js",
  ]);

  const mainSource = fs.readFileSync(path.join(sourceRoot, "10-main.js"), "utf8");
  assert.match(mainSource, /function\s+handleCtrlEnterSaveShortcut\s*\(\s*event\s*\)/);
  assert.match(mainSource, /function\s+handleAltShortcut\s*\(\s*event\s*\)/);
  assert.match(mainSource, /function\s+runNumberShortcut\s*\(\s*event\s*,\s*num\s*,\s*active\s*,\s*hasSelection\s*\)/);
  assert.match(mainSource, /isAltShiftKey\s*\(\s*event\s*,\s*["']s["']\s*\)/i);
  assert.match(mainSource, /isPlainAltKey\s*\(\s*event\s*,\s*["']h["']\s*\)/i);
  assert.match(mainSource, /consumeShortcut\s*\(\s*event\s*\)/);
  assert.doesNotMatch(mainSource, /e\.preventDefault\(\);\s*e\.stopImmediatePropagation\(\);/);
});
```

- [x] **Step 2: Verify RED**

Run:
```powershell
node --test --test-name-pattern "cat-tool-shortcuts hotkey router" tools\userscript-standards.tests.js
```

Expected:
```text
not ok ... cat-tool-shortcuts hotkey router uses shared helper
```

The failure should be caused by the missing `../shared/hotkeys.js` manifest entry or missing router functions.

## Task 2: GREEN Implementation

- [x] **Step 1: Add shared hotkeys to manifest**

Change `src/cat-tool-shortcuts/manifest.json` to:

```json
{
  "files": [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "10-main.js",
    "99-iife-close.js"
  ]
}
```

- [x] **Step 2: Bump shortcut version**

Change:
- `src/cat-tool-shortcuts/00-userscript-header.js`: `@version 6.7`
- `src/cat-tool-shortcuts/10-main.js`: `const SCRIPT_VERSION = '6.7';`

- [x] **Step 3: Split keydown handlers**

Replace the inline keydown listener bodies with:

```js
  document.addEventListener('keydown', handleCtrlEnterSaveShortcut, true);
  document.addEventListener('keydown', handleAltShortcut, true);
```

Add:

```js
  function handleCtrlEnterSaveShortcut(event) {
    if (!event.ctrlKey || event.key !== 'Enter' || imeFixInProgress) return;
    const active = document.activeElement;
    if (!active || active.tagName !== 'TEXTAREA') return;

    consumeShortcut(event);

    active.blur();
    active.focus();

    const original = active.value;
    const cleaned = original.replace(/ +$/gm, '');
    if (original !== cleaned) {
      setTextareaValue(active, cleaned);
      console.log(`${LOG_PREFIX} 줄 끝 공백 제거 완료`);
    }

    console.log(`${LOG_PREFIX} IME 조합 확정 후 저장 실행`);
    showToast('💾 저장 중...');

    imeFixInProgress = true;
    setTimeout(() => {
      active.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Enter', code: 'Enter', ctrlKey: true, bubbles: true, cancelable: true,
      }));
      imeFixInProgress = false;
    }, 50);
  }
```

Add:

```js
  function handleAltShortcut(event) {
    if (!event.altKey || event.ctrlKey || event.metaKey) return;

    const active = document.activeElement;
    const hasSelection = hasTextSelection();

    if (isAltShiftKey(event, 's')) {
      consumeShortcut(event);
      spellCheckAll();
      return;
    }

    if (event.shiftKey) return;

    if (isPlainAltKey(event, 'h')) {
      consumeShortcut(event);
      initHelpPanel();
      helpPanel.classList.toggle('visible');
      return;
    }

    if (isPlainAltKey(event, 's')) {
      consumeShortcut(event);
      spellCheckCurrent();
      return;
    }

    if (isPlainAltKey(event, 't')) {
      consumeShortcut(event);
      insertNextTag();
      return;
    }

    if (isPlainAltKey(event, '`') || isPlainAltKey(event, '~')) {
      if (!hasSelection) return;
      consumeShortcut(event);
      handleTbAdd();
      return;
    }

    const num = parseInt(event.key, 10);
    if (num >= 1 && num <= 6) runNumberShortcut(event, num, active, hasSelection);
  }
```

Add:

```js
  function runNumberShortcut(event, num, active, hasSelection) {
    consumeShortcut(event);

    if (hasSelection) {
      const selectedText = getSelectedText();
      const isFromTextarea = (active && active.tagName === 'TEXTAREA');

      if (num === 1) {
        triggerGlobalSearch(selectedText, isFromTextarea);
      } else if (DICT_URLS[num]) {
        window.open(DICT_URLS[num] + encodeURIComponent(selectedText), '_blank');
        showToast(`📖 ${DICT_NAMES[num]} 사전: "${selectedText}"`);
        console.log(`${LOG_PREFIX} ${DICT_NAMES[num]} 사전 검색: "${selectedText}"`);
      }
    } else {
      clickCatCheckButton(num);
    }
  }
```

- [x] **Step 4: Run focused test**

Run:
```powershell
node --test --test-name-pattern "cat-tool-shortcuts hotkey router" tools\userscript-standards.tests.js
```

Expected: pass.

## Task 3: Docs And Build

- [x] **Step 1: Update shared docs**

Update:
- `docs/scripts-inventory.md`: `cat-tool-shortcuts` now includes `dom-value.js`, `panel.js`, `hotkeys.js`.
- `src/shared/README.md`: second example mentions low-level hotkey helper is shared while branching policy stays local.

- [x] **Step 2: Build**

Run:
```powershell
npm run build
```

Expected:
```text
Built cat-tool-shortcuts.user.js from src\cat-tool-shortcuts
```

## Task 4: Verification And Commit

- [x] **Step 1: Full verification**

Run:
```powershell
npm run verify
npm run test:local
git diff --check
```

Expected:
- `npm run verify` passes.
- `npm run test:local` passes.
- `git diff --check` reports no whitespace errors.

- [x] **Step 2: Commit**

Run:
```powershell
git add -- cat-tool-shortcuts.user.js docs/plans docs/scripts-inventory.md src/cat-tool-shortcuts src/shared/README.md tools/userscript-standards.tests.js
git commit -m "refactor: split shortcuts hotkey router"
```

Expected:
```text
[main <hash>] refactor: split shortcuts hotkey router
```
