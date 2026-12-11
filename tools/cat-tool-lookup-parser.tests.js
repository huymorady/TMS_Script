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

function createLookupHarness(input) {
  const elements = {
    "cat-lookup-input": { value: input },
    "cat-lookup-status": { textContent: "" },
    "cat-lookup-count": { textContent: "0" },
    "cat-lookup-preview": { innerHTML: "" },
  };

  const context = vm.createContext({
    console,
    document: {
      getElementById(id) {
        return elements[id] || null;
      },
    },
    sessionStorage: {
      getItem() {
        return null;
      },
      setItem() {},
    },
    window: {},
  });

  for (const fileName of ["10-main.js", "20-parser.js", "30-storage.js"]) {
    vm.runInContext(readLookupSource(fileName), context, { filename: fileName });
  }
  vm.runInContext("function updatePreview() {}", context, { filename: "test-harness.js" });
  vm.runInContext(readLookupSource("50-actions.js"), context, { filename: "50-actions.js" });

  return { context, elements };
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
