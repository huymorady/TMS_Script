const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..");

const USERSCRIPTS = [
  "cat-nara-review.user.js",
  "cat-tool-chat.user.js",
  "cat-tool-lookup.user.js",
  "cat-tool-shortcuts.user.js",
  "cat-tool-tb.user.js",
  "nara-speller-auto.user.js",
  "tms-api-logger-debug.user.js",
];

function collectJsFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) return collectJsFiles(fullPath);
      if (entry.isFile() && entry.name.endsWith(".js")) return [fullPath];
      return [];
    })
    .sort();
}

function collectSyntaxTargets(root = repoRoot) {
  return [
    ...USERSCRIPTS.map((script) => path.join(root, script)),
    ...collectJsFiles(path.join(root, "src", "shared")),
  ];
}

function runSyntaxCheck(targets = collectSyntaxTargets(repoRoot)) {
  let failed = false;

  for (const abs of targets) {
    const rel = path.relative(repoRoot, abs);
    console.log(`node --check ${rel}`);
    const result = spawnSync(process.execPath, ["--check", abs], {
      cwd: repoRoot,
      encoding: "utf8",
    });

    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.status !== 0) failed = true;
  }

  return !failed;
}

if (require.main === module) {
  if (!runSyntaxCheck()) process.exit(1);
}

module.exports = {
  collectSyntaxTargets,
  runSyntaxCheck,
};
