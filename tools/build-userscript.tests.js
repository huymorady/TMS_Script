const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  buildUserscriptPaths,
  checkFreshnessPaths,
  normalizeText,
} = require("./build-userscript.js");

const USER_SCRIPT = [
  "// ==UserScript==",
  "// @name Test",
  "// ==/UserScript==",
  "(function () {})();",
  "",
].join("\n");

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tms-userscript-build-"));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("normalizeText removes BOM and normalizes CRLF to LF", () => {
  assert.equal(normalizeText("\ufeffa\r\nb\r\n"), "a\nb\n");
});

test("checkFreshnessPaths accepts equivalent line endings", () => {
  withTempDir((dir) => {
    const source = path.join(dir, "source.user.js");
    const target = path.join(dir, "target.user.js");

    fs.writeFileSync(source, USER_SCRIPT.replaceAll("\n", "\r\n"), "utf8");
    fs.writeFileSync(target, USER_SCRIPT, "utf8");

    assert.deepEqual(checkFreshnessPaths(source, target), {
      ok: true,
      message: "cat-tool-chat.user.js is fresh.",
    });
  });
});

test("checkFreshnessPaths reports stale target", () => {
  withTempDir((dir) => {
    const source = path.join(dir, "source.user.js");
    const target = path.join(dir, "target.user.js");

    fs.writeFileSync(source, USER_SCRIPT, "utf8");
    fs.writeFileSync(target, USER_SCRIPT.replace("Test", "Old"), "utf8");

    const result = checkFreshnessPaths(source, target);
    assert.equal(result.ok, false);
    assert.match(result.message, /stale/);
  });
});

test("buildUserscriptPaths writes target from source", () => {
  withTempDir((dir) => {
    const source = path.join(dir, "source.user.js");
    const target = path.join(dir, "target.user.js");

    fs.writeFileSync(source, USER_SCRIPT, "utf8");
    fs.writeFileSync(target, "", "utf8");

    const result = buildUserscriptPaths(source, target);
    assert.equal(result.changed, true);
    assert.equal(fs.readFileSync(target, "utf8"), USER_SCRIPT);
  });
});

test("buildUserscriptPaths joins manifest files in order", () => {
  withTempDir((dir) => {
    const sourceRoot = path.join(dir, "source");
    const target = path.join(dir, "target.user.js");
    fs.mkdirSync(path.join(sourceRoot, "sections"), { recursive: true });
    fs.writeFileSync(
      path.join(sourceRoot, "manifest.json"),
      JSON.stringify({
        files: [
          "00-header.js",
          "01-iife-open.js",
          "sections/01-a.js",
          "sections/02-b.js",
          "99-iife-close.js",
        ],
      }),
      "utf8",
    );
    fs.writeFileSync(path.join(sourceRoot, "00-header.js"), "// ==UserScript==\n// @name Test\n// ==/UserScript==\n", "utf8");
    fs.writeFileSync(path.join(sourceRoot, "01-iife-open.js"), "\n(function () {\n", "utf8");
    fs.writeFileSync(path.join(sourceRoot, "sections", "01-a.js"), "\n  const a = 1;\n", "utf8");
    fs.writeFileSync(path.join(sourceRoot, "sections", "02-b.js"), "\n  const b = 2;\n", "utf8");
    fs.writeFileSync(path.join(sourceRoot, "99-iife-close.js"), "})();\n", "utf8");

    const result = buildUserscriptPaths(sourceRoot, target);

    assert.equal(result.changed, true);
    assert.equal(fs.readFileSync(target, "utf8"), [
      "// ==UserScript==",
      "// @name Test",
      "// ==/UserScript==",
      "",
      "(function () {",
      "",
      "  const a = 1;",
      "",
      "  const b = 2;",
      "})();",
      "",
    ].join("\n"));
  });
});

test("checkFreshnessPaths supports manifest source roots", () => {
  withTempDir((dir) => {
    const sourceRoot = path.join(dir, "source");
    const target = path.join(dir, "target.user.js");
    fs.mkdirSync(sourceRoot, { recursive: true });
    fs.writeFileSync(
      path.join(sourceRoot, "manifest.json"),
      JSON.stringify({ files: ["00-header.js", "99-close.js"] }),
      "utf8",
    );
    fs.writeFileSync(path.join(sourceRoot, "00-header.js"), "// ==UserScript==\n// @name Test\n// ==/UserScript==\n", "utf8");
    fs.writeFileSync(path.join(sourceRoot, "99-close.js"), "\n(function () {})();\n", "utf8");
    fs.writeFileSync(target, USER_SCRIPT.replace("// ==/UserScript==\n", "// ==/UserScript==\n\n"), "utf8");

    assert.deepEqual(checkFreshnessPaths(sourceRoot, target), {
      ok: true,
      message: "cat-tool-chat.user.js is fresh.",
    });
  });
});
