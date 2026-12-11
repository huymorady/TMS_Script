const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const repoRoot = path.resolve(__dirname, "..");

function readRepoFile(...parts) {
  return fs.readFileSync(path.join(repoRoot, ...parts), "utf8");
}

function createElement(tag, options = {}) {
  const el = {
    tagName: tag.toUpperCase(),
    classes: new Set(options.classes || []),
    attrs: { ...(options.attrs || {}) },
    textContent: options.textContent ?? "",
    value: options.value ?? "",
    parentElement: null,
    children: [],
    append(...nodes) {
      for (const node of nodes) {
        node.parentElement = el;
        el.children.push(node);
      }
      return el;
    },
    getAttribute(name) {
      return Object.prototype.hasOwnProperty.call(el.attrs, name) ? el.attrs[name] : null;
    },
    matches(selector) {
      return selector.split(",").some((part) => matchesComplex(el, part.trim()));
    },
    closest(selector) {
      let cur = el;
      while (cur) {
        if (cur.matches(selector)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll(selector) {
      const results = [];
      const walk = (node) => {
        for (const child of node.children) {
          if (child.matches(selector)) results.push(child);
          walk(child);
        }
      };
      walk(el);
      return results;
    },
    querySelector(selector) {
      return el.querySelectorAll(selector)[0] || null;
    },
  };
  return el;
}

function matchesSimple(el, token) {
  let rest = token;
  const tagMatch = rest.match(/^[a-zA-Z]+/);
  if (tagMatch) {
    if (el.tagName !== tagMatch[0].toUpperCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  const attrRegex = /\[([^\]=]+)(?:="([^"]*)")?\]/g;
  let attrMatch;
  while ((attrMatch = attrRegex.exec(rest)) !== null) {
    const [, name, expected] = attrMatch;
    const actual = el.getAttribute(name);
    if (expected === undefined ? actual === null : actual !== expected) return false;
  }
  rest = rest.replace(attrRegex, "");
  const classMatches = rest.match(/\.[A-Za-z0-9_-]+/g) || [];
  for (const cls of classMatches) {
    if (!el.classes.has(cls.slice(1))) return false;
  }
  return true;
}

function matchesComplex(el, selector) {
  const parts = selector.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return false;
  if (!matchesSimple(el, parts[parts.length - 1])) return false;
  let cur = el.parentElement;
  for (let i = parts.length - 2; i >= 0; i--) {
    while (cur && !matchesSimple(cur, parts[i])) {
      cur = cur.parentElement;
    }
    if (!cur) return false;
    cur = cur.parentElement;
  }
  return true;
}

function makeSegmentRow({ source, translation, memo = null, includeTranslation = true }) {
  const row = createElement("div", { classes: ["string-item"] });
  if (source != null) {
    row.append(
      createElement("div", {
        classes: ["origin_string"],
        attrs: { "data-type": "origin_string" },
        textContent: source,
      }),
    );
  }
  const infoRow = createElement("div", { classes: ["info-row"] });
  if (includeTranslation) {
    const editContainer = createElement("div", { classes: ["editContainer"] });
    editContainer.append(
      createElement("textarea", {
        classes: ["n-input__textarea-el"],
        attrs: { placeholder: "请输入译文" },
        value: translation ?? "",
      }),
    );
    infoRow.append(editContainer);
  }
  if (memo != null) {
    const note = createElement("div", { classes: ["translation-note"] });
    note.append(
      createElement("textarea", {
        classes: ["n-input__textarea-el"],
        attrs: { placeholder: "给译员或校对人员留言" },
        value: memo,
      }),
    );
    infoRow.append(note);
  }
  row.append(infoRow);
  return row;
}

function createTbHarness(root) {
  const doc = root || createElement("div");
  const context = vm.createContext({
    console,
    document: {
      querySelector: (sel) => doc.querySelector(sel),
      querySelectorAll: (sel) => doc.querySelectorAll(sel),
    },
    window: {},
    setTimeout,
  });

  vm.runInContext(readRepoFile("src", "shared", "tms-dom.js"), context, { filename: "tms-dom.js" });
  for (const file of ["10-main.js", "20-dom-text-utils.js", "70-regex-qa.js"]) {
    vm.runInContext(readRepoFile("src", "cat-tool-tb", file), context, { filename: file });
  }
  return context;
}

test("getSegmentPairs keeps exact row-scoped alignment when row 1 has an open .translation-note memo", () => {
  const root = createElement("div");
  root.append(
    makeSegmentRow({ source: "第一句原文", translation: "첫 번째 번역", memo: "검수 메모: 이 텍스트는 제외되어야 함" }),
    makeSegmentRow({ source: "第二句原文", translation: "두 번째 번역" }),
    makeSegmentRow({ source: "第三句原文", translation: "세 번째 번역" }),
  );

  const ctx = createTbHarness(root);
  const pairs = JSON.parse(
    vm.runInContext(
      "JSON.stringify(getSegmentPairs().map(p => ({ segNum: p.segNum, sourceText: p.sourceText, targetText: p.targetText })))",
      ctx,
    ),
  );

  assert.equal(pairs.length, 3);
  assert.deepEqual(pairs, [
    { segNum: 1, sourceText: "第一句原文", targetText: "첫 번째 번역" },
    { segNum: 2, sourceText: "第二句原文", targetText: "두 번째 번역" },
    { segNum: 3, sourceText: "第三句原文", targetText: "세 번째 번역" },
  ]);
  assert.ok(pairs.every((p) => !p.targetText.includes("검수 메모")));
});

test("getSegmentPairs skips rows with only a .translation-note memo without shifting subsequent rows", () => {
  const root = createElement("div");
  root.append(
    makeSegmentRow({ source: "原文A", translation: "번역A" }),
    makeSegmentRow({ source: "原文B(메모만)", includeTranslation: false, memo: "번역칸 없는 메모" }),
    makeSegmentRow({ source: "原文C", translation: "번역C" }),
  );

  const ctx = createTbHarness(root);
  const pairs = JSON.parse(
    vm.runInContext(
      "JSON.stringify(getSegmentPairs().map(p => ({ segNum: p.segNum, sourceText: p.sourceText, targetText: p.targetText })))",
      ctx,
    ),
  );

  assert.deepEqual(pairs, [
    { segNum: 1, sourceText: "原文A", targetText: "번역A" },
    { segNum: 2, sourceText: "原文C", targetText: "번역C" },
  ]);
});

test("70-regex-qa detects clean matches and core QA rule violations accurately", () => {
  const ctx = createTbHarness();
  const check = (sourceText, targetText) =>
    JSON.parse(
      vm.runInContext(
        `JSON.stringify(collectRegexQaIssuesForSegment({ segNum: 1, sourceText: ${JSON.stringify(sourceText)}, targetText: ${JSON.stringify(targetText)} }))`,
        ctx,
      ),
    );

  // Clean match (number inside tag {0} does not count as mismatched text number)
  assert.deepEqual(check("获得 {0} 金币 100 个。", "총 {0} 골드 100개를 획득했습니다."), []);

  // Untranslated stops further checks
  const untranslated = check("消耗 50 金币。", "   ");
  assert.deepEqual(untranslated.map((i) => i.type), ["미번역"]);

  // Identical source and target
  const identical = check("OK", "OK");
  assert.ok(identical.some((i) => i.type === "원문동일"));

  // Placeholder / tag mismatch
  const tagMismatch = check("<color=red>{0}</color> 攻击", "<color=red>{1}</color> 공격");
  const tagIssue = tagMismatch.find((i) => i.type === "태그 불일치");
  assert.ok(tagIssue, "expected 태그 불일치 issue");
  assert.match(tagIssue.detail, /누락:\s*\{0\}/);
  assert.match(tagIssue.detail, /추가:\s*\{1\}/);

  // Number mismatch
  const numMismatch = check("消耗 100 金币", "50 골드 소모");
  const numIssue = numMismatch.find((i) => i.type === "숫자 불일치");
  assert.ok(numIssue, "expected 숫자 불일치 issue");
  assert.match(numIssue.detail, /"100" 누락/);
  assert.match(numIssue.detail, /"50" 추가됨/);

  // Bracket mismatch
  const bracketMismatch = check("技能（主动）", "스킬 (액티브");
  assert.ok(bracketMismatch.some((i) => i.type === "괄호 불일치"));

  // Newline mismatch
  const newlineMismatch = check("第一行\n第二行", "첫째 줄 둘째 줄");
  assert.ok(newlineMismatch.some((i) => i.type === "줄바꿈 불일치"));

  // Whitespace issues (leading, trailing, consecutive)
  const wsIssues = check("测试文本", " 테스트  텍스트 ");
  const wsTypes = new Set(wsIssues.map((i) => i.type));
  assert.ok(wsTypes.has("앞 공백"));
  assert.ok(wsTypes.has("뒤 공백"));
  assert.ok(wsTypes.has("연속 공백"));

  // Period mismatch
  const periodMismatch = check("完成任务。", "임무 완료");
  assert.ok(periodMismatch.some((i) => i.type === "마침표 불일치"));

  // Repeat Korean characters
  const repeatIssues = check("成功", "성공공");
  assert.ok(repeatIssues.some((i) => i.type === "반복 문자"));

  // Placeholder spacing
  const phSpacing = check("获得 {0} 经验", "{0}경험치 획득");
  assert.ok(phSpacing.some((i) => i.type === "플레이스홀더 공백"));
});

test("runQAChecks ignores noisy .translation-note memo text and reports only real segment issues", () => {
  const root = createElement("div");
  root.append(
    makeSegmentRow({
      source: "获得 {0} 金币。",
      translation: "총 {0} 골드를 획득했습니다.",
      memo: "  (메모 9999 {broken}  ",
    }),
    makeSegmentRow({
      source: "需要 200 钻石",
      translation: "다이아몬드 100개 필요",
    }),
    makeSegmentRow({
      source: "欢迎回来。",
      translation: "돌아오신 것을 환영합니다.",
    }),
  );

  const ctx = createTbHarness(root);
  const issues = JSON.parse(
    vm.runInContext(
      "JSON.stringify(runQAChecks().map(i => ({ segNum: i.segNum, type: i.type, detail: i.detail })))",
      ctx,
    ),
  );

  assert.equal(issues.length, 1);
  assert.equal(issues[0].segNum, 2);
  assert.equal(issues[0].type, "숫자 불일치");
});

test("shortcuts insertTextAtCursor uses setTextareaValue and preserves cursor position", () => {
  const events = [];
  const textarea = {
    tagName: "TEXTAREA",
    value: "안녕 세상",
    selectionStart: 3,
    selectionEnd: 3,
    setSelectionRange(start, end) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
    dispatchEvent(evt) {
      events.push(evt.type);
    },
  };
  let setterUsed = false;
  const ctx = vm.createContext({
    console: { log() {} },
    document: { activeElement: textarea },
    window: {
      HTMLTextAreaElement: { prototype: {} },
      Event: class Event {
        constructor(type, opts) {
          this.type = type;
          this.bubbles = Boolean(opts?.bubbles);
        }
      },
    },
  });
  Object.defineProperty(ctx.window.HTMLTextAreaElement.prototype, "value", {
    configurable: true,
    set(val) {
      setterUsed = true;
      this.value = val;
    },
  });

  vm.runInContext(readRepoFile("src", "shared", "dom-value.js"), ctx, { filename: "dom-value.js" });
  vm.runInContext(readRepoFile("src", "shared", "tms-dom.js"), ctx, { filename: "tms-dom.js" });
  vm.runInContext(readRepoFile("src", "cat-tool-shortcuts", "10-main.js"), ctx, { filename: "10-main.js" });

  vm.runInContext('insertTextAtCursor("{0}")', ctx);

  assert.equal(setterUsed, true);
  assert.equal(textarea.value, "안녕 {0}세상");
  assert.equal(textarea.selectionStart, 6);
  assert.equal(textarea.selectionEnd, 6);
  assert.deepEqual(events, ["input"]);
});

test("spellCheckAll excludes .translation-note memo textareas in both shortcuts and cat-nara-review", () => {
  for (const spellerPath of [
    ["src", "cat-tool-shortcuts", "70-speller.js"],
    ["src", "cat-nara-review", "40-tms-speller.js"],
  ]) {
    // Mode 1: standard .string-item rows with an open .translation-note memo
    const rowRoot = createElement("div");
    rowRoot.append(
      makeSegmentRow({ source: "原文1", translation: "첫 번째 번역", memo: "메모1 제외" }),
      makeSegmentRow({ source: "原文2", translation: "두 번째 번역" }),
    );
    const copiedRowTexts = [];
    const rowCtx = vm.createContext({
      console: { log() {} },
      document: {
        querySelector: (sel) => rowRoot.querySelector(sel),
        querySelectorAll: (sel) => rowRoot.querySelectorAll(sel),
      },
      SEL: { TEXTAREA: "textarea.n-input__textarea-el" },
      LOG_PREFIX: "[test]",
      copyForSpellCheck(text) {
        copiedRowTexts.push(text);
      },
    });
    vm.runInContext(readRepoFile("src", "shared", "tms-dom.js"), rowCtx, { filename: "tms-dom.js" });
    vm.runInContext(readRepoFile(...spellerPath), rowCtx, { filename: spellerPath.join("/") });
    // Override copyForSpellCheck after loading speller chunk so we capture the combined text synchronously
    rowCtx.copyForSpellCheck = (text) => copiedRowTexts.push(text);
    vm.runInContext("spellCheckAll()", rowCtx);
    assert.deepEqual(copiedRowTexts, ["첫 번째 번역\n두 번째 번역"], `${spellerPath.join("/")} row mode`);

    // Mode 2: fallback without .string-item rows still excludes .translation-note memo textareas
    const fallbackRoot = createElement("div");
    const memoWrap = createElement("div", { classes: ["translation-note"] });
    memoWrap.append(createElement("textarea", { classes: ["n-input__textarea-el"], value: "폴백 메모 제외" }));
    fallbackRoot.append(
      createElement("textarea", { classes: ["n-input__textarea-el"], value: "폴백 번역 1" }),
      memoWrap,
      createElement("textarea", { classes: ["n-input__textarea-el"], value: "폴백 번역 2" }),
    );
    const copiedFallbackTexts = [];
    const fallbackCtx = vm.createContext({
      console: { log() {} },
      document: {
        querySelector: (sel) => fallbackRoot.querySelector(sel),
        querySelectorAll: (sel) => fallbackRoot.querySelectorAll(sel),
      },
      SEL: { TEXTAREA: "textarea.n-input__textarea-el" },
      LOG_PREFIX: "[test]",
    });
    vm.runInContext(readRepoFile("src", "shared", "tms-dom.js"), fallbackCtx, { filename: "tms-dom.js" });
    vm.runInContext(readRepoFile(...spellerPath), fallbackCtx, { filename: spellerPath.join("/") });
    fallbackCtx.copyForSpellCheck = (text) => copiedFallbackTexts.push(text);
    vm.runInContext("spellCheckAll()", fallbackCtx);
    assert.deepEqual(copiedFallbackTexts, ["폴백 번역 1\n폴백 번역 2"], `${spellerPath.join("/")} fallback mode`);
  }
});
