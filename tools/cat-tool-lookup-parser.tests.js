const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const repoRoot = path.resolve(__dirname, "..");
const lookupSourceDir = path.join(repoRoot, "src", "cat-tool-lookup");

function readLookupSource(fileName) {
  return fs.readFileSync(path.join(lookupSourceDir, fileName), "utf8");
}

function createLookupHarness(input, options = {}) {
  const store = new Map(Object.entries(options.initialStorage || {}));
  const toasts = [];
  const elements = {
    "cat-lookup-input": { value: input },
    "cat-lookup-status": { textContent: "" },
    "cat-lookup-count": { textContent: "0" },
    "cat-lookup-preview": { innerHTML: "" },
  };

  const context = vm.createContext({
    console,
    document: {
      activeElement: options.activeElement || null,
      getElementById(id) {
        return elements[id] || null;
      },
      querySelectorAll() {
        return [];
      },
    },
    sessionStorage: options.sessionStorage || {
      getItem(k) {
        return store.has(k) ? store.get(k) : null;
      },
      setItem(k, v) {
        store.set(k, String(v));
      },
    },
    window: {
      catToast(msg) {
        toasts.push(msg);
      },
    },
  });

  vm.runInContext("function setTextareaValue(el, val) { el.value = val; }", context, { filename: "test-harness.js" });
  vm.runInContext(
    fs.readFileSync(path.join(repoRoot, "src", "shared", "tms-dom.js"), "utf8"),
    context,
    { filename: "tms-dom.js" },
  );
  for (const fileName of ["10-main.js", "20-parser.js", "30-storage.js"]) {
    vm.runInContext(readLookupSource(fileName), context, { filename: fileName });
  }
  vm.runInContext("function updatePreview() {}", context, { filename: "test-harness.js" });
  vm.runInContext(readLookupSource("50-actions.js"), context, { filename: "50-actions.js" });

  return { context, elements, store, toasts };
}

test("parseInput keeps rows whose review memo cell is a dash", () => {
  const input = [
    "| No. | Text key | 원문 | 번역문 | 검수 메모 |",
    "| :--- | :--- | :--- | :--- | :--- |",
    "| 1 | album-269_name | 夢幻攝影 | 몽환적인 사진 | - |",
    "| 2 | album-270_name | 球類運動 | 구기 종목 | - |",
  ].join("\n");

  const { context, elements } = createLookupHarness(input);

  vm.runInContext("parseInput()", context);
  const lookupData = JSON.parse(vm.runInContext("JSON.stringify(lookupData)", context));

  assert.deepEqual(lookupData, {
    "夢幻攝影": "몽환적인 사진",
    "球類運動": "구기 종목",
  });
  assert.match(elements["cat-lookup-status"].textContent, /2건 파싱 완료/);
});

test("parseInput recognizes final translation and revision target headers", () => {
  for (const targetHeader of ["최종 번역문", "수정안"]) {
    const input = [
      `| Text key | 원문 | ${targetHeader} |`,
      "| :--- | :--- | :--- |",
      "| album-269_name | 夢幻攝影 | 몽환적인 사진 |",
    ].join("\n");

    const { context, elements } = createLookupHarness(input);

    vm.runInContext("parseInput()", context);
    const lookupData = JSON.parse(vm.runInContext("JSON.stringify(lookupData)", context));

    assert.deepEqual(lookupData, {
      "夢幻攝影": "몽환적인 사진",
    });
    assert.match(elements["cat-lookup-status"].textContent, /1건 파싱 완료/);
  }
});

