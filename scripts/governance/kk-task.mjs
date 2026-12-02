import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { primaryCheckout } from "./primary-checkout.mjs";
import { fileURLToPath } from "node:url";
import { renderLedger } from "./ledger.mjs";

const SCRIPT_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const VALID_KINDS = new Set([
  "feature",
  "fix",
  "refactor",
  "ui-sync",
  "kernel",
  "governance",
  "research",
]);
const VALID_STATUSES = new Set([
  "TODO",
  "IN_PROGRESS",
  "PARTIAL",
  "BLOCKED",
  "REVIEW",
  "DONE",
  "OBSOLETE",
  "READY",
  "REGRESSION",
]);
const ACTIVE_STATUSES = new Set([
  "TODO",
  "IN_PROGRESS",
  "PARTIAL",
  "BLOCKED",
  "REVIEW",
]);
const LOG_ACTIONS = new Set([
  "CREATE",
  "CLAIM",
  "PROGRESS",
  "HANDOFF",
  "BLOCK",
  "SUBMIT",
  "REVIEW_PASS",
  "REVIEW_FAIL",
  "CLOSE",
  "RELEASE",
]);
const LOCK_STALE_MS = 30_000;

const sleep = (ms) =>
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const today = () => new Date().toISOString().slice(0, 10);
const now = () => new Date().toISOString();

function rootDir() {
  return process.env.KK_TASK_REPO_ROOT
    ? path.resolve(process.env.KK_TASK_REPO_ROOT)
    : SCRIPT_ROOT;
}
function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function tryRemoveTempFile(tmp, fsOps) {
  try {
    if (fsOps.existsSync(tmp)) fsOps.rmSync(tmp, { force: true });
  } catch (error) {
    process.stderr.write(
      `[kk-task] cleanup tmp warning (${path.basename(tmp)}): ${error.message}\n`,
    );
  }
}

export function replaceFileAtomic(file, content, fsOps = fs) {
  fsOps.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString("hex")}.tmp`;
  try {
    fsOps.writeFileSync(tmp, content);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        fsOps.renameSync(tmp, file);
        return;
      } catch (error) {
        if (
          !/EEXIST|EPERM|EACCES|EBUSY/.test(error.code ?? "") ||
          attempt === 4
        )
          throw error;
        sleep(15 * (attempt + 1));
      }
    }
  } finally {
    tryRemoveTempFile(tmp, fsOps);
  }
}

function writeJsonAtomic(file, value) {
  replaceFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`);
}

function writeTextAtomic(file, value) {
  replaceFileAtomic(file, value);
}

function loadModulesList(root = rootDir()) {
  const file = path.join(root, "config", "modules.json");
  const data = fs.existsSync(file) ? readJson(file) : {};
  return Array.isArray(data.modules) ? data.modules : [];
}

function moduleIds(root = rootDir()) {
  return new Set([
    "governance",
    ...loadModulesList(root)
      .map((entry) => entry?.id)
      .filter(Boolean),
  ]);
}

function kernelModuleIds(root = rootDir()) {
  return new Set(
    loadModulesList(root)
      .filter((entry) => entry?.kind === "kernel")
      .map((entry) => entry.id),
  );
}

function isKernelTask(task, kernels) {
  return task.kind === "kernel" || kernels.has(task.module);
}

export function getCoordDir(root = rootDir()) {
  const overridden = process.env.KK_COORD_DIR?.trim();
  if (overridden) return path.resolve(overridden);
  const file = path.join(root, "config", "coord.json");
  const config = fs.existsSync(file) ? readJson(file) : {};
  if (typeof config.path !== "string" || !config.path.trim())
    throw new Error("config/coord.json must contain a non-empty path");

  return path.resolve(primaryCheckout(root), config.path);
}

export function ensureCoordDir(root = rootDir()) {
  const coord = getCoordDir(root);
  if (!fs.existsSync(coord)) {
    fs.mkdirSync(path.dirname(coord), { recursive: true });
    const defaultCoord = path.join(
      primaryCheckout(root),
      ".worktrees",
      "TASK-COORD-LEDGER",
    );
    if (
      !process.env.KK_COORD_DIR &&
      coord === defaultCoord &&
      process.env.KK_COORD_NO_GIT !== "1"
    ) {
      const registered = spawnSync(
        "git",
        ["show-ref", "--verify", "--quiet", "refs/heads/coord/ledger"],
        { cwd: root },
      );
      const branch =
        registered.status === 0
          ? ["coord/ledger"]
          : ["--orphan", "-b", "coord/ledger"];
      const args =
        registered.status === 0 ? [coord, ...branch] : [...branch, coord];
      execFileSync("git", ["worktree", "add", ...args], {
        cwd: root,
        stdio: "inherit",
      });
    } else fs.mkdirSync(coord, { recursive: true });
  }
  fs.mkdirSync(path.join(coord, "archive", "logs"), { recursive: true });
  return coord;
}

function isPidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

