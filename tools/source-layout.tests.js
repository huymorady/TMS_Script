const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const repoRoot = path.resolve(__dirname, "..");
const userscriptPath = path.join(repoRoot, "cat-tool-chat.user.js");
const manifestPath = path.join(repoRoot, "src", "cat-tool-chat", "manifest.json");
const docsReadmePath = path.join(repoRoot, "chat", "docs", "README.md");
const patchPlaybookPath = path.join(repoRoot, "chat", "docs", "patch-playbook.md");
const sourceNavigationPath = path.join(repoRoot, "chat", "docs", "source-navigation.md");
const commentPolicyPath = path.join(repoRoot, "chat", "docs", "comment-policy.md");
const commentRationaleMapPath = path.join(
  repoRoot,
  "chat",
  "docs",
  "comment-rationale-map.md",
);
const batchActionsPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "17-handlers",
  "07-batch-actions.js",
);
const batchRenderPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "17-handlers",
  "04-batch-render.js",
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
const reviewHistoryPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "17-handlers",
  "05-review-history.js",
);
const settingsShellPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "20-settings",
  "01-shell-and-tabs.js",
);
const settingsCategoryPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "20-settings",
  "03-category-guidelines.js",
);
const settingsSystemPromptsPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "20-settings",
  "04-system-prompts.js",
);
const settingsWorkspacePath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "20-settings",
  "05-workspace.js",
);
const chatFlowPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "19-chat-flow.js",
);
const apiPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "04-api.js",
);
const compactHelpersPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "05-batch-compact-helpers.js",
);
const activeSegmentPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "10-active-segment.js",
);
const textareaDomPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "06-textarea-dom.js",
);
const modalTemplatePath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "16-modal",
  "01-template.js",
);
const modalStylesPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "16-modal",
  "02-styles.js",
);
const modalInteractionPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "17-handlers",
  "03-modal-interaction.js",
);
const appliedFromBatchPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "11-applied-from-batch.js",
);
const reviewOverridesPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "12-review-overrides.js",
);
const contextPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "14-context-and-prompts.js",
);
const batchStatePath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "15-batch-state.js",
);
const utilsPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "02-utils.js",
);
const activityPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "03-activity.js",
);
const lifecyclePath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "18-modal-lifecycle.js",
);
const constantsPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "01-constants.js",
);
const sessionsPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "07-sessions.js",
);
const backupPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "08-idb-backup.js",
);
const promptsPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "09-prompts.js",
);
const batchToChatPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "13-batch-to-chat.js",
);
const hotkeysPath = path.join(
  repoRoot,
  "src",
  "cat-tool-chat",
  "sections",
  "21-hotkeys-debug.js",
);

function readManifestFiles() {
  return JSON.parse(fs.readFileSync(manifestPath, "utf8")).files;
}

function readUserscriptSource() {
  return fs.readFileSync(userscriptPath, "utf8");
}

function readDocsReadmeSource() {
  return fs.readFileSync(docsReadmePath, "utf8");
}

function readPatchPlaybookSource() {
  return fs.readFileSync(patchPlaybookPath, "utf8");
}

function readSourceNavigationSource() {
  return fs.readFileSync(sourceNavigationPath, "utf8");
}

function readCommentPolicySource() {
  return fs.readFileSync(commentPolicyPath, "utf8");
}

function readCommentRationaleMapSource() {
  return fs.readFileSync(commentRationaleMapPath, "utf8");
}

function readAllChatSourceChunks() {
  return readManifestFiles()
    .map((file) => path.join(repoRoot, "src", "cat-tool-chat", file))
    .map((filePath) => fs.readFileSync(filePath, "utf8"))
    .join("\n");
}

function readSectionSourcesInRange(startSection, endSection) {
  return readManifestFiles()
    .filter((file) => {
      const match = file.match(/^sections\/(\d+)(?:-|\/)/);
      if (!match) return false;
      const section = Number(match[1]);
      return section >= startSection && section <= endSection;
    })
    .map((file) => ({
      file,
      source: fs.readFileSync(path.join(repoRoot, "src", "cat-tool-chat", file), "utf8"),
    }));
}

function lineNumberAt(source, index) {
  return source.slice(0, index).split(/\r?\n/).length;
}

function readBatchActionsSource() {
  return fs.readFileSync(batchActionsPath, "utf8");
}

