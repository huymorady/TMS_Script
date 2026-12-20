"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  collectDocData,
  parseManifestInfo,
  parseUserscriptMeta,
  renderDocs,
  replaceMarkerBlock,
  syncDocs,
} = require("./render-docs.js");

const CLI_PATH = path.resolve(__dirname, "render-docs.js");

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tms-render-docs-"));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function buildUserscript({ name, version, description, matches, runAt, grants }) {
  return [
    "// ==UserScript==",
    `// @name         ${name}`,
    "// @namespace    https://github.com/huymorady/TMS_Script",
    `// @version      ${version}`,
    `// @description  ${description}`,
    ...matches.map((m) => `// @match        ${m}`),
    `// @run-at       ${runAt}`,
    ...grants.map((g) => `// @grant        ${g}`),
    "// ==/UserScript==",
    "(function () {})();",
    "",
  ].join("\n");
}

function createFixtureRepo(dir, options = {}) {
  const eol = options.eol || "\r\n";
  const scripts = {
    "cat-nara-review": {
      file: "cat-nara-review.user.js",
      meta: {
        name: "CAT 단축키 + 나라 검사 기록",
        version: "2.5.1",
        description: "TMS 단축키와 나라 자동 검사 통합",
        matches: ["https://tms.skyunion.net/*", "https://nara-speller.co.kr/*"],
        runAt: "document-idle",
        grants: ["GM.getValue", "GM.setValue"],
      },
      manifestFiles: [
        "00-userscript-header.js",
        "01-iife-open.js",
        "../shared/dom-value.js",
        "../shared/ui-theme.js",
        "99-iife-close.js",
      ],
    },
    "cat-tool-chat": {
      file: "cat-tool-chat.user.js",
      meta: {
        name: "TMS CAT Tool - 대화형 번역 워크플로우",
        version: "0.8.41",
        description: "Alt+Z AI 번역 워크플로우 모달",
        matches: ["https://tms.skyunion.net/*"],
        runAt: "document-end",
        grants: ["none"],
      },
      manifestFiles: [
        "00-userscript-header.js",
        "01-iife-open.js",
        "../shared/ui-theme.js",
        "99-iife-close.js",
      ],
    },
    "cat-tool-lookup": {
      file: "cat-tool-lookup.user.js",
      meta: {
        name: "CAT Tool - 번역 조회 팝업",
        version: "3.6.3",
        description: "Alt+Q 번역 조회 팝업",
        matches: ["https://tms.skyunion.net/*"],
        runAt: "document-idle",
        grants: ["none"],
      },
      manifestFiles: [
        "00-userscript-header.js",
        "01-iife-open.js",
        "../shared/html.js",
        "../shared/dom-value.js",
        "../shared/ui-theme.js",
        "99-iife-close.js",
      ],
    },
    "cat-tool-tb": {
      file: "cat-tool-tb.user.js",
      meta: {
        name: "CAT Tool - TB 도구",
        version: "6.0",
        description: "Alt+B TB 목록/검수/정규식 QA 팝업",
        matches: ["https://tms.skyunion.net/*"],
        runAt: "document-idle",
        grants: ["none"],
      },
      manifestFiles: [
        "00-userscript-header.js",
        "01-iife-open.js",
        "../shared/html.js",
        "99-iife-close.js",
      ],
    },
    "tms-api-logger-debug": {
      file: "tms-api-logger-debug.user.js",
      meta: {
        name: "TMS API Logger (Debug)",
        version: "1.0.0",
        description: "TMS API 호출 로그 수집용 디버그 스크립트",
        matches: ["https://tms.skyunion.net/*"],
        runAt: "document-start",
        grants: ["none"],
      },
      manifestFiles: [
        "00-userscript-header.js",
        "01-iife-open.js",
        "99-iife-close.js",
      ],
    },
  };

  const sharedDir = path.join(dir, "src", "shared");
  fs.mkdirSync(sharedDir, { recursive: true });
  fs.writeFileSync(path.join(sharedDir, "ui-theme.js"), "const THEME = {};\n", "utf8");
  fs.writeFileSync(path.join(sharedDir, "dom-value.js"), "function setVal() {}\n", "utf8");
  fs.writeFileSync(path.join(sharedDir, "html.js"), "function escapeHtml(v) { return v; }\n", "utf8");
  fs.writeFileSync(path.join(sharedDir, "README.md"), "# Shared docs (must be ignored)\n", "utf8");
  fs.writeFileSync(path.join(sharedDir, "AGENTS.md"), "# Shared agents (must be ignored)\n", "utf8");
  if (options.includeUnusedHelper) {
    fs.writeFileSync(path.join(sharedDir, "extra.js"), "function extra() {}\n", "utf8");
  }

  for (const [name, spec] of Object.entries(scripts)) {
    fs.writeFileSync(path.join(dir, spec.file), buildUserscript(spec.meta), "utf8");
    const srcDir = path.join(dir, "src", name);
    fs.mkdirSync(srcDir, { recursive: true });
    fs.writeFileSync(
      path.join(srcDir, "manifest.json"),
      JSON.stringify({ files: spec.manifestFiles }, null, 2) + "\n",
      "utf8",
    );
  }

  const readmeContent = [
    "# TMS_Script",
    "",
    "## 스크립트 목록",
    "",
    "<!-- AUTO-GEN:START tms-script-list -->",
    "stale placeholder",
    "<!-- AUTO-GEN:END tms-script-list -->",
    "",
    "## 과거 이력 보존 확인",
    "- v3.5.1: 단건 조회의 target_language_id와 목록의 target_language를 모두 검증합니다.",
    "### v3.5.2 전달 파일 검증",
    "2026-11-04 재확인 시 원본은 v3.5.1, 루트 배포본은 v3.5로 불일치했다.",
    "",
  ].join(eol);

  const inventoryContent = [
    "# Userscript Inventory",
    "",
    "## 스크립트 목록",
    "",
    "<!-- AUTO-GEN:START tms-inventory-scripts -->",
    "stale inventory",
    "<!-- AUTO-GEN:END tms-inventory-scripts -->",
    "",
    "> **관리·분리 기준**: 마커 외부 문단은 그대로 유지된다.",
    "",
    "### `src/shared/` 1차 helper",
    "",
    "<!-- AUTO-GEN:START tms-shared-helpers -->",
    "stale helpers",
    "<!-- AUTO-GEN:END tms-shared-helpers -->",
    "",
    "## 헤더 기준",
    "고정 헤더 설명.",
    "",
  ].join(eol);

  fs.mkdirSync(path.join(dir, "docs"), { recursive: true });
  fs.writeFileSync(path.join(dir, "README.md"), readmeContent, "utf8");
  fs.writeFileSync(path.join(dir, "docs", "scripts-inventory.md"), inventoryContent, "utf8");
}

