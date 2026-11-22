// AI 共享思维流管理工具（G4 收编后：兼容转发层）
// 旧分域思维链（memlog.md / ui-motion.md / engine-runtime.md / mcp-gateway.md）
// 已冻结，不再写入。唯一任务表 = D:/kk-studio/.worktrees/TASK-COORD-LEDGER/BOARD.md
//   read  -> 输出 BOARD.md 全文 + 最近 10 条任务流水（ledger.json 的 log）
//   write -> 自动转发为 kk-task.mjs log，防止旧习惯继续写分叉的 memlog.md
// 模块级事实与边界以 config/modules.json 登记的 <module>/MODULE.md 为准。

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getCoordDir } from "./kk-task.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.KK_TASK_REPO_ROOT
  ? path.resolve(process.env.KK_TASK_REPO_ROOT)
  : path.resolve(__dirname, "../..");
const kkTask = path.join(__dirname, "kk-task.mjs");
const coordDir = getCoordDir(repoRoot);
const boardFile = path.join(coordDir, "BOARD.md");
const ledgerFile = path.join(coordDir, "ledger.json");
const FALLBACK_TASK_ID = "TASK-GOV-V3-G4-MIGRATE-20261111";
const NOTE_LIMIT = 190;
const LOG_LIMIT = 10;
const RULE = "=".repeat(80);

function loadRecentLogs(limit = LOG_LIMIT) {
  if (!fs.existsSync(ledgerFile)) {
    throw new Error(`未找到 ${ledgerFile}`);
  }
  const tasks = JSON.parse(fs.readFileSync(ledgerFile, "utf8"));
  if (!Array.isArray(tasks)) {
    throw new Error(`${ledgerFile} 必须是 JSON 任务数组`);
  }
  const entries = [];
  for (const task of tasks) {
    for (const entry of Array.isArray(task?.log) ? task.log : []) {
      entries.push({
        at: String(entry?.at ?? ""),
        taskId: String(task.id ?? ""),
        action: String(entry?.action ?? ""),
        agent: String(entry?.agent ?? ""),
        note: String(entry?.note ?? ""),
      });
    }
  }
  return entries.sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

function readBoard() {
  if (!fs.existsSync(boardFile)) {
    console.error(
      `[AI-MEMORY] FAIL: 未找到 ${boardFile}；请先运行 node scripts/governance/kk-task.mjs board`,
    );
    process.exitCode = 1;
    return;
  }
  let logs;
  try {
    logs = loadRecentLogs();
  } catch (error) {
    console.error(`[AI-MEMORY] FAIL: 读取任务流水失败: ${error.message}`);
    process.exitCode = 1;
    return;
  }
  console.log(RULE);
  console.log(`【KK Studio 唯一任务表】${boardFile}`);
  console.log(RULE);
  console.log(fs.readFileSync(boardFile, "utf8").trimEnd());
  console.log(RULE);
  console.log(`【最近 ${LOG_LIMIT} 条任务流水 · ${ledgerFile}】`);
  console.log(RULE);
  if (!logs.length) {
    console.log(
      "（暂无流水；用 node scripts/governance/kk-task.mjs log 写入）",
    );
  } else {
    logs.forEach((entry, index) => {
      console.log(
        `${String(index + 1).padStart(2, "0")}. [${entry.at}] ${entry.taskId} · ${entry.action} · ${entry.agent} · ${entry.note}`,
      );
    });
  }
  console.log(RULE);
  console.log(
    "旧分域 memlog 已冻结。留痕: node scripts/governance/kk-task.mjs log <TASK-ID> --agent <Agent> --note <note>；模块事实见 config/modules.json 登记的 MODULE.md。",
  );
}

function resolveTaskId(args) {
  const flagIndex = args.indexOf("--task");
  if (flagIndex >= 0 && args[flagIndex + 1]) return args[flagIndex + 1];
  if (process.env.KK_TASK_ID) return process.env.KK_TASK_ID;
  if (/^TASK-[A-Z0-9-]+$/i.test(args[0] ?? "")) return args[0];
  return FALLBACK_TASK_ID;
}

function stripTaskFlag(args) {
  const index = args.indexOf("--task");
  if (index < 0) return args;
  return [...args.slice(0, index), ...args.slice(index + 2)];
}

function splitNote(text, limit = NOTE_LIMIT) {
  const clean = text.replace(/\s+/g, " ").trim() || "阶段思维留痕";
  const chunks = [];
  for (let offset = 0; offset < clean.length; offset += limit) {
    chunks.push(clean.slice(offset, offset + limit));
  }
  return chunks;
}

function writeAsTaskLog(args) {
  const taskId = resolveTaskId(args);
  // 兼容旧签名 write <domain> <title> <agent> <items...>
  // 也支持新签名 write <TASK-ID> <title> <agent> <items...>
  const cleanArgs = stripTaskFlag(args);
  const title = cleanArgs[1] || "阶段思维留痕";
  const agent = cleanArgs[2] || "AI Agent";
  const items = cleanArgs.slice(3);
  const text = [title, ...(items.length ? items : ["阶段性进展已沉淀"])].join(
    " | ",
  );
  const chunks = splitNote(text);
  for (const chunk of chunks) {
    try {
      execFileSync(
        process.execPath,
        [kkTask, "log", taskId, "--agent", agent, "--note", chunk],
        { cwd: repoRoot, encoding: "utf8", stdio: "pipe" },
      );
    } catch (error) {
      console.error(
        `[AI-MEMORY] FAIL: kk-task log 转发失败 (${taskId}): ${error.message}`,
      );
      process.exitCode = 1;
      return;
    }
  }
  console.log(
    `[AI-MEMORY] write 已转发为 kk-task log（${taskId}，${chunks.length} 条）；旧 memlog.md 未写入。`,
  );
}

function checkNewChannel() {
  const missing = [];
  for (const [label, file] of [
    ["BOARD.md", boardFile],
    ["ledger.json", ledgerFile],
    ["kk-task.mjs", kkTask],
  ]) {
    if (!fs.existsSync(file)) missing.push(`${label} (${file})`);
  }
  if (missing.length) {
    console.error(
      `[AI-MEMORY] FAIL: 唯一任务表通道缺少: ${missing.join(", ")}`,
    );
    process.exit(1);
  }
  try {
    execFileSync(process.execPath, [kkTask, "doctor"], {
      cwd: repoRoot,
      env: process.env,
      encoding: "utf8",
      stdio: "pipe",
    });
  } catch (error) {
    const detail = (error.stderr || error.message || "").toString().trim();
    console.error(`[AI-MEMORY] FAIL: 任务表健康校验未通过: ${detail}`);
    process.exit(1);
  }
  console.log(
    "[AI-MEMORY] PASS: 唯一任务表通道健康（BOARD.md / ledger.json / kk-task.mjs doctor）；旧分域 memlog.md 已冻结，仅作历史留存。",
  );
}

const command = process.argv[2] || "read";

if (command === "check" || command === "verify") {
  checkNewChannel();
} else if (command === "write" || command === "append") {
  writeAsTaskLog(process.argv.slice(3));
} else {
  readBoard();
}
