import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_CONFIG_PATH = "config/gateway-reference-sources.json";
const DEFAULT_OUTPUT_DIR = "D:/KK Design/.tmp/output/gateway-learning-latest";
const RESEARCH_REF = "refs/heads/research";

function parseCliArgs(argv) {
  let mode = "check";
  let repoFilter = null;
  let outputDir = DEFAULT_OUTPUT_DIR;
  let configPath = DEFAULT_CONFIG_PATH;
  let fetchOrigin = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--advance") {
      mode = "advance";
    } else if (arg === "--check") {
      mode = "check";
    } else if (arg === "--fetch") {
      fetchOrigin = true;
    } else if (arg === "--repo" && argv[i + 1]) {
      repoFilter = argv[++i];
    } else if (arg === "--output" && argv[i + 1]) {
      outputDir = argv[++i];
    } else if (arg === "--config" && argv[i + 1]) {
      configPath = argv[++i];
    }
  }

  return { mode, repoFilter, outputDir, configPath, fetchOrigin };
}

function runGit(repoPath, args, allowFailure = false) {
  try {
    return execFileSync("git", args, {
      cwd: repoPath,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    if (allowFailure) return null;
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`git ${args.join(" ")} failed in ${repoPath}: ${message}`, {
      cause: error,
    });
  }
}

function resolveRefOrFallback(repoPath, candidates) {
  for (const ref of candidates) {
    if (!ref) continue;
    const sha = runGit(repoPath, ["rev-parse", "--verify", ref], true);
    if (sha) return { ref, sha };
  }
  return null;
}

function matchesWatchPath(filePath, watchPaths) {
  if (!watchPaths || watchPaths.length === 0) return true;
  const normalized = filePath.replace(/\\/g, "/");
  return watchPaths.some((prefix) => {
    const normPrefix = prefix.replace(/\\/g, "/");
    return (
      normalized === normPrefix ||
      normalized.startsWith(
        normPrefix.endsWith("/") ? normPrefix : `${normPrefix}/`,
      ) ||
      normalized.includes(normPrefix)
    );
  });
}

function classifyCandidatePriority(filePath, subject) {
  const combined = `${filePath} ${subject}`.toLowerCase();
  if (
    combined.includes("websocket") ||
    combined.includes("response_id") ||
    combined.includes("stream") ||
    combined.includes("draining") ||
    combined.includes("quota") ||
    combined.includes("scheduler") ||
    combined.includes("fallback") ||
    combined.includes("auth")
  ) {
    return "P0";
  }
  if (
    combined.includes("schema") ||
    combined.includes("tool") ||
    combined.includes("context") ||
    combined.includes("reasoning") ||
    combined.includes("thinking") ||
    combined.includes("config") ||
    combined.includes("route")
  ) {
    return "P1";
  }
  return "P2";
}

function inspectDiffRange(repoPath, oldSha, newSha, watchPaths) {
  if (oldSha === newSha) {
    return { commitCount: 0, relevantFiles: [], ignoredCount: 0, commits: [] };
  }
  const diffRaw =
    runGit(repoPath, ["diff", "--name-status", `${oldSha}..${newSha}`], true) ??
    "";
  const relevantFiles = [];
  let ignoredCount = 0;

  for (const line of diffRaw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(/\t+/);
    const status = parts[0] ?? "M";
    const filePath = parts[parts.length - 1] ?? "";
    if (!filePath) continue;
    if (matchesWatchPath(filePath, watchPaths)) {
      relevantFiles.push({
        status,
        path: filePath,
        priority: classifyCandidatePriority(filePath, ""),
      });
    } else {
      ignoredCount += 1;
    }
  }

  const logRaw =
    runGit(
      repoPath,
      ["log", "--oneline", "--max-count=30", `${oldSha}..${newSha}`],
      true,
    ) ?? "";
  const commits = logRaw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const spaceIdx = line.indexOf(" ");
      const sha = spaceIdx > 0 ? line.slice(0, spaceIdx) : line;
      const subject = spaceIdx > 0 ? line.slice(spaceIdx + 1) : "";
      return {
        sha,
        subject,
        priority: classifyCandidatePriority("", subject),
      };
    });

  return {
    commitCount: commits.length,
    relevantFiles,
    ignoredCount,
    commits,
  };
}

