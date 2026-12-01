// Real-time workspace pulse & build watermark inspector for KK Design.
import crypto from "node:crypto";
import cp from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { checkPenGovernance } from "../design-tokens/pen-sync.mjs";
import { inspectPenPreview } from "../design-tokens/pen-preview.mjs";
import { runCommand as runTaskCommand } from "../governance/kk-task.mjs";

function execGit(root, args) {
  return cp.execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
}

function inspectInstalledDesktop() {
  const localAppData = process.env.LOCALAPPDATA ?? "";
  if (!localAppData) return { installed: false };
  const exePath = path.join(
    localAppData,
    "Programs",
    "KK Design",
    "kk-studio.exe",
  );
  if (!fs.existsSync(exePath)) return { installed: false, path: exePath };
  const st = fs.statSync(exePath);
  const hash = crypto
    .createHash("sha256")
    .update(fs.readFileSync(exePath))
    .digest("hex");
  return {
    installed: true,
    path: exePath.replaceAll("\\", "/"),
    mtime: st.mtime.toISOString(),
    sha256Prefix: hash.slice(0, 16),
  };
}

export function getWorkspacePulse(root = process.cwd()) {
  const branch = execGit(root, ["rev-parse", "--abbrev-ref", "HEAD"]);
  const headSha = execGit(root, ["rev-parse", "--short=12", "HEAD"]);
  const dirtyLines = execGit(root, ["status", "--porcelain"])
    .split(/\r?\n/)
    .filter(Boolean);
  const worktrees = execGit(root, ["worktree", "list"])
    .split(/\r?\n/)
    .filter(Boolean);
  const versions = JSON.parse(
    fs.readFileSync(path.join(root, "config/platform-versions.json"), "utf8"),
  );
  const pen = checkPenGovernance(root);
  const hotTasks = runTaskCommand(["list", "--hot"], root);
  return {
    observedAt: new Date().toISOString(),
    watermark: `${branch}@${headSha}`,
    branch,
    headSha,
    dirtyFileCount: dirtyLines.length,
    activeWorktrees: worktrees,
    platformVersion: versions.desktop ?? versions.version ?? "unknown",
    penSync: {
      ok: pen.ok,
      canonicalFile: "design/kk-design.pen",
      issueCount: pen.issues.length,
      webPreview: inspectPenPreview(root),
    },
    hotTasks,
    installedDesktop: inspectInstalledDesktop(),
  };
}
