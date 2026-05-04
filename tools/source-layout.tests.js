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
const attachHandlersPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "17-handlers",
  "01-attach-handlers.js",
);
const reviewApplyPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "17-handlers",
  "06-final-edit-and-review-apply.js",
);
const reviewControlsPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "17-handlers",
  "02-review-controls.js",
);

function readManifestFiles() {
  return JSON.parse(fs.readFileSync(manifestPath, "utf8")).files;
}

function readBatchActionsSource() {
  return fs.readFileSync(batchActionsPath, "utf8");
}

function readAttachHandlersSource() {
  return fs.readFileSync(attachHandlersPath, "utf8");
}

function readReviewApplySource() {
  return fs.readFileSync(reviewApplyPath, "utf8");
}

function readReviewControlsSource() {
  return fs.readFileSync(reviewControlsPath, "utf8");
}

function extractOnRunBatchPhase(source) {
  const start = source.indexOf("    async function onRunBatchPhase(phaseTag) {");
  assert.notEqual(start, -1, "onRunBatchPhase should exist");
  const end = source.indexOf("    // v0.7.34 (#D8-P1-6): refetch", start);
  assert.notEqual(end, -1, "onRunBatchPhase should end before refetch section");
  return source.slice(start, end);
}

function extractAttachHandlers(source) {
  const start = source.indexOf("    function attachHandlers(el) {");
  assert.notEqual(start, -1, "attachHandlers should exist");
  return source.slice(start);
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

test("review apply buttons delegate through a shared apply-and-render helper", () => {
  const attachSource = readAttachHandlersSource();
  const reviewSource = readReviewApplySource();
  const attachHandlers = extractAttachHandlers(attachSource);

  assert.ok(
    reviewSource.includes("async function applyBatchAndRender("),
    "review apply helper should be defined",
  );
  assert.ok(
    reviewSource.includes("await applyBatchTranslationsByIds(ids)"),
    "review apply helper should call applyBatchTranslationsByIds",
  );
  assert.ok(
    reviewSource.includes("renderBatchRun();"),
    "review apply helper should refresh the batch panel",
  );
  assert.ok(
    reviewSource.includes("renderReviewTable();"),
    "review apply helper should refresh the review table",
  );

  [
    "applyBatchAndRender(getSelectedReviewIds)",
    "applyBatchAndRender(getReviewTranslationIds)",
    "applyBatchAndRender(getEditedReviewIds)",
  ].forEach((call) => {
    assert.ok(attachHandlers.includes(call), `attachHandlers should call ${call}`);
  });

  [
    "applyBatchTranslationsByIds(getSelectedReviewIds())",
    "applyBatchTranslationsByIds(getReviewTranslationIds())",
    "applyBatchTranslationsByIds(getEditedReviewIds())",
  ].forEach((directCall) => {
    assert.ok(!attachHandlers.includes(directCall), `attachHandlers should not call ${directCall}`);
  });
});

test("batch sidebar toggles share localStorage toggle wiring", () => {
  const source = readAttachHandlersSource();
  const attachHandlers = extractAttachHandlers(source);

  assert.ok(source.includes("function toggleLsFlag("), "toggleLsFlag helper should be defined");

  [
    "toggleLsFlag(compactBtn, {",
    "storageKey: LS_KEYS.COMPACT_MODE",
    "toggleLsFlag(promptLogBtn, {",
    "storageKey: LS_KEYS.VERBOSE_PROMPT_LOG_ENABLED",
  ].forEach((snippet) => {
    assert.ok(attachHandlers.includes(snippet), `attachHandlers should include ${snippet}`);
  });

  [
    "const applyCompact = (on) =>",
    "const applyPromptLog = (on) =>",
    "compactBtn.addEventListener('click', () =>",
    "promptLogBtn.addEventListener('click', () =>",
  ].forEach((duplicatePattern) => {
    assert.ok(!attachHandlers.includes(duplicatePattern), `attachHandlers should not keep ${duplicatePattern}`);
  });
});

test("review table row actions are delegated to named review-control helpers", () => {
  const attachSource = readAttachHandlersSource();
  const reviewControlsSource = readReviewControlsSource();
  const attachHandlers = extractAttachHandlers(attachSource);

  [
    "function attachReviewTableHandlers(",
    "async function onReviewTableClick(",
    "async function onReviewTableKeydown(",
    "function onReviewTableSelectionChange(",
    "async function copyReviewFinalText(",
    "async function handleReviewRevertFinal(",
  ].forEach((signature) => {
    assert.ok(reviewControlsSource.includes(signature), `${signature} should be defined`);
  });

  assert.ok(
    attachHandlers.includes("attachReviewTableHandlers(el);"),
    "attachHandlers should delegate review table wiring",
  );

  [
    "tw-btn-copy-final",
    "tw-btn-apply-final",
    "tw-btn-chat-refine",
    "tw-btn-edit-final",
    "tw-btn-revert-final",
    "tw-review-select-all",
    "e.key === 'ArrowDown'",
    "e.key === 'ArrowUp'",
  ].forEach((inlinePattern) => {
    assert.ok(!attachHandlers.includes(inlinePattern), `attachHandlers should not inline ${inlinePattern}`);
  });
});
