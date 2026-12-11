"use strict";

const fs = require("node:fs");
const path = require("node:path");

const REPO_ROOT = path.resolve(__dirname, "..");
const WATCH_DEBOUNCE_MS = 120;

const USERSCRIPT_TARGETS = [
  { name: "cat-nara-review", sourceDir: path.join("src", "cat-nara-review"), target: "cat-nara-review.user.js" },
  { name: "cat-tool-chat", sourceDir: path.join("src", "cat-tool-chat"), target: "cat-tool-chat.user.js" },
  { name: "cat-tool-lookup", sourceDir: path.join("src", "cat-tool-lookup"), target: "cat-tool-lookup.user.js" },
  { name: "cat-tool-shortcuts", sourceDir: path.join("src", "cat-tool-shortcuts"), target: "cat-tool-shortcuts.user.js" },
  { name: "cat-tool-tb", sourceDir: path.join("src", "cat-tool-tb"), target: "cat-tool-tb.user.js" },
  { name: "nara-speller-auto", sourceDir: path.join("src", "nara-speller-auto"), target: "nara-speller-auto.user.js" },
  { name: "tms-api-logger-debug", sourceDir: path.join("src", "tms-api-logger-debug"), target: "tms-api-logger-debug.user.js" },
];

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

function getAllowedSourceRoots(sourceRoot) {
  const root = path.resolve(sourceRoot);
  return [
    root,
    path.resolve(root, "..", "shared"),
    ...(path.basename(root) === "cat-nara-review" ? [path.resolve(root, "..", "cat-tool-shortcuts"), path.resolve(root, "..", "nara-speller-auto")] : []),
  ];
}

function isInsideAnyRoot(rootPaths, candidatePath) {
  return rootPaths.some((rootPath) => isInsideRoot(rootPath, candidatePath));
}

function readManifestSource(sourceRoot) {
  const manifestPath = path.join(sourceRoot, "manifest.json");
  const manifest = JSON.parse(readUtf8(manifestPath));
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error(`${manifestPath} must contain a non-empty files array.`);
  }

  const allowedRoots = getAllowedSourceRoots(sourceRoot);
  const files = manifest.files.map((entry) => {
    if (typeof entry !== "string" || entry.trim() === "") {
      throw new Error(`${manifestPath} files entries must be non-empty strings.`);
    }
    if (path.isAbsolute(entry)) {
      throw new Error(`${manifestPath} must use relative file paths.`);
    }
    const filePath = path.resolve(sourceRoot, entry);
    if (!isInsideAnyRoot(allowedRoots, filePath)) {
      throw new Error(`${entry} resolves outside ${sourceRoot} or its sibling shared source folder.`);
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

function getBuildTargets(repoRoot = REPO_ROOT) {
  return USERSCRIPT_TARGETS.map((target) => ({
    name: target.name,
    sourcePath: path.join(repoRoot, target.sourceDir),
    targetPath: path.join(repoRoot, target.target),
  }));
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

function formatTargetLabel(targetPath) {
  return path.basename(targetPath);
}

function checkFreshnessPaths(sourcePath, targetPath) {
  const { text: sourceText } = readSource(sourcePath);
  assertUserscriptHeader(sourceText, sourcePath);
  const label = formatTargetLabel(targetPath);

  if (!fs.existsSync(targetPath)) {
    return {
      ok: false,
      message: `${label} is missing. Run npm run build.`,
    };
  }

  const targetText = readUtf8(targetPath);
  const ok = normalizeText(sourceText) === normalizeText(targetText);
  return ok
    ? {
        ok: true,
        message: `${label} is fresh.`,
      }
    : {
        ok: false,
        message: `${label} is stale. Run npm run build.`,
      };
}

function buildUserscriptPaths(sourcePath, targetPath) {
  const { text: sourceText } = readSource(sourcePath);
  assertUserscriptHeader(sourceText, sourcePath);
  const label = formatTargetLabel(targetPath);

  const targetText = fs.existsSync(targetPath) ? readUtf8(targetPath) : null;
  if (targetText !== null && normalizeText(sourceText) === normalizeText(targetText)) {
    return {
      changed: false,
      message: `${label} already fresh.`,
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

function buildUserscriptTargets(targets = getBuildTargets()) {
  return targets.map((target) => ({
    name: target.name,
    ...buildUserscriptPaths(target.sourcePath, target.targetPath),
  }));
}

function checkFreshnessTargets(targets = getBuildTargets()) {
  return targets.map((target) => ({
    name: target.name,
    ...checkFreshnessPaths(target.sourcePath, target.targetPath),
  }));
}

function runBuild() {
  for (const result of buildUserscriptTargets()) {
    console.log(result.message);
  }
}

function runCheck() {
  const results = checkFreshnessTargets();
  for (const result of results) {
    console.log(result.message);
  }
  if (results.some((result) => !result.ok)) {
    process.exitCode = 1;
  }
}

function runWatch() {
  runBuild();
  const watchedFiles = getBuildTargets()
    .flatMap((target) => readSource(target.sourcePath).files);
  console.log("Watching userscript source manifests for changes...");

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
  buildUserscriptTargets,
  buildUserscriptPaths,
  checkFreshnessTargets,
  checkFreshnessPaths,
  getAllowedSourceRoots,
  getBuildTargets,
  normalizeText,
  readManifestSource,
  readSource,
};
