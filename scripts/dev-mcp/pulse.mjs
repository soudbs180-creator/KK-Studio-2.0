// Real-time workspace pulse & build watermark inspector for KK Design.
import cp from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { checkPenGovernance } from "../design-tokens/pen-sync.mjs";
import { inspectPenPreview } from "../design-tokens/pen-preview.mjs";
import { runCommand as runTaskCommand } from "../governance/kk-task.mjs";
import { inspectDesktopRelease } from "../windows/desktop-release.mjs";

function execGit(root, args) {
  return cp.execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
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
  const desktopRelease = inspectDesktopRelease(root);
  return {
    observedAt: new Date().toISOString(),
    watermark: `${branch}@${headSha}`,
    branch,
    headSha,
    dirtyFileCount: dirtyLines.length,
    activeWorktrees: worktrees,
    platformVersion: versions.desktop ?? versions.version ?? "unknown",
    versionChannel: versions.channel ?? "dev",
    releasedVersion: versions.released?.desktop ?? null,
    penSync: {
      ok: pen.ok,
      canonicalFile: "design/kk-design.pen",
      issueCount: pen.issues.length,
      webPreview: inspectPenPreview(root),
    },
    hotTasks,
    desktopDevRelease: {
      desktopVersion: desktopRelease.desktopVersion,
      reason: desktopRelease.reason,
      needsBuild: desktopRelease.needsBuild,
      releaseExePath: path
        .relative(root, desktopRelease.releaseExePath)
        .replaceAll("\\", "/"),
    },
  };
}
