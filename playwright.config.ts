import { defineConfig } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { allocateTestEvidenceRun } from "./scripts/testing/test-evidence.mjs";
import { headlessEdgeLaunchOptions } from "./scripts/testing/headless-edge-options.mjs";
const productionPort = "1423";
const configuredPort = process.env.KK_TEST_PORT;
if (configuredPort !== undefined && configuredPort !== productionPort)
  throw new Error(
    `Production browser verification requires fixed port ${productionPort}; unsupported KK_TEST_PORT=${configuredPort} rejected before starting tests.`,
  );
const port = productionPort;
const baseURL = `http://127.0.0.1:${port}`;
const workbenchFlags = process.env.KK_TEST_TASK_WORKBENCH_FLAGS === "1";
const requiresWorkbenchFlags =
  /stage-workbench\.spec\.ts|@task-workbench-flags\b/;
const sourceHead = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: new URL(".", import.meta.url),
  encoding: "utf8",
  windowsHide: true,
  timeout: 10_000,
}).trim();
// Workers reload this config, but must inherit the runner's one exclusive run.
if (process.env.TEST_WORKER_INDEX === undefined)
  process.env.KK_BROWSER_EVIDENCE_RUN =
    allocateTestEvidenceRun("browser").directory;
const evidenceDirectory = process.env.KK_BROWSER_EVIDENCE_RUN;
if (!evidenceDirectory)
  throw new Error("Browser worker is missing its evidence run");
export default defineConfig({
  testDir: "./tests/browser",
  ...(workbenchFlags
    ? { grep: requiresWorkbenchFlags }
    : { grepInvert: requiresWorkbenchFlags }),
  outputDir: path.join(evidenceDirectory, "artifacts"),
  metadata: { sourceHead },
  timeout: 30000,
  retries: 1,
  use: {
    baseURL,
    channel: "msedge",
    launchOptions: headlessEdgeLaunchOptions,
    viewport: { width: 1920, height: 1080 },
  },
  webServer: {
    command: `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port ${port} --strictPort${workbenchFlags ? " --outDir .tmp/task-workbench-dist" : ""}`,
    url: baseURL,
    reuseExistingServer: false,
  },
  reporter: [
    ["list"],
    [
      "json",
      { outputFile: path.join(evidenceDirectory, "browser-results.json") },
    ],
  ],
});
