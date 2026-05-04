"use strict";

const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const DEFAULT_SOURCE_ROOT = path.join(REPO_ROOT, "src", "cat-tool-chat");
const LEGACY_SOURCE = path.join(REPO_ROOT, "src", "cat-tool-chat.user.js");
const DEFAULT_TARGET = path.join(REPO_ROOT, "cat-tool-chat.user.js");
const WATCH_DEBOUNCE_MS = 120;

function normalizeText(text) {
  return String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
}

function readUtf8(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function isInsideRoot(rootPath, candidatePath) {
  const root = path.resolve(rootPath);
  const candidate = path.resolve(candidatePath);
  return candidate === root || candidate.startsWith(root + path.sep);
}

function readManifestSource(sourceRoot) {
  const manifestPath = path.join(sourceRoot, "manifest.json");
  const manifest = JSON.parse(readUtf8(manifestPath));
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error(`${manifestPath} must contain a non-empty files array.`);
  }

  const files = manifest.files.map((entry) => {
    if (typeof entry !== "string" || entry.trim() === "") {
      throw new Error(`${manifestPath} files entries must be non-empty strings.`);
    }
    if (path.isAbsolute(entry)) {
      throw new Error(`${manifestPath} must use relative file paths.`);
    }
    const filePath = path.resolve(sourceRoot, entry);
    if (!isInsideRoot(sourceRoot, filePath)) {
      throw new Error(`${entry} resolves outside ${sourceRoot}.`);
    }
    return filePath;
  });

  return {
    files: [manifestPath, ...files],
    text: files.map(readUtf8).join(""),
  };
}

function readSource(sourcePath) {
  const stat = fs.statSync(sourcePath);
  if (stat.isDirectory()) {
    return readManifestSource(sourcePath);
  }
  return {
    files: [sourcePath],
    text: readUtf8(sourcePath),
  };
}

function getDefaultSourcePath() {
  return fs.existsSync(path.join(DEFAULT_SOURCE_ROOT, "manifest.json"))
    ? DEFAULT_SOURCE_ROOT
    : LEGACY_SOURCE;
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
  const { text: sourceText } = readSource(sourcePath);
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
  const { text: sourceText } = readSource(sourcePath);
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
  const result = buildUserscriptPaths(getDefaultSourcePath(), DEFAULT_TARGET);
  console.log(result.message);
}

function runCheck() {
  const result = checkFreshnessPaths(getDefaultSourcePath(), DEFAULT_TARGET);
  console.log(result.message);
  if (!result.ok) {
    process.exitCode = 1;
  }
}

function runWatch() {
  runBuild();
  const sourcePath = getDefaultSourcePath();
  const watchedFiles = readSource(sourcePath).files;
  console.log(`Watching ${path.relative(REPO_ROOT, sourcePath)} for changes...`);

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

  for (const filePath of watchedFiles) {
    fs.watch(filePath, { persistent: true }, rebuild);
  }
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
  readManifestSource,
  readSource,
};
