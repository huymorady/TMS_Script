"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { getBuildTargets, normalizeText } = require("./build-userscript.js");

const REPO_ROOT = path.resolve(__dirname, "..");
const DEFAULT_SCRIPT_NAME = "cat-nara-review";

const SHARED_HELPER_ROLES = Object.freeze({
  "clipboard.js": "클립보드 읽기/쓰기와 fallback",
  "dom-value.js": "native setter 기반 입력값 주입",
  "hotkeys.js": "낮은 수준의 단축키 판정과 이벤트 소비",
  "html.js": "`escapeHtml` 공통 escape",
  "log.js": "`SCRIPT_VERSION` 기반 로드 로그",
  "panel.js": "드래그 가능한 패널",
  "tms-dom.js": "`.string-item` 행 단위 원문/번역칸 조회 및 `.translation-note` 제외",
  "ui-theme.js": "TMS UI 토큰과 패널/버튼/입력/테이블/토스트 기본 CSS 조각",
});

const DOC_SPECS = Object.freeze([
  {
    relPath: "README.md",
    markers: ["tms-script-list"],
  },
  {
    relPath: path.join("docs", "scripts-inventory.md"),
    markers: ["tms-inventory-scripts", "tms-shared-helpers"],
  },
]);

function compareAscii(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function escapeTableCell(value) {
  return String(value == null ? "" : value)
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .trim();
}

function formatVersion(version) {
  const clean = String(version || "").trim();
  return clean.startsWith("v") ? clean : `v${clean}`;
}

function detectEol(text) {
  return text.includes("\r\n") ? "\r\n" : "\n";
}

function parseUserscriptMeta(sourceText, label = "userscript") {
  const normalized = normalizeText(sourceText);
  const startMarker = "// ==UserScript==";
  const endMarker = "// ==/UserScript==";
  const startIdx = normalized.indexOf(startMarker);
  const endIdx = normalized.indexOf(endMarker);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`${label} is missing a valid // ==UserScript== metadata block.`);
  }

  const headerLines = normalized.slice(startIdx + startMarker.length, endIdx).split("\n");
  const byKey = new Map();
  for (const line of headerLines) {
    const match = line.match(/^\/\/\s*@(\S+)\s+(.*)$/);
    if (!match) continue;
    const key = match[1];
    const value = match[2].trim();
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push(value);
  }

  const first = (key) => {
    const values = byKey.get(key);
    return values && values.length > 0 ? values[0] : "";
  };

  const meta = {
    name: first("name"),
    version: first("version"),
    description: first("description"),
    matches: byKey.get("match") || [],
    runAt: first("run-at"),
    grants: byKey.get("grant") || [],
  };

  const requiredFields = [
    ["name", "@name"],
    ["version", "@version"],
    ["description", "@description"],
    ["runAt", "@run-at"],
  ];
  for (const [field, tag] of requiredFields) {
    if (!meta[field]) {
      throw new Error(`${label} metadata block is missing required ${tag}.`);
    }
  }
  if (meta.matches.length === 0) {
    throw new Error(`${label} metadata block is missing required @match.`);
  }
  if (meta.grants.length === 0) {
    throw new Error(`${label} metadata block is missing required @grant.`);
  }

  return meta;
}

function parseManifestInfo(manifestPath) {
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing manifest file: ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  if (!manifest || !Array.isArray(manifest.files) || manifest.files.length === 0) {
    throw new Error(`${manifestPath} must contain a non-empty files array.`);
  }

  const sharedHelpers = [];
  for (const entry of manifest.files) {
    if (typeof entry !== "string" || entry.trim() === "") {
      throw new Error(`${manifestPath} files entries must be non-empty strings.`);
    }
    const normalizedEntry = entry.replace(/\\/g, "/");
    const match = normalizedEntry.match(/^\.\.\/shared\/([^/]+\.js)$/);
    if (match && !sharedHelpers.includes(match[1])) {
      sharedHelpers.push(match[1]);
    }
  }

  return {
    chunkCount: manifest.files.length,
    sharedHelpers,
  };
}

function scanSharedHelperFiles(repoRoot) {
  const sharedDir = path.join(repoRoot, "src", "shared");
  if (!fs.existsSync(sharedDir)) {
    throw new Error(`Missing shared helper directory: ${sharedDir}`);
  }
  return fs
    .readdirSync(sharedDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".js"))
    .map((entry) => entry.name)
    .sort(compareAscii);
}