function analyzeSource(source, opts) {
  const repoPath = source.repoPath;
  if (!fs.existsSync(repoPath)) {
    throw new Error(`Missing reference bare repo: ${repoPath}`);
  }

  const researchSha = runGit(
    repoPath,
    ["rev-parse", "--verify", RESEARCH_REF],
    true,
  );
  if (!researchSha) {
    throw new Error(`Missing pinned ${RESEARCH_REF} in ${source.id}`);
  }
  if (
    source.expectedResearchSha &&
    researchSha !== source.expectedResearchSha
  ) {
    throw new Error(
      `Research ref tamper/mismatch for ${source.id}: expected ${source.expectedResearchSha}, got ${researchSha}`,
    );
  }

  if (opts.fetchOrigin) {
    const remote = runGit(repoPath, ["remote"], true);
    if (remote) {
      runGit(repoPath, ["fetch", "--prune", remote.split(/\r?\n/)[0]]);
    }
  }

  const monitorRef = source.monitorRef || "refs/heads/monitor-baseline";
  const baseline = resolveRefOrFallback(repoPath, [monitorRef, RESEARCH_REF]);
  const target = resolveRefOrFallback(repoPath, [
    source.targetRef,
    "refs/heads/main",
    "refs/heads/master",
    "refs/remotes/origin/main",
    "refs/remotes/origin/master",
    monitorRef,
    "HEAD",
  ]);
  if (!baseline || !target) {
    throw new Error(
      `Unable to resolve baseline or target ref for ${source.id}`,
    );
  }

  const researchDelta = inspectDiffRange(
    repoPath,
    researchSha,
    baseline.sha,
    source.watchPaths,
  );
  const headDelta = inspectDiffRange(
    repoPath,
    baseline.sha,
    target.sha,
    source.watchPaths,
  );

  return {
    id: source.id,
    repoPath,
    license: source.license,
    cleanRoomOnly: Boolean(source.cleanRoomOnly),
    researchRef: RESEARCH_REF,
    researchSha,
    monitorRef,
    oldSha: baseline.sha,
    targetRef: target.ref,
    newSha: target.sha,
    commitCount: headDelta.commitCount,
    relevantFiles: headDelta.relevantFiles,
    ignoredCount: headDelta.ignoredCount,
    commits: headDelta.commits,
    researchToBaselineDelta: {
      commitCount: researchDelta.commitCount,
      relevantFileCount: researchDelta.relevantFiles.length,
      relevantFiles: researchDelta.relevantFiles.slice(0, 50),
      commits: researchDelta.commits,
    },
    alreadyCoveredCapabilities: source.alreadyCoveredCapabilities ?? [],
    baselineAdvanced: false,
  };
}

function writeAtomic(targetPath, content) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tempPath = `${targetPath}.tmp-${process.pid}`;
  fs.writeFileSync(tempPath, content, "utf8");
  fs.renameSync(tempPath, targetPath);
}