test("parseInput parses multiline quoted cells with blank lines, leading/trailing newlines, CSV quotes and escaped pipes", () => {
  const input = [
    "아래는 경고 안내문 번역 결과입니다.",
    "",
    "| No. | 원문 (zh-CN) | 번역문 (ko-KR) | 검수 메모 |",
    "| :--- | :--- | :--- | :--- |",
    '| 1 | "\n\n尊敬的馆长：\n系统检测到""异常""操作。\n\n请立即停止。\n" | "\n\n관장님, 안녕하세요.\n시스템에서 ""비정상"" 활동이 감지되었습니다.\n\n즉시 중단해 주세요.\n" | - |',
    '| 2 | 带有 \\| 管道符 | 파이프 \\| 포함 | - |',
    '| 3 | "欢迎光临！"说完他笑了。 | "어서 오세요!" 말하고 그는 웃었다. | - |',
    '| 4 | "Hello" and "World" | "안녕"과 "세계" | - |',
    "",
    "이상입니다.",
  ].join("\n");

  const { context, elements } = createLookupHarness(input);
  vm.runInContext("parseInput()", context);

  const expectedSrc = '\n\n尊敬的馆长：\n系统检测到"异常"操作。\n\n请立即停止。\n';
  const expectedTgt = '\n\n관장님, 안녕하세요.\n시스템에서 "비정상" 활동이 감지되었습니다.\n\n즉시 중단해 주세요.\n';

  const lookupData = JSON.parse(vm.runInContext("JSON.stringify(lookupData)", context));
  assert.equal(lookupData[expectedSrc], expectedTgt);
  assert.equal(lookupData["带有 | 管道符"], "파이프 | 포함");
  assert.equal(lookupData['"欢迎光临！"说完他笑了。'], '"어서 오세요!" 말하고 그는 웃었다.');
  assert.equal(lookupData['"Hello" and "World"'], '"안녕"과 "세계"');

  // TMS DOM origin_string.textContent.trim() strips leading/trailing newlines: normalize() must still match
  const trimmedOrigin = '尊敬的馆长：\n系统检测到"异常"操作。\n\n请立即停止。';
  const found = vm.runInContext(`findTranslation(${JSON.stringify(trimmedOrigin)})`, context);
  assert.equal(found, expectedTgt);

  // convertTranslationForOrigin preserves real newlines cleanly
  const converted = vm.runInContext(
    `convertTranslationForOrigin(${JSON.stringify(found)}, ${JSON.stringify(trimmedOrigin)})`,
    context,
  );
  assert.equal(converted, expectedTgt);
  assert.match(elements["cat-lookup-status"].textContent, /4건 파싱 완료/);
});

test("MUS warning-letter table: mixed single/multiline rows, identical duplicate dedup, and conflicting duplicate protection", () => {
  const input = [
    "| No. | 원문 | 번역문 | 검수 메모 |",
    "| --- | --- | --- | --- |",
    "| 1 | 请您停止违规操作！ | 비정상적인 이용을 중단해 주세요! | - |",
    '| 2 | "\n尊敬的馆长：\n检测到使用第三方软件。\n" | "\n관장님, 안녕하세요.\n비인가 프로그램 사용이 감지되었습니다.\n" | - |',
    "| 3 | 通用提示 | 공통 안내 | - |",
    "| 4 | 通用提示 | 공통 안내 | - |",
    "| 5 | 请您停止违规操作！ | 운영 정책 위반 행위를 중단해 주세요! | - |",
  ].join("\n");

  const { context, elements, toasts } = createLookupHarness(input);
  vm.runInContext("parseInput()", context);

  const lookupData = JSON.parse(vm.runInContext("JSON.stringify(lookupData)", context));
  const conflictData = JSON.parse(vm.runInContext("JSON.stringify(conflictData)", context));

  // Identical duplicate (通用提示) is deduplicated, NOT a conflict
  assert.equal(lookupData["通用提示"], "공통 안내");
  assert.equal(lookupData["\n尊敬的馆长：\n检测到使用第三方软件。\n"], "\n관장님, 안녕하세요.\n비인가 프로그램 사용이 감지되었습니다.\n");

  // Conflicting duplicate (请您停止违规操作！) is excluded from blind source-only matching
  assert.equal(Object.prototype.hasOwnProperty.call(lookupData, "请您停止违规操作！"), false);
  assert.deepEqual(conflictData["请您停止违规操作！"].targets, [
    "비정상적인 이용을 중단해 주세요!",
    "운영 정책 위반 행위를 중단해 주세요!",
  ]);

  const resolved = JSON.parse(vm.runInContext('JSON.stringify(resolveTranslation("请您停止违规操作！"))', context));
  assert.equal(resolved.status, "conflict");
  assert.equal(resolved.targets.length, 2);
  assert.equal(vm.runInContext('findTranslation("请您停止违规操作！")', context), null);

  // No. must NOT be treated as a key
  const keyedCount = vm.runInContext("Object.keys(keyedData).length", context);
  assert.equal(keyedCount, 0);

  assert.match(elements["cat-lookup-status"].textContent, /중복 원문 충돌 1건/);
  assert.equal(String(elements["cat-lookup-count"].textContent), "2");
  assert.ok(toasts.some(t => t.includes("중복 충돌 1건")));
});

