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

function makeSegmentRow({ source, translation, memo = null, includeTranslation = true, tbSpans = [] }) {
  const row = createElement("div", { classes: ["string-item"] });
  if (source != null) {
    const origin = createElement("div", {
      classes: ["origin_string"],
      attrs: { "data-type": "origin_string" },
      textContent: source,
    });
    for (const spanSpec of tbSpans) {
      origin.append(
        createElement("span", {
          classes: ["vb"],
          attrs: { "data-tooltip": spanSpec.tooltip },
          textContent: spanSpec.text,
        }),
      );
    }
    row.append(origin);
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

function createTbHarness(root, options = {}) {
  const doc = root || createElement("div");
  const byId = options.byId || {};
  const context = vm.createContext({
    console: options.console || console,
    document: {
      querySelector: (sel) => doc.querySelector(sel),
      querySelectorAll: (sel) => doc.querySelectorAll(sel),
      getElementById: (id) => byId[id] || null,
    },
    window: options.window || {},
    setTimeout: options.setTimeout || setTimeout,
    copyTextToClipboard: options.copyTextToClipboard || (async () => true),
  });

  vm.runInContext(readRepoFile("src", "shared", "html.js"), context, { filename: "html.js" });
  vm.runInContext(readRepoFile("src", "shared", "tms-dom.js"), context, { filename: "tms-dom.js" });
  for (const file of [
    "10-main.js",
    "20-dom-text-utils.js",
    "60-tb-list-validation.js",
    "70-regex-qa.js",
    "90-clipboard.js",
  ]) {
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

  // Repeat Korean characters (3+ identical syllables or space-separated repeated words)
  const repeatIssues = check("成功", "성공공공");
  assert.ok(repeatIssues.some((i) => i.type === "반복 문자"));

  // Placeholder spacing (broken space inside placeholder)
  const phSpacing = check("获得 {0} 经验", "{ 0 } 경험치 획득");
  assert.ok(phSpacing.some((i) => i.type === "플레이스홀더 공백"));
});

test("Bug #1 & #2: slash multi-candidate TB terms, tooltip trim, per-segment dedup, and row-scoped extraction", async () => {
  const root = createElement("div");
  const orphanOrigin = createElement("div", {
    classes: ["origin_string"],
    attrs: { "data-type": "origin_string" },
    textContent: "孤立",
  });
  orphanOrigin.append(
    createElement("span", { classes: ["vb"], attrs: { "data-tooltip": "고립용어" }, textContent: "孤立" }),
  );
  root.append(
    orphanOrigin,
    makeSegmentRow({
      source: "随机奖励",
      translation: "무작위 보상",
      tbSpans: [{ text: " 随机 ", tooltip: " 무작위 / 랜덤 " }],
    }),
    makeSegmentRow({
      source: "随机道具",
      translation: "랜덤 아이템",
      tbSpans: [{ text: "随机", tooltip: "무작위/랜덤" }],
    }),
    makeSegmentRow({
      source: "随机随机随机",
      translation: "임의의 보상",
      tbSpans: [
        { text: " 随机 ", tooltip: " 무작위/랜덤 " },
        { text: "随机", tooltip: "무작위/랜덤" },
        { text: "随机", tooltip: " 무작위/랜덤" },
      ],
    }),
  );

  const copied = [];
  const toasts = [];
  const statusEl = { textContent: "" };
  let copyResult = true;
  const ctx = createTbHarness(root, {
    byId: { "cat-tb-status": statusEl },
    window: { catToast: (msg) => toasts.push(msg) },
    setTimeout: () => 0,
    copyTextToClipboard: async (text) => {
      copied.push(text);
      return copyResult;
    },
  });

  // extractTbTerms trims source/tooltip and excludes orphan spans outside valid .string-item rows
  const terms = JSON.parse(vm.runInContext("JSON.stringify(extractTbTerms())", ctx));
  assert.deepEqual(terms, { 随机: "무작위/랜덤" });

  // Seg 1 ("무작위") & Seg 2 ("랜덤") pass; Seg 3 has 3 identical spans but produces only 1 deduplicated issue
  const issues = vm.runInContext("collectValidationIssues()", ctx);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].segNum, 3);
  assert.equal(issues[0].source, "随机");
  assert.equal(issues[0].expectedTarget, "무작위/랜덤");

  // Rendered table row includes multi-candidate tooltip
  const html = vm.runInContext("renderValidationIssues(collectValidationIssues())", ctx);
  assert.match(html, /첫 후보 &quot;무작위&quot; 복사/);

  // Clicking missing row copies first candidate ("무작위"), NOT "무작위/랜덤"
  const fakeRow = { classList: { add() {}, remove() {} } };
  const fakeIssue = {
    ...issues[0],
    originEl: { scrollIntoView() {} },
    textarea: { focus() {}, click() {} },
  };
  ctx.__row = fakeRow;
  ctx.__issue = fakeIssue;
  const ok = await vm.runInContext("handleValidationIssueClick(__row, __issue)", ctx);
  assert.equal(ok, true);
  assert.deepEqual(copied, ["무작위"]);
  assert.match(statusEl.textContent, /✅ "무작위" 클립보드에 복사됨 \(후보: 무작위 \/ 랜덤\)/);
  assert.match(toasts[0], /무작위 \/ 랜덤/);

  // Bug #9 caller check: when copy fails, show failure feedback instead of fake success
  copyResult = false;
  const fail = await vm.runInContext("handleValidationIssueClick(__row, __issue)", ctx);
  assert.equal(fail, false);
  assert.match(statusEl.textContent, /❌ "무작위" 클립보드 복사 실패/);
  assert.match(toasts[1], /❌ 복사 실패/);
});

