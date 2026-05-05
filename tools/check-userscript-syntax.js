const { spawnSync } = require("node:child_process");
const path = require("node:path");

const repoRoot = path.resolve(__dirname, "..");

const USERSCRIPTS = [
  "cat-tool-chat.user.js",
  "cat-tool-lookup.user.js",
  "cat-tool-shortcuts.user.js",
  "cat-tool-tb.user.js",
  "nara-speller-auto.user.js",
];

let failed = false;

for (const script of USERSCRIPTS) {
  const rel = script;
  const abs = path.join(repoRoot, script);
  console.log(`node --check ${rel}`);
  const result = spawnSync(process.execPath, ["--check", abs], {
    cwd: repoRoot,
    encoding: "utf8",
  });

  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.status !== 0) failed = true;
}

if (failed) process.exit(1);