test("single-line <br> tables keep backward compatibility for both plain and <br> origins", () => {
  const input = [
    "| 원문 | 번역문 |",
    "| --- | --- |",
    "| 第一行<br><br>第二行 | 첫째 줄<br><br>둘째 줄 |",
  ].join("\n");

  const { context } = createLookupHarness(input);
  vm.runInContext("parseInput()", context);

  const matched = vm.runInContext('findTranslation("第一行\\n\\n第二行")', context);
  assert.equal(matched, "첫째 줄<br><br>둘째 줄");

  const plainConverted = vm.runInContext(
    `convertTranslationForOrigin(${JSON.stringify(matched)}, "第一行\\n\\n第二行")`,
    context,
  );
  assert.equal(plainConverted, "첫째 줄\n\n둘째 줄");

  const brConverted = vm.runInContext(
    `convertTranslationForOrigin(${JSON.stringify(matched)}, "第一行<br><br>第二行")`,
    context,
  );
  assert.equal(brConverted, "첫째 줄<br>\n<br>\n둘째 줄");
});

test("optional key headers disambiguate duplicate sources case-insensitively while No./번호 are ignored", () => {
  for (const keyHeader of ["Text_key", "text_key (ID)", "KEY", "String ID (en)", "源字符串ID"]) {
    const input = [
      `| 번호 | ${keyHeader} | 원문 | 번역문 |`,
      "| --- | --- | --- | --- |",
      "| 1 | MAIL_WARN_1 | 请您停止违规操作！ | 비인가 프로그램 사용 중단 안내 |",
      "| 2 | MAIL_WARN_2 | 请您停止违规操作！ | 계정 공유 중단 안내 |",
      "| 3 | MAIL_NORMAL | 正常文本 | 일반 텍스트 |",
    ].join("\n");

    const { context, elements } = createLookupHarness(input);
    vm.runInContext("parseInput()", context);

    // Matching with key + source resolves accurately
    const r1 = JSON.parse(vm.runInContext('JSON.stringify(resolveTranslation("请您停止违规操作！", "MAIL_WARN_1"))', context));
    const r2 = JSON.parse(vm.runInContext('JSON.stringify(resolveTranslation("请您停止违规操作！", "MAIL_WARN_2"))', context));
    assert.deepEqual(r1, { status: "match", translation: "비인가 프로그램 사용 중단 안내", matchedByKey: true });
    assert.deepEqual(r2, { status: "match", translation: "계정 공유 중단 안내", matchedByKey: true });

    // Without key or with unknown key -> still blocked as conflict
    const rNoKey = JSON.parse(vm.runInContext('JSON.stringify(resolveTranslation("请您停止违规操作！", ""))', context));
    const rWrongKey = JSON.parse(vm.runInContext('JSON.stringify(resolveTranslation("请您停止违规操作！", "OTHER_KEY"))', context));
    assert.equal(rNoKey.status, "conflict");
    assert.equal(rWrongKey.status, "conflict");

    // Non-conflicting source still works without key
    assert.equal(vm.runInContext('findTranslation("正常文本")', context), "일반 텍스트");
    assert.equal(String(elements["cat-lookup-count"].textContent), "3");
  }
});

test("duplicate conflict across separate parseInput calls does not silently overwrite", () => {
  const first = "| 원문 | 번역문 |\n| --- | --- |\n| 标题 | 제목 A |";
  const second = "| 원문 | 번역문 |\n| --- | --- |\n| 标题 | 제목 B |";

  const { context, elements } = createLookupHarness(first);
  vm.runInContext("parseInput()", context);
  assert.equal(vm.runInContext('findTranslation("标题")', context), "제목 A");

  elements["cat-lookup-input"].value = second;
  vm.runInContext("parseInput()", context);
  assert.equal(vm.runInContext('findTranslation("标题")', context), null);
  const resolved = JSON.parse(vm.runInContext('JSON.stringify(resolveTranslation("标题"))', context));
  assert.equal(resolved.status, "conflict");
  assert.deepEqual(resolved.targets, ["제목 A", "제목 B"]);
});