function renderMarkdownReport(report) {
  const lines = [
    "# KK Unified Gateway Upstream Learning Report",
    "",
    `- Generated: ${report.generatedAt}`,
    `- Mode: ${report.mode}`,
    `- Repositories scanned: ${report.repos.length}`,
    "",
    "| Repo | License | Clean-Room | Research SHA | Baseline SHA | Target SHA | New Watched Files | Research->Baseline Files | Advanced |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];

  for (const repo of report.repos) {
    lines.push(
      `| ${repo.id} | ${repo.license} | ${repo.cleanRoomOnly ? "YES" : "NO"} | \`${repo.researchSha.slice(0, 8)}\` | \`${repo.oldSha.slice(0, 8)}\` | \`${repo.newSha.slice(0, 8)}\` | ${repo.relevantFiles.length} | ${repo.researchToBaselineDelta.relevantFileCount} | ${repo.baselineAdvanced ? "YES" : "NO"} |`,
    );
  }

  for (const repo of report.repos) {
    lines.push(
      "",
      `## ${repo.id} (${repo.license}${repo.cleanRoomOnly ? " · Clean-Room Only" : ""})`,
    );
    lines.push(
      `- Pinned \`refs/heads/research\`: \`${repo.researchSha}\``,
      `- Current \`${repo.monitorRef}\`: \`${repo.oldSha}\``,
      `- Target \`${repo.targetRef}\`: \`${repo.newSha}\``,
      `- Baseline commits since research: ${repo.researchToBaselineDelta.commitCount} (${repo.researchToBaselineDelta.relevantFileCount} watched files)`,
      `- New commits since baseline: ${repo.commitCount} (${repo.relevantFiles.length} watched files, ${repo.ignoredCount} ignored noise files)`,
    );
    if (repo.relevantFiles.length > 0) {
      lines.push("", "### New Watched Changes (`baseline..target`)");
      for (const file of repo.relevantFiles.slice(0, 40)) {
        lines.push(`- [${file.priority}] \`${file.status}\` \`${file.path}\``);
      }
    }
    if (repo.researchToBaselineDelta.relevantFiles.length > 0) {
      lines.push(
        "",
        "### Pre-fetched Updates Already in Baseline (`research..baseline`)",
      );
      for (const file of repo.researchToBaselineDelta.relevantFiles.slice(
        0,
        40,
      )) {
        lines.push(`- [${file.priority}] \`${file.status}\` \`${file.path}\``);
      }
    }
  }

  lines.push("");
  return lines.join("\n");
}

function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  const resolvedConfig = path.resolve(opts.configPath);
  const rawConfig = JSON.parse(fs.readFileSync(resolvedConfig, "utf8"));
  const sources = Array.isArray(rawConfig.sources) ? rawConfig.sources : [];
  const selected = opts.repoFilter
    ? sources.filter((item) => item.id === opts.repoFilter)
    : sources;

  if (selected.length === 0) {
    throw new Error(
      opts.repoFilter
        ? `No configured reference repo matches --repo ${opts.repoFilter}`
        : "No configured reference repos found",
    );
  }

  const results = selected.map((source) => analyzeSource(source, opts));

  const outputDir = path.resolve(opts.outputDir);
  if (fs.existsSync(outputDir) && !fs.statSync(outputDir).isDirectory()) {
    throw new Error(`Output path is not a directory: ${outputDir}`);
  }

  const report = {
    version: 1,
    generatedAt: new Date().toISOString(),
    mode: opts.mode,
    configPath: resolvedConfig,
    repos: results,
  };

  const jsonPath = path.join(outputDir, "report.json");
  const mdPath = path.join(outputDir, "report.md");

  // Write reports atomically BEFORE any CAS baseline advancement
  writeAtomic(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
  writeAtomic(mdPath, renderMarkdownReport(report));

  if (opts.mode === "advance") {
    for (const repo of results) {
      if (repo.newSha !== repo.oldSha) {
        runGit(repo.repoPath, [
          "update-ref",
          repo.monitorRef,
          repo.newSha,
          repo.oldSha,
        ]);
        repo.baselineAdvanced = true;
      }
    }
    writeAtomic(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
    writeAtomic(mdPath, renderMarkdownReport(report));
  }

  process.stdout.write(
    `gateway-reference-monitor: ${results.length} repo(s) analyzed in ${opts.mode} mode -> ${mdPath}\n`,
  );
}

main();