test("Bug #3, #4, #5, #6: TAG_ORDER, numbers across tags & commas, single 「」/『』, zero KR false positives", () => {
  const ctx = createTbHarness();
  const check = (sourceText, targetText) =>
    JSON.parse(
      vm.runInContext(
        `JSON.stringify(collectRegexQaIssuesForSegment({ segNum: 1, sourceText: ${JSON.stringify(sourceText)}, targetText: ${JSON.stringify(targetText)} }))`,
        ctx,
      ),
    );

  // Bug #3: extractTags keeps document order and detects swapped tags as TAG_ORDER
  const rawTags = JSON.parse(vm.runInContext('JSON.stringify(extractTags("<color=red>文本</color>"))', ctx));
  assert.deepEqual(rawTags, ["<color=red>", "</color>"]);
  const tagOrder = check("<color=red>文本</color>", "</color>텍스트<color=red>");
  assert.deepEqual(tagOrder.map((i) => i.type), ["태그 순서"]);

  // Bug #4: stripTags separates numbers across tags/literal \n, and normalizes thousands commas
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(extractNumbers("5<br>10"))', ctx)), ["10", "5"]);
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(extractNumbers("5\\\\n10"))', ctx)), ["10", "5"]);
  assert.deepEqual(check("获得5<br>10个", "5<br>10개 획득"), []);
  assert.deepEqual(check("消耗1,000金币", "1000 골드 소모"), []);
  assert.deepEqual(check("奖励1234567.5金币", "보상 1,234,567.5 골드"), []);
  assert.deepEqual(JSON.parse(vm.runInContext('JSON.stringify(extractNumbers("1,2"))', ctx)), ["1", "2"]);

  // Bug #5: 「」 and 『』 report a single 따옴표 불일치 issue (no duplicate 괄호 불일치)
  const cornerSingle = check("测试", "「테스트");
  assert.deepEqual(cornerSingle.map((i) => i.type), ["따옴표 불일치"]);
  const cornerDouble = check("测试", "『테스트");
  assert.deepEqual(cornerDouble.map((i) => i.type), ["따옴표 불일치"]);

  // Bug #6a: CN->KR natural placeholder spacing (including %@ / %1$@) has 0 false positives
  assert.deepEqual(check("获得{0}金币", "골드 {0}개 획득"), []);
  assert.deepEqual(check("获得 {0} 经验", "{0}경험치 획득"), []);
  assert.deepEqual(check("获得%@和%1$@", "%@ 및 %1$@ 획득"), []);

  // Bug #6a: broken spaces inside placeholders & full-width space adjacent to placeholders ARE caught
  const brokenBraces = check("获得{0}和{1}", "골드 { 0 }과 {1 } 획득");
  const phIssues = brokenBraces.filter((i) => i.type === "플레이스홀더 공백");
  assert.equal(phIssues.length, 2);
  assert.equal("골드 { 0 }과 {1 } 획득".slice(phIssues[0].selectStart, phIssues[0].selectEnd), "{ 0 }");
  assert.equal("골드 { 0 }과 {1 } 획득".slice(phIssues[1].selectStart, phIssues[1].selectEnd), "{1 }");

  const brokenObjC = check("获得%1$@和%@", "골드 %1$ @ 및 % @ 획득");
  assert.equal(brokenObjC.filter((i) => i.type === "플레이스홀더 공백").length, 2);

  const fullWidthPh = check("获得%1$@", "골드\u3000%1$@ 획득");
  assert.equal(fullWidthPh.filter((i) => i.type === "플레이스홀더 공백").length, 1);

  // Bug #6b: natural Korean words do NOT false-positive on repeat characters
  assert.deepEqual(check("测试", "단단한 각각의 수수료가 반짝반짝 빛난다"), []);
  const tripleRepeat = check("测试", "가가가 테스트");
  assert.equal(tripleRepeat.length, 1);
  assert.equal(tripleRepeat[0].type, "반복 문자");
  assert.equal("가가가 테스트".slice(tripleRepeat[0].selectStart, tripleRepeat[0].selectEnd), "가가가");

  const wordRepeat = check("测试", "최대 공격력 공격력 증가");
  assert.equal(wordRepeat.length, 1);
  assert.equal(wordRepeat[0].type, "반복 문자");
  assert.equal("최대 공격력 공격력 증가".slice(wordRepeat[0].selectStart, wordRepeat[0].selectEnd), "공격력 공격력");

  // Bug #6c: ellipsis endings (…… vs ...) do NOT false-positive on 마침표 불일치
  assert.deepEqual(check("真的吗……", "정말인가요..."), []);
  assert.deepEqual(check("真的吗...", "정말인가요……"), []);
  assert.deepEqual(check("真的吗……", "정말인가요…"), []);
  assert.deepEqual(check("完成任务。", "임무 완료").map((i) => i.type), ["마침표 불일치"]);
});