test("sessionStorage round-trips v2 state and stays backward-compatible with legacy flat JSON", () => {
  const input = [
    "| Text_key | 원문 | 번역문 |",
    "| --- | --- | --- |",
    "| K1 | 重复源 | 번역 1 |",
    "| K2 | 重复源 | 번역 2 |",
    '| K3 | "\n多行\n\n正文\n" | "\n멀티라인\n\n본문\n" |',
  ].join("\n");

  const first = createLookupHarness(input);
  vm.runInContext("parseInput()", first.context);
  const savedJson = first.store.get("cat-lookup-data");
  assert.ok(savedJson);

  // Restore into a brand new session
  const restored = createLookupHarness("", { initialStorage: { "cat-lookup-data": savedJson } });
  assert.equal(vm.runInContext('findTranslation("重复源", "K1")', restored.context), "번역 1");
  assert.equal(vm.runInContext('findTranslation("重复源", "K2")', restored.context), "번역 2");
  assert.equal(vm.runInContext('resolveTranslation("重复源").status', restored.context), "conflict");
  assert.equal(vm.runInContext('findTranslation("多行\\n\\n正文")', restored.context), "\n멀티라인\n\n본문\n");

  // Restore legacy flat { [src]: tgt } JSON
  const legacyJson = JSON.stringify({ "你好": "안녕하세요", "a<br>b": "가<br>나" });
  const legacy = createLookupHarness("", { initialStorage: { "cat-lookup-data": legacyJson } });
  assert.equal(vm.runInContext('findTranslation("你好")', legacy.context), "안녕하세요");
  assert.equal(vm.runInContext('findTranslation("a\\nb")', legacy.context), "가<br>나");
  assert.equal(vm.runInContext("dataCount", legacy.context), 2);
});

test("insertCurrent (Alt+W) refuses conflicted duplicates with toast and allows keyed disambiguation", () => {
  const input = [
    "| Text_key | 원문 | 번역문 |",
    "| --- | --- | --- |",
    "| K1 | 请您停止违规操作！ | 번역 1 |",
    "| K2 | 请您停止违规操作！ | 번역 2 |",
  ].join("\n");

  function makeMockTextarea(sourceText, rowId) {
    const row = {
      getAttribute(attr) {
        return attr === "id" ? rowId : null;
      },
      querySelector(sel) {
        return sel === ".origin_string" ? { textContent: sourceText } : null;
      },
    };
    return {
      tagName: "TEXTAREA",
      value: "",
      closest(sel) {
        return sel === ".string-item" ? row : null;
      },
    };
  }

  // Case 1: No matching key -> must NOT write, must toast conflict
  const taConflict = makeMockTextarea("请您停止违规操作！", "");
  const h1 = createLookupHarness(input, { activeElement: taConflict });
  vm.runInContext("parseInput()", h1.context);
  h1.toasts.length = 0;
  vm.runInContext("insertCurrent()", h1.context);
  assert.equal(taConflict.value, "");
  assert.ok(h1.toasts.some(t => t.startsWith("⚠️ 중복 원문 충돌")));

  // Case 2: Matching key K2 -> inserts exact keyed translation
  const taKeyed = makeMockTextarea("请您停止违规操作！", "K2");
  const h2 = createLookupHarness(input, { activeElement: taKeyed });
  vm.runInContext("parseInput()", h2.context);
  h2.toasts.length = 0;
  vm.runInContext("insertCurrent()", h2.context);
  assert.equal(taKeyed.value, "번역 2");
  assert.ok(h2.toasts.some(t => t.includes("매칭 삽입 완료")));
});

test("C1: unclosed leading double quote in split dialogue never eats subsequent cells or rows", () => {
  const input = [
    "| 원문 | 번역문 |",
    "| --- | --- |",
    '| "你好 | 「안녕 |',
    '| "再见 | "잘 가 |',
    '| 结尾引号" | 끝따옴표" |',
    '| 正常行 | 정상 행 |',
    '| "\n多行""引号""\n" | "\n멀티라인""따옴표""\n" |',
  ].join("\n");

  const { context, elements } = createLookupHarness(input);
  vm.runInContext("parseInput()", context);

  const lookupData = JSON.parse(vm.runInContext("JSON.stringify(lookupData)", context));
  assert.equal(lookupData['"你好'], '「안녕');
  assert.equal(lookupData['"再见'], '"잘 가');
  assert.equal(lookupData['结尾引号"'], '끝따옴표"');
  assert.equal(lookupData["正常行"], "정상 행");
  assert.equal(lookupData['\n多行"引号"\n'], '\n멀티라인"따옴표"\n');
  assert.match(elements["cat-lookup-status"].textContent, /5건 파싱 완료/);
});

