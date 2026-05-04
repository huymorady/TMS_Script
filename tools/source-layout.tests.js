const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const repoRoot = path.resolve(__dirname, "..");
const manifestPath = path.join(repoRoot, "src", "cat-tool-chat", "manifest.json");

function readManifestFiles() {
  return JSON.parse(fs.readFileSync(manifestPath, "utf8")).files;
}

test("large userscript sections are split into focused source folders", () => {
  const files = readManifestFiles();

  [
    "sections/16-modal/01-template.js",
    "sections/16-modal/02-styles.js",
    "sections/16-modal/03-selects.js",
    "sections/17-handlers/01-attach-handlers.js",
    "sections/17-handlers/07-batch-actions.js",
    "sections/20-settings/01-shell-and-tabs.js",
    "sections/20-settings/06-export-import.js",
  ].forEach((file) => {
    assert.ok(files.includes(file), `${file} should be included in manifest`);
  });

  [
    "sections/16-modal-template-css.js",
    "sections/17-event-handlers.js",
    "sections/20-settings-panel.js",
  ].forEach((file) => {
    assert.ok(!files.includes(file), `${file} should be replaced by focused source chunks`);
  });
});