function runCli(args) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    encoding: "utf8",
  });
}

test("parseUserscriptMeta parses BOM, CRLF, multi @match, and multi @grant", () => {
  const sample = [
    "\ufeff// ==UserScript==",
    "// @name         Sample Script",
    "// @version      2.5.1",
    "// @description  Line one description",
    "// @match        https://tms.skyunion.net/*",
    "// @match        https://nara-speller.co.kr/*",
    "// @run-at       document-idle",
    "// @grant        GM.getValue",
    "// @grant        GM.setValue",
    "// ==/UserScript==",
    "(function(){})();",
  ].join("\r\n");

  const meta = parseUserscriptMeta(sample, "sample.user.js");
  assert.deepEqual(meta, {
    name: "Sample Script",
    version: "2.5.1",
    description: "Line one description",
    matches: ["https://tms.skyunion.net/*", "https://nara-speller.co.kr/*"],
    runAt: "document-idle",
    grants: ["GM.getValue", "GM.setValue"],
  });

  assert.throws(() => parseUserscriptMeta("console.log(1);", "bad.user.js"), /metadata block/);
  assert.throws(
    () => parseUserscriptMeta("// ==UserScript==\n// @name Only\n// ==/UserScript==\n", "missing.user.js"),
    /@version/,
  );
});

test("collectDocData parses manifests, excludes .md in src/shared, and sorts helpers deterministically", () => {
  withTempDir((dir) => {
    createFixtureRepo(dir, { includeUnusedHelper: true });
    const data = collectDocData(dir);

    assert.equal(data.scripts.length, 5);
    assert.equal(data.scripts[0].name, "cat-nara-review");
    assert.equal(data.scripts[0].chunkCount, 5);
    assert.deepEqual(data.scripts[0].sharedHelpers, ["dom-value.js", "ui-theme.js"]);
    assert.deepEqual(data.scripts[4].sharedHelpers, []);

    assert.deepEqual(
      data.sharedHelpers.map((h) => h.fileName),
      ["dom-value.js", "extra.js", "html.js", "ui-theme.js"],
    );
    const uiTheme = data.sharedHelpers.find((h) => h.fileName === "ui-theme.js");
    assert.deepEqual(uiTheme.usedBy, ["cat-nara-review", "cat-tool-chat", "cat-tool-lookup"]);
    const unused = data.sharedHelpers.find((h) => h.fileName === "extra.js");
    assert.deepEqual(unused.usedBy, []);

    const { blocks } = renderDocs(dir);
    assert.match(blocks["tms-shared-helpers"], /`cat-tool-chat` \(token bridge\)/);
    assert.match(blocks["tms-shared-helpers"], /`src\/shared\/extra\.js` \| 공통 helper \| 미적용/);
  });
});