test("C2 & UX1: multi-table layout switching, leading/trailing non-translation tables, short separators, repeated headers, bold headers, and target priority", () => {
  const input = [
    "| 항목 | 건수 |",
    "| - | - |",
    "| 총계 | 3 |",
    "",
    "| **원문** (zh-CN) | **번역문** | __수정안__ | **최종 수정안** (ko-KR) |",
    "| :- | :-: | -: | - |",
    "| 你好 | 초안1 | 수정1 | 최종1 |",
    "| **원문** (zh-CN) | **번역문** | __수정안__ | **최종 수정안** (ko-KR) |",
    "| 再见 | 초안2 | 수정2 | 최종2 |",
    "",
    "| `Text_key` | 번호 | `원문` | 번역문 | 최종 번역문 |",
    "| - | - | - | - | - |",
    "| K_MULTI | 1 | 世界 | 일반세계 | 최종번역세계 |",
    "",
    "| 용어 | 비고 |",
    "| - | - |",
    "| 馆长 | 관장님 |",
  ].join("\n");

  const { context, elements } = createLookupHarness(input);
  vm.runInContext("parseInput()", context);

  const lookupData = JSON.parse(vm.runInContext("JSON.stringify(lookupData)", context));
  assert.deepEqual(lookupData, {
    "你好": "최종1",
    "再见": "최종2",
    "世界": "최종번역세계",
  });
  assert.equal(vm.runInContext('findTranslation("世界", "K_MULTI")', context), "최종번역세계");
  assert.equal(vm.runInContext('findTranslation("총계")', context), null);
  assert.equal(vm.runInContext('findTranslation("馆长")', context), null);
  assert.match(elements["cat-lookup-status"].textContent, /3건 파싱 완료/);
  assert.match(elements["cat-lookup-status"].textContent, /2개 표/);
});

test("UX1: target header priority prefers 최종 수정안 > 최종 번역문 > 수정안 > 번역문 regardless of column order", () => {
  const cases = [
    ["| 원문 | 번역문 | 수정안 | 최종 번역문 | 최종 수정안 |\n| - | - | - | - | - |\n| A | 4 | 3 | 2 | 1 |", "1"],
    ["| 원문 | 최종 수정안 | 번역문 |\n| - | - | - |\n| A | 1 | 4 |", "1"],
    ["| 원문 | 번역문 | 수정안 | 최종 번역문 |\n| - | - | - | - |\n| A | 4 | 3 | 2 |", "2"],
    ["| 원문 | 번역문 | 수정안 |\n| - | - | - |\n| A | 4 | 3 |", "3"],
  ];
  for (const [input, expected] of cases) {
    const { context } = createLookupHarness(input);
    vm.runInContext("parseInput()", context);
    assert.equal(vm.runInContext('findTranslation("A")', context), expected);
  }
});

test("T2: insertCurrent (Alt+W) rejects readOnly and disabled textareas with warning toast", () => {
  const input = "| 원문 | 번역문 |\n| --- | --- |\n| 你好 | 안녕하세요 |";
  for (const flags of [{ readOnly: true, disabled: false }, { readOnly: false, disabled: true }]) {
    const ta = {
      tagName: "TEXTAREA",
      value: "기존값",
      readOnly: flags.readOnly,
      disabled: flags.disabled,
      closest(sel) {
        return sel === ".string-item"
          ? { getAttribute: () => "", querySelector: () => ({ textContent: "你好" }) }
          : null;
      },
    };
    const h = createLookupHarness(input, { activeElement: ta });
    vm.runInContext("parseInput()", h.context);
    h.toasts.length = 0;
    vm.runInContext("insertCurrent()", h.context);
    assert.equal(ta.value, "기존값");
    assert.ok(h.toasts.some(t => t.includes("편집할 수 없는 입력창")));
  }
});