test("TSV copy hygiene sanitizes newlines/tabs and reports copy failure honestly", async () => {
  const root = createElement("div");
  root.append(
    makeSegmentRow({
      source: "词条",
      translation: "누락",
      tbSpans: [{ text: "词\t条\n1", tooltip: "용어\r\n번역\t값" }],
    }),
  );

  const copied = [];
  const statusEl = { textContent: "" };
  let copyOk = true;
  const ctx = createTbHarness(root, {
    byId: { "cat-tb-status": statusEl },
    copyTextToClipboard: async (text) => {
      copied.push(text);
      return copyOk;
    },
  });

  const ok = await vm.runInContext("copyList()", ctx);
  assert.equal(ok, true);
  assert.equal(copied[0], "원문\tTB 번역어\n词 条 1\t용어 번역 값\n");
  assert.match(statusEl.textContent, /✅ 1건 클립보드에 복사되었습니다/);

  copyOk = false;
  const failed = await vm.runInContext("copyList()", ctx);
  assert.equal(failed, false);
  assert.equal(statusEl.textContent, "❌ 클립보드 복사 실패");
});

test("Bug #7: shared/hotkeys supports Korean IME via event.code and rejects event.repeat", () => {
  const ctx = vm.createContext({});
  vm.runInContext(readRepoFile("src", "shared", "hotkeys.js"), ctx, { filename: "hotkeys.js" });

  assert.equal(ctx.isPlainAltKey({ altKey: true, key: "b", code: "KeyB", repeat: false }, "b"), true);
  assert.equal(ctx.isPlainAltKey({ altKey: true, key: "ㅠ", code: "KeyB", repeat: false }, "b"), true);
  assert.equal(ctx.isPlainAltKey({ altKey: true, key: "Process", code: "KeyB", repeat: false }, "b"), true);
  assert.equal(ctx.isPlainAltKey({ altKey: true, key: "b", code: "KeyB", repeat: true }, "b"), false);
  assert.equal(ctx.isPlainAltKey({ altKey: true, shiftKey: true, key: "b", code: "KeyB" }, "b"), false);
  assert.equal(ctx.isPlainAltKey({ altKey: true, ctrlKey: true, key: "b", code: "KeyB" }, "b"), false);
  assert.equal(ctx.isPlainAltKey({ altKey: true, metaKey: true, key: "b", code: "KeyB" }, "b"), false);

  assert.equal(ctx.isAltShiftKey({ altKey: true, shiftKey: true, key: "ㄴ", code: "KeyS", repeat: false }, "s"), true);
  assert.equal(ctx.isAltShiftKey({ altKey: true, shiftKey: true, key: "S", code: "KeyS", repeat: true }, "s"), false);
});

