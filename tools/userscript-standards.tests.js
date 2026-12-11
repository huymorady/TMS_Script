const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const repoRoot = path.resolve(__dirname, "..");
const inventoryPath = path.join(repoRoot, "docs", "scripts-inventory.md");
const packagePath = path.join(repoRoot, "package.json");
const syntaxCheckerPath = path.join(repoRoot, "tools", "check-userscript-syntax.js");
const {
  getBuildTargets,
  checkFreshnessTargets,
} = require("./build-userscript.js");
const {
  collectSyntaxTargets,
} = require("./check-userscript-syntax.js");

const USERSCRIPTS = [
  { file: "cat-nara-review.user.js", match: "https://nara-speller.co.kr/*", runAt: "document-idle" },
  { file: "cat-tool-chat.user.js", match: "https://tms.skyunion.net/*", runAt: "document-end" },
  { file: "cat-tool-lookup.user.js", match: "https://tms.skyunion.net/*", runAt: "document-idle" },
  { file: "cat-tool-shortcuts.user.js", match: "https://tms.skyunion.net/*", runAt: "document-start" },
  { file: "cat-tool-tb.user.js", match: "https://tms.skyunion.net/*", runAt: "document-idle" },
  { file: "nara-speller-auto.user.js", match: "https://nara-speller.co.kr/*", runAt: "document-idle" },
  { file: "tms-api-logger-debug.user.js", match: "https://tms.skyunion.net/*", runAt: "document-start" },
];

const HEADER_ORDER = [
  "name",
  "namespace",
  "version",
  "description",
  "match",
  "updateURL",
  "downloadURL",
  "run-at",
  "grant",
];

function read(file) {
  return fs.readFileSync(path.join(repoRoot, file), "utf8");
}