test("T4: convertTranslationForOrigin preserves leading <br>, leading/trailing newlines, and ignores pure DOM edge spaces", () => {
  const { context } = createLookupHarness("");

  // Leading <br> on <br> origin
  assert.equal(
    vm.runInContext('convertTranslationForOrigin("<br>첫째 줄<br><br>둘째 줄", "<br>第一行<br><br>第二行")', context),
    "<br>\n첫째 줄<br>\n<br>\n둘째 줄",
  );

  // Leading & trailing \n preserved when origin is raw
  assert.equal(
    vm.runInContext('convertTranslationForOrigin("\\n첫째 줄<br>둘째 줄\\n", "\\n第一行<br>第二行\\n")', context),
    "\n첫째 줄<br>\n둘째 줄\n",
  );

  // Leading & trailing \n on translation preserved even when origin was trimmed
  assert.equal(
    vm.runInContext('convertTranslationForOrigin("\\n\\n첫째 줄<br>둘째 줄\\n", "第一行<br>第二行")', context),
    "\n\n첫째 줄<br>\n둘째 줄\n",
  );

  // Pure spaces around raw DOM origin do NOT pollute translation
  assert.equal(
    vm.runInContext('convertTranslationForOrigin("첫째 줄<br>둘째 줄", "  第一行<br>第二行  ")', context),
    "첫째 줄<br>\n둘째 줄",
  );
});

test("T5: unescapeCell preserves single quotes and single-line dialogue quotes while unwrapping CSV/multiline quotes", () => {
  const { context } = createLookupHarness("");
  const run = value => vm.runInContext(`unescapeCell(${JSON.stringify(value)})`, context);

  assert.equal(run("'你好'"), "'你好'");
  assert.equal(run('"欢迎光临！"'), '"欢迎光临！"');
  assert.equal(run('"<link=""store?{{X}}"">"'), '<link="store?{{X}}">');
  assert.equal(run('<link=""store?{{X}}"">'), '<link="store?{{X}}">');
  assert.equal(run('"""欢迎光临！"""'), '"欢迎光临！"');
  assert.equal(run('"\n첫째 줄\n둘째 줄\n"'), "\n첫째 줄\n둘째 줄\n");
  assert.equal(run('"\n""인용"" 포함\n"'), '\n"인용" 포함\n');
});

test("T6: keyless conflicting 2nd paste quarantines existing keyedData for the same source", () => {
  const firstKeyed = [
    "| Text_key | 원문 | 번역문 |",
    "| --- | --- | --- |",
    "| K1 | 标题 | 제목 A |",
  ].join("\n");
  const secondKeyless = [
    "| 원문 | 번역문 |",
    "| --- | --- |",
    "| 标题 | 제목 B |",
  ].join("\n");

  const { context, elements } = createLookupHarness(firstKeyed);
  vm.runInContext("parseInput()", context);
  assert.equal(vm.runInContext('findTranslation("标题", "K1")', context), "제목 A");

  // Identical keyless paste should NOT cause conflict
  elements["cat-lookup-input"].value = "| 원문 | 번역문 |\n| --- | --- |\n| 标题 | 제목 A |";
  vm.runInContext("parseInput()", context);
  assert.equal(vm.runInContext('findTranslation("标题", "K1")', context), "제목 A");

  // Conflicting keyless paste MUST quarantine K1 as well
  elements["cat-lookup-input"].value = secondKeyless;
  vm.runInContext("parseInput()", context);
  const rKeyed = JSON.parse(vm.runInContext('JSON.stringify(resolveTranslation("标题", "K1"))', context));
  const rPlain = JSON.parse(vm.runInContext('JSON.stringify(resolveTranslation("标题", ""))', context));
  assert.equal(rKeyed.status, "conflict");
  assert.deepEqual(rKeyed.targets, ["제목 A", "제목 B"]);
  assert.equal(rPlain.status, "conflict");
  assert.equal(vm.runInContext('findTranslation("标题", "K1")', context), null);
  assert.equal(vm.runInContext("dataCount", context), 0);
});

test("UX4: saveToSession returns false on storage error and parseInput appends warning to status", () => {
  const input = "| 원문 | 번역문 |\n| --- | --- |\n| 你好 | 안녕하세요 |";
  const failingStorage = {
    getItem() { return null; },
    setItem() { throw new Error("QuotaExceededError"); },
  };
  const { context, elements } = createLookupHarness(input, { sessionStorage: failingStorage });
  vm.runInContext("parseInput()", context);
  assert.equal(vm.runInContext('findTranslation("你好")', context), "안녕하세요");
  assert.match(elements["cat-lookup-status"].textContent, /1건 파싱 완료/);
  assert.match(elements["cat-lookup-status"].textContent, /세션 저장 실패/);
});
