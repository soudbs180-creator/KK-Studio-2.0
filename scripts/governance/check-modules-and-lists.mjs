import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const MODULE_CARD_MAX_BYTES = 4000;
export const REQUIRED_MODULE_HEADINGS = Object.freeze([
  "## 定位",
  "## 对外接口",
  "## 依赖",
  "## 当前状态",
  "## 决策与坑",
]);

const VALID_KINDS = new Set(["kernel", "plugin"]);
const VALID_STATUSES = new Set([
  "STABLE",
  "ACTIVE",
  "REFACTORING",
  "FROZEN",
  "DEPRECATED",
]);
const VALID_INTERFACES = new Set(["stable", "changing"]);
const EXEMPT_LIST_LIKE_DOCS = new Set([
  "docs/agent-dispatch.md",
  "docs/engineering/RELEASE-CHECKLIST.md",
  "docs/features/feat-044-storyboard-optics-shots.md",
]);
const PARENT_HEADER_PATTERN = /^\s*>?\s*parent:\s*TASK-[A-Z0-9-]+/m;
const CHANGE_CUTOFF_DATE = "2026-11-12";
const PRE_V3_LEDGER_ANCHOR = "a60e15b01c0539b150888be152a05cb15691c7c6";

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function normalizeRel(rel) {
  return rel.replaceAll("\\", "/").replace(/\/+$/, "");
}

function loadLegacyExemptions(root, issues) {
  const indexPath = path.join(
    root,
    "docs/governance/legacy-document-index.json",
  );
  const exempt = new Set();
  if (!fs.existsSync(indexPath)) return exempt;
  let data;
  try {
    data = readJson(indexPath);
  } catch (error) {
    issues.push(`docs/governance/legacy-document-index.json: ${error.message}`);
    return exempt;
  }
  for (const entry of data.entries ?? []) {
    const target = normalizeRel(String(entry?.path ?? ""));
    if (!target) continue;
    if (
      ["superseded", "historical_plan", "duplicate_retained"].includes(
        entry.status,
      ) ||
      entry.supersededBy
    ) {
      exempt.add(target);
    }
  }
  return exempt;
}

function hasParentHeader(filePath) {
  const head = fs
    .readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .slice(0, 5)
    .join("\n");
  return PARENT_HEADER_PATTERN.test(head);
}

function shouldEnforceChangePackage(dirName) {
  if (dirName === "2026-11-11-governance-v3") return true;
  const match = /^(\d{4}-\d{2}-\d{2})-/.exec(dirName);
  return Boolean(match && match[1] >= CHANGE_CUTOFF_DATE);
}

function isPreV3Ancestor(root, commitSha) {
  try {
    execFileSync(
      "git",
      ["merge-base", "--is-ancestor", commitSha, PRE_V3_LEDGER_ANCHOR],
      { cwd: root, stdio: "ignore" },
    );
    return true;
  } catch (error) {
    return error?.status === 1 ? false : false;
  }
}

