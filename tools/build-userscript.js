"use strict";

const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const DEFAULT_SOURCE = path.join(REPO_ROOT, "src", "cat-tool-chat.user.js");
const DEFAULT_TARGET = path.join(REPO_ROOT, "cat-tool-chat.user.js");
const WATCH_DEBOUNCE_MS = 120;

function normalizeText(text) {
  return String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}

function readUtf8(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function assertUserscriptHeader(text, label) {
  const normalized = normalizeText(text);
  if (!normalized.startsWith("// ==UserScript==")) {
    throw new Error(`${label} must start with a userscript metadata header.`);
  }
  if (!normalized.includes("// ==/UserScript==")) {
    throw new Error(`${label} is missing the userscript metadata footer.`);
  }
}

function checkFreshnessPaths(sourcePath, targetPath) {
  const sourceText = readUtf8(sourcePath);
  assertUserscriptHeader(sourceText, sourcePath);

  if (!fs.existsSync(targetPath)) {
    return {
      ok: false,
      message: "cat-tool-chat.user.js is missing. Run npm run build.",
    };
  }

  const targetText = readUtf8(targetPath);
  const ok = normalizeText(sourceText) === normalizeText(targetText);
  return ok
    ? {
        ok: true,
        message: "cat-tool-chat.user.js is fresh.",
      }
    : {
        ok: false,
        message: "cat-tool-chat.user.js is stale. Run npm run build.",
      };
}

function buildUserscriptPaths(sourcePath, targetPath) {
  const sourceText = readUtf8(sourcePath);
  assertUserscriptHeader(sourceText, sourcePath);

  const targetText = fs.existsSync(targetPath) ? readUtf8(targetPath) : null;
  if (targetText !== null && normalizeText(sourceText) === normalizeText(targetText)) {
    return {
      changed: false,
      message: "cat-tool-chat.user.js already fresh.",
    };
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, sourceText, "utf8");
  return {
    changed: true,
    message: `Built ${path.relative(REPO_ROOT, targetPath)} from ${path.relative(
      REPO_ROOT,
      sourcePath,
    )}.`,
  };
}

function runBuild() {
  const result = buildUserscriptPaths(DEFAULT_SOURCE, DEFAULT_TARGET);
  console.log(result.message);
}

function runCheck() {
  const result = checkFreshnessPaths(DEFAULT_SOURCE, DEFAULT_TARGET);
  console.log(result.message);
  if (!result.ok) {
    process.exitCode = 1;
  }
}

function runWatch() {
  runBuild();
  console.log("Watching src/cat-tool-chat.user.js for changes...");

  let timer = null;
  const rebuild = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        runBuild();
      } catch (error) {
        console.error(error.message);
      }
    }, WATCH_DEBOUNCE_MS);
  };

  fs.watch(DEFAULT_SOURCE, { persistent: true }, rebuild);
}

function main(argv = process.argv.slice(2)) {
  if (argv.includes("--check")) {
    runCheck();
    return;
  }
  if (argv.includes("--watch")) {
    runWatch();
    return;
  }
  runBuild();
}

if (require.main === module) {
  main();
}

module.exports = {
  buildUserscriptPaths,
  checkFreshnessPaths,
  normalizeText,
};
