import { spawnSync } from "node:child_process";

const env = {
  ...process.env,
  KK_TEST_TASK_WORKBENCH_FLAGS: "1",
  VITE_KK_FF_TASK_WORKBENCH_PLANNER: "1",
  VITE_KK_FF_TASK_WORKBENCH_EXPORT: "1",
};

function run(command, args) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env,
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.execPath, ["node_modules/typescript/bin/tsc", "-b"]);
run(process.execPath, [
  "node_modules/vite/bin/vite.js",
  "build",
  "--outDir",
  ".tmp/task-workbench-dist",
  "--emptyOutDir",
]);
run(process.execPath, [
  "node_modules/@playwright/test/cli.js",
  "test",
  "tests/browser/task-workbench.spec.ts",
  "tests/browser/stage-workbench.spec.ts",
  "tests/browser/ui-page-rules.spec.ts",
  "tests/browser/selection-control-types.spec.ts",
  ...process.argv.slice(2),
]);