function gitOut(root, args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function validateLedgerCommit(root, branch, sha) {
  if (isPreV3Ancestor(root, sha)) return null;
  const msg = gitOut(root, ["log", "-1", "--pretty=%B", sha]);
  const issues = checkLedgerWriteGuard({
    branch,
    commitMessage: msg,
    changedFiles: ["docs/governance/task-ledger.json"],
    allowSnapshot: false,
  });
  return issues.length ? `${issues[0]} (commit ${sha.slice(0, 8)})` : null;
}

function findUnexplainedLedgerMerge(root, branch, mergeSha) {
  if (isPreV3Ancestor(root, mergeSha)) return null;
  const diffFirst = gitOut(root, [
    "diff",
    "--name-only",
    `${mergeSha}^1`,
    mergeSha,
    "--",
    "docs/governance/task-ledger.json",
  ]).trim();
  if (!diffFirst) return null;
  const sideCommits = gitOut(root, [
    "rev-list",
    "--no-merges",
    `${mergeSha}^1..${mergeSha}`,
    "--",
    "docs/governance/task-ledger.json",
  ])
    .split(/\r?\n/)
    .filter((sha) => sha && !isPreV3Ancestor(root, sha));
  if (!sideCommits.length) {
    return validateLedgerCommit(root, branch, mergeSha);
  }
  const parentsRaw = gitOut(root, ["rev-parse", `${mergeSha}^@`]).trim();
  const sideParents = parentsRaw.split(/\r?\n/).slice(1).filter(Boolean);
  const matchesSideParent = sideParents.some(
    (parent) =>
      !gitOut(root, [
        "diff",
        "--name-only",
        parent,
        mergeSha,
        "--",
        "docs/governance/task-ledger.json",
      ]).trim(),
  );
  return matchesSideParent
    ? null
    : validateLedgerCommit(root, branch, mergeSha);
}

function inspectCommitHistoryGuard(root, branch, baseSha) {
  if (!baseSha) return [];
  const commitsRaw = gitOut(root, [
    "rev-list",
    `${baseSha}..HEAD`,
    "--",
    "docs/governance/task-ledger.json",
  ]);
  for (const sha of commitsRaw.split(/\r?\n/).filter(Boolean)) {
    const issue = validateLedgerCommit(root, branch, sha);
    if (issue) return [issue];
  }
  const mergesRaw = gitOut(root, ["rev-list", "--merges", `${baseSha}..HEAD`]);
  for (const mergeSha of mergesRaw.split(/\r?\n/).filter(Boolean)) {
    const issue = findUnexplainedLedgerMerge(root, branch, mergeSha);
    if (issue) return [issue];
  }
  return [];
}

function inspectGitLedgerGuard(root, baseSha) {
  if (process.env.ALLOW_LEDGER_SNAPSHOT === "1") return [];
  if (!fs.existsSync(path.join(root, ".git"))) return [];
  try {
    const branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    if (branch === "coord/ledger") return [];

    const statusOut = execFileSync(
      "git",
      ["status", "--porcelain", "--", "docs/governance/task-ledger.json"],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    if (statusOut.trim()) {
      return checkLedgerWriteGuard({
        branch,
        commitMessage: "",
        changedFiles: ["docs/governance/task-ledger.json"],
        allowSnapshot: false,
      });
    }
    return inspectCommitHistoryGuard(root, branch, baseSha);
  } catch (error) {
    return [`git ledger guard failed: ${error.message}`];
  }
}

export function checkLedgerWriteGuard({
  branch = "",
  commitMessage = "",
  changedFiles = [],
  allowSnapshot = process.env.ALLOW_LEDGER_SNAPSHOT === "1",
} = {}) {
  if (allowSnapshot || branch === "coord/ledger") return [];
  const normalized = changedFiles.map(normalizeRel);
  if (
    normalized.includes("docs/governance/task-ledger.json") &&
    !commitMessage.includes("[ledger-snapshot]")
  ) {
    return [
      "docs/governance/task-ledger.json: code branches must not edit task-ledger.json directly; use `npm run task` against TASK-COORD-LEDGER or run snapshot with ALLOW_LEDGER_SNAPSHOT=1 / `[ledger-snapshot]`.",
    ];
  }
  return [];
}

function loadKnownFeatureIds(root) {
  const featRegPath = path.join(root, "docs/features/features.registry.json");
  if (!fs.existsSync(featRegPath)) return null;
  const list = readJson(featRegPath);
  if (!Array.isArray(list)) return null;
  return new Set(list.map((entry) => entry?.id).filter(Boolean));
}

function validateModuleMetadata(mod, id, issues) {
  if (!VALID_KINDS.has(mod.kind))
    issues.push(`config/modules.json (${id}): invalid kind ${mod.kind}`);
  if (!VALID_STATUSES.has(mod.status))
    issues.push(`config/modules.json (${id}): invalid status ${mod.status}`);
  if (!VALID_INTERFACES.has(mod.interface))
    issues.push(
      `config/modules.json (${id}): invalid interface ${mod.interface}`,
    );
}

function pathsOverlap(a, b) {
  return a === b || a.startsWith(`${b}/`) || b.startsWith(`${a}/`);
}

function findOverlappingOwner(seenPaths, rel) {
  for (const [existing, owner] of seenPaths) {
    if (pathsOverlap(existing, rel)) return owner;
  }
  return null;
}

function validateModulePaths(root, mod, id, ctx) {
  if (!Array.isArray(mod.paths) || mod.paths.length === 0) {
    ctx.issues.push(
      `config/modules.json (${id}): paths must be non-empty array`,
    );
    return;
  }
  for (const rawPath of mod.paths) {
    const rel = normalizeRel(String(rawPath ?? ""));
    if (!rel) continue;
    const owner = findOverlappingOwner(ctx.seenPaths, rel);
    if (owner) {
      ctx.issues.push(
        `config/modules.json (${id}): path ${rel} overlaps module ${owner}`,
      );
    } else {
      ctx.seenPaths.set(rel, id);
    }
    if (!fs.existsSync(path.join(root, rel))) {
      ctx.issues.push(`config/modules.json (${id}): missing path ${rel}`);
    }
    if (rel.startsWith("src/features/")) {
      ctx.coveredFeatureDirs.add(rel.slice("src/features/".length));
    }
  }
}

function validateModuleCard(root, mod, id, ctx) {
  const cardRel = normalizeRel(String(mod.card ?? ""));
  if (!cardRel || !cardRel.endsWith("/MODULE.md")) {
    ctx.issues.push(
      `config/modules.json (${id}): card must point to MODULE.md`,
    );
    return;
  }
  if (ctx.seenCards.has(cardRel)) {
    ctx.issues.push(`config/modules.json (${id}): duplicate card ${cardRel}`);
  }
  ctx.seenCards.add(cardRel);

  const cardFull = path.join(root, cardRel);
  if (!fs.existsSync(cardFull)) {
    ctx.issues.push(`${cardRel}: missing MODULE.md for module ${id}`);
    return;
  }
  const rawBuf = fs.readFileSync(cardFull);
  const text = rawBuf.toString("utf8");
  const lfBytes = Buffer.byteLength(text.replace(/\r\n/g, "\n"), "utf8");
  if (
    rawBuf.length > MODULE_CARD_MAX_BYTES ||
    lfBytes > MODULE_CARD_MAX_BYTES
  ) {
    ctx.issues.push(
      `${cardRel}: ${rawBuf.length}B (LF ${lfBytes}B) exceeds ${MODULE_CARD_MAX_BYTES} byte budget`,
    );
  }
  for (const heading of REQUIRED_MODULE_HEADINGS) {
    if (!text.includes(heading)) {
      ctx.issues.push(`${cardRel}: missing required section '${heading}'`);
    }
  }
}

function validateFeatureIds(mod, id, knownFeatureIds, issues) {
  if (!knownFeatureIds || !Array.isArray(mod.featureIds)) return;
  for (const featId of mod.featureIds) {
    if (!knownFeatureIds.has(featId)) {
      issues.push(`config/modules.json (${id}): unknown featureId ${featId}`);
    }
  }
}

export function checkModules(root) {
  const modulesPath = path.join(root, "config/modules.json");
  if (!fs.existsSync(modulesPath)) {
    return ["config/modules.json: missing module registry"];
  }
  let registry;
  try {
    registry = readJson(modulesPath);
  } catch (error) {
    return [`config/modules.json: invalid JSON (${error.message})`];
  }
  const modules = Array.isArray(registry?.modules) ? registry.modules : null;
  if (!modules) return ["config/modules.json: modules must be an array"];

  const ctx = {
    issues: [],
    seenIds: new Set(),
    seenPaths: new Map(),
    seenCards: new Set(),
    coveredFeatureDirs: new Set(),
  };
  let knownFeatureIds = null;
  try {
    knownFeatureIds = loadKnownFeatureIds(root);
  } catch (error) {
    ctx.issues.push(`docs/features/features.registry.json: ${error.message}`);
  }

  for (const mod of modules) {
    const id = typeof mod?.id === "string" ? mod.id.trim() : "";
    if (!id) {
      ctx.issues.push("config/modules.json: module entry missing id");
      continue;
    }
    if (ctx.seenIds.has(id))
      ctx.issues.push(`config/modules.json: duplicate id ${id}`);
    ctx.seenIds.add(id);
    validateModuleMetadata(mod, id, ctx.issues);
    validateModulePaths(root, mod, id, ctx);
    validateFeatureIds(mod, id, knownFeatureIds, ctx.issues);
    validateModuleCard(root, mod, id, ctx);
  }

  const featuresDir = path.join(root, "src/features");
  if (fs.existsSync(featuresDir)) {
    for (const entry of fs.readdirSync(featuresDir, { withFileTypes: true })) {
      if (entry.isDirectory() && !ctx.coveredFeatureDirs.has(entry.name)) {
        ctx.issues.push(
          `src/features/${entry.name}: uncovered feature directory in config/modules.json`,
        );
      }
    }
  }
  return ctx.issues;
}

function checkPlanDirectory(root, exempt, issues) {
  const plansDir = path.join(root, "docs/superpowers/plans");
  if (!fs.existsSync(plansDir)) return;
  for (const entry of fs.readdirSync(plansDir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const rel = `docs/superpowers/plans/${entry.name}`;
    if (!exempt.has(rel) && !hasParentHeader(path.join(root, rel))) {
      issues.push(
        `${rel}: orphan plan missing 'parent: TASK-...' header (or superseded legacy index entry)`,
      );
    }
  }
}

function checkChangesPlans(root, exempt, issues) {
  const changesDir = path.join(root, "docs/changes");
  if (!fs.existsSync(changesDir)) return;
  for (const dir of fs.readdirSync(changesDir, { withFileTypes: true })) {
    if (!dir.isDirectory() || !shouldEnforceChangePackage(dir.name)) continue;
    for (const fileName of ["plan.md", "roadmap.md"]) {
      const rel = `docs/changes/${dir.name}/${fileName}`;
      const full = path.join(root, rel);
      if (fs.existsSync(full) && !exempt.has(rel) && !hasParentHeader(full)) {
        issues.push(`${rel}: change plan missing 'parent: TASK-...' header`);
      }
    }
  }
}

const LIST_DOC_KEYWORD_PATTERN =
  /(?:^|[^a-z0-9])(?:backlog|board|dispatch|todo|checklist)(?:[^a-z0-9]|$)/i;
const CONTAINER_SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  "native-candidate",
  "codex-home",
  "empty-codex-home",
]);

function extractEmbeddedDate(value) {
  const match = /(20\d{2})-?(\d{2})-?(\d{2})/.exec(value);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function isPreCutoffContainerPath(rel) {
  const embedded = extractEmbeddedDate(rel);
  return Boolean(embedded && embedded < CHANGE_CUTOFF_DATE);
}

function resolveContainerRoot(root) {
  const normalized = path.resolve(root);
  const parent = path.dirname(normalized);
  if (path.basename(parent) === ".worktrees") return path.dirname(parent);
  if (
    path.basename(normalized) === "KK-Studio-2.0" &&
    fs.existsSync(path.join(parent, ".worktrees"))
  ) {
    return parent;
  }
  return null;
}

function isEnforcedListDoc(entry, rel, exempt, containerCutoff) {
  if (!entry.isFile() || !entry.name.endsWith(".md")) return false;
  if (!LIST_DOC_KEYWORD_PATTERN.test(entry.name)) return false;
  if (EXEMPT_LIST_LIKE_DOCS.has(rel) || exempt.has(rel)) return false;
  return !(containerCutoff && isPreCutoffContainerPath(rel));
}

function scanListDirectory(
  baseRoot,
  dir,
  exempt,
  issues,
  { ignoreSubdirs = new Set(), prefix = "", containerCutoff = false } = {},
) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = prefix
      ? `${prefix}/${normalizeRel(path.relative(baseRoot, full))}`
      : normalizeRel(path.relative(baseRoot, full));
    if (entry.isDirectory()) {
      if (ignoreSubdirs.has(entry.name)) continue;
      if (containerCutoff && isPreCutoffContainerPath(rel)) continue;
      scanListDirectory(baseRoot, full, exempt, issues, {
        ignoreSubdirs: containerCutoff ? CONTAINER_SKIP_DIRS : new Set(),
        prefix,
        containerCutoff,
      });
      continue;
    }
    if (!isEnforcedListDoc(entry, rel, exempt, containerCutoff)) continue;
    if (!hasParentHeader(full)) {
      issues.push(
        `${rel}: orphan list-like document missing 'parent: TASK-...' header`,
      );
    }
  }
}