function countFunctionLines(source, name) {
  const lines = source.split(/\r?\n/);
  const startIndex = lines.findIndex((line) =>
    new RegExp(`^  (?:async\\s+)?function\\s+${name}\\s*\\(`).test(line),
  );
  assert.notEqual(startIndex, -1, `${name} function exists`);

  for (let i = startIndex + 1; i < lines.length; i++) {
    if (/^  (?:async\s+)?function\s+[A-Za-z0-9_$]+\s*\(/.test(lines[i])
      || /^  const\s+aiQAState\s*=/.test(lines[i])) {
      return i - startIndex;
    }
  }
  return lines.length - startIndex;
}

function parseHeader(file) {
  const source = read(file);
  const headerEnd = source.indexOf("// ==/UserScript==");
  assert.notEqual(headerEnd, -1, `${file} must have a userscript header`);

  const lines = source.slice(0, headerEnd).split(/\r?\n/);
  const entries = [];
  for (const line of lines) {
    const match = line.match(/^\/\/ @(\S+)\s+(.*)$/);
    if (match) entries.push([match[1], match[2].trim()]);
  }
  return {
    source,
    entries,
    meta: Object.fromEntries(entries),
  };
}

test("root userscript headers follow one metadata standard", () => {
  for (const script of USERSCRIPTS) {
    const { entries, meta } = parseHeader(script.file);
    if (script.file === 'cat-nara-review.user.js') {
      assert.equal(meta.namespace, "https://github.com/huymorady/TMS_Script", `${script.file} namespace`);
      assert.deepEqual(entries.filter(([k]) => k === 'match').map(([,v]) => v), ['https://tms.skyunion.net/*', 'https://nara-speller.co.kr/*']);
      assert.equal(meta.updateURL, `https://raw.githubusercontent.com/huymorady/TMS_Script/main/${script.file}`);
      assert.equal(meta.downloadURL, `https://raw.githubusercontent.com/huymorady/TMS_Script/main/${script.file}`);
      assert.deepEqual(entries.filter(([k]) => k === 'grant').map(([,v]) => v), ['GM.getValue', 'GM.setValue', 'GM.listValues', 'GM.deleteValue']);
      assert.equal(meta['run-at'], 'document-idle');
      assert.equal(meta.connect, undefined);
      continue;
    }
    const bridge = ['cat-tool-shortcuts.user.js', 'nara-speller-auto.user.js'].includes(script.file);
    assert.deepEqual(entries.map(([key]) => key), bridge ? [...HEADER_ORDER, 'connect'] : HEADER_ORDER, `${script.file} header order`);
    if (bridge) assert.equal(meta.connect, '127.0.0.1');
    assert.equal(meta.namespace, "https://github.com/huymorady/TMS_Script", `${script.file} namespace`);
    assert.equal(meta.match, script.match, `${script.file} match`);
    assert.equal(meta.updateURL, `https://raw.githubusercontent.com/huymorady/TMS_Script/main/${script.file}`);
    assert.equal(meta.downloadURL, `https://raw.githubusercontent.com/huymorady/TMS_Script/main/${script.file}`);
    assert.equal(meta["run-at"], script.runAt, `${script.file} run-at`);
    assert.equal(meta.grant, bridge ? "GM_xmlhttpRequest" : "none", `${script.file} grant`);
  }
});

test("root userscript runtime version markers follow header version", () => {
  for (const script of USERSCRIPTS) {
    const { source, meta } = parseHeader(script.file);
    assert.match(
      source,
      new RegExp(`const\\s+SCRIPT_VERSION\\s*=\\s*['"]${meta.version.replace(".", "\\.")}['"]`),
      `${script.file} must define SCRIPT_VERSION from @version`,
    );
    assert.match(
      source,
      /SCRIPT_VERSION/,
      `${script.file} runtime banner/logs should reference SCRIPT_VERSION`,
    );
  }
});

test("root scripts inventory documents every userscript", () => {
  const source = fs.readFileSync(inventoryPath, "utf8");
  assert.match(source, /헤더 기준/);
  assert.match(source, /분리 기준/);
  assert.match(source, /검증 명령/);
  for (const script of USERSCRIPTS) {
    assert.match(source, new RegExp(`\\\`${script.file}\\\``), `${script.file} inventory row`);
  }
});

test("syntax check command covers every root userscript", () => {
  const pkg = JSON.parse(fs.readFileSync(packagePath, "utf8"));
  assert.equal(pkg.scripts["check:syntax"], "node tools/check-userscript-syntax.js");

  const checkerSource = fs.readFileSync(syntaxCheckerPath, "utf8");
  for (const script of USERSCRIPTS) {
    assert.match(checkerSource, new RegExp(`["']${script.file}["']`), `${script.file} syntax check entry`);
  }
});

test("syntax check command covers shared helper files", () => {
  const relTargets = collectSyntaxTargets(repoRoot).map((target) => path.relative(repoRoot, target).replace(/\\/g, "/"));
  assert.ok(relTargets.includes("src/shared/html.js"), "shared HTML helper syntax target");
  assert.ok(relTargets.includes("src/shared/dom-value.js"), "shared DOM value helper syntax target");
  assert.ok(relTargets.includes("src/shared/tms-dom.js"), "shared TMS DOM helper syntax target");
  assert.ok(relTargets.includes("src/shared/panel.js"), "shared panel helper syntax target");
  assert.ok(relTargets.includes("src/shared/clipboard.js"), "shared clipboard helper syntax target");
  assert.ok(relTargets.includes("src/shared/hotkeys.js"), "shared hotkey helper syntax target");
  assert.ok(relTargets.includes("src/shared/log.js"), "shared log helper syntax target");
  assert.ok(relTargets.includes("src/shared/ui-theme.js"), "shared UI theme helper syntax target");
});

test("shared helper toolbox has a local contract document", () => {
  const sharedReadme = fs.readFileSync(path.join(repoRoot, "src", "shared", "README.md"), "utf8");
  const srcAgents = fs.readFileSync(path.join(repoRoot, "src", "AGENTS.md"), "utf8");
  const inventory = fs.readFileSync(inventoryPath, "utf8");

  assert.match(sharedReadme, /공통 부품 상자/);
  assert.match(sharedReadme, /manifest/);
  assert.match(sharedReadme, /business logic|업무 로직/);
  assert.match(srcAgents, /src\/shared/);
  assert.match(inventory, /src\/shared/);
});

test("shared UI theme helper exposes token and CSS builders", () => {
  const source = fs.readFileSync(path.join(repoRoot, "src", "shared", "ui-theme.js"), "utf8");
  const sandbox = {};
  vm.runInNewContext(
    `${source}\nthis.__theme = { TMS_UI_THEME, buildTmsUiThemeVars, buildTmsUiBaseStyles, injectTmsUiThemeStyles };`,
    sandbox,
  );

  const css = sandbox.__theme.buildTmsUiBaseStyles({ rootSelector: "#fixture-panel" });

  assert.equal(sandbox.__theme.TMS_UI_THEME.colors.accent, "#4ade80");
  assert.match(css, /#fixture-panel/);
  assert.match(css, /--tms-ui-accent:\s*#4ade80/);
  assert.match(css, /\.tms-ui-panel\b/);
  assert.match(css, /\.tms-ui-button-primary\b/);
  assert.match(css, /\.tms-ui-icon-button\b/);
  assert.match(css, /\.tms-ui-table\b/);
  assert.match(css, /\.tms-ui-toast\b/);
  assert.equal(sandbox.__theme.injectTmsUiThemeStyles(), null);
});

test("build targets cover every root userscript source folder", () => {
  const targets = getBuildTargets();
  assert.deepEqual(
    targets.map((target) => path.basename(target.targetPath)),
    USERSCRIPTS.map((script) => script.file),
  );

  for (const target of targets) {
    assert.equal(fs.existsSync(path.join(target.sourcePath, "manifest.json")), true, `${target.name} manifest`);
  }
});

test("cat-tool-chat bridges shared UI theme tokens", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-chat");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(
    manifest.files.slice(0, 4),
    [
      "00-userscript-header.js",
      "01-iife-open.js",
      "../shared/ui-theme.js",
      "sections/01-constants.js",
    ],
    "chat should load shared UI theme before chat sections",
  );

  const stylesSource = fs.readFileSync(
    path.join(sourceRoot, "sections", "16-modal", "02-styles.js"),
    "utf8",
  );

  assert.match(stylesSource, /buildTmsUiThemeVars\s*\(\s*["']#tms-workflow-modal["']\s*\)/);
  for (const token of [
    "--tw-accent: var(--tms-ui-accent, #4ade80);",
    "--tw-accent-hover: var(--tms-ui-accent-hover, #22c55e);",
    "--tw-input-bg: var(--tms-ui-input-bg, #1a1a1a);",
    "--tw-radius-control: var(--tms-ui-radius-control, 4px);",
    "--tw-radius-input: var(--tms-ui-radius-input, 6px);",
    "--tw-radius-modal: var(--tms-ui-radius-modal, 10px);",
    "--tw-shadow-modal: var(--tms-ui-shadow-modal, 0 20px 60px rgba(0,0,0,0.5));",
    "--tw-font-family: var(--tms-ui-font-family, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, sans-serif);",
  ]) {
    assert.ok(stylesSource.includes(token), `chat style token bridge includes ${token}`);
  }

  assert.match(stylesSource, /background:\s*var\(--tw-bg-1\);/);
  assert.match(stylesSource, /border-radius:\s*var\(--tw-radius-modal\);/);
  assert.match(stylesSource, /box-shadow:\s*var\(--tw-shadow-modal\);/);
  assert.match(stylesSource, /font-family:\s*var\(--tw-font-family\);/);
  assert.match(stylesSource, /\.tw-btn-primary\s*\{\s*background:\s*var\(--tw-accent\);/);
  assert.match(stylesSource, /\.tw-prompt-select,\s*\.tw-model-select\s*\{[\s\S]*background:\s*var\(--tw-input-bg\);/);
  assert.match(stylesSource, /\.tw-chat-input\s*\{[\s\S]*background:\s*var\(--tw-input-bg\);/);
});

test("cat-tool-lookup uses the first shared helper rollout pattern", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-lookup");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/html.js",
    "../shared/dom-value.js",
    "../shared/tms-dom.js",
    "../shared/panel.js",
    "../shared/ui-theme.js",
    "10-main.js",
    "20-parser.js",
    "30-storage.js",
    "40-ui.js",
    "50-actions.js",
    "60-hotkeys.js",
    "90-load-log.js",
    "99-iife-close.js",
  ]);

  const mainSource = fs.readFileSync(path.join(sourceRoot, "10-main.js"), "utf8");
  assert.equal(fs.existsSync(path.join(sourceRoot, "00-userscript.js")), false, "legacy single source should be removed");
  assert.doesNotMatch(mainSource, /function\s+escapeHtml\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+setTextareaValue\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+makeDraggable\s*\(/);
  assert.doesNotMatch(mainSource, /data-v-9a359d1f/);
});

test("cat-tool-lookup applies shared UI theme classes", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-lookup");
  const uiSource = fs.readFileSync(path.join(sourceRoot, "40-ui.js"), "utf8");

  assert.match(uiSource, /injectTmsUiThemeStyles\s*\(\s*["']cat-lookup-ui-theme["']/);
  assert.match(uiSource, /className\s*=\s*["']tms-ui-panel tms-ui-root["']/);
  assert.match(uiSource, /class=["']tms-ui-panel-header["']/);
  assert.match(uiSource, /class=["']tms-ui-panel-title["']/);
  assert.match(uiSource, /class=["']tms-ui-panel-actions["']/);
  assert.match(uiSource, /class=["']tms-ui-icon-button["']/);
  assert.match(uiSource, /class=["']tms-ui-panel-body["']/);
  assert.match(uiSource, /class=["']tms-ui-textarea["']/);
  assert.match(uiSource, /class=["']tms-ui-button tms-ui-button-primary["']/);
  assert.match(uiSource, /class=["']tms-ui-table["']/);
  assert.match(uiSource, /#cat-lookup-panel\.visible\s*\{\s*display:\s*flex;/);
  assert.doesNotMatch(uiSource, /#2a2a2e|#5ac8a0|#4ab890/);
});

test("cat-tool-lookup splits source chunks and preserves markdown empty cells", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-lookup");
  const mainSource = fs.readFileSync(path.join(sourceRoot, "10-main.js"), "utf8");
  assert.doesNotMatch(mainSource, /function\s+splitCells\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+parseInput\s*\(/);
  assert.doesNotMatch(mainSource, /document\.addEventListener\('keydown'/);
  assert.doesNotMatch(mainSource, /panel\.innerHTML\s*=/);

  const chunks = {
    "20-parser.js": [/function\s+splitCells\s*\(/, /function\s+convertTranslationForOrigin\s*\(/],
    "30-storage.js": [/let\s+lookupData\s*=/, /function\s+findTranslation\s*\(/],
    "40-ui.js": [/panel\.innerHTML\s*=/, /function\s+updatePreview\s*\(/],
    "50-actions.js": [/function\s+parseInput\s*\(/, /function\s+insertCurrent\s*\(/, /function\s+insertAll\s*\(/],
    "60-hotkeys.js": [/document\.addEventListener\('keydown'/],
    "90-load-log.js": [/SCRIPT_VERSION/, /로드 완료/],
  };
  for (const [file, patterns] of Object.entries(chunks)) {
    const source = fs.readFileSync(path.join(sourceRoot, file), "utf8");
    for (const pattern of patterns) assert.match(source, pattern, `${file} includes ${pattern}`);
  }

  const parserSource = fs.readFileSync(path.join(sourceRoot, "20-parser.js"), "utf8");
  const sandbox = {};
  vm.runInNewContext(parserSource, sandbox);
  assert.deepEqual(
    Array.from(sandbox.splitCells("| key | 원문 |  | 번역문 |")),
    ["key", "원문", "", "번역문"],
    "inner empty markdown cells must keep their column position",
  );
  assert.deepEqual(
    Array.from(sandbox.splitCells("| a \\| b | c |")),
    ["a | b", "c"],
    "escaped pipe stays inside the cell",
  );
});

test("cat-tool-shortcuts uses shared DOM value and panel helpers", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-shortcuts");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/tms-dom.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "../shared/ui-theme.js",
    "10-main.js",
    "20-shortcuts.js",
    "30-tb.js",
    "40-search.js",
    "50-cat-list.js",
    "60-tags.js",
    "../shared/clipboard.js",
    "../shared/local-json.js",
    "70-speller.js",
    "80-toast.js",
    "81-help-panel.js",
    "90-load-log.js",
    "99-iife-close.js",
  ]);

  const mainSource = fs.readFileSync(path.join(sourceRoot, "10-main.js"), "utf8");
  assert.equal(fs.existsSync(path.join(sourceRoot, "00-userscript.js")), false, "legacy single source should be removed");
  assert.doesNotMatch(mainSource, /function\s+setInputValue\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+setTextareaValue\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+makeDraggable\s*\(/);
  assert.doesNotMatch(mainSource, /data-v-9a359d1f/);
});

test("cat-tool-shortcuts hotkey router uses shared helper", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-shortcuts");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/tms-dom.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "../shared/ui-theme.js",
    "10-main.js",
    "20-shortcuts.js",
    "30-tb.js",
    "40-search.js",
    "50-cat-list.js",
    "60-tags.js",
    "../shared/clipboard.js",
    "../shared/local-json.js",
    "70-speller.js",
    "80-toast.js",
    "81-help-panel.js",
    "90-load-log.js",
    "99-iife-close.js",
  ]);

  const shortcutSource = fs.readFileSync(path.join(sourceRoot, "20-shortcuts.js"), "utf8");
  assert.match(shortcutSource, /function\s+handleCtrlEnterSaveShortcut\s*\(\s*event\s*\)/);
  assert.match(shortcutSource, /function\s+handleAltShortcut\s*\(\s*event\s*\)/);
  assert.match(shortcutSource, /function\s+runNumberShortcut\s*\(\s*event\s*,\s*num\s*,\s*active\s*,\s*hasSelection\s*\)/);
  assert.match(shortcutSource, /isAltShiftKey\s*\(\s*event\s*,\s*["']s["']\s*\)/i);
  assert.match(shortcutSource, /isPlainAltKey\s*\(\s*event\s*,\s*["']h["']\s*\)/i);
  assert.match(shortcutSource, /consumeShortcut\s*\(\s*event\s*\)/);
  assert.doesNotMatch(shortcutSource, /e\.preventDefault\(\);\s*e\.stopImmediatePropagation\(\);/);
});

test("cat-tool-shortcuts splits feature chunks", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-shortcuts");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/tms-dom.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "../shared/ui-theme.js",
    "10-main.js",
    "20-shortcuts.js",
    "30-tb.js",
    "40-search.js",
    "50-cat-list.js",
    "60-tags.js",
    "../shared/clipboard.js",
    "../shared/local-json.js",
    "70-speller.js",
    "80-toast.js",
    "81-help-panel.js",
    "90-load-log.js",
    "99-iife-close.js",
  ]);

  const mainSource = fs.readFileSync(path.join(sourceRoot, "10-main.js"), "utf8");
  assert.doesNotMatch(mainSource, /document\.addEventListener\('keydown'/);
  assert.doesNotMatch(mainSource, /function\s+handleTbAdd\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+triggerGlobalSearch\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+clickCatCheckButton\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+insertNextTag\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+spellCheckCurrent\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+initHelpPanel\s*\(/);

  const chunks = {
    "20-shortcuts.js": [/document\.addEventListener\('keydown', handleCtrlEnterSaveShortcut, true\)/, /function\s+runNumberShortcut\s*\(/],
    "30-tb.js": [/function\s+handleTbAdd\s*\(/, /function\s+fillTbPopup\s*\(/],
    "40-search.js": [/function\s+triggerGlobalSearch\s*\(/, /function\s+fillTmSearch\s*\(/],
    "50-cat-list.js": [/function\s+clickCatCheckButton\s*\(/],
    "60-tags.js": [/function\s+insertNextTag\s*\(/],
    "70-speller.js": [/function\s+spellCheckCurrent\s*\(/, /function\s+spellCheckAll\s*\(/],
    "80-toast.js": [/function\s+initToast\s*\(/, /function\s+showToast\s*\(/, /window\.catToast\s*=\s*showToast/],
    "81-help-panel.js": [/function\s+initHelpPanel\s*\(/, /makeDraggable\s*\(/],
    "90-load-log.js": [/SCRIPT_VERSION/, /로드 완료/],
  };
  for (const [file, patterns] of Object.entries(chunks)) {
    const source = fs.readFileSync(path.join(sourceRoot, file), "utf8");
    for (const pattern of patterns) assert.match(source, pattern, `${file} includes ${pattern}`);
  }
});

test("cat-tool-shortcuts uses shared clipboard helper for speller copy", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-shortcuts");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/tms-dom.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "../shared/ui-theme.js",
    "10-main.js",
    "20-shortcuts.js",
    "30-tb.js",
    "40-search.js",
    "50-cat-list.js",
    "60-tags.js",
    "../shared/clipboard.js",
    "../shared/local-json.js",
    "70-speller.js",
    "80-toast.js",
    "81-help-panel.js",
    "90-load-log.js",
    "99-iife-close.js",
  ]);

  const spellerSource = fs.readFileSync(path.join(sourceRoot, "70-speller.js"), "utf8");
  assert.match(spellerSource, /async\s+function\s+copyForSpellCheck\s*\(/);
  assert.match(spellerSource, /const\s+copyPromise\s*=\s*copyTextToClipboard\s*\(/);
  assert.match(spellerSource, /await\s+copyPromise/);
  assert.match(spellerSource, /catch\s*\(/);
  assert.doesNotMatch(spellerSource, /navigator\.clipboard\.writeText/);
});

test("cat-tool-shortcuts applies shared UI theme classes", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-shortcuts");
  const toastSource = fs.readFileSync(path.join(sourceRoot, "80-toast.js"), "utf8");
  const helpSource = fs.readFileSync(path.join(sourceRoot, "81-help-panel.js"), "utf8");

  assert.match(toastSource, /injectTmsUiThemeStyles\s*\(\s*["']cat-shortcuts-ui-theme["']/);
  assert.match(toastSource, /cat-shortcuts-ui-root/);
  assert.match(toastSource, /className\s*=\s*["']cat-toast tms-ui-toast cat-shortcuts-ui-root["']/);
  assert.doesNotMatch(toastSource, /#333|#5ac8a0|#e0e0e0/);

  assert.match(helpSource, /injectTmsUiThemeStyles\s*\(\s*["']cat-shortcuts-ui-theme["']/);
  assert.match(helpSource, /className\s*=\s*["']tms-ui-panel tms-ui-root cat-shortcuts-ui-root["']/);
  assert.match(helpSource, /class=["']tms-ui-panel-header["']/);
  assert.match(helpSource, /class=["']tms-ui-panel-title["']/);
  assert.match(helpSource, /class=["']tms-ui-icon-button["']/);
  assert.match(helpSource, /class=["']tms-ui-panel-body["']/);
  assert.match(helpSource, /class=["']tms-ui-table["']/);
  assert.doesNotMatch(helpSource, /#2a2a2e|#5ac8a0|#555|#333|#444/);
});

test("cat-tool-shortcuts splits UI helpers", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-shortcuts");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/tms-dom.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "../shared/ui-theme.js",
    "10-main.js",
    "20-shortcuts.js",
    "30-tb.js",
    "40-search.js",
    "50-cat-list.js",
    "60-tags.js",
    "../shared/clipboard.js",
    "../shared/local-json.js",
    "70-speller.js",
    "80-toast.js",
    "81-help-panel.js",
    "90-load-log.js",
    "99-iife-close.js",
  ]);
  assert.equal(manifest.files.includes("80-ui.js"), false, "legacy UI chunk should not be assembled");
  assert.equal(fs.existsSync(path.join(sourceRoot, "80-ui.js")), false, "legacy UI chunk should be removed");

  const toastSource = fs.readFileSync(path.join(sourceRoot, "80-toast.js"), "utf8");
  assert.match(toastSource, /function\s+initToast\s*\(/);
  assert.match(toastSource, /function\s+showToast\s*\(/);
  assert.match(toastSource, /window\.catToast\s*=\s*showToast/);
  assert.doesNotMatch(toastSource, /function\s+initHelpPanel\s*\(/);

  const helpSource = fs.readFileSync(path.join(sourceRoot, "81-help-panel.js"), "utf8");
  assert.match(helpSource, /function\s+initHelpPanel\s*\(/);
  assert.match(helpSource, /makeDraggable\s*\(/);
  assert.match(helpSource, /DOMContentLoaded/);
  assert.doesNotMatch(helpSource, /window\.catToast\s*=\s*showToast/);

  const logSource = fs.readFileSync(path.join(sourceRoot, "90-load-log.js"), "utf8");
  assert.match(logSource, /SCRIPT_VERSION/);
  assert.match(logSource, /로드 완료/);
  assert.doesNotMatch(logSource, /function\s+showToast\s*\(/);
  assert.doesNotMatch(logSource, /function\s+initHelpPanel\s*\(/);
});

test("cat-tool-tb uses shared helpers and splits source chunks", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-tb");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/html.js",
    "../shared/tms-dom.js",
    "../shared/panel.js",
    "../shared/hotkeys.js",
    "../shared/clipboard.js",
    "../shared/log.js",
    "../shared/ui-theme.js",
    "10-main.js",
    "20-dom-text-utils.js",
    "30-api.js",
    "40-ai-prompt.js",
    "50-panel.js",
    "60-tb-list-validation.js",
    "70-regex-qa.js",
    "80-ai-check.js",
    "90-clipboard.js",
    "98-load-log.js",
    "99-iife-close.js",
  ]);

  assert.equal(fs.existsSync(path.join(sourceRoot, "00-userscript.js")), false, "legacy single source should be removed");

  const mainSource = fs.readFileSync(path.join(sourceRoot, "10-main.js"), "utf8");
  assert.doesNotMatch(mainSource, /function\s+getCsrfToken\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+buildQAPrompt\s*\(/);
  assert.doesNotMatch(mainSource, /panel\.innerHTML\s*=/);
  assert.doesNotMatch(mainSource, /document\.addEventListener\('keydown'/);
  assert.doesNotMatch(mainSource, /function\s+runQAChecks\s*\(/);
  assert.doesNotMatch(mainSource, /function\s+copyToClipboard\s*\(/);

  const chunks = {
    "20-dom-text-utils.js": [/function\s+navigateToSegment\s*\(/, /function\s+getSegmentPairs\s*\(/],
    "30-api.js": [/function\s+getCsrfToken\s*\(/, /async\s+function\s+pollTask\s*\(/],
    "40-ai-prompt.js": [/function\s+buildQAPrompt\s*\(/, /function\s+validateQAReport\s*\(/],
    "50-panel.js": [/panel\.innerHTML\s*=/, /isPlainAltKey\s*\(\s*e\s*,\s*['"]b['"]\s*\)/i, /consumeShortcut\s*\(\s*e\s*\)/],
    "60-tb-list-validation.js": [/function\s+displayList\s*\(/, /function\s+displayValidation\s*\(/],
    "70-regex-qa.js": [/function\s+runQAChecks\s*\(/, /const\s+aiQAState\s*=/, /function\s+displayQA\s*\(/],
    "80-ai-check.js": [/async\s+function\s+runAICheck\s*\(/, /function\s+showRecoveryUI\s*\(/],
    "90-clipboard.js": [/function\s+copyToClipboard\s*\(/, /copyTextToClipboard\s*\(/],
    "98-load-log.js": [/logLoaded\s*\(/, /SCRIPT_VERSION/],
  };
  for (const [file, patterns] of Object.entries(chunks)) {
    const source = fs.readFileSync(path.join(sourceRoot, file), "utf8");
    for (const pattern of patterns) assert.match(source, pattern, `${file} includes ${pattern}`);
  }

  const localSources = manifest.files
    .filter((file) => !file.startsWith("../shared/"))
    .map((file) => fs.readFileSync(path.join(sourceRoot, file), "utf8"))
    .join("\n");
  assert.doesNotMatch(localSources, /function\s+escapeHtml\s*\(/);
  assert.doesNotMatch(localSources, /function\s+makeDraggable\s*\(/);
  assert.doesNotMatch(localSources, /navigator\.clipboard\.writeText/);
});

test("cat-tool-tb applies shared UI theme classes", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-tb");
  const panelSource = fs.readFileSync(path.join(sourceRoot, "50-panel.js"), "utf8");
  const listSource = fs.readFileSync(path.join(sourceRoot, "60-tb-list-validation.js"), "utf8");
  const qaSource = fs.readFileSync(path.join(sourceRoot, "70-regex-qa.js"), "utf8");

  assert.match(panelSource, /injectTmsUiThemeStyles\s*\(\s*["']cat-tb-ui-theme["']/);
  assert.match(panelSource, /className\s*=\s*["']tms-ui-panel tms-ui-root["']/);
  assert.match(panelSource, /class=["']tms-ui-panel-header["']/);
  assert.match(panelSource, /class=["']tms-ui-panel-title["']/);
  assert.match(panelSource, /class=["']tms-ui-panel-actions["']/);
  assert.match(panelSource, /class=["']tms-ui-icon-button["']/);
  assert.match(panelSource, /class=["']tms-ui-panel-body["']/);
  assert.match(panelSource, /class=["']tms-ui-select["']/);
  assert.match(panelSource, /class=["']tms-ui-button["']/);
  assert.match(panelSource, /class=["']tms-ui-muted["']/);
  assert.doesNotMatch(panelSource, /#2a2a2e|#5ac8a0|#555|#3a3a3e|#1f1f23/);

  assert.match(listSource, /<table class=["']tms-ui-table["']/);
  assert.match(qaSource, /<table class=["']tms-ui-table["']/);
});

test("cat-tool-tb keeps large functions split into focused helpers", () => {
  const sourceRoot = path.join(repoRoot, "src", "cat-tool-tb");
  const promptSource = fs.readFileSync(path.join(sourceRoot, "40-ai-prompt.js"), "utf8");
  const validationSource = fs.readFileSync(path.join(sourceRoot, "60-tb-list-validation.js"), "utf8");
  const regexSource = fs.readFileSync(path.join(sourceRoot, "70-regex-qa.js"), "utf8");
  const aiSource = fs.readFileSync(path.join(sourceRoot, "80-ai-check.js"), "utf8");

  assert.ok(countFunctionLines(promptSource, "buildQAPrompt") <= 20, "buildQAPrompt stays as a coordinator");
  assert.ok(countFunctionLines(validationSource, "displayValidation") <= 25, "displayValidation stays as a coordinator");
  assert.ok(countFunctionLines(regexSource, "runQAChecks") <= 15, "runQAChecks stays as a coordinator");
  assert.ok(countFunctionLines(regexSource, "displayQA") <= 35, "displayQA stays as a coordinator");
  assert.ok(countFunctionLines(aiSource, "runAICheck") <= 55, "runAICheck stays as a coordinator");

  for (const name of ["buildTbPromptBlock", "buildSegmentPromptBlock", "getQaPromptTemplate"]) {
    assert.match(promptSource, new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`), `${name} exists`);
  }

  for (const name of [
    "collectValidationIssues",
    "renderValidationIssues",
    "wireValidationIssueRows",
    "handleValidationIssueClick",
  ]) {
    assert.match(validationSource, new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`), `${name} exists`);
  }

  for (const name of [
    "collectRegexQaIssuesForSegment",
    "checkRequiredTranslation",
    "checkWhitespaceIssues",
    "checkNumberMismatch",
    "checkPairMismatches",
    "checkTagMismatches",
    "checkNewlineMismatch",
    "checkPeriodMismatch",
    "checkRepeatCharacters",
    "checkPlaceholderSpacing",
    "mergeQaIssues",
    "renderQaIssuesTable",
    "wireQaIssueRows",
    "handleQaIssueClick",
  ]) {
    assert.match(regexSource, new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`), `${name} exists`);
  }

  for (const name of [
    "getSelectedAiModel",
    "collectAiCheckTargets",
    "confirmLargeAiCheck",
    "createAiCheckBackup",
    "confirmAiCheckRun",
    "startAiCheckUi",
    "finishAiCheckUi",
    "persistAiBackup",
    "executeAiCheckTask",
    "extractAndValidateAiReport",
    "mapAiReportToIssues",
    "restoreAndVerifyBackup",
    "clearAiBackup",
    "handleAiCheckError",
  ]) {
    assert.match(aiSource, new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`), `${name} exists`);
  }
});

test("nara-speller-auto uses shared clipboard and DOM value helpers", () => {
  const sourceRoot = path.join(repoRoot, "src", "nara-speller-auto");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "../shared/dom-value.js",
    "../shared/clipboard.js",
    "../shared/local-json.js",
    "../shared/log.js",
    "10-main.js",
    "20-ready.js",
    "30-auto-run.js",
    "40-review.js",
    "90-startup.js",
    "99-iife-close.js",
  ]);

  assert.equal(fs.existsSync(path.join(sourceRoot, "00-userscript.js")), false, "legacy single source should be removed");

  const autoRunSource = fs.readFileSync(path.join(sourceRoot, "30-auto-run.js"), "utf8");
  const startupSource = fs.readFileSync(path.join(sourceRoot, "90-startup.js"), "utf8");
  assert.match(autoRunSource, /await\s+readClipboardText\s*\(/);
  assert.match(autoRunSource, /setTextareaValue\s*\(\s*textarea\s*,\s*text\s*\)/);
  assert.match(startupSource, /logLoaded\s*\(/);

  const localSources = manifest.files
    .filter((file) => !file.startsWith("../shared/"))
    .map((file) => fs.readFileSync(path.join(sourceRoot, file), "utf8"))
    .join("\n");
  assert.doesNotMatch(localSources, /navigator\.clipboard\.readText/);
  assert.doesNotMatch(localSources, /Object\.getOwnPropertyDescriptor\(\s*window\.HTMLTextAreaElement\.prototype/);
});

test("tms-api-logger-debug is managed through source chunks", () => {
  const sourceRoot = path.join(repoRoot, "src", "tms-api-logger-debug");
  const manifest = JSON.parse(fs.readFileSync(path.join(sourceRoot, "manifest.json"), "utf8"));
  assert.deepEqual(manifest.files, [
    "00-userscript-header.js",
    "01-iife-open.js",
    "10-main.js",
    "20-fetch.js",
    "30-xhr.js",
    "40-websocket.js",
    "90-startup.js",
    "99-iife-close.js",
  ]);

  assert.equal(fs.existsSync(path.join(repoRoot, "TMS API Logger (Debug)")), false, "legacy root debug file should be normalized");

  const mainSource = fs.readFileSync(path.join(sourceRoot, "10-main.js"), "utf8");
  const fetchSource = fs.readFileSync(path.join(sourceRoot, "20-fetch.js"), "utf8");
  const xhrSource = fs.readFileSync(path.join(sourceRoot, "30-xhr.js"), "utf8");
  const wsSource = fs.readFileSync(path.join(sourceRoot, "40-websocket.js"), "utf8");
  const startupSource = fs.readFileSync(path.join(sourceRoot, "90-startup.js"), "utf8");

  assert.match(mainSource, /const\s+SCRIPT_VERSION\s*=\s*['"]1\.0\.0['"]/);
  assert.match(mainSource, /window\.tmsLogs/);
  assert.match(fetchSource, /function\s+installFetchLogger\s*\(/);
  assert.match(fetchSource, /FETCH-REQ/);
  assert.match(xhrSource, /function\s+installXhrLogger\s*\(/);
  assert.match(xhrSource, /XHR-RES/);
  assert.match(wsSource, /function\s+installWebSocketLogger\s*\(/);
  assert.match(wsSource, /WS-RECV/);
  assert.match(startupSource, /installFetchLogger\s*\(\)/);
  assert.match(startupSource, /installXhrLogger\s*\(\)/);
  assert.match(startupSource, /installWebSocketLogger\s*\(\)/);
});

test("root userscript outputs are fresh from their source folders", () => {
  const results = checkFreshnessTargets();
  assert.deepEqual(
    results.map((result) => [result.name, result.ok]),
    USERSCRIPTS.map((script) => [script.file.replace(/\.user\.js$/, ""), true]),
  );
});
