import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const MONITOR_SCRIPT = path.resolve("scripts/gateway-reference-monitor.mjs");

function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
}

function setupBareUpstreamFixture(tmpDir: string) {
  const bareDir = path.join(tmpDir, "SampleRepo.git");
  const workDir = path.join(tmpDir, "work");
  fs.mkdirSync(bareDir, { recursive: true });
  git(bareDir, ["init", "--bare"]);

  fs.mkdirSync(workDir, { recursive: true });
  git(workDir, ["init"]);
  git(workDir, ["config", "user.email", "test@example.com"]);
  git(workDir, ["config", "user.name", "Test User"]);

  fs.mkdirSync(path.join(workDir, "src/gateway"), { recursive: true });
  fs.mkdirSync(path.join(workDir, "docs"), { recursive: true });
  fs.writeFileSync(
    path.join(workDir, "src/gateway/core.ts"),
    "export const v = 1;\n",
  );
  git(workDir, ["add", "."]);
  git(workDir, ["commit", "-m", "initial commit"]);
  const researchSha = git(workDir, ["rev-parse", "HEAD"]);

  git(workDir, ["remote", "add", "origin", bareDir]);
  git(workDir, ["push", "origin", `HEAD:refs/heads/research`]);
  git(workDir, ["push", "origin", `HEAD:refs/heads/monitor-baseline`]);

  // Add a noise commit outside watchPaths and a watched commit inside watchPaths
  fs.writeFileSync(path.join(workDir, "docs/README.md"), "# docs noise\n");
  git(workDir, ["add", "."]);
  git(workDir, ["commit", "-m", "docs noise update"]);

  fs.writeFileSync(
    path.join(workDir, "src/gateway/ws-transport.ts"),
    "// responses websocket draining\nexport const ws = true;\n",
  );
  git(workDir, ["add", "."]);
  git(workDir, ["commit", "-m", "feat: responses websocket draining"]);
  const headSha = git(workDir, ["rev-parse", "HEAD"]);
  git(workDir, ["push", "origin", `HEAD:refs/heads/main`]);

  const configPath = path.join(tmpDir, "sources.json");
  fs.writeFileSync(
    configPath,
    JSON.stringify(
      {
        version: 1,
        sources: [
          {
            id: "SampleRepo",
            repoPath: bareDir,
            expectedResearchSha: researchSha,
            monitorRef: "refs/heads/monitor-baseline",
            targetRef: "refs/heads/main",
            license: "MIT",
            cleanRoomOnly: false,
            watchPaths: ["src/gateway/"],
            alreadyCoveredCapabilities: ["Initial gateway base"],
          },
        ],
      },
      null,
      2,
    ),
  );

  return { bareDir, researchSha, headSha, configPath };
}

test("T10 & T11: gateway-reference-monitor --check preserves refs and --advance atomically CAS updates baseline", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kk-gw-monitor-"));
  try {
    const { bareDir, researchSha, headSha, configPath } =
      setupBareUpstreamFixture(tmpDir);
    const outCheck = path.join(tmpDir, "out-check");

    execFileSync(
      process.execPath,
      [
        MONITOR_SCRIPT,
        "--check",
        "--config",
        configPath,
        "--repo",
        "SampleRepo",
        "--output",
        outCheck,
      ],
      { encoding: "utf8" },
    );

    const reportJson = JSON.parse(
      fs.readFileSync(path.join(outCheck, "report.json"), "utf8"),
    );
    const reportMd = fs.readFileSync(path.join(outCheck, "report.md"), "utf8");
    assert.equal(reportJson.repos.length, 1);
    assert.equal(reportJson.repos[0].oldSha, researchSha);
    assert.equal(reportJson.repos[0].newSha, headSha);
    assert.deepEqual(
      reportJson.repos[0].relevantFiles.map((f: { path: string }) => f.path),
      ["src/gateway/ws-transport.ts"],
    );
    assert.ok(reportMd.includes("SampleRepo"));
    assert.ok(reportMd.includes("src/gateway/ws-transport.ts"));

    // Both refs unchanged in --check mode
    assert.equal(
      git(bareDir, ["rev-parse", "refs/heads/research"]),
      researchSha,
    );
    assert.equal(
      git(bareDir, ["rev-parse", "refs/heads/monitor-baseline"]),
      researchSha,
    );

    // --advance updates monitor-baseline via CAS while leaving research untouched
    const outAdvance = path.join(tmpDir, "out-advance");
    execFileSync(
      process.execPath,
      [
        MONITOR_SCRIPT,
        "--advance",
        "--config",
        configPath,
        "--repo",
        "SampleRepo",
        "--output",
        outAdvance,
      ],
      { encoding: "utf8" },
    );
    assert.equal(
      git(bareDir, ["rev-parse", "refs/heads/research"]),
      researchSha,
    );
    assert.equal(
      git(bareDir, ["rev-parse", "refs/heads/monitor-baseline"]),
      headSha,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("gateway-reference-monitor aborts without advancing baseline if report output path is unwritable or research SHA mismatches", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "kk-gw-fail-"));
  try {
    const { bareDir, researchSha, configPath } =
      setupBareUpstreamFixture(tmpDir);
    // Point --output to an existing regular file so atomic report creation fails
    const blockerFile = path.join(tmpDir, "not-a-dir");
    fs.writeFileSync(blockerFile, "occupied");

    assert.throws(() =>
      execFileSync(
        process.execPath,
        [
          MONITOR_SCRIPT,
          "--advance",
          "--config",
          configPath,
          "--output",
          blockerFile,
        ],
        { encoding: "utf8", stdio: "pipe" },
      ),
    );
    assert.equal(
      git(bareDir, ["rev-parse", "refs/heads/monitor-baseline"]),
      researchSha,
    );

    // Research tampering detection
    const badConfig = JSON.parse(fs.readFileSync(configPath, "utf8"));
    badConfig.sources[0].expectedResearchSha = "0".repeat(40);
    const badConfigPath = path.join(tmpDir, "bad-sources.json");
    fs.writeFileSync(badConfigPath, JSON.stringify(badConfig));

    assert.throws(() =>
      execFileSync(
        process.execPath,
        [
          MONITOR_SCRIPT,
          "--check",
          "--config",
          badConfigPath,
          "--output",
          path.join(tmpDir, "out-bad"),
        ],
        { encoding: "utf8", stdio: "pipe" },
      ),
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