export function checkOrphanLists(root) {
  const issues = [];
  const exempt = loadLegacyExemptions(root, issues);
  checkPlanDirectory(root, exempt, issues);
  checkChangesPlans(root, exempt, issues);
  scanListDirectory(root, path.join(root, "docs"), exempt, issues, {
    ignoreSubdirs: new Set(["archive", "changes", "superpowers"]),
  });
  scanListDirectory(root, path.join(root, "output"), exempt, issues);
  scanListDirectory(root, path.join(root, ".tmp", "board"), exempt, issues);
  const containerRoot = resolveContainerRoot(root);
  if (containerRoot) {
    const containerOpts = {
      ignoreSubdirs: CONTAINER_SKIP_DIRS,
      prefix: "container",
      containerCutoff: true,
    };
    scanListDirectory(
      containerRoot,
      path.join(containerRoot, "output"),
      exempt,
      issues,
      containerOpts,
    );
    scanListDirectory(
      containerRoot,
      path.join(containerRoot, ".tmp", "board"),
      exempt,
      issues,
      containerOpts,
    );
  }
  return issues;
}

export function checkModulesAndLists(root = process.cwd(), options = {}) {
  const issues = [
    ...checkModules(root),
    ...checkOrphanLists(root),
    ...(options.gitGuard
      ? checkLedgerWriteGuard(options.gitGuard)
      : options.skipGitGuard
        ? []
        : inspectGitLedgerGuard(root, options.baseSha)),
  ];
  return { issues };
}