function parseLockOwner(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !Number.isInteger(parsed.pid))
      return null;
    return parsed;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

function tryReclaimStaleLock(file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
  const age = Date.now() - stat.mtimeMs;
  let owner;
  try {
    owner = parseLockOwner(fs.readFileSync(file, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return;
    throw error;
  }
  if (owner && isPidAlive(owner.pid)) return;
  const deadPidReady = owner && age > 200;
  const orphanGarbage = !owner && age > LOCK_STALE_MS;
  if (!deadPidReady && !orphanGarbage) return;
  const stalePath = `${file}.stale.${process.pid}.${Date.now()}`;
  try {
    fs.renameSync(file, stalePath);
    fs.rmSync(stalePath, { force: true });
  } catch (error) {
    if (!/ENOENT|EEXIST|EPERM/.test(error?.code ?? "")) throw error;
  }
}

function releaseOwnedLock(file, token) {
  try {
    const current = parseLockOwner(fs.readFileSync(file, "utf8"));
    if (current?.token === token) fs.rmSync(file, { force: true });
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
}

function withLock(coord, fn) {
  fs.mkdirSync(coord, { recursive: true });
  const file = path.join(coord, ".lock");
  const token = crypto.randomUUID();
  let handle;
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      handle = fs.openSync(file, "wx");
      fs.writeFileSync(
        handle,
        JSON.stringify({ pid: process.pid, token, at: now() }),
      );
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      tryReclaimStaleLock(file);
      sleep(25);
    }
  }
  if (handle === undefined)
    throw new Error("coord ledger is locked after 20 retries");
  try {
    return fn();
  } finally {
    try {
      fs.closeSync(handle);
    } finally {
      releaseOwnedLock(file, token);
    }
  }
}

function ledgerFile(coord) {
  return path.join(coord, "ledger.json");
}

function loadLedger(coord) {
  if (!fs.existsSync(ledgerFile(coord))) return [];
  const data = readJson(ledgerFile(coord));
  if (!Array.isArray(data))
    throw new Error("ledger.json must contain an array");
  return data;
}

function displayStatus(status) {
  return status === "DONE"
    ? "已完成"
    : ["IN_PROGRESS", "PARTIAL", "REVIEW"].includes(status)
      ? "进行中"
      : "未完成";
}

function normalizeLocation(value) {
  return value === "UNASSIGNED" || !value
    ? "unallocated"
    : String(value).replaceAll("\\", "/");
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function resolveModuleId(task, ids) {
  if (typeof task.module === "string" && ids.has(task.module))
    return task.module;
  return (
    asArray(task.affectedModules).find((entry) => ids.has(entry)) ??
    "governance"
  );
}

function normalizeSteps(steps) {
  return asArray(steps).map((step) => ({
    text: String(step?.text ?? ""),
    done: Boolean(step?.done),
  }));
}

function strOr(value, fallback) {
  return value ?? fallback;
}

function normalizeBaseFields(task, owner, status, updated) {
  return {
    id: String(strOr(task.id, "")),
    title: String(strOr(task.title, "")),
    goal: String(strOr(task.goal, "")),
    scope: String(strOr(task.scope, strOr(task.goal, ""))),
    owner,
    ownerRole: strOr(
      task.ownerRole,
      owner === "unallocated" ? "unallocated" : `task-owner:${owner}`,
    ),
    branch: normalizeLocation(task.branch),
    worktree: normalizeLocation(task.worktree),
    updated,
    status,
    displayStatus: strOr(task.displayStatus, displayStatus(status)),
    priority: strOr(task.priority, "P2"),
  };
}

function normalizeTask(task, root = rootDir()) {
  const ids = moduleIds(root);
  const status = VALID_STATUSES.has(task.status) ? task.status : "TODO";
  const owner =
    typeof task.owner === "string" && task.owner.trim()
      ? task.owner
      : "unallocated";
  const updated = /^\d{4}-\d{2}-\d{2}$/.test(task.updated ?? "")
    ? task.updated
    : today();
  return {
    ...task,
    ...normalizeBaseFields(task, owner, status, updated),
    evidence: asArray(task.evidence),
    verification: strOr(task.verification, "NOT_VERIFIED"),
    verificationResult: strOr(task.verificationResult, "NOT_VERIFIED"),
    acceptance: asArray(task.acceptance),
    dependencies: asArray(task.dependencies),
    affectedModules: asArray(task.affectedModules),
    nextAction: strOr(task.nextAction, "按验收条件完成实现、验证和文档同步"),
    lastVerified: strOr(task.lastVerified, updated),
    requirementRefs: asArray(task.requirementRefs),
    featureIds: asArray(task.featureIds),
    module: resolveModuleId(task, ids),
    kind: VALID_KINDS.has(task.kind) ? task.kind : "governance",
    steps: normalizeSteps(task.steps),
    log: asArray(task.log),
    lock: task.lock && typeof task.lock === "object" ? task.lock : null,
    handoffTo: strOr(task.handoffTo, null),
  };
}

function validateNote(note) {
  if (typeof note !== "string" || !note.trim())
    throw new Error("note is required");
  if (note.length > 200) throw new Error("note must be at most 200 characters");
  return note;
}

function readArchiveArray(file) {
  const data = readJson(file);
  if (!Array.isArray(data))
    throw new Error(`${path.basename(file)} must contain a JSON array`);
  return data;
}

function addLog(task, action, agent, note, extra, coord) {
  if (!LOG_ACTIONS.has(action)) throw new Error(`invalid log action ${action}`);
  task.log ??= [];
  task.log.push({
    at: now(),
    agent: String(agent || "system"),
    action,
    note: validateNote(note),
    ...extra,
  });
  while (task.log.length > 50) {
    const old = task.log.shift();
    const file = path.join(coord, "archive", "logs", `${task.id}.json`);
    const archived = fs.existsSync(file) ? readArchiveArray(file) : [];
    archived.push(old);
    writeJsonAtomic(file, archived);
  }
}

function findTask(tasks, id) {
  const task = tasks.find((entry) => entry.id === id);
  if (!task) throw new Error(`task not found: ${id}`);
  return task;
}

function assertModule(module, root) {
  if (!moduleIds(root).has(module))
    throw new Error(`unknown module: ${module}`);
}

function isActive(task) {
  return (
    ACTIVE_STATUSES.has(task.status) &&
    task.lock &&
    typeof task.lock === "object"
  );
}

function commitCoord(coord, id, action, agent) {
  if (
    process.env.KK_COORD_NO_GIT === "1" ||
    !fs.existsSync(path.join(coord, ".git"))
  )
    return;
  const trackedLock = execFileSync("git", ["ls-files", "--", ".lock"], {
    cwd: coord,
    encoding: "utf8",
  }).trim();
  if (trackedLock)
    execFileSync("git", ["rm", "--cached", "-f", ".lock"], {
      cwd: coord,
      stdio: "ignore",
    });
  execFileSync("git", ["add", "-A", "--", ":!.lock"], {
    cwd: coord,
    stdio: "ignore",
  });
  const staged = execFileSync(
    "git",
    ["status", "--porcelain", "--", ":!.lock"],
    { cwd: coord, encoding: "utf8" },
  ).trim();
  if (!staged) return;
  execFileSync("git", ["commit", "-m", `task(${id}): ${action} by ${agent}`], {
    cwd: coord,
    stdio: "ignore",
  });
}

function mutate(root, id, action, agent, fn) {
  const coord = ensureCoordDir(root);
  return withLock(coord, () => {
    const tasks = loadLedger(coord);
    const task = id ? findTask(tasks, id) : null;
    const result = fn(tasks, task, coord);
    writeJsonAtomic(ledgerFile(coord), tasks);
    writeTextAtomic(path.join(coord, "BOARD.md"), renderBoard(tasks));
    commitCoord(coord, id ?? action, action, agent ?? "system");
    return result;
  });
}

const BOOLEAN_FLAGS = new Set([
  "pass",
  "fail",
  "hot",
  "immediate",
  "reclaim-stale",
]);

function parseArgs(argv) {
  const command = argv[0] ?? "";
  const positional = [];
  const options = {};
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      positional.push(token);
      continue;
    }
    const key = token.slice(2);
    if (BOOLEAN_FLAGS.has(key)) options[key] = true;
    else {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("--"))
        throw new Error(`missing value for --${key}`);
      options[key] =
        options[key] === undefined
          ? value
          : Array.isArray(options[key])
            ? [...options[key], value]
            : [options[key], value];
      i += 1;
    }
  }
  return { command, positional, options };
}

