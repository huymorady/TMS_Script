const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const repoRoot = path.resolve(__dirname, "..");
const manifestPath = path.join(repoRoot, "src", "cat-tool-chat", "manifest.json");
const batchActionsPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "17-handlers",
  "07-batch-actions.js",
);

function readManifestFiles() {
  return JSON.parse(fs.readFileSync(manifestPath, "utf8")).files;
}

function readBatchActionsSource() {
  return fs.readFileSync(batchActionsPath, "utf8");
}

function extractOnRunBatchPhase(source) {
  const start = source.indexOf("    async function onRunBatchPhase(phaseTag) {");
  assert.notEqual(start, -1, "onRunBatchPhase should exist");
  const end = source.indexOf("    // v0.7.34 (#D8-P1-6): refetch", start);
  assert.notEqual(end, -1, "onRunBatchPhase should end before refetch section");
  return source.slice(start, end);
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

test("batch phase runner delegates workflow steps to focused helpers", () => {
  const source = readBatchActionsSource();
  const runner = extractOnRunBatchPhase(source);

  [
    "function validateBatchPhaseStart(",
    "async function confirmBatchStorageOverwrite(",
    "async function confirmBatchOverridePreservation(",
    "function prepareBatchPhaseRun(",
    "async function executeBatchPhaseTask(",
    "function handleBatchPhaseSuccess(",
    "function handleBatchPhaseFailure(",
  ].forEach((signature) => {
    assert.ok(source.includes(signature), `${signature} should be defined`);
  });

  [
    "validateBatchPhaseStart(run, phaseTag, phaseLabel)",
    "await confirmBatchStorageOverwrite(run, phaseLabel)",
    "await confirmBatchOverridePreservation(run, phaseTag, phaseLabel)",
    "const execution = await executeBatchPhaseTask(run, phaseTag, phaseLabel)",
    "handleBatchPhaseSuccess(run, phaseTag, phaseLabel, execution)",
    "handleBatchPhaseFailure(run, phaseLabel, error)",
  ].forEach((call) => {
    assert.ok(runner.includes(call), `onRunBatchPhase should call ${call}`);
  });

  [
    "fetchSavedResultSnapshot(",
    "callPrefixPromptTran(",
    "pollTask(",
    "waitForExpectedBatchResult(",
    "storePhaseResult(",
  ].forEach((lowLevelCall) => {
    assert.ok(!runner.includes(lowLevelCall), `onRunBatchPhase should delegate ${lowLevelCall}`);
  });

  assert.ok(runner.split(/\r?\n/).length <= 45, "onRunBatchPhase should stay small after delegation");
});