function readBatchRenderSource() {
  return fs.readFileSync(batchRenderPath, "utf8");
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

function readReviewHistorySource() {
  return fs.readFileSync(reviewHistoryPath, "utf8");
}

function readSettingsShellSource() {
  return fs.readFileSync(settingsShellPath, "utf8");
}

function readSettingsCategorySource() {
  return fs.readFileSync(settingsCategoryPath, "utf8");
}

function readSettingsSystemPromptsSource() {
  return fs.readFileSync(settingsSystemPromptsPath, "utf8");
}

function readSettingsWorkspaceSource() {
  return fs.readFileSync(settingsWorkspacePath, "utf8");
}

function readChatFlowSource() {
  return fs.readFileSync(chatFlowPath, "utf8");
}

function readApiSource() {
  return fs.readFileSync(apiPath, "utf8");
}

function readCompactHelpersSource() {
  return fs.readFileSync(compactHelpersPath, "utf8");
}

function readActiveSegmentSource() {
  return fs.readFileSync(activeSegmentPath, "utf8");
}

function readTextareaDomSource() {
  return fs.readFileSync(textareaDomPath, "utf8");
}

function readModalTemplateSource() {
  return fs.readFileSync(modalTemplatePath, "utf8");
}

function readModalStylesSource() {
  return fs.readFileSync(modalStylesPath, "utf8");
}

function readModalInteractionSource() {
  return fs.readFileSync(modalInteractionPath, "utf8");
}

function readAppliedFromBatchSource() {
  return fs.readFileSync(appliedFromBatchPath, "utf8");
}

function readReviewOverridesSource() {
  return fs.readFileSync(reviewOverridesPath, "utf8");
}

function readContextSource() {
  return fs.readFileSync(contextPath, "utf8");
}

function readBatchStateSource() {
  return fs.readFileSync(batchStatePath, "utf8");
}

function readUtilsSource() {
  return fs.readFileSync(utilsPath, "utf8");
}

function readActivitySource() {
  return fs.readFileSync(activityPath, "utf8");
}

function readLifecycleSource() {
  return fs.readFileSync(lifecyclePath, "utf8");
}

function readConstantsSource() {
  return fs.readFileSync(constantsPath, "utf8");
}

function readSessionsSource() {
  return fs.readFileSync(sessionsPath, "utf8");
}

function readBackupSource() {
  return fs.readFileSync(backupPath, "utf8");
}

function readPromptsSource() {
  return fs.readFileSync(promptsPath, "utf8");
}

function readBatchToChatSource() {
  return fs.readFileSync(batchToChatPath, "utf8");
}

function readHotkeysSource() {
  return fs.readFileSync(hotkeysPath, "utf8");
}

function extractOnRunBatchPhase(source) {
  const start = source.indexOf("    async function onRunBatchPhase(phaseTag) {");
  assert.notEqual(start, -1, "onRunBatchPhase should exist");
  const end = source.indexOf("    async function onBatchRefetchResult()", start);
  assert.notEqual(end, -1, "onRunBatchPhase should end before refetch section");
  return source.slice(start, end);
}

function extractAttachHandlers(source) {
  const start = source.indexOf("    function attachHandlers(el) {");
  assert.notEqual(start, -1, "attachHandlers should exist");
  return source.slice(start);
}

function extractSettingsShellSetup(source) {
  const start = source.indexOf("    function showSettingsPanel() {");
  assert.notEqual(start, -1, "showSettingsPanel should exist");
  const tabHandlerStart = source.indexOf("        attachSettingsTabHandlers(overlay, {", start);
  assert.notEqual(tabHandlerStart, -1, "settings shell setup should delegate tab handlers");
  const end = source.indexOf("        });", tabHandlerStart);
  assert.notEqual(end, -1, "settings shell setup should close delegated tab handler block");
  return source.slice(start, end + "        });".length);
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

test("module ToC line anchors match built section markers", () => {
  const source = readUserscriptSource();
  const tocAnchors = new Map();
  for (const match of source.matchAll(/\/\/\s+(§\d+)\s+.*?~(\d+)/g)) {
    tocAnchors.set(match[1], Number(match[2]));
  }

  for (let section = 1; section <= 21; section += 1) {
    const label = `§${section}`;
    const expectedLine = tocAnchors.get(label);
    assert.ok(Number.isFinite(expectedLine), `ToC should include ${label}`);

    const marker = source.match(new RegExp(`^    // ${label}`, "m"));
    assert.ok(marker, `built userscript should include a ${label} marker`);
    const actualLine = lineNumberAt(source, marker.index);
    const drift = Math.abs(actualLine - expectedLine);
    assert.ok(
      drift <= 20,
      `ToC ${label} says ~${expectedLine}, but built marker is at ${actualLine}`,
    );
  }
});

test("comment policy is documented and linked", () => {
  const policy = readCommentPolicySource();
  const readme = readDocsReadmeSource();
  const playbook = readPatchPlaybookSource();
  const navigation = readSourceNavigationSource();

  [
    "스크립트 안에 남기는 주석",
    "문서로 옮기는 내용",
    "한국어 표현 점검",
    "버전 이력 주석",
  ].forEach((snippet) => {
    assert.ok(policy.includes(snippet), `comment policy should describe ${snippet}`);
  });

  [
    "[comment-policy.md](comment-policy.md)",
    "comment-policy.md",
  ].forEach((snippet) => {
    assert.ok(
      readme.includes(snippet) || playbook.includes(snippet) || navigation.includes(snippet),
      `docs should link comment policy with ${snippet}`,
    );
  });
});

test("comment rationale map is documented and linked", () => {
  const map = readCommentRationaleMapSource();
  const readme = readDocsReadmeSource();
  const policy = readCommentPolicySource();

  assert.ok(
    readme.includes("[comment-rationale-map.md](comment-rationale-map.md)"),
    "docs README should link the comment rationale map",
  );
  assert.ok(
    policy.includes("comment-rationale-map.md"),
    "comment policy should point cleanup rationale summaries to the map",
  );

  [
    "# cat-tool-chat 주석 정리 맵",
    "원문 아카이브가 아님",
    "유지 여부",
    "폐기 기준",
    "보관 기준",
  ].forEach((snippet) => {
    assert.ok(map.includes(snippet), `comment rationale map should include ${snippet}`);
  });

  for (let section = 1; section <= 21; section += 1) {
    assert.ok(map.includes(`§${section}`), `comment rationale map should cover §${section}`);
  }
});

test("userscript comments avoid known Korean typo regressions", () => {
  const haystack = [
    readUserscriptSource(),
    readAllChatSourceChunks(),
  ].join("\n");

  [
    "프로프트",
    "접고는",
    "챕으로",
    "덼어쓰기",
    "부패당",
    "잘주 광쭐",
    "한근",
    "TB 매칭 옥션",
    "caseSensitive/minLen 옥션",
    "더팝",
    "원소실",
    "괄아서",
    "워래된",
    "추소의",
    "옥은",
    "이되어",
    "끌새",
  ].forEach((badPhrase) => {
    assert.ok(!haystack.includes(badPhrase), `unexpected Korean typo remains: ${badPhrase}`);
  });
});

test("core source comments keep wave-1 version history in docs", () => {
  const wave1Files = [
    constantsPath,
    utilsPath,
    activityPath,
    apiPath,
    compactHelpersPath,
    textareaDomPath,
    sessionsPath,
    backupPath,
  ];

  for (const file of wave1Files) {
    const source = fs.readFileSync(file, "utf8");
    const offenders = source
      .split(/\r?\n/)
      .filter((line) => /^\s*\/\//.test(line) && /v0\.\d+\.\d+/.test(line));

    assert.deepEqual(
      offenders,
      [],
      `${path.relative(repoRoot, file)} should not keep old patch-version inline comments`,
    );
  }
});

test("prompt and batch source comments keep wave-2 version history in docs", () => {
  const wave2Files = [
    promptsPath,
    activeSegmentPath,
    appliedFromBatchPath,
    reviewOverridesPath,
    batchToChatPath,
    contextPath,
    batchStatePath,
  ];

  for (const file of wave2Files) {
    const source = fs.readFileSync(file, "utf8");
    const offenders = source
      .split(/\r?\n/)
      .filter((line) => /^\s*\/\//.test(line) && /v0\.\d+\.\d+/.test(line));

    assert.deepEqual(
      offenders,
      [],
      `${path.relative(repoRoot, file)} should not keep old patch-version inline comments`,
    );
  }
});

test("ui and handler source comments keep wave-3 version history in docs", () => {
  const wave3Sources = readSectionSourcesInRange(16, 21);
  assert.ok(wave3Sources.length > 0, "wave-3 section sources should be discovered from manifest");

  for (const { file, source } of wave3Sources) {
    const offenders = Array.from(source.matchAll(/v0\.\d+\.\d+/g), (match) => match[0]);
    assert.deepEqual(
      offenders,
      [],
      `${file} should not keep old patch-version inline comments`,
    );
  }
});

test("batch phase runner delegates workflow steps to focused helpers", () => {
  const source = readBatchActionsSource();
  const runner = extractOnRunBatchPhase(source);

  [
    "function validateBatchPhaseStart(",
    "async function confirmCompletedBatchPhaseRerun(",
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
    "await confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel)",
    "await confirmBatchStorageOverwrite(run, phaseTag, phaseLabel)",
    "await confirmBatchOverridePreservation(run, phaseTag, phaseLabel)",
    "const execution = await executeBatchPhaseTask(run, phaseTag, phaseLabel)",
    "handleBatchPhaseSuccess(run, phaseTag, phaseLabel, execution)",
    "handleBatchPhaseFailure(run, phaseTag, phaseLabel, error)",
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

test("phase display text does not rewrite normalized Phase 3 labels", () => {
  const constants = readConstantsSource();

  assert.match(
    constants,
    /function phaseDisplayText\(text\)/,
    "phaseDisplayText should stay centralized in constants",
  );
  assert.doesNotMatch(
    constants,
    /Phase \(1\\\+2\|4\\\+5\|3\)/,
    "phaseDisplayText must not treat displayed 'Phase 3' as legacy internal tag 3",
  );
  assert.match(
    constants,
    /phase=\(1\\\+2\|4\\\+5\|3\)/,
    "legacy raw phase=... diagnostics can still be normalized in the bugfix patch",
  );
});

test("completed batch phase rerun asks for explicit confirmation before overwrite", () => {
  const batchActions = readBatchActionsSource();
  const runner = extractOnRunBatchPhase(batchActions);
  const completedConfirmIndex = runner.indexOf("confirmCompletedBatchPhaseRerun(run, phaseTag, phaseLabel)");
  const overwriteConfirmIndex = runner.indexOf("confirmBatchStorageOverwrite(run, phaseTag, phaseLabel)");

  assert.notEqual(completedConfirmIndex, -1, "completed phase rerun confirmation should exist");
  assert.notEqual(overwriteConfirmIndex, -1, "storage overwrite confirmation should still exist");
  assert.ok(
    completedConfirmIndex < overwriteConfirmIndex,
    "completed phase confirmation should appear before storage overwrite confirmation",
  );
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

test("settings panel delegates tab and workspace event wiring to named helpers", () => {
  const shellSource = readSettingsShellSource();
  const shellSetup = extractSettingsShellSetup(shellSource);
  const workspaceSource = readSettingsWorkspaceSource();

  assert.ok(
    shellSource.includes("function attachSettingsTabHandlers("),
    "settings tab helper should be defined",
  );
  assert.ok(
    shellSetup.includes("attachSettingsTabHandlers(overlay, {"),
    "showSettingsPanel should delegate tab wiring",
  );

  [
    "tabButtons.forEach(btn => {",
    "btn.addEventListener('click', () => {",
  ].forEach((inlinePattern) => {
    assert.ok(!shellSetup.includes(inlinePattern), `showSettingsPanel should not inline ${inlinePattern}`);
  });

  [
    "function attachWorkspaceHandlers(",
    "function attachWorkspaceRunsHandlers(",
    "async function onWorkspaceRunsClick(",
    "function attachWorkspaceOverridesHandlers(",
    "async function onWorkspaceOverridesClick(",
    "function attachWorkspaceSlotsHandlers(",
    "async function onWorkspaceSlotsClick(",
    "function attachWorkspaceActivityHandlers(",
    "async function onWorkspaceActivityClick(",
    "function attachRunSessionsPopoverHandlers(",
    "function attachWorkspaceDangerHandlers(",
    "async function onWorkspaceDangerClick(",
    "function attachSessionMaintenanceHandlers(",
  ].forEach((signature) => {
    assert.ok(workspaceSource.includes(signature), `${signature} should be defined`);
  });

  assert.ok(
    workspaceSource.includes("attachWorkspaceHandlers();"),
    "workspace settings should call attachWorkspaceHandlers",
  );

  [
    "runsSection.addEventListener('click', async (e) => {",
    "overridesSection.addEventListener('click', async (e) => {",
    "slotsSection.addEventListener('click', async (e) => {",
    "activitySection.addEventListener('click', async (e) => {",
    "_runsForSessions.addEventListener('click', (e) => {",
    "dangerSection.addEventListener('click', async (e) => {",
    "$('.tw-btn-session-prune', overlay).addEventListener('click', () => {",
  ].forEach((inlinePattern) => {
    assert.ok(!workspaceSource.includes(inlinePattern), `workspace settings should not inline ${inlinePattern}`);
  });
});

test("category guideline settings delegate card toolbar and editor events to named helpers", () => {
  const source = readSettingsCategorySource();

  [
    "function attachCategoryGuidelineHandlers(",
    "function attachCategoryToolbarHandlers(",
    "function onCategoryEnableToggleChange(",
    "function onCategorySearchInput(",
    "function scheduleCategoryExpandPanelPosition(",
    "function attachCategoryCardHandlers(",
    "function onCategoryCardClick(",
    "function attachCategoryExpandPanelHandlers(",
    "function commitCategoryGuidelineEdit(",
    "function onCategoryExpandCloseClick(",
  ].forEach((signature) => {
    assert.ok(source.includes(signature), `${signature} should be defined`);
  });

  assert.ok(
    source.includes("attachCategoryGuidelineHandlers({"),
    "refreshCategoryGuidelines should delegate category wiring",
  );

  [
    "card.addEventListener('click', () => {",
    "enableToggle.addEventListener('change', () => {",
    "searchEl.addEventListener('input', () => refreshCategoryGuidelines())",
    "closeBtn.addEventListener('click', (ev) => {",
  ].forEach((inlinePattern) => {
    assert.ok(!source.includes(inlinePattern), `category settings should not inline ${inlinePattern}`);
  });
});

test("system prompt settings delegate list and editor events to named helpers", () => {
  const source = readSettingsSystemPromptsSource();

  [
    "function refreshSystemPrompts(",
    "function attachSystemPromptHandlers(",
    "function attachSystemPromptListHandlers(",
    "function selectSystemPromptForEdit(",
    "function onSettingsCloseClick(",
    "function onSettingsNewPromptClick(",
    "function onSettingsSavePromptClick(",
    "async function onSettingsDeletePromptClick(",
  ].forEach((signature) => {
    assert.ok(source.includes(signature), `${signature} should be defined`);
  });

  [
    "refreshSystemPrompts();",
    "attachSystemPromptHandlers();",
  ].forEach((call) => {
    assert.ok(source.includes(call), `system prompt settings should include ${call}`);
  });

  [
    "item.addEventListener('click', () => {",
    "$('.tw-btn-settings-close', overlay).addEventListener('click', () => {",
    "$('.tw-btn-settings-new', overlay).addEventListener('click', () => {",
    "$('.tw-btn-settings-save', overlay).addEventListener('click', () => {",
    "$('.tw-btn-settings-delete', overlay).addEventListener('click', async () => {",
  ].forEach((inlinePattern) => {
    assert.ok(!source.includes(inlinePattern), `system prompt settings should not inline ${inlinePattern}`);
  });
});

test("chat send flow guards progress DOM updates after modal detach", () => {
  const source = readChatFlowSource();

  assert.ok(
    source.includes("function isChatProgressMessageConnected("),
    "chat flow should define a named progress-message connection guard",
  );
  assert.ok(
    source.includes("if (isChatProgressMessageConnected(progressMsg))"),
    "onSend should check the progress message is still connected before final DOM writes",
  );
  assert.ok(
    source.includes("if (isModalOwnedNode(sendBtn)) sendBtn.disabled = false;"),
    "onSend should only re-enable the send button while it belongs to the current modal",
  );
});

test("chat send session save failures stop unsafe progress", () => {
  const chat = readChatFlowSource();
  const onSendStart = chat.indexOf("    async function onSend() {");
  assert.notEqual(onSendStart, -1, "onSend should exist");
  const onResetStart = chat.indexOf("    async function onResetSession()", onSendStart);
  assert.notEqual(onResetStart, -1, "onSend should end before onResetSession");
  const onSendSource = chat.slice(onSendStart, onResetStart);

  const userSaveIndex = onSendSource.indexOf("const userSessionSaved = setSession(requestStringId, session);");
  const appendUserIndex = onSendSource.indexOf("appendMessage('user', userMessage);");
  const inputClearIndex = onSendSource.indexOf("input.value = '';");
  const apiCallIndex = onSendSource.indexOf("const taskId = await callPrefixPromptTran");
  assert.ok(userSaveIndex > -1, "user message save should be assigned to a boolean");
  assert.ok(appendUserIndex > userSaveIndex, "user UI append should happen after save check");
  assert.ok(inputClearIndex > userSaveIndex, "input clearing should happen after save check");
  assert.ok(apiCallIndex > userSaveIndex, "API call should happen after save check");
  const userFailureGuard = onSendSource.slice(userSaveIndex, appendUserIndex);
  assert.ok(userFailureGuard.includes("if (!userSessionSaved)"), "user save failure should be checked before UI append");
  assert.ok(userFailureGuard.includes("return;"), "user save failure should stop before API call");

  const aiSaveIndex = onSendSource.indexOf("const aiSessionSaved = setSession(requestStringId, freshSession);");
  assert.ok(aiSaveIndex > -1, "AI response save should be assigned to a boolean");
  const aiSaveGuard = onSendSource.slice(aiSaveIndex, onSendSource.indexOf("            // UI/segment 변경", aiSaveIndex));
  assert.ok(aiSaveGuard.includes("if (!aiSessionSaved)"), "AI save failure should be checked");
  assert.ok(aiSaveGuard.includes("markChatResponseUnsaved(progressMsg);"), "AI save failure should mark visible response as unsaved");
  assert.ok(chat.includes("function markChatResponseUnsaved(msgEl)"), "unsaved chat response marker helper should exist");
});

test("chat lifecycle safety helpers are explicit", () => {
  const lifecycle = readLifecycleSource();
  const chat = readChatFlowSource();

  [
    "function nextSegmentLifecycleToken(",
    "let segmentWatcherEpoch = 0n",
    "const myEpoch = nextSegmentWatcherEpoch()",
    "loadSegmentInfo._token = 0n",
    "function renderSegmentContext(",
    "contentEl.innerHTML = renderSegmentContext(seg, stringId)",
  ].forEach((snippet) => {
    assert.ok(lifecycle.includes(snippet), `lifecycle should include ${snippet}`);
  });

  assert.ok(
    !lifecycle.includes("const sections = [];"),
    "loadSegmentInfo should delegate context HTML rendering",
  );

  [
    "function createChatRunIdTag(",
    "function appendBatchSeedMessage(",
    "appendBatchSeedMessage(runId)",
    "contentEl.appendChild(createChatRunIdTag(runId))",
  ].forEach((snippet) => {
    assert.ok(chat.includes(snippet), `chat seed DOM rendering should include ${snippet}`);
  });

  assert.ok(
    !chat.includes("indexOf('시드됨')"),
    "runId tag insertion should not depend on Korean seed text search",
  );

  [
    "const actionStringId = currentStringId;",
    "const session = getSession(actionStringId);",
    "setReviewOverride(runId, actionStringId, text)",
    "const requestStringId = currentStringId;",
    "const session = getSession(requestStringId);",
  ].forEach((snippet) => {
    assert.ok(chat.includes(snippet), `chat action snapshots should include ${snippet}`);
  });
});

test("small known-issue fixes are backed by named guards", () => {
  const api = readApiSource();
  const compact = readCompactHelpersSource();
  const activeSegment = readActiveSegmentSource();
  const applied = readAppliedFromBatchSource();
  const chat = readChatFlowSource();
  const context = readContextSource();
  const batchActions = readBatchActionsSource();

  assert.ok(
    api.includes("async function fetchActiveResultSnapshot("),
    "API layer should expose a fetchOk-aware chat result reader",
  );
  assert.ok(
    chat.includes("if (!resultSnapshot.fetchOk)"),
    "onSend should fail closed when chat result readback cannot confirm the segment",
  );
  assert.ok(
    compact.includes("if (id == null) return '';") &&
      compact.includes("return String(id ?? '').trim();"),
    "normalizeId should return only primitive number/string keys",
  );
  assert.ok(
    activeSegment.includes("const m = key.match(/stringItem(\\d+)/);"),
    "active segment id extraction should require an explicit stringItem key",
  );
  assert.ok(
    !activeSegment.includes("key.match(/(\\d+)$/)"),
    "active segment id extraction should not fall back to arbitrary trailing digits",
  );
  assert.ok(
    applied.includes("textLength: body.length,"),
    "applied-from-batch records should store textLength beside the short hash without full text",
  );
  assert.ok(
    context.includes("[Context ID]"),
    "segment context should include the explicit Context ID label",
  );
  assert.ok(
    batchActions.includes("normalizeActiveCategoryIdsWithMeta(rawCats)") &&
      batchActions.includes("run.activeCategoryIds = categoryMeta.ids;"),
    "Phase result storage should normalize category ids through CATEGORY_ID_SET",
  );
});

test("storage and activity infra use focused maintenance helpers", () => {
  const utils = readUtilsSource();
  const activity = readActivitySource();
  const lifecycle = readLifecycleSource();

  assert.ok(
    utils.includes("function pruneCorruptedStorageQuarantine("),
    "utils should define corrupted-storage quarantine pruning",
  );
  assert.ok(
    activity.includes("function copyActivityMeta("),
    "activity logging should use a named meta copy helper",
  );
  assert.ok(
    activity.includes("entry.meta = copyActivityMeta(meta);"),
    "logActivity should delegate meta copying",
  );
  assert.ok(
    lifecycle.includes("pruneCorruptedStorageQuarantine();"),
    "modal-open maintenance should prune old corrupted localStorage keys",
  );
});

test("storage backup maintenance is timeout, timestamp, and cache aware", () => {
  const constants = readConstantsSource();
  const sessions = readSessionsSource();
  const backup = readBackupSource();
  const lifecycle = readLifecycleSource();
  const workspace = readSettingsWorkspaceSource();

  [
    "const IDB_REQUEST_TIMEOUT_MS",
    "const IDB_TRANSACTION_TIMEOUT_MS",
    "const MODAL_MAINTENANCE_INTERVAL_MS",
  ].forEach((snippet) => {
    assert.ok(constants.includes(snippet), `constants should include ${snippet}`);
  });

  [
    "function settleIdbOnce(",
    "function _idbReq(req, {",
    "function parseBackupSavedAt(",
    "function _stripRunForBackup(run, { includeRaw = false } = {})",
    "function buildBackupSnapshot(trigger = 'manual', options = {})",
    "timerRef.id = setTimeout(() =>",
    "putReq.onerror = () =>",
  ].forEach((snippet) => {
    assert.ok(backup.includes(snippet), `backup helpers should include ${snippet}`);
  });

  assert.ok(
    backup.includes("parseBackupSavedAt(b) - parseBackupSavedAt(a)"),
    "latest backup sort should use parsed timestamps",
  );
  assert.ok(
    sessions.includes("hasErrors: errors.length > 0"),
    "workspace stats should expose a partial-failure flag",
  );
  assert.ok(
    workspace.includes("ws.hasErrors"),
    "workspace stats UI should surface partial stat failures",
  );
  assert.ok(
    lifecycle.includes("async function runModalOpenMaintenance(") &&
      lifecycle.includes("await runModalOpenMaintenance();"),
    "modal open should delegate cached maintenance",
  );
});

test("storage tuning controls drive retention and polling constants", () => {
  const constants = readConstantsSource();
  const utils = readUtilsSource();
  const sessions = readSessionsSource();
  const backup = readBackupSource();
  const batchState = readBatchStateSource();
  const lifecycle = readLifecycleSource();
  const shell = readSettingsShellSource();
  const workspace = readSettingsWorkspaceSource();

  [
    "STORAGE_TUNING: 'tms_workflow_storage_tuning_v1'",
    "const STORAGE_TUNING_DEFAULTS",
    "const STORAGE_TUNING_LIMITS",
  ].forEach((snippet) => {
    assert.ok(constants.includes(snippet), `constants should include ${snippet}`);
  });

  [
    "function normalizeStorageTuning(",
    "function loadStorageTuning(",
    "function saveStorageTuning(",
    "function resetStorageTuning(",
    "function getStorageTuningValue(",
    "function getBatchRunRetentionPolicy(",
  ].forEach((signature) => {
    assert.ok(utils.includes(signature), `utils should define ${signature}`);
  });

  assert.ok(
    sessions.includes("getStorageTuningValue('sessionTtlDays')"),
    "session TTL should read from storage tuning",
  );
  assert.ok(
    backup.includes("getStorageTuningValue('sessionBackupThreshold')"),
    "session backup threshold should read from storage tuning",
  );
  assert.ok(
    batchState.includes("function normalizeSaveBatchRunsOptions(") &&
      batchState.includes("getStorageTuningValue('batchRunsLimit')") &&
      batchState.includes("options.skipGc === true"),
    "batch run save should use tuned limit and explicit skipGc contract",
  );
  assert.ok(
    lifecycle.includes("getStorageTuningValue('segmentPollIntervalMs')"),
    "segment watcher interval should read from storage tuning",
  );
  assert.ok(
    shell.includes("tw-ws-tuning-section") &&
      shell.includes('data-tuning-key="sessionTtlDays"') &&
      shell.includes('data-tuning-key="batchRunsLimit"'),
    "workspace settings shell should render tuning inputs",
  );
  assert.ok(
    workspace.includes("function attachStorageTuningHandlers(") &&
      workspace.includes("saveStorageTuning(") &&
      workspace.includes("resetStorageTuning()"),
    "workspace settings should wire save/reset tuning handlers",
  );
});

test("workspace stats reset and hotkey policies are explicit", () => {
  const shell = readSettingsShellSource();
  const workspace = readSettingsWorkspaceSource();
  const hotkeys = readHotkeysSource();

  [
    "let _workspaceStatsCache = null",
    "function invalidateWorkspaceStatsCache(",
    "function getCachedWorkspaceStats(",
    "function refreshSessionStats(options = {})",
    "getCachedWorkspaceStats(options)",
  ].forEach((snippet) => {
    assert.ok(workspace.includes(snippet), `workspace stats cache should include ${snippet}`);
  });

  [
    "refreshSessionStats({ force: true",
    "invalidateWorkspaceStatsCache('",
  ].forEach((snippet) => {
    assert.ok(workspace.includes(snippet), `workspace mutation paths should include ${snippet}`);
  });

  [
    "function createVerifiedPreResetBackup(",
    "await createVerifiedPreResetBackup(label)",
  ].forEach((snippet) => {
    assert.ok(workspace.includes(snippet), `verified reset backup should include ${snippet}`);
  });
  assert.ok(
    workspace.includes("초기화 전 백업") && shell.includes("초기화 전 백업"),
    "verified reset backup copy should mention pre-reset backup",
  );
  assert.ok(
    !shell.includes("사전 백업 자동"),
    "danger zone copy should not imply an unchecked automatic backup",
  );

  [
    "const HOTKEY_FOCUS_POLICIES = Object.freeze",
    "function shouldHandleAltZForTarget(",
    "const hotkeyDecision = shouldHandleAltZForTarget(tgt)",
    "HOTKEY_FOCUS_POLICIES, shouldHandleAltZForTarget",
  ].forEach((snippet) => {
    assert.ok(hotkeys.includes(snippet), `hotkey policy code should include ${snippet}`);
  });
});

test("batch API retry contracts are explicit", () => {
  const constants = readConstantsSource();
  const compact = readCompactHelpersSource();
  const batchState = readBatchStateSource();
  const batchActions = readBatchActionsSource();

  [
    "const BATCH_NOTES_CHUNK_SIZE = 100",
    "const BATCH_NOTES_CHUNK_MIN = 10",
    "const BATCH_STALE_CONFIRM_ATTEMPTS = 3",
    "const BATCH_STALE_CONFIRM_INTERVAL_MS = 1000",
  ].forEach((snippet) => {
    assert.ok(constants.includes(snippet), `constants should include ${snippet}`);
  });

  [
    "function normalizeBatchNotesChunkSize(",
    "function isRetryableBatchNotesError(",
    "async function fetchBatchNotesChunk(",
    "function mergeBatchNotes(",
    "const allowedIdSet = new Set(uniqueIds)",
    "ignoredStringIds",
  ].forEach((signature) => {
    assert.ok(batchState.includes(signature), `${signature} should be defined`);
  });

  assert.ok(
    batchState.includes("chunkSize = Math.max(BATCH_NOTES_CHUNK_MIN, Math.floor(chunkSize / 2))"),
    "fetchBatchNotes should shrink retryable chunks before retrying",
  );
  assert.ok(
    batchState.includes("const snapshot = await fetchSavedResultSnapshot(run.storageStringId)"),
    "result polling should keep the full snapshot object",
  );
  assert.match(
    batchState,
    /if \(!snapshot\.fetchOk\)[\s\S]{0,500}SNAPSHOT_FAIL/,
    "result polling should fail closed when snapshot fetch never succeeds",
  );
  assert.ok(
    batchState.includes("async function waitForExpectedBatchResultWithStaleConfirm("),
    "stale confirmation helper should be defined",
  );
  assert.ok(
    batchActions.includes("waitForExpectedBatchResultWithStaleConfirm(run, phaseTag, previousRaw, attemptId, {"),
    "phase execution should use the stale confirmation helper",
  );
  assert.ok(
    compact.includes("function repairParsedPhaseExtraIds("),
    "compact helpers should define deterministic extra-only repair",
  );
  assert.ok(
    compact.includes("function repairParsedEscapedControlTokens("),
    "compact helpers should define escaped-control token repair",
  );
  assert.ok(
    batchActions.includes("tryNormalizeParsedEscapedControlTokens(run, phaseTag, acceptedParsed)"),
    "phase execution should normalize escaped-control tokens before validation",
  );
  assert.ok(
    batchActions.includes("tryRepairParsedPhase(run, phaseTag, acceptedParsed, validation)"),
    "phase execution should try deterministic repair after validation failure",
  );
  assert.ok(
    batchActions.includes("repair: repair?.metadata || null"),
    "phase results should persist repair metadata when repair succeeds",
  );
  [
    "function summarizeSavedResultShape(",
    "function formatSavedResultShapeSummary(",
    "function classifySavedResultShapeIssue(",
  ].forEach((signature) => {
    assert.ok(compact.includes(signature), `${signature} should be defined`);
  });
  assert.ok(batchState.includes("summarizeSavedResultShape(raw, expectedPhase)"));
  assert.ok(batchState.includes("formatSavedResultShapeSummary(shape)"));
  assert.ok(
    batchState.includes("const expectedPhaseLabel = phaseDisplayLabel(expectedPhase)"),
    "result polling should keep user-facing Phase labels separate from internal phase tags",
  );
  assert.ok(
    readHotkeysSource().includes("classifySavedResultShapeIssue"),
    "shape issue classifier should be exposed for local tests",
  );
  assert.ok(
    batchState.includes("# Phase 2 TSV output contract"),
    "Phase 2 prompt should advertise the TSV output contract",
  );
  assert.ok(
    batchState.includes("# Phase 3 TSV output contract"),
    "Phase 3 prompt should advertise the TSV output contract",
  );
  assert.ok(
    batchState.includes("NO_CHANGES"),
    "Phase 3 prompt should allow NO_CHANGES",
  );
  assert.ok(
    batchState.includes("parseBatchPhaseOutput(raw, expectedPhase"),
    "result polling should route Phase 2/3 output through parseBatchPhaseOutput",
  );
  assert.ok(
    batchActions.includes("parseBatchPhaseOutput(raw, run.lastExpectedPhase"),
    "manual refetch should route Phase 2/3 output through parseBatchPhaseOutput",
  );
  assert.ok(
    batchActions.includes("parseBatchPhaseOutput(cellSnapshot.raw, phaseTag"),
    "overwrite guard should recognize current Phase 2/3 TSV workflow output",
  );
});

test("batch TB wording is current-batch scoped", () => {
  const compact = readCompactHelpersSource();
  const batchActions = readBatchActionsSource();

  assert.ok(compact.includes("# BATCH_TB_TSV"));
  assert.ok(compact.includes("Columns: src, ko"));
  assert.ok(compact.includes("아래 용어는 현재 배치에서 동일하게 적용하세요."));
  assert.ok(batchActions.includes("배치 TB 용어 ${tbSummary.length}개 준비"));
  assert.ok(!compact.includes("# 파일 전체 TB 용어"));
  assert.ok(!batchActions.includes("파일 전체 TB 용어"));
});

test("batch prompt input uses TSV blocks and Phase 2/3 TSV output contracts", () => {
  const compact = readCompactHelpersSource();
  const batchState = readBatchStateSource();
  const hotkeys = readHotkeysSource();

  [
    "function normalizePromptTableCell(",
    "function formatBatchTbSummary(",
    "function formatPhase12ResultTsv(",
    "function formatPhase3ResultTsv(",
  ].forEach((snippet) => {
    assert.ok(compact.includes(snippet), `compact helpers should include ${snippet}`);
    assert.ok(hotkeys.includes(snippet.replace("function ", "").replace("(", "")), `${snippet} should be exposed for local tests`);
  });

  [
    "# SEGMENTS_TSV",
    "Columns: no, id, limit, src, tb, notes",
    "normalizePromptTableCell(seg.origin_string || '')",
    "formatPhase12ResultTsv(run.phase12.parsed)",
    "formatPhase3ResultTsv(run.phase3.parsed)",
  ].forEach((snippet) => {
    assert.ok(batchState.includes(snippet), `batch prompt builder should include ${snippet}`);
  });

  assert.ok(!batchState.includes("`- Context: ${seg.context}`"), "batch segment prompt should omit opaque Context values");
  assert.ok(!batchState.includes("JSON.stringify(run.phase12.parsed, null, 2)"), "Phase 1 prior result should not use pretty JSON input");
  assert.ok(!batchState.includes("JSON.stringify(run.phase3.parsed, null, 2)"), "Phase 2 prior result should not use pretty JSON input");
  assert.ok(batchState.includes("# Phase 2 TSV output contract"), "Phase 2 output contract should be TSV");
  assert.ok(batchState.includes("'id\\tt'"), "Phase 2 TSV example should include id/t header");
  assert.ok(batchState.includes("# Phase 3 TSV output contract"), "Phase 3 output contract should be TSV");
  assert.ok(batchState.includes("'id\\tt\\tr'"), "Phase 3 TSV example should include id/t/r header");
  assert.ok(batchState.includes("NO_CHANGES"), "Phase 3 output contract should allow NO_CHANGES");
  assert.ok(!batchState.includes("모든 Allowed IDs가 정확히 하나의 revisions[] 항목에 포함되어야 합니다."), "Phase 3 prompt should not require unchanged IDs in TSV output");
});

test("batch validation diagnostics expose an explicit procedure start action", () => {
  const modalTemplate = readModalTemplateSource();
  const batchRender = readBatchRenderSource();

  assert.ok(
    modalTemplate.includes("procedurePhaseKey"),
    "validation view state should track the active procedure phase",
  );
  [
    "tw-btn-validation-start",
    'data-validation-action="start"',
    "function renderBatchValidationProcedureHtml(",
    "batchValidationView.procedurePhaseKey = phaseKey",
    "appendBatchLog(`검증 절차 시작:",
  ].forEach((snippet) => {
    assert.ok(batchRender.includes(snippet), `batch validation procedure should include ${snippet}`);
  });
});

test("token language and final candidate helpers are explicit", () => {
  const compact = readCompactHelpersSource();
  const activeSegment = readActiveSegmentSource();

  [
    "const TOKEN_PATTERN_PARTS = Object.freeze",
    "function buildTokenPattern(",
    "const TOKEN_PATTERN = buildTokenPattern()",
    "function containsCjkIdeograph(",
    "containsCjkIdeograph(stripProtectedTokens",
  ].forEach((snippet) => {
    assert.ok(compact.includes(snippet), `compact helpers should include ${snippet}`);
  });

  [
    "function listEscapedMarkupTags(",
    "function listUrls(",
    "function listNumberSequences(",
    "escapedTagMismatch",
    "urlMismatch",
    "numberSequenceMismatch",
  ].forEach((snippet) => {
    assert.ok(compact.includes(snippet), `warn-only preservation helpers should include ${snippet}`);
  });

  const tokenPartsBlock = compact.slice(
    compact.indexOf("const TOKEN_PATTERN_PARTS = Object.freeze"),
    compact.indexOf("function buildTokenPattern("),
  );
  [
    "listEscapedMarkupTags",
    "listUrls",
    "listNumberSequences",
    "escapedTagMismatch",
    "urlMismatch",
    "numberSequenceMismatch",
  ].forEach((snippet) => {
    assert.ok(!tokenPartsBlock.includes(snippet), `${snippet} must stay outside hard TOKEN_PATTERN_PARTS`);
  });

  [
    "function resolveFinalCandidate(",
    "finalCandidateStatus",
    "finalCandidateSource",
  ].forEach((snippet) => {
    assert.ok(activeSegment.includes(snippet), `active segment should include ${snippet}`);
  });
});

test("TB extractors preserve duplicate-source targets until summary merge", () => {
  const compact = readCompactHelpersSource();
  const batchActions = readBatchActionsSource();
  const hotkeys = readHotkeysSource();

  [
    "function normalizeTbTermRow(",
    "function extractVisibleTbTerms(",
    "function extractBatchApiTerms(",
    "function buildBatchTbSummary(",
  ].forEach((snippet) => {
    assert.ok(compact.includes(snippet), `compact helpers should include ${snippet}`);
  });

  const visibleStart = compact.indexOf("function extractVisibleTbTerms()");
  const batchStart = compact.indexOf("function extractBatchApiTerms(segments)");
  const summaryStart = compact.indexOf("function buildBatchTbSummary(segments)");
  assert.ok(visibleStart > -1 && batchStart > -1 && summaryStart > -1);
  const visibleBody = compact.slice(visibleStart, batchStart);
  const batchBody = compact.slice(batchStart, summaryStart);
  const summaryBody = compact.slice(summaryStart, compact.indexOf("function formatBatchTbSummary", summaryStart));

  assert.ok(visibleBody.includes("const terms = []"), "visible extractor should collect raw rows");
  assert.ok(batchBody.includes("const terms = []"), "API extractor should collect raw rows");
  assert.ok(!visibleBody.includes("new Map("), "visible extractor must not collapse duplicate sources");
  assert.ok(!batchBody.includes("new Map("), "API extractor must not collapse duplicate sources");
  assert.ok(summaryBody.includes("for (const term of extractBatchApiTerms(segments))"));
  assert.ok(summaryBody.includes("for (const term of extractVisibleTbTerms())"));
  assert.ok(summaryBody.includes("_push(term?.source, term?.target)"));

  assert.ok(
    batchActions.includes("for (const t of extractVisibleTbTerms()) _addTb(t?.source, t?.target);"),
    "fallback visible TB builder should consume row objects",
  );
  [
    "normalizeTbTermRow",
    "extractVisibleTbTerms",
    "extractBatchApiTerms",
    "buildBatchTbSummary",
  ].forEach((snippet) => {
    assert.ok(hotkeys.includes(snippet), `${snippet} should be exposed for local tests`);
  });
});

test("review UI exposes warn-only preservation warnings", () => {
  const modalTemplate = readModalTemplateSource();
  const modalStyles = readModalStylesSource();
  const reviewControls = readReviewControlsSource();
  const batchRender = fs.readFileSync(batchRenderPath, "utf8");
  const batchActions = readBatchActionsSource();

  [
    'value="warn-preserve"',
    "보존 토큰",
  ].forEach((snippet) => {
    assert.ok(modalTemplate.includes(snippet) || reviewControls.includes(snippet), `review UI should include ${snippet}`);
  });

  [
    "function collectPreservationWarningIds(",
    "function formatPreservationWarningDetails(",
    "escapedTagMismatch",
    "urlMismatch",
    "numberSequenceMismatch",
    "preserve:",
  ].forEach((snippet) => {
    assert.ok(batchRender.includes(snippet), `batch summary should include ${snippet}`);
  });

  [
    "warnPreserveIds",
    "warnPreserve",
    "warn-preserve",
    "tw-review-warn-preserve",
    "usePhase45 && phase45Validation.warnings",
  ].forEach((snippet) => {
    assert.ok(batchActions.includes(snippet), `review rows should include ${snippet}`);
  });

  assert.ok(
    batchRender.includes("p45v?.ok && p45v?.warnings"),
    "batch summary warnings should use phase45 warnings only when phase45 is valid",
  );

  assert.ok(modalStyles.includes(".tw-review-warn-chip.tw-review-warn-preserve"));
});

test("DOM targeting and responsive review UI helpers are explicit", () => {
  const textareaDom = readTextareaDomSource();
  const activeSegment = readActiveSegmentSource();
  const modalTemplate = readModalTemplateSource();
  const modalStyles = readModalStylesSource();
  const modalInteraction = readModalInteractionSource();
  const batchRender = fs.readFileSync(batchRenderPath, "utf8");
  const batchActions = readBatchActionsSource();

  [
    "const TRANSLATION_TEXTAREA_SELECTORS = Object.freeze",
    "function isWritableTranslationTextarea(",
    "function getElementDepthWithin(",
    "function findPreferredTranslationTextarea(",
    "findPreferredTranslationTextarea(item)",
  ].forEach((snippet) => {
    assert.ok(textareaDom.includes(snippet), `textarea DOM helpers should include ${snippet}`);
  });

  [
    "function getVisibleStringItemCandidates(",
    "rect.left",
  ].forEach((snippet) => {
    assert.ok(activeSegment.includes(snippet), `active segment fallback should include ${snippet}`);
  });

  assert.ok(
    modalTemplate.includes("needsRender: true") && modalTemplate.includes("hasRendered: false"),
    "review view should carry lazy render state",
  );
  assert.ok(
    modalInteraction.includes("function requestReviewRender(") &&
      modalInteraction.includes("reviewView.needsRender = true") &&
      modalInteraction.includes("currentMainTab === 'review'"),
    "modal interaction should gate hidden review rendering",
  );
  assert.ok(
    batchRender.includes("requestReviewRender('batch-run-render')"),
    "batch render should request review rendering lazily",
  );
  assert.ok(
    batchActions.includes("reviewView.needsRender = false") &&
      batchActions.includes("reviewView.hasRendered = true"),
    "actual review table render should mark lazy state",
  );
  assert.ok(
    /\.tw-seg-info[\s\S]{0,220}-webkit-line-clamp:\s*2/.test(modalStyles),
    "narrow header styles should clamp segment info",
  );
});

test("review table render invalidates pending chunks before early returns", () => {
  const source = readBatchActionsSource();
  const renderStart = source.indexOf("    function renderReviewTable() {");
  assert.notEqual(renderStart, -1, "renderReviewTable should exist");

  const helperIndex = source.indexOf("    function invalidateReviewTablePendingChunks()");
  assert.notEqual(helperIndex, -1, "review render invalidation helper should be defined near renderReviewTable");
  assert.ok(
    helperIndex < renderStart,
    "review render invalidation helper should be defined before renderReviewTable",
  );

  const renderEnd = source.indexOf("    async function onBatchCollect()", renderStart);
  assert.notEqual(renderEnd, -1, "renderReviewTable should end before batch collect");
  const renderSource = source.slice(renderStart, renderEnd);
  const modalEarlyReturnIndex = renderSource.indexOf("if (!modalEl) return;");
  assert.notEqual(modalEarlyReturnIndex, -1, "renderReviewTable should still guard missing modal");
  const firstEarlyReturnIndex = renderSource.indexOf("if (!run?.phase3?.parsed)");
  assert.notEqual(firstEarlyReturnIndex, -1, "renderReviewTable should still guard missing Phase 2 data");
  const beforeModalEarlyReturn = renderSource.slice(0, modalEarlyReturnIndex);
  const beforeFirstEarlyReturn = renderSource.slice(0, firstEarlyReturnIndex);

  assert.match(
    beforeModalEarlyReturn,
    /const\s+myToken\s*=\s*invalidateReviewTablePendingChunks\(\);/,
    "renderReviewTable should invalidate pending chunks before modal-state early returns",
  );
  assert.match(
    beforeFirstEarlyReturn,
    /const\s+myToken\s*=\s*invalidateReviewTablePendingChunks\(\);/,
    "renderReviewTable should invalidate pending chunks before data-state early returns",
  );
  assert.ok(
    renderSource.includes("renderReviewTable._pendingFlush = null;"),
    "invalidation should clear any pending synchronous flush hook",
  );
  assert.ok(
    !renderSource.includes("renderReviewTable._token = (renderReviewTable._token || 0) + 1;\n        const myToken = renderReviewTable._token;"),
    "token creation should not remain inside the first chunk render block",
  );
});

test("applied and override storage migrations are explicit", () => {
  const constants = readConstantsSource();
  const applied = readAppliedFromBatchSource();
  const reviewOverrides = readReviewOverridesSource();
  const reviewApply = readReviewApplySource();
  const batchActions = readBatchActionsSource();
  const sessions = readSessionsSource();
  const backup = readBackupSource();

  [
    "const CURRENT_SCHEMA_VERSION = 3",
    "2: function migrateTo2",
    "3: function migrateTo3",
    "migrateAppliedFromBatchStorage",
    "migrateReviewOverridesStorage",
  ].forEach((snippet) => {
    assert.ok(constants.includes(snippet), `constants should include ${snippet}`);
  });

  [
    "const APPLIED_FROM_BATCH_RECORD_VERSION = 2",
    "function normalizeAppliedFromBatchRecord(",
    "function migrateAppliedFromBatchStorage(",
    "function getAppliedFromBatchTextState(",
    "function assertRunIdSet(",
    "throw new TypeError('pruneAppliedFromBatchOrphans requires a Set of allowed runIds.')",
  ].forEach((snippet) => {
    assert.ok(applied.includes(snippet), `applied storage should include ${snippet}`);
  });

  assert.ok(
    !applied.includes("text: String(text ?? '')"),
    "new applied records should not store the full applied text snapshot",
  );
  assert.ok(
    batchActions.includes("getAppliedFromBatchTextState(a, ta.value)") &&
      batchActions.includes("getAppliedFromBatchTextState(applied, cur)"),
    "review rendering should compare applied records by signature helper",
  );

  [
    "const REVIEW_OVERRIDE_ENTRY_VERSION = 2",
    "function normalizeReviewOverrideEntry(",
    "function migrateReviewOverridesStorage(",
    "function normalizeActiveRunIdForKnownRuns(",
    "function buildReviewOverrideGcIndex(",
    "staleActiveRunId",
  ].forEach((snippet) => {
    assert.ok(reviewOverrides.includes(snippet), `review override storage should include ${snippet}`);
  });

  assert.ok(
    reviewOverrides.includes("schemaVersion: REVIEW_OVERRIDE_ENTRY_VERSION"),
    "setReviewOverride should write schema-versioned override entries",
  );
  assert.ok(
    reviewApply.includes("buildReviewOverrideGcIndex({ clearStaleActive: false })"),
    "review GC preview should use the shared run index without mutating active run",
  );
  assert.ok(
    reviewOverrides.includes("knownRuns[activeRunId] ? activeRunId : null"),
    "stale active run ids should not be treated as known during override GC",
  );
  assert.ok(
    batchActions.includes("function getOverridePreservationPromptMeta(") &&
      batchActions.includes("getOverridePreservationPromptMeta(run, phaseTag, phaseLabel)"),
    "override preservation guard should be documented by a named metadata helper",
  );

  [
    "pruneAppliedFromBatchOrphans(new Set(Object.keys(incoming)))",
    "pruneAppliedFromBatchOrphans(new Set(Object.keys(restoredRuns)))",
    "pruneAppliedFromBatchOrphans(new Set(Object.keys(snap.runs)))",
  ].forEach((snippet) => {
    const haystack = `${sessions}\n${backup}`;
    assert.ok(haystack.includes(snippet), `restore/import callers should pass Set contract: ${snippet}`);
  });
});

test("batch summary applied stats compare v2 records by signature helper", () => {
  const batchRender = readBatchRenderSource();
  const start = batchRender.indexOf("function computeAppliedStats(run) {");
  const end = batchRender.indexOf("// 카드 클릭", start);
  assert.ok(start >= 0 && end > start, "computeAppliedStats body should be findable");
  const body = batchRender.slice(start, end);

  assert.ok(
    body.includes("getAppliedFromBatchTextState(a, ta.value)") &&
      body.includes("getAppliedFromBatchTextState(a, cur)"),
    "summary applied stats should use the same signature comparison helper as review rows",
  );
  assert.ok(
    !body.includes("a.text"),
    "summary applied stats should not read removed full-text snapshots",
  );
});

test("pruneOldRuns saves remaining runs before related cleanup", () => {
  const sessions = readSessionsSource();
  const helperIndex = sessions.indexOf("    function cleanupPrunedBatchRunReferences(");
  const pruneStart = sessions.indexOf("    function pruneOldRuns(");
  assert.notEqual(helperIndex, -1, "pruned run cleanup helper should be defined");
  assert.notEqual(pruneStart, -1, "pruneOldRuns should exist");
  assert.ok(helperIndex < pruneStart, "cleanup helper should be defined before pruneOldRuns");
  const pruneEnd = sessions.indexOf("    // import diff/preview", pruneStart);
  assert.notEqual(pruneEnd, -1, "pruneOldRuns should end before import diff preview");
  const pruneSource = sessions.slice(pruneStart, pruneEnd);

  const saveIndex = pruneSource.indexOf("const saved = saveBatchRuns(remaining, { skipGc: true });");
  const cleanupIndex = pruneSource.indexOf("cleanupPrunedBatchRunReferences(c.id)");
  assert.ok(saveIndex > -1, "pruneOldRuns should save with skipGc:true");
  assert.ok(cleanupIndex > saveIndex, "related cleanup should happen after saveBatchRuns succeeds");
  assert.match(
    pruneSource.slice(saveIndex, cleanupIndex),
    /if\s*\(!saved\)[\s\S]{0,420}saveFailed:\s*true/,
    "save failure should return before related cleanup",
  );
  assert.ok(
    !pruneSource.slice(0, saveIndex).includes("clearOverridesForRun("),
    "pruneOldRuns should not clear overrides before the run map is saved",
  );
  assert.ok(
    !pruneSource.slice(0, saveIndex).includes("nullifyDanglingImportedFromRunId("),
    "pruneOldRuns should not nullify sessions before the run map is saved",
  );
  assert.ok(
    !pruneSource.slice(0, saveIndex).includes("clearAppliedFromBatchByRunId("),
    "pruneOldRuns should not clear applied records before the run map is saved",
  );

  const helperSource = sessions.slice(helperIndex, pruneStart);
  assert.ok(helperSource.includes("clearOverridesForRun(runId)"), "cleanup helper should clear related overrides");
  assert.ok(helperSource.includes("nullifyDanglingImportedFromRunId(runId)"), "cleanup helper should clear dangling importedFromRunId");
  assert.ok(helperSource.includes("clearAppliedFromBatchByRunId(runId)"), "cleanup helper should clear applied-from-batch records");
});

test("review override save failures block success paths", () => {
  const reviewOverrides = readReviewOverridesSource();
  const reviewApply = readReviewApplySource();
  const reviewControls = readReviewControlsSource();
  const reviewHistory = readReviewHistorySource();
  const chatFlow = readChatFlowSource();

  const setStart = reviewOverrides.indexOf("    function setReviewOverride(");
  const clearStart = reviewOverrides.indexOf("    function clearReviewOverride(");
  assert.notEqual(setStart, -1, "setReviewOverride should exist");
  assert.notEqual(clearStart, -1, "clearReviewOverride should exist");
  const setSource = reviewOverrides.slice(setStart, clearStart);
  const clearEnd = reviewOverrides.indexOf("    // 활성 run의 override 개수 계산", clearStart);
  assert.notEqual(clearEnd, -1, "clearReviewOverride should end before count helper");
  const clearSource = reviewOverrides.slice(clearStart, clearEnd);

  assert.match(
    setSource,
    /const\s+ok\s*=\s*saveReviewOverrides\(all\);[\s\S]{0,140}if\s*\(!ok\)\s*return\s+false;/,
    "setReviewOverride should stop on saveReviewOverrides failure",
  );
  assert.match(
    clearSource,
    /const\s+ok\s*=\s*saveReviewOverrides\(all\);[\s\S]{0,140}if\s*\(!ok\)\s*return\s+false;/,
    "clearReviewOverride should stop on saveReviewOverrides failure",
  );
  assert.match(
    setSource,
    /_bumpOverrideWriteCounter\(\);[\s\S]{0,140}return\s+true;/,
    "setReviewOverride should bump backup counter only after successful save",
  );
  assert.match(
    clearSource,
    /_bumpOverrideWriteCounter\(\);[\s\S]{0,140}return\s+true;/,
    "clearReviewOverride should bump backup counter only after successful save",
  );

  assert.ok(
    reviewApply.includes("function reportReviewOverrideSaveFailure("),
    "final edit handlers should share an override save failure reporter",
  );
  assert.ok(
    reviewApply.includes("return reportReviewOverrideSaveFailure(id, '저장');") &&
      reviewApply.includes("return reportReviewOverrideSaveFailure(id, '삭제');"),
    "final edit handlers should stop success logs when override save/delete fails",
  );
  assert.ok(
    reviewApply.includes("if (commitFinalEditModal(id, ta ? ta.value : '')) close();"),
    "final edit modal should remain open when override save fails",
  );
  assert.ok(
    reviewControls.includes("if (!clearReviewOverride(run.runId, normalizedId))"),
    "revert handler should check clearReviewOverride failure",
  );
  assert.ok(
    reviewHistory.includes("const saved = saveReviewOverrides(current);") &&
      reviewHistory.includes("if (!saved) throw new Error('override 저장 실패"),
    "override import should not report success when saveReviewOverrides fails",
  );
  assert.ok(
    chatFlow.includes("if (!setReviewOverride(runId, actionStringId, text))"),
    "chat override action should check setReviewOverride failure",
  );
});

test("prompt config and category snapshots are migration backed", () => {
  const constants = readConstantsSource();
  const prompts = readPromptsSource();
  const batchState = readBatchStateSource();
  const batchActions = readBatchActionsSource();
  const batchToChat = readBatchToChatSource();
  const context = readContextSource();
  const chat = readChatFlowSource();

  [
    "BATCH_PHASE_PROMPT_CONFIG: 'tms_workflow_batch_phase_prompt_config_v1'",
    "const CURRENT_SCHEMA_VERSION = 3",
    "3: function migrateTo3",
    "migrateBatchPhasePromptConfigStorage",
    "const CATEGORY_CATALOG_VERSION = 1",
  ].forEach((snippet) => {
    assert.ok(constants.includes(snippet), `constants should include ${snippet}`);
  });

  [
    "const BATCH_PHASE_PROMPT_CONFIG_VERSION = 2",
    "const BATCH_PHASE_PROMPT_CONFIG_DEFAULT",
    "JSON/TSV/NO_CHANGES",
    "contract 밖의 자유 서술",
    "리터럴 \\\\n",
    "function isLegacyJsonOnlyPhaseFrame(",
    "function isLegacyJsonOnlyPhaseDefault(",
    "function isLegacyJsonOnlyBatchPhasePrompt(",
    "!isLegacyJsonOnlyBatchPhasePrompt(k, v[k])",
    "!isLegacyJsonOnlyBatchPhasePrompt(k, map[k])",
    "function normalizeBatchPhasePromptConfig(",
    "function loadBatchPhasePromptConfig(",
    "function saveBatchPhasePromptConfig(",
    "function migrateBatchPhasePromptConfigStorage(",
    "function getBatchPhaseFrame(",
    "function getBatchPhasePromptDefault(",
    "function normalizeActiveCategoryIdsWithMeta(",
    "droppedIds",
    "catalogVersion: CATEGORY_CATALOG_VERSION",
  ].forEach((snippet) => {
    assert.ok(prompts.includes(snippet), `prompts should include ${snippet}`);
  });

  const frameStart = prompts.indexOf("const BATCH_PHASE_FRAME_FALLBACK");
  const frameEnd = prompts.indexOf("const BATCH_PHASE_PROMPT_DEFAULT_FALLBACKS");
  assert.ok(frameStart >= 0 && frameEnd > frameStart, "frame fallback block should be locatable");
  const frameBlock = prompts.slice(frameStart, frameEnd);
  assert.ok(!frameBlock.includes("출력은 단일 JSON 한 개만 허용"), "shared phase frame should not force JSON for TSV phases");
  assert.ok(!frameBlock.includes("attempt_id를 응답 JSON 최상위"), "shared phase frame should not force attempt_id echo for TSV phases");

  assert.ok(
    batchState.includes("activeCategoryMeta: createCategorySnapshotMeta([])") &&
      batchState.includes("getBatchPhaseFrame()") &&
      batchState.includes("getBatchPhasePromptDefault(slot)"),
    "batch state should store category meta and read phase prompts through config helpers",
  );
  assert.ok(
    batchActions.includes("const categoryMeta = normalizeActiveCategoryIdsWithMeta(rawCats);") &&
      batchActions.includes("run.activeCategoryMeta = categoryMeta.meta;"),
    "phase result storage should persist category normalization metadata",
  );
  assert.ok(
    batchToChat.includes("const allowFallback = options.allowFallback !== false") &&
      batchToChat.includes("session.messages = candidateText ?"),
    "batch import should allow empty-result fallback without seeding a blank AI message",
  );
  assert.ok(
    context.includes("function buildPrefixPrompt(systemPrompt, segmentContext, history, userMessage, sessionSystem, options = {})") &&
      context.includes("options.isWorkflowMode === true"),
    "prefix prompt assembly should expose an explicit workflow-mode option",
  );
  assert.ok(
    chat.includes("buildPrefixPrompt(systemPrompt, segmentCtx, history, userMessage, session.system || null, {") &&
      chat.includes("isWorkflowMode: false"),
    "normal chat send should pass the explicit workflow-mode flag",
  );
});

test("phase12 category ids are collected from top-level and group cats", () => {
  const compact = readCompactHelpersSource();
  const batchActions = readBatchActionsSource();
  const hotkeys = readHotkeysSource();

  assert.ok(
    compact.includes("function collectPhase12CategoryIds("),
    "Phase 1 category collector should exist",
  );
  assert.ok(
    compact.includes("const categoryIds = collectPhase12CategoryIds(phase12Compact);"),
    "Phase 1 validation should use the shared category collector",
  );
  assert.ok(
    compact.includes("const knownCategoryIds = collectKnownPhase12CategoryIds(categoryIds);"),
    "Phase 1 validation should count catalog-valid category ids",
  );
  assert.ok(
    compact.includes("knownCategoryIds.length > 0"),
    "validation should reject Phase 1 output without valid cats",
  );
  assert.ok(
    compact.includes("groupsMissingCats"),
    "validation should report groups missing cats when top-level cats is absent",
  );
  assert.ok(
    batchActions.includes("const rawCats = collectPhase12CategoryIds(parsed);"),
    "Phase 1 storage should use the shared category collector",
  );
  assert.ok(
    !batchActions.includes("Array.isArray(parsed?.cats) ? parsed.cats : []"),
    "Phase 1 storage should not read only top-level cats",
  );
  assert.ok(
    hotkeys.includes("validatePhase12Compact, validatePhase3Compact"),
    "test hook should expose Phase 1 validation",
  );
  assert.ok(
    hotkeys.includes("collectPhase12CategoryIds"),
    "test hook should expose the Phase 1 category collector",
  );
});

test("pollTask failure tracebacks are masked before user-visible errors", () => {
  const api = readApiSource();
  const hotkeys = readHotkeysSource();

  assert.ok(
    api.includes("function formatTaskFailureTraceback("),
    "task failure traceback formatter should exist",
  );
  assert.ok(
    api.includes("maskSensitive(text"),
    "formatter should use maskSensitive on traceback text",
  );
  assert.ok(
    api.includes("force: true"),
    "user-visible failure errors must stay masked even in verbose mode",
  );
  assert.ok(
    api.includes("headChars: 0"),
    "user-visible failure errors should not include raw traceback preview text",
  );
  assert.ok(api.includes("formatTaskFailureTraceback(data.data.traceback)"));
  assert.ok(!api.includes("작업 실패: ${data.data.traceback || '알 수 없음'}"));
  assert.ok(hotkeys.includes("formatTaskFailureTraceback"));
});