function collectDocData(repoRoot = REPO_ROOT) {
  const targets = getBuildTargets(repoRoot);
  const sharedFiles = scanSharedHelperFiles(repoRoot);
  const sharedFileSet = new Set(sharedFiles);

  const scripts = targets.map((target) => {
    const file = path.basename(target.targetPath);
    if (!fs.existsSync(target.targetPath)) {
      throw new Error(`Missing userscript file: ${target.targetPath}`);
    }
    const sourceText = fs.readFileSync(target.targetPath, "utf8");
    const meta = parseUserscriptMeta(sourceText, file);

    const manifestPath = path.join(target.sourcePath, "manifest.json");
    const manifest = parseManifestInfo(manifestPath);

    for (const helper of manifest.sharedHelpers) {
      if (!sharedFileSet.has(helper)) {
        throw new Error(`${target.name} manifest references missing shared helper: src/shared/${helper}`);
      }
    }

    return {
      name: target.name,
      file,
      sourceDir: path.relative(repoRoot, target.sourcePath).replace(/\\/g, "/"),
      meta,
      chunkCount: manifest.chunkCount,
      sharedHelpers: manifest.sharedHelpers,
    };
  });

  const sharedHelpers = sharedFiles.map((fileName) => {
    const usedBy = scripts
      .filter((script) => script.sharedHelpers.includes(fileName))
      .map((script) => script.name);
    return {
      fileName,
      relPath: `src/shared/${fileName}`,
      role: SHARED_HELPER_ROLES[fileName] || "공통 helper",
      usedBy,
    };
  });

  return { scripts, sharedHelpers };
}

function formatScriptDescription(script) {
  const desc = escapeTableCell(script.meta.description);
  return script.name === DEFAULT_SCRIPT_NAME ? `**[기본]** ${desc}` : desc;
}

function formatRunAndGrant(meta) {
  const runAt = `\`${escapeTableCell(meta.runAt)}\``;
  const grants = meta.grants.map((grant) => `\`${escapeTableCell(grant)}\``).join(", ");
  return `${runAt} · ${grants}`;
}

function formatSourceSummary(script) {
  const dirLabel = `\`${script.sourceDir}/\``;
  if (script.sharedHelpers.length === 0) {
    return `${dirLabel} ${script.chunkCount}개 청크 (shared 없음)`;
  }
  const helpers = script.sharedHelpers.map((helper) => `\`${helper}\``).join(", ");
  return `${dirLabel} ${script.chunkCount}개 청크 (shared ${script.sharedHelpers.length}: ${helpers})`;
}

function formatHelperUsage(helper) {
  if (helper.usedBy.length === 0) {
    return "미적용";
  }
  return helper.usedBy
    .map((scriptName) => {
      if (helper.fileName === "ui-theme.js" && scriptName === "cat-tool-chat") {
        return `\`${scriptName}\` (token bridge)`;
      }
      return `\`${scriptName}\``;
    })
    .join(", ");
}

function renderReadmeScriptList(scripts) {
  const lines = [
    "| 파일 | 버전 | 설명 |",
    "| --- | --- | --- |",
  ];
  for (const script of scripts) {
    lines.push(
      `| \`${script.file}\` | \`${formatVersion(script.meta.version)}\` | ${formatScriptDescription(script)} |`,
    );
  }
  return lines.join("\n");
}

function renderInventoryScripts(scripts) {
  const lines = [
    "| 파일 | 버전 | 실행 / 권한 | 소스 구성 (`manifest.json`) | 역할 |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const script of scripts) {
    lines.push(
      `| \`${script.file}\` | \`${formatVersion(script.meta.version)}\` | ${formatRunAndGrant(script.meta)} | ${formatSourceSummary(script)} | ${formatScriptDescription(script)} |`,
    );
  }
  return lines.join("\n");
}

function renderSharedHelpers(sharedHelpers) {
  const lines = [
    "| 파일 | 역할 | 적용 스크립트 (`manifest.json` 기준) |",
    "| --- | --- | --- |",
  ];
  for (const helper of sharedHelpers) {
    lines.push(
      `| \`${helper.relPath}\` | ${helper.role} | ${formatHelperUsage(helper)} |`,
    );
  }
  return lines.join("\n");
}

function renderBlocks(data) {
  return {
    "tms-script-list": renderReadmeScriptList(data.scripts),
    "tms-inventory-scripts": renderInventoryScripts(data.scripts),
    "tms-shared-helpers": renderSharedHelpers(data.sharedHelpers),
  };
}

function renderDocs(repoRoot = REPO_ROOT) {
  const data = collectDocData(repoRoot);
  return {
    data,
    blocks: renderBlocks(data),
  };
}