test("--write updates docs, is idempotent on 2nd run without rewriting files, and preserves prose and CRLF/LF", () => {
  for (const eol of ["\r\n", "\n"]) {
    withTempDir((dir) => {
      createFixtureRepo(dir, { eol });
      const readmePath = path.join(dir, "README.md");
      const inventoryPath = path.join(dir, "docs", "scripts-inventory.md");

      const first = syncDocs(dir, { write: true });
      assert.equal(first.ok, true);
      assert.deepEqual(
        first.results.map((r) => [r.file, r.changed]),
        [
          ["README.md", true],
          ["docs/scripts-inventory.md", true],
        ],
      );

      const readmeAfter = fs.readFileSync(readmePath, "utf8");
      const inventoryAfter = fs.readFileSync(inventoryPath, "utf8");

      assert.match(readmeAfter, /`cat-nara-review\.user\.js` \| `v2\.5\.1` \| \*\*\[기본\]\*\*/);
      assert.match(readmeAfter, /`cat-tool-lookup\.user\.js` \| `v3\.6\.3`/);
      assert.match(readmeAfter, /- v3\.5\.1: 단건 조회의 target_language_id/);
      assert.match(readmeAfter, /### v3\.5\.2 전달 파일 검증/);
      assert.match(inventoryAfter, /> \*\*관리·분리 기준\*\*: 마커 외부 문단은 그대로 유지된다\./);
      assert.match(inventoryAfter, /`cat-tool-chat` \(token bridge\)/);

      if (eol === "\r\n") {
        assert.equal(/(?<!\r)\n/.test(readmeAfter), false, "README should stay pure CRLF");
        assert.equal(/(?<!\r)\n/.test(inventoryAfter), false, "inventory should stay pure CRLF");
      } else {
        assert.equal(/\r\n/.test(readmeAfter), false, "README should stay pure LF");
        assert.equal(/\r\n/.test(inventoryAfter), false, "inventory should stay pure LF");
      }

      // Backdate mtime to prove the 2nd --write skips fs.writeFileSync completely.
      const past = new Date("2025-01-01T00:00:00.000Z");
      fs.utimesSync(readmePath, past, past);
      fs.utimesSync(inventoryPath, past, past);
      const readmeMtimeBefore = fs.statSync(readmePath).mtimeMs;
      const inventoryMtimeBefore = fs.statSync(inventoryPath).mtimeMs;

      const second = syncDocs(dir, { write: true });
      assert.equal(second.ok, true);
      assert.deepEqual(
        second.results.map((r) => [r.file, r.changed]),
        [
          ["README.md", false],
          ["docs/scripts-inventory.md", false],
        ],
      );
      assert.equal(fs.statSync(readmePath).mtimeMs, readmeMtimeBefore);
      assert.equal(fs.statSync(inventoryPath).mtimeMs, inventoryMtimeBefore);
    });
  }
});

test("--check detects @version drift and manifest.json shared helper drift while remaining read-only", () => {
  withTempDir((dir) => {
    createFixtureRepo(dir);
    assert.equal(syncDocs(dir, { write: true }).ok, true);

    const readmePath = path.join(dir, "README.md");
    const inventoryPath = path.join(dir, "docs", "scripts-inventory.md");
    const past = new Date("2025-02-01T00:00:00.000Z");
    fs.utimesSync(readmePath, past, past);
    fs.utimesSync(inventoryPath, past, past);
    const readmeBefore = fs.readFileSync(readmePath, "utf8");
    const inventoryBefore = fs.readFileSync(inventoryPath, "utf8");
    const readmeMtimeBefore = fs.statSync(readmePath).mtimeMs;
    const inventoryMtimeBefore = fs.statSync(inventoryPath).mtimeMs;

    // 1. Mutate @version in cat-tool-lookup.user.js
    const lookupPath = path.join(dir, "cat-tool-lookup.user.js");
    fs.writeFileSync(
      lookupPath,
      fs.readFileSync(lookupPath, "utf8").replace("3.6.3", "3.7.0"),
      "utf8",
    );

    const versionDrift = runCli(["--check", "--root", dir]);
    assert.equal(versionDrift.status, 1);
    assert.match(versionDrift.stderr, /README\.md \[tms-script-list\]/);
    assert.match(versionDrift.stderr, /docs\/scripts-inventory\.md \[tms-inventory-scripts\]/);
    // Verify --check never touches target docs.
    assert.equal(fs.readFileSync(readmePath, "utf8"), readmeBefore);
    assert.equal(fs.readFileSync(inventoryPath, "utf8"), inventoryBefore);
    assert.equal(fs.statSync(readmePath).mtimeMs, readmeMtimeBefore);
    assert.equal(fs.statSync(inventoryPath).mtimeMs, inventoryMtimeBefore);

    // Sync after version bump, then test manifest shared helper drift.
    assert.equal(runCli(["--write", "--root", dir]).status, 0);
    assert.equal(runCli(["--check", "--root", dir]).status, 0);

    const tbManifestPath = path.join(dir, "src", "cat-tool-tb", "manifest.json");
    const tbManifest = JSON.parse(fs.readFileSync(tbManifestPath, "utf8"));
    tbManifest.files.splice(2, 0, "../shared/dom-value.js");
    fs.writeFileSync(tbManifestPath, JSON.stringify(tbManifest, null, 2) + "\n", "utf8");

    const manifestDrift = runCli(["--check", "--root", dir]);
    assert.equal(manifestDrift.status, 1);
    assert.match(
      manifestDrift.stderr,
      /docs\/scripts-inventory\.md \[tms-inventory-scripts, tms-shared-helpers\]/,
    );
  });
});

test("detects missing/malformed markers and missing source files without partial writes", () => {
  withTempDir((dir) => {
    createFixtureRepo(dir);
    const readmePath = path.join(dir, "README.md");
    const inventoryPath = path.join(dir, "docs", "scripts-inventory.md");
    const readmeInitial = fs.readFileSync(readmePath, "utf8");

    // Remove end marker in docs/scripts-inventory.md
    fs.writeFileSync(
      inventoryPath,
      fs.readFileSync(inventoryPath, "utf8").replace("<!-- AUTO-GEN:END tms-shared-helpers -->", ""),
      "utf8",
    );

    const checkMissing = runCli(["--check", "--root", dir]);
    assert.equal(checkMissing.status, 1);
    assert.match(checkMissing.stderr, /Missing end marker: <!-- AUTO-GEN:END tms-shared-helpers -->/);

    // --write must fail and avoid partially updating README.md
    const writeMissing = runCli(["--write", "--root", dir]);
    assert.equal(writeMissing.status, 1);
    assert.equal(fs.readFileSync(readmePath, "utf8"), readmeInitial);
  });

  withTempDir((dir) => {
    createFixtureRepo(dir);
    fs.unlinkSync(path.join(dir, "cat-tool-tb.user.js"));
    const res = runCli(["--check", "--root", dir]);
    assert.equal(res.status, 1);
    assert.match(res.stderr, /Missing userscript file:/);
  });

  assert.throws(
    () => replaceMarkerBlock("<!-- AUTO-GEN:END x -->\n<!-- AUTO-GEN:START x -->", "x", "body"),
    /Malformed marker order/,
  );
  assert.throws(
    () => parseManifestInfo(path.join(os.tmpdir(), "nonexistent-manifest-12345.json")),
    /Missing manifest file/,
  );
});

test("CLI prints OK on --check when synced and rejects invalid flags", () => {
  withTempDir((dir) => {
    createFixtureRepo(dir);
    const writeRes = runCli(["--write", "--root", dir]);
    assert.equal(writeRes.status, 0);
    assert.match(writeRes.stdout, /Updated README\.md/);
    assert.match(writeRes.stdout, /Updated docs\/scripts-inventory\.md/);

    const writeRes2 = runCli(["--write", "--root", dir]);
    assert.equal(writeRes2.status, 0);
    assert.match(writeRes2.stdout, /Unchanged README\.md/);
    assert.match(writeRes2.stdout, /Unchanged docs\/scripts-inventory\.md/);

    const checkRes = runCli(["--check", "--root", dir]);
    assert.equal(checkRes.status, 0);
    assert.match(checkRes.stdout, /^OK /);

    const badNoMode = runCli(["--root", dir]);
    assert.equal(badNoMode.status, 1);
    const badBothModes = runCli(["--write", "--check", "--root", dir]);
    assert.equal(badBothModes.status, 1);
  });
});
