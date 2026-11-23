import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  UniversalExternalAppBridge,
  type ExternalBridgeExecutorResult,
} from "../../src/features/capabilities/index.ts";

/**
 * Real subprocess runner. This genuinely spawns an OS process (no stub):
 * the discovered executable is launched with the bridge-built args, and the
 * result is derived from the real exit code / stderr / spawn error.
 */
function spawningRunner(
  options: {
    prefix?: string[];
    timeoutMs?: number;
    env?: NodeJS.ProcessEnv;
  } = {},
) {
  return (
    executablePath: string,
    args: string[],
  ): Promise<ExternalBridgeExecutorResult> =>
    new Promise((resolve) => {
      const child = spawn(
        executablePath,
        [...(options.prefix ?? []), ...args],
        { windowsHide: true, env: options.env ?? process.env },
      );
      let stderr = "";
      const timer = options.timeoutMs
        ? setTimeout(() => child.kill(), options.timeoutMs)
        : undefined;
      child.stderr.on("data", (chunk) => {
        stderr += chunk.toString();
      });
      child.on("error", (err) => {
        if (timer) clearTimeout(timer);
        resolve({ ok: false, error: err.message });
      });
      child.on("close", (code, signal) => {
        if (timer) clearTimeout(timer);
        if (code === 0) resolve({ ok: true });
        else
          resolve({
            ok: false,
            error: stderr.trim() || `process exited ${code ?? signal}`,
          });
      });
    });
}

test("real pathExists probe detects a host executable and negatives honestly", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bridge-probe-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const exe = path.join(dir, "blender.exe");
  await writeFile(exe, "real binary");

  const bridge = new UniversalExternalAppBridge();
  const positive = bridge.detectSoftware("blender", {
    pathExists: existsSync,
    candidatePaths: { blender: [exe] },
  });
  assert.equal(positive.installed, true);
  assert.equal(positive.executablePath, exe);

  const negative = bridge.detectSoftware("gimp", {
    pathExists: existsSync,
    candidatePaths: { gimp: [path.join(dir, "missing.exe")] },
  });
  assert.equal(negative.installed, false);

  // A throwing probe is contained, never treated as installed.
  const throwing = bridge.detectSoftware("blender", {
    pathExists: () => {
      throw new Error("probe boom");
    },
    candidatePaths: { blender: [exe] },
  });
  assert.equal(throwing.installed, false);
});

test("real cli-sidecar subprocess succeeds and produces a real output file", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bridge-cli-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const outPath = path.join(dir, "out.png");
  const worker = path.join(dir, "worker.mjs");
  await writeFile(
    worker,
    "import { writeFileSync } from 'node:fs'; writeFileSync(process.env.OUTPUT_PATH, 'done');",
  );

  const bridge = new UniversalExternalAppBridge();
  const result = await bridge.executeAction(
    {
      action: "render_3d_scene",
      targetSoftware: "blender",
      inputAssetPath: path.join(dir, "scene.blend"),
      outputAssetPath: outPath,
    },
    {
      pathExists: existsSync,
      candidatePaths: { blender: [process.execPath] },
      cliRunner: spawningRunner({
        prefix: [worker],
        env: { ...process.env, OUTPUT_PATH: outPath },
      }),
    },
  );

  assert.equal(result.ok, true);
  assert.equal(result.channelUsed, "cli-sidecar");
  assert.equal(result.outputAssetPath, outPath);
  assert.equal(existsSync(outPath), true);
  assert.equal(await readFile(outPath, "utf8"), "done");
});

test("real subprocess nonzero exit is reported as cli-sidecar failure", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bridge-fail-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const worker = path.join(dir, "fail.mjs");
  await writeFile(
    worker,
    "process.stderr.write('real failure'); process.exit(2);",
  );

  const bridge = new UniversalExternalAppBridge();
  const result = await bridge.executeAction(
    {
      action: "render_3d_scene",
      targetSoftware: "blender",
      inputAssetPath: path.join(dir, "scene.blend"),
    },
    {
      pathExists: existsSync,
      candidatePaths: { blender: [process.execPath] },
      cliRunner: spawningRunner({ prefix: [worker] }),
    },
  );

  assert.equal(result.ok, false);
  assert.equal(result.channelUsed, "cli-sidecar");
  assert.ok(result.error?.includes("real failure"));
});

test("missing executable is honestly not installed; real runner surfaces spawn ENOENT", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bridge-enoent-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const missing = path.join(dir, "no-such-exe");

  const bridge = new UniversalExternalAppBridge();
  // The bridge verifies existence first, so a missing binary is not installed
  // and the run degrades to an honest "unavailable" result, never a fake ok.
  const result = await bridge.executeAction(
    {
      action: "render_3d_scene",
      targetSoftware: "blender",
      inputAssetPath: path.join(dir, "scene.blend"),
    },
    {
      pathExists: existsSync,
      candidatePaths: { blender: [missing] },
      cliRunner: spawningRunner(),
    },
  );
  assert.equal(result.ok, false);
  assert.equal(result.channelUsed, "neural-fallback");
  assert.equal(result.error, "EXTERNAL_BRIDGE_EXECUTOR_UNAVAILABLE");

  // The real subprocess runner itself reports a genuine spawn error when the
  // binary cannot be launched (e.g. removed between probe and spawn).
  const runnerResult = await spawningRunner()(missing, ["-b"]);
  assert.equal(runnerResult.ok, false);
  assert.ok(runnerResult.error?.includes("no-such-exe"));
});

test("real subprocess timeout kills the process and reports failure", async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "bridge-timeout-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const worker = path.join(dir, "slow.mjs");
  await writeFile(worker, "setTimeout(() => process.exit(0), 5000);");

  const bridge = new UniversalExternalAppBridge();
  const start = Date.now();
  const result = await bridge.executeAction(
    {
      action: "render_3d_scene",
      targetSoftware: "blender",
      inputAssetPath: path.join(dir, "scene.blend"),
    },
    {
      pathExists: existsSync,
      candidatePaths: { blender: [process.execPath] },
      cliRunner: spawningRunner({ prefix: [worker], timeoutMs: 300 }),
    },
  );

  assert.equal(result.ok, false);
  assert.equal(result.channelUsed, "cli-sidecar");
  assert.ok(Date.now() - start < 1500);
});