test("Bug #8: shared/panel ignores non-left clicks, clamps to viewport, and suppresses post-drag title click", () => {
  const docListeners = new Map();
  const handleListeners = { capture: new Map(), bubble: new Map() };
  const doc = {
    addEventListener(type, fn) {
      docListeners.set(type, fn);
    },
    removeEventListener(type) {
      docListeners.delete(type);
    },
  };
  const handleEl = {
    addEventListener(type, fn, capture = false) {
      handleListeners[capture ? "capture" : "bubble"].set(type, fn);
    },
    removeEventListener(type, _fn, capture = false) {
      handleListeners[capture ? "capture" : "bubble"].delete(type);
    },
  };
  const panelEl = {
    style: { left: "20px", top: "60px", right: "20px", transform: "translate(-50%, -50%)" },
    getBoundingClientRect: () => ({ left: 100, top: 100, width: 400, height: 300 }),
  };

  const ctx = vm.createContext({
    document: doc,
    window: { innerWidth: 800, innerHeight: 600 },
    setTimeout: () => 0,
  });
  vm.runInContext(readRepoFile("src", "shared", "panel.js"), ctx, { filename: "panel.js" });
  ctx.makeDraggable(handleEl, panelEl);

  const onMouseDown = handleListeners.bubble.get("mousedown");
  const onClickCapture = handleListeners.capture.get("click");

  // Non-left mouse button is ignored
  onMouseDown({ button: 2, clientX: 120, clientY: 120, target: {}, preventDefault() {} });
  assert.equal(docListeners.has("mousemove"), false);

  // Small click (<=3px) does NOT move panel or suppress subsequent title click
  onMouseDown({ button: 0, clientX: 120, clientY: 120, target: {}, preventDefault() {} });
  docListeners.get("mousemove")({ clientX: 122, clientY: 121 });
  docListeners.get("mouseup")({});
  let clickStopped = false;
  onClickCapture({ preventDefault() {}, stopPropagation() { clickStopped = true; } });
  assert.equal(clickStopped, false);
  assert.equal(panelEl.style.left, "20px");

  // Real drag (>3px) clamps within viewport bounds and suppresses immediate click
  onMouseDown({ button: 0, clientX: 120, clientY: 120, target: {}, preventDefault() {} });
  docListeners.get("mousemove")({ clientX: 2000, clientY: 2000 });
  assert.equal(panelEl.style.left, "400px"); // 800 - 400
  assert.equal(panelEl.style.top, "560px");  // 600 - min(300, 40)
  docListeners.get("mousemove")({ clientX: -500, clientY: -500 });
  assert.equal(panelEl.style.left, "0px");
  assert.equal(panelEl.style.top, "0px");
  docListeners.get("mouseup")({});

  onClickCapture({ preventDefault() {}, stopPropagation() { clickStopped = true; } });
  assert.equal(clickStopped, true);
});

test("Bug #9: shared/clipboard falls back to execCommand when navigator.clipboard.writeText rejects", async () => {
  let execResult = true;
  const fallbackValues = [];
  const createCtx = (writeRejects) => {
    const ctx = vm.createContext({
      navigator: {
        clipboard: {
          async writeText(val) {
            if (writeRejects) throw new Error("NotAllowedError");
            fallbackValues.push(`api:${val}`);
          },
        },
      },
      document: {
        body: {
          appendChild() {},
        },
        createElement() {
          return {
            value: "",
            style: {},
            setAttribute() {},
            focus() {},
            select() {
              fallbackValues.push(`fallback:${this.value}`);
            },
            remove() {},
          };
        },
        execCommand() {
          return execResult;
        },
      },
    });
    vm.runInContext(readRepoFile("src", "shared", "clipboard.js"), ctx, { filename: "clipboard.js" });
    return ctx;
  };

  // Fallback succeeds on rejection
  const ctxOk = createCtx(true);
  assert.equal(await ctxOk.copyTextToClipboard("테스트"), true);
  assert.deepEqual(fallbackValues, ["fallback:테스트"]);

  // Fallback failure returns false honestly
  execResult = false;
  const ctxFail = createCtx(true);
  assert.equal(await ctxFail.copyTextToClipboard("실패"), false);
});

test("Option A: built cat-tool-tb.user.js v6.0 contains zero AI check or prefix_prompt_tran code", () => {
  const built = readRepoFile("cat-tool-tb.user.js");
  assert.match(built, /^\/\/ @version\s+6\.0$/m);
  assert.match(built, /const SCRIPT_VERSION = '6\.0';/);
  assert.doesNotMatch(built, /prefix_prompt_tran/);
  assert.doesNotMatch(built, /aiQAState|runAICheck|QA_REPORT_MARKER|showRecoveryUI|setupModelDropdown|cat-tb-ai-run/);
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
  vm.runInContext(readRepoFile("src", "cat-nara-review", "shortcuts", "10-main.js"), ctx, { filename: "10-main.js" });

  vm.runInContext('insertTextAtCursor("{0}")', ctx);

  assert.equal(setterUsed, true);
  assert.equal(textarea.value, "안녕 {0}세상");
  assert.equal(textarea.selectionStart, 6);
  assert.equal(textarea.selectionEnd, 6);
  assert.deepEqual(events, ["input"]);
});

test("spellCheckAll excludes .translation-note memo textareas in cat-nara-review", () => {
  for (const spellerPath of [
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