function replaceMarkerBlock(content, markerId, renderedBody) {
  const startMarker = `<!-- AUTO-GEN:START ${markerId} -->`;
  const endMarker = `<!-- AUTO-GEN:END ${markerId} -->`;

  const startIndex = content.indexOf(startMarker);
  if (startIndex === -1) {
    throw new Error(`Missing start marker: ${startMarker}`);
  }
  if (content.indexOf(startMarker, startIndex + startMarker.length) !== -1) {
    throw new Error(`Duplicate start marker: ${startMarker}`);
  }

  const endIndex = content.indexOf(endMarker);
  if (endIndex === -1) {
    throw new Error(`Missing end marker: ${endMarker}`);
  }
  if (content.indexOf(endMarker, endIndex + endMarker.length) !== -1) {
    throw new Error(`Duplicate end marker: ${endMarker}`);
  }
  if (endIndex < startIndex) {
    throw new Error(`Malformed marker order for ${markerId}: end marker appears before start marker.`);
  }

  const eol = detectEol(content);
  const bodyWithEol = renderedBody.split("\n").join(eol);
  const before = content.slice(0, startIndex + startMarker.length);
  const after = content.slice(endIndex);
  return `${before}${eol}${bodyWithEol}${eol}${after}`;
}

function syncDocs(repoRoot = REPO_ROOT, { write = false } = {}) {
  const { data, blocks } = renderDocs(repoRoot);
  const prepared = [];

  for (const spec of DOC_SPECS) {
    const absPath = path.join(repoRoot, spec.relPath);
    const displayPath = spec.relPath.replace(/\\/g, "/");

    if (!fs.existsSync(absPath)) {
      prepared.push({
        file: displayPath,
        absPath,
        ok: false,
        changed: false,
        driftedMarkers: [],
        errors: [`Missing document: ${displayPath}`],
        updated: null,
      });
      continue;
    }

    const original = fs.readFileSync(absPath, "utf8");
    let current = original;
    const errors = [];
    const driftedMarkers = [];

    for (const markerId of spec.markers) {
      try {
        const next = replaceMarkerBlock(current, markerId, blocks[markerId]);
        if (next !== current) {
          driftedMarkers.push(markerId);
        }
        current = next;
      } catch (error) {
        errors.push(`${displayPath}: ${error.message}`);
      }
    }

    const changed = errors.length === 0 && current !== original;
    if (!write && changed) {
      errors.push(`Out of date: ${displayPath} [${driftedMarkers.join(", ")}] (run npm run docs:render)`);
    }

    prepared.push({
      file: displayPath,
      absPath,
      ok: errors.length === 0,
      changed,
      driftedMarkers,
      errors,
      updated: current,
    });
  }

  const hasErrors = prepared.some((item) => !item.ok);
  if (write && !hasErrors) {
    for (const item of prepared) {
      if (item.changed) {
        fs.writeFileSync(item.absPath, item.updated, "utf8");
      }
    }
  }

  const results = prepared.map(({ file, ok, changed, driftedMarkers, errors }) => ({
    file,
    ok,
    changed,
    driftedMarkers,
    errors,
  }));

  return {
    ok: !hasErrors,
    results,
    data,
    blocks,
  };
}

function parseArgs(argv) {
  let write = false;
  let check = false;
  let root = REPO_ROOT;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--write") {
      write = true;
    } else if (arg === "--check") {
      check = true;
    } else if (arg === "--root") {
      const value = argv[i + 1];
      if (!value || value.startsWith("--")) {
        throw new Error("--root requires a directory path.");
      }
      root = path.resolve(value);
      i += 1;
    } else if (arg.startsWith("--root=")) {
      const value = arg.slice("--root=".length);
      if (!value) {
        throw new Error("--root requires a directory path.");
      }
      root = path.resolve(value);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (write && check) {
    throw new Error("Specify either --write or --check, not both.");
  }
  if (!write && !check) {
    throw new Error("Usage: node tools/render-docs.js <--write|--check> [--root <path>]");
  }

  return { write, check, root };
}

function main(argv = process.argv.slice(2)) {
  try {
    const { write, root } = parseArgs(argv);
    const outcome = syncDocs(root, { write });

    if (!outcome.ok) {
      for (const result of outcome.results) {
        for (const err of result.errors) {
          console.error(err);
        }
      }
      process.exitCode = 1;
      return outcome;
    }

    if (write) {
      for (const result of outcome.results) {
        console.log(`${result.changed ? "Updated" : "Unchanged"} ${result.file}`);
      }
    } else {
      console.log(`OK (${outcome.results.map((r) => r.file).join(", ")})`);
    }
    return outcome;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return null;
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  SHARED_HELPER_ROLES,
  collectDocData,
  detectEol,
  main,
  parseArgs,
  parseManifestInfo,
  parseUserscriptMeta,
  renderBlocks,
  renderDocs,
  replaceMarkerBlock,
  scanSharedHelperFiles,
  syncDocs,
};