function option(options, key, required = true) {
  const value = options[key];
  if (required && (value === undefined || value === ""))
    throw new Error(`--${key} is required`);
  return Array.isArray(value) ? value.at(-1) : value;
}

function optionList(options, key) {
  const value = options[key];
  return value === undefined ? [] : Array.isArray(value) ? value : [value];
}

function closeDate(task) {
  const close = [...(task.log ?? [])]
    .reverse()
    .find((entry) => entry.action === "CLOSE");
  return (close?.at ?? task.updated ?? task.lastVerified ?? "").slice(0, 10);
}

function olderThanThirtyDays(date) {
  const parsed = Date.parse(`${date}T23:59:59Z`);
  return (
    Number.isFinite(parsed) && Date.now() - parsed > 30 * 24 * 60 * 60 * 1000
  );
}

function importLedger(root, source) {
  const input = readJson(path.resolve(source));
  if (!Array.isArray(input)) throw new Error("import source must be an array");
  return mutate(root, null, "IMPORT", "system", (tasks, _task, coord) => {
    const active = [];
    const archivedByMonth = new Map();
    for (const raw of input) {
      const task = normalizeTask(raw, root);
      if (
        ["DONE", "OBSOLETE"].includes(task.status) &&
        olderThanThirtyDays(closeDate(task))
      ) {
        const month = closeDate(task).slice(0, 7);
        const records = archivedByMonth.get(month) ?? [];
        records.push(task);
        archivedByMonth.set(month, records);
      } else active.push(task);
    }
    for (const [month, records] of archivedByMonth) {
      const file = path.join(coord, "archive", `${month}.json`);
      const existing = fs.existsSync(file) ? readArchiveArray(file) : [];
      writeJsonAtomic(file, [...existing, ...records]);
    }
    tasks.splice(0, tasks.length, ...active);
    return {
      imported: input.length,
      active: active.length,
      archived: input.length - active.length,
    };
  });
}

function renderBoard(tasks) {
  const rows = tasks.filter(
    (task) =>
      ["BLOCKED", "IN_PROGRESS", "PARTIAL", "REVIEW"].includes(task.status) ||
      (task.status === "TODO" && task.lock),
  );
  const header = [
    "# Task Board",
    "Generated from `ledger.json`; do not edit directly.",
    `Updated: ${today()}`,
    "| ID | Module | Kind | Title | Status | Agent | Next step |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  ];
  const cell = (value) =>
    String(value ?? "")
      .replaceAll("|", "\\|")
      .replaceAll("\n", " ");
  const maxRows = 34;
  const shown = rows
    .slice(0, maxRows)
    .map(
      (task) =>
        `| ${[task.id, task.module, task.kind, task.title, task.status, task.lock?.agent ?? task.owner, task.steps?.find((step) => !step.done)?.text ?? task.nextAction ?? "待补充"].map(cell).join(" | ")} |`,
    );
  if (rows.length > maxRows)
    shown.push(
      `| +${rows.length - maxRows} 项待办见 ledger.json |  |  |  |  |  |  |`,
    );
  return [...header, ...shown].slice(0, 40).join("\n") + "\n";
}

function archiveMonthFiles(coord) {
  const archiveDir = path.join(coord, "archive");
  if (!fs.existsSync(archiveDir)) return [];
  return fs
    .readdirSync(archiveDir)
    .filter((name) => /^\d{4}-\d{2}\.json$/.test(name))
    .sort()
    .map((name) => path.join(archiveDir, name));
}

function loadSnapshotTasks(coord, root = rootDir()) {
  const { active, archives, issues } = collectCoordValidation(root, coord);
  if (issues.length)
    throw new Error(
      `snapshot aborted due to coord corruption:\n${issues.join("\n")}`,
    );
  return [...active, ...archives];
}

const DOCTOR_STRING_KEYS = [
  "id",
  "title",
  "goal",
  "scope",
  "owner",
  "branch",
  "worktree",
  "updated",
  "status",
  "verification",
];
const DOCTOR_ARRAY_KEYS = [
  "acceptance",
  "dependencies",
  "affectedModules",
  "evidence",
];
const DOCTOR_VERIFICATION_RESULTS = new Set([
  "PASS",
  "FAIL",
  "PARTIAL",
  "NOT_VERIFIED",
]);

function validateTaskLogAndLock(task, issues) {
  const invalidStep =
    !Array.isArray(task.steps) ||
    task.steps.some(
      (step) =>
        !step ||
        typeof step.text !== "string" ||
        typeof step.done !== "boolean",
    );
  if (invalidStep) issues.push(`${task.id}: invalid steps`);
  if (!Array.isArray(task.log) || task.log.length > 50)
    issues.push(`${task.id}: invalid log`);
  for (const entry of task.log ?? []) {
    if (
      !LOG_ACTIONS.has(entry.action) ||
      typeof entry.agent !== "string" ||
      typeof entry.note !== "string" ||
      entry.note.length > 200
    ) {
      issues.push(`${task.id}: invalid log entry`);
    }
  }
  if (task.lock === null) return;
  const lockOk =
    task.lock &&
    ["agent", "worktree", "branch", "since"].every(
      (key) => typeof task.lock[key] === "string",
    );
  if (!lockOk) issues.push(`${task.id}: invalid lock`);
}

function validateTaskFields(task, ids, issues) {
  for (const key of DOCTOR_STRING_KEYS) {
    if (typeof task[key] !== "string" || !task[key].trim())
      issues.push(`${task.id ?? "?"}: missing ${key}`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(task.updated ?? ""))
    issues.push(`${task.id}: invalid updated date`);
  for (const key of DOCTOR_ARRAY_KEYS)
    if (!Array.isArray(task[key])) issues.push(`${task.id}: invalid ${key}`);
  if (!DOCTOR_VERIFICATION_RESULTS.has(task.verificationResult))
    issues.push(`${task.id}: invalid verification result`);
  if (!ids.has(task.module))
    issues.push(`${task.id}: unknown module ${task.module}`);
  if (!VALID_KINDS.has(task.kind)) issues.push(`${task.id}: invalid kind`);
  if (!VALID_STATUSES.has(task.status))
    issues.push(`${task.id}: invalid status`);
}

function validateTaskRecord(task, ids, issues, seen, locks) {
  if (!task || typeof task !== "object" || Array.isArray(task)) {
    issues.push("invalid task record");
    return false;
  }
  if (typeof task.id === "string" && task.id.trim()) {
    if (seen.has(task.id)) issues.push(`duplicate task ${task.id}`);
    seen.add(task.id);
  }
  validateTaskFields(task, ids, issues);
  validateTaskLogAndLock(task, issues);
  if (task.lock && isActive(task)) locks.push(task);
  return true;
}

function validateLockConflicts(locks, issues, kernels = new Set()) {
  const byModule = new Map();
  for (const task of locks) {
    if (byModule.has(task.module))
      issues.push(
        `${task.id}: module lock conflicts with ${byModule.get(task.module)}`,
      );
    byModule.set(task.module, task.id);
  }
  const kernelLocks = locks.filter((task) => isKernelTask(task, kernels));
  if (kernelLocks.length > 1 || (kernelLocks.length && locks.length > 1)) {
    issues.push("kernel lock conflicts with another active lock");
  }
}

function validateArchiveLogFile(file, name, issues) {
  let entries;
  try {
    entries = readArchiveArray(file);
  } catch (error) {
    issues.push(`archive/logs/${name}: ${error.message}`);
    return;
  }
  const invalid = entries.some(
    (entry) =>
      !entry ||
      !LOG_ACTIONS.has(entry.action) ||
      typeof entry.agent !== "string" ||
      typeof entry.note !== "string",
  );
  if (invalid) issues.push(`archive/logs/${name}: invalid log entry`);
}

function validateArchiveFiles(coord, ids, issues, seen) {
  const archives = [];
  const archiveDir = path.join(coord, "archive");
  if (!fs.existsSync(archiveDir)) return archives;
  for (const file of archiveMonthFiles(coord)) {
    let entries;
    try {
      entries = readArchiveArray(file);
    } catch (error) {
      issues.push(`archive/${path.basename(file)}: ${error.message}`);
      continue;
    }
    for (const task of entries) {
      if (!validateTaskRecord(task, ids, issues, seen, [])) continue;
      if (task.lock !== null && task.lock !== undefined) {
        issues.push(`archive/${path.basename(file)}: ${task.id} retains lock`);
      }
      archives.push(task);
    }
  }
  const logsDir = path.join(archiveDir, "logs");
  if (!fs.existsSync(logsDir)) return archives;
  for (const name of fs
    .readdirSync(logsDir)
    .filter((item) => item.endsWith(".json"))
    .sort()) {
    validateArchiveLogFile(path.join(logsDir, name), name, issues);
  }
  return archives;
}

function collectCoordValidation(root, coord) {
  const issues = [];
  const warnings = [];
  let active;
  try {
    active = loadLedger(coord);
  } catch (error) {
    issues.push(error.message);
    active = [];
  }
  if (
    fs.existsSync(ledgerFile(coord)) &&
    fs.statSync(ledgerFile(coord)).size > 300 * 1024
  )
    warnings.push("ledger.json exceeds 300KB");
  const ids = moduleIds(root);
  const kernels = kernelModuleIds(root);
  const seen = new Set();
  const locks = [];
  for (const task of active) validateTaskRecord(task, ids, issues, seen, locks);
  validateLockConflicts(locks, issues, kernels);
  const archives = validateArchiveFiles(coord, ids, issues, seen);
  return { active, archives, issues, warnings };
}

function doctor(root) {
  const coord = ensureCoordDir(root);
  const { active, issues, warnings } = collectCoordValidation(root, coord);
  return { issues, warnings, taskCount: active.length };
}

function handleInit(root) {
  const coord = ensureCoordDir(root);
  return withLock(coord, () => {
    if (!fs.existsSync(ledgerFile(coord)))
      writeJsonAtomic(ledgerFile(coord), []);
    const board = path.join(coord, "BOARD.md");
    if (!fs.existsSync(board)) writeTextAtomic(board, renderBoard([]));
    commitCoord(coord, "coord", "INIT", "system");
    return { coord };
  });
}

function summarizeHotTask(task) {
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    module: task.module,
    kind: task.kind,
    updated: task.updated,
    lock: task.lock,
    nextAction: task.nextAction,
  };
}

function handleList(root, options) {
  const tasks = loadLedger(ensureCoordDir(root));
  const filtered = tasks.filter(
    (task) =>
      (!options.module || task.module === option(options, "module")) &&
      (!options.status || task.status === option(options, "status")) &&
      (!options.agent ||
        task.owner === option(options, "agent") ||
        task.lock?.agent === option(options, "agent")),
  );
  if (!options.hot) return filtered;
  return filtered
    .filter((task) => Boolean(task.lock) || task.status === "IN_PROGRESS")
    .slice(-10)
    .map(summarizeHotTask);
}

function handleNew(root, options) {
  const id = option(options, "id");
  const module = option(options, "module");
  const kind = option(options, "kind");
  const title = option(options, "title");
  const goal = option(options, "goal");
  const acceptance = optionList(options, "accept");
  const agent = option(options, "agent", false) ?? "unallocated";
  if (!VALID_KINDS.has(kind)) throw new Error(`invalid kind: ${kind}`);
  assertModule(module, root);
  if (!acceptance.length) throw new Error("--accept is required");
  return mutate(root, null, "CREATE", agent, (tasks, _task, coord) => {
    if (tasks.some((task) => task.id === id))
      throw new Error(`duplicate task ${id}`);
    const task = normalizeTask(
      {
        id,
        module,
        kind,
        title,
        goal,
        scope: goal,
        owner: agent,
        acceptance,
        affectedModules: [module],
        status: "TODO",
        branch: "unallocated",
        worktree: "unallocated",
        updated: today(),
        verification: "NOT_VERIFIED",
        verificationResult: "NOT_VERIFIED",
        evidence: [],
        dependencies: [],
        requirementRefs: [],
        featureIds: [],
        steps: [],
        log: [],
        lock: null,
        handoffTo: null,
      },
      root,
    );
    addLog(task, "CREATE", agent, `created ${id}`, {}, coord);
    tasks.push(task);
    return task;
  });
}

function handleClaim(root, positional, options) {
  const id = positional[0];
  const agent = option(options, "agent");
  const worktree = option(options, "worktree");
  const branch = option(options, "branch");
  const kernels = kernelModuleIds(root);
  return mutate(root, id, "CLAIM", agent, (tasks, task, coord) => {
    if (["DONE", "OBSOLETE"].includes(task.status))
      throw new Error(`cannot claim closed task ${id} (${task.status})`);
    if (task.lock && task.lock.agent !== agent)
      throw new Error(`task ${id} is already locked by ${task.lock.agent}`);
    const conflict = tasks.find(
      (other) =>
        other.id !== id && isActive(other) && other.module === task.module,
    );
    if (conflict)
      throw new Error(`module ${task.module} is locked by ${conflict.id}`);
    const activeKernel = tasks.find(
      (other) =>
        other.id !== id && isActive(other) && isKernelTask(other, kernels),
    );
    if (activeKernel)
      throw new Error(
        `kernel lock held by ${activeKernel.id}; release it first`,
      );
    if (
      isKernelTask(task, kernels) &&
      tasks.some((other) => other.id !== id && isActive(other))
    )
      throw new Error("kernel task requires all other locks to be released");
    task.lock = { agent, worktree, branch, since: now() };
    task.owner = agent;
    task.branch = branch;
    task.worktree = worktree;
    task.status = "IN_PROGRESS";
    task.displayStatus = displayStatus(task.status);
    task.updated = today();
    addLog(task, "CLAIM", agent, `claimed ${task.module}`, {}, coord);
    return task;
  });
}

function handleStep(root, positional, options) {
  const id = positional[0];
  const action = positional[1];
  const agent = option(options, "agent", false) ?? "system";
  return mutate(root, id, "PROGRESS", agent, (tasks, task, coord) => {
    if (action === "add") {
      const text = positional.slice(2).join(" ");
      if (!text) throw new Error("step text is required");
      task.steps.push({ text, done: false });
      addLog(task, "PROGRESS", agent, `step added: ${text}`, {}, coord);
    } else if (action === "done") {
      const index = Number(positional[2]);
      if (!Number.isInteger(index) || !task.steps[index])
        throw new Error("step index not found");
      task.steps[index].done = true;
      addLog(task, "PROGRESS", agent, `step done: ${index}`, {}, coord);
    } else throw new Error("step requires add or done");
    task.updated = today();
    return task;
  });
}

function handleLog(root, positional, options) {
  const id = positional[0];
  const agent = option(options, "agent");
  const note = option(options, "note");
  return mutate(root, id, "PROGRESS", agent, (_tasks, task, coord) => {
    const extra = {
      ...(options.evidence ? { evidence: option(options, "evidence") } : {}),
      ...(options.sha ? { sha: option(options, "sha") } : {}),
    };
    addLog(task, "PROGRESS", agent, note, extra, coord);
    task.updated = today();
    return task;
  });
}

function resolveHandoffActor(from, options) {
  const rawBy = options.by !== undefined ? option(options, "by").trim() : null;
  const rawAgent =
    options.agent !== undefined ? option(options, "agent").trim() : null;
  if (rawBy === "" || rawAgent === "")
    throw new Error("--by and --agent cannot be empty");
  if (rawBy && rawAgent && rawBy !== rawAgent)
    throw new Error("conflicting --by and --agent values");
  const actor = rawBy ?? rawAgent ?? from;
  if (actor === from) return { actor, extra: {} };
  const approval = option(options, "approval", false)?.trim();
  if (!approval)
    throw new Error(
      "delegated handoff requires --approval when executor differs from --from",
    );
  return { actor, extra: { delegatedFrom: from, approval } };
}

function handleHandoff(root, positional, options) {
  const id = positional[0];
  const from = option(options, "from");
  const to = option(options, "to");
  const note = option(options, "note");
  const { actor, extra } = resolveHandoffActor(from, options);
  return mutate(root, id, "HANDOFF", actor, (_tasks, task, coord) => {
    if (!task.lock || task.lock.agent !== from)
      throw new Error("handoff source does not hold the task lock");
    task.lock.agent = to;
    task.owner = to;
    task.ownerRole = to === "unallocated" ? "unallocated" : `task-owner:${to}`;
    task.handoffTo = to;
    addLog(task, "HANDOFF", actor, note, extra, coord);
    task.updated = today();
    return task;
  });
}

function handleBlock(root, positional, options) {
  const id = positional[0];
  const agent = option(options, "agent");
  const note = option(options, "note");
  return mutate(root, id, "BLOCK", agent, (_tasks, task, coord) => {
    if (task.lock && task.lock.agent !== agent)
      throw new Error("only the lock holder may block a task");
    task.status = "BLOCKED";
    task.displayStatus = displayStatus(task.status);
    task.blocker = note;
    addLog(task, "BLOCK", agent, note, {}, coord);
    task.updated = today();
    return task;
  });
}

const STALE_LEASE_MS = 30 * 60 * 1000;

function isStaleTaskLease(lock) {
  const sinceMs = Date.parse(lock?.since ?? "");
  return Number.isFinite(sinceMs) && Date.now() - sinceMs > STALE_LEASE_MS;
}

function handleRelease(root, positional, options) {
  const id = positional[0];
  const agent = option(options, "agent");
  const note = option(options, "note", false) ?? "released lock";
  return mutate(root, id, "RELEASE", agent, (_tasks, task, coord) => {
    const canReclaim =
      Boolean(options["reclaim-stale"]) && isStaleTaskLease(task.lock);
    if (task.lock && task.lock.agent !== agent && !canReclaim)
      throw new Error("only the lock holder may release a task");
    task.lock = null;
    addLog(task, "RELEASE", agent, note, {}, coord);
    task.updated = today();
    return task;
  });
}

function handleSubmit(root, positional, options) {
  const id = positional[0];
  const agent = option(options, "agent");
  const evidence = option(options, "evidence");
  const sha = option(options, "sha");
  return mutate(root, id, "SUBMIT", agent, (_tasks, task, coord) => {
    if (!task.lock || task.lock.agent !== agent)
      throw new Error("only the lock holder may submit");
    task.status = "REVIEW";
    task.displayStatus = displayStatus(task.status);
    task.reviewedBy = null;
    task.evidence = [...new Set([...(task.evidence ?? []), evidence])];
    task.updated = today();
    addLog(
      task,
      "SUBMIT",
      agent,
      `submitted ${evidence}`,
      { evidence, sha },
      coord,
    );
    return task;
  });
}

function loadFullTaskLogs(coord, task) {
  const archiveFile = path.join(coord, "archive", "logs", `${task.id}.json`);
  const archived = fs.existsSync(archiveFile)
    ? readArchiveArray(archiveFile)
    : [];
  return [...archived, ...(task.log ?? [])];
}

function handleReview(root, positional, options) {
  const id = positional[0];
  const agent = option(options, "agent");
  const note = option(options, "note");
  if (Boolean(options.pass) === Boolean(options.fail))
    throw new Error("review requires exactly one of --pass or --fail");
  return mutate(
    root,
    id,
    options.pass ? "REVIEW_PASS" : "REVIEW_FAIL",
    agent,
    (_tasks, task, coord) => {
      const submit = [...loadFullTaskLogs(coord, task)]
        .reverse()
        .find((entry) => entry.action === "SUBMIT");
      if (!submit) throw new Error("task has not been submitted");
      if (submit.agent === agent)
        throw new Error("submitter cannot review their own task");
      task.reviewedBy = options.pass ? agent : null;
      if (options.fail) {
        task.status = "PARTIAL";
        task.displayStatus = displayStatus(task.status);
      }
      addLog(
        task,
        options.pass ? "REVIEW_PASS" : "REVIEW_FAIL",
        agent,
        note,
        {},
        coord,
      );
      task.updated = today();
      return task;
    },
  );
}

function validateCloseApproval(coord, task, agent) {
  const fullLogs = loadFullTaskLogs(coord, task);
  const submitIndex = fullLogs.findLastIndex(
    (entry) => entry.action === "SUBMIT",
  );
  if (submitIndex < 0) throw new Error("task must be submitted before closing");
  const submitEntry = fullLogs[submitIndex];
  const afterSubmit = fullLogs.slice(submitIndex + 1);
  const passIndex = afterSubmit.findLastIndex(
    (entry) => entry.action === "REVIEW_PASS",
  );
  const failIndex = afterSubmit.findLastIndex(
    (entry) => entry.action === "REVIEW_FAIL",
  );
  if (passIndex < 0 || failIndex > passIndex) {
    throw new Error(
      "task requires an independent REVIEW_PASS on the latest submission before closing",
    );
  }
  const passEntry = afterSubmit[passIndex];
  if (passEntry.agent === submitEntry.agent)
    throw new Error("reviewer must be different from submitter");
  const holderMatches = task.lock
    ? task.lock.agent === agent
    : submitEntry.agent === agent;
  if (!holderMatches && passEntry.agent !== agent)
    throw new Error(
      "only the task holder or current passing reviewer may close",
    );
  return passEntry;
}

function handleClose(root, positional, options) {
  const id = positional[0];
  const agent = option(options, "agent");
  return mutate(root, id, "CLOSE", agent, (_tasks, task, coord) => {
    const passEntry = validateCloseApproval(coord, task, agent);
    task.reviewedBy = passEntry.agent;
    task.status = "DONE";
    task.displayStatus = "已完成";
    task.lock = null;
    task.verificationResult = "PASS";
    task.lastVerified = today();
    task.updated = today();
    addLog(
      task,
      "CLOSE",
      agent,
      "closed task",
      options.sha ? { sha: option(options, "sha") } : {},
      coord,
    );
    return task;
  });
}

function handleBoard(root) {
  const coord = ensureCoordDir(root);
  return withLock(coord, () => {
    const content = renderBoard(loadLedger(coord));
    writeTextAtomic(path.join(coord, "BOARD.md"), content);
    commitCoord(coord, "coord", "BOARD", "system");
    return content;
  });
}

function handleArchive(root, options = {}) {
  const immediate = Boolean(options.immediate);
  return mutate(root, null, "ARCHIVE", "system", (tasks, _task, coord) => {
    const active = [];
    const groups = new Map();
    for (const task of tasks) {
      const closed = ["DONE", "OBSOLETE"].includes(task.status);
      if (closed && (immediate || olderThanThirtyDays(closeDate(task)))) {
        const month = closeDate(task).slice(0, 7);
        const records = groups.get(month) ?? [];
        records.push(task);
        groups.set(month, records);
      } else active.push(task);
    }
    for (const [month, records] of groups) {
      const file = path.join(coord, "archive", `${month}.json`);
      const existing = fs.existsSync(file) ? readArchiveArray(file) : [];
      writeJsonAtomic(file, [...existing, ...records]);
    }
    tasks.splice(0, tasks.length, ...active);
    return {
      archived: [...groups.values()].reduce(
        (sum, records) => sum + records.length,
        0,
      ),
    };
  });
}

function handleSnapshot(root, options) {
  const targetRoot = path.resolve(option(options, "into"));
  const tasks = loadSnapshotTasks(ensureCoordDir(root), root);
  const governanceDir = path.join(targetRoot, "docs", "governance");
  fs.mkdirSync(governanceDir, { recursive: true });
  writeJsonAtomic(path.join(governanceDir, "task-ledger.json"), tasks);
  writeTextAtomic(
    path.join(governanceDir, "TASK_LEDGER.md"),
    renderLedger(tasks),
  );
  return { targetRoot, count: tasks.length };
}

function handleDoctor(root) {
  const result = doctor(root);
  if (result.issues.length) throw new Error(result.issues.join("\n"));
  return result;
}

const COMMAND_HANDLERS = {
  init: (root) => handleInit(root),
  import: (root, _p, options) => importLedger(root, option(options, "from")),
  list: (root, _p, options) => handleList(root, options),
  show: (root, positional) =>
    findTask(loadLedger(ensureCoordDir(root)), positional[0]),
  new: (root, _p, options) => handleNew(root, options),
  claim: (root, positional, options) => handleClaim(root, positional, options),
  step: (root, positional, options) => handleStep(root, positional, options),
  log: (root, positional, options) => handleLog(root, positional, options),
  handoff: (root, positional, options) =>
    handleHandoff(root, positional, options),
  block: (root, positional, options) => handleBlock(root, positional, options),
  release: (root, positional, options) =>
    handleRelease(root, positional, options),
  submit: (root, positional, options) =>
    handleSubmit(root, positional, options),
  review: (root, positional, options) =>
    handleReview(root, positional, options),
  close: (root, positional, options) => handleClose(root, positional, options),
  board: (root) => handleBoard(root),
  archive: (root, _p, options) => handleArchive(root, options),
  snapshot: (root, _p, options) => handleSnapshot(root, options),
  doctor: (root) => handleDoctor(root),
};

export function runCommand(argv, root = rootDir()) {
  const { command, positional, options } = parseArgs(argv);
  const handler = COMMAND_HANDLERS[command];
  if (!handler) throw new Error(`unknown command: ${command}`);
  return handler(root, positional, options);
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const result = runCommand(process.argv.slice(2));
    if (typeof result === "string") process.stdout.write(result);
    else if (result !== undefined)
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
