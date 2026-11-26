import fs from "node:fs";
import { execFileSync } from "node:child_process";
import {
  validateFeatures,
  validateFeatureReservations,
  renderFeatures,
} from "./features/registry.mjs";
import {
  CONTROL_FLOW_MAP_PATH,
  applyControlFlowProgress,
  validateControlFlowMap,
} from "./control-flow-map.mjs";

const issues = [];
const registryPath = "docs/features/features.registry.json";
const boardPath = "docs/features/README.md";
const controlFlowMapPath = CONTROL_FLOW_MAP_PATH;

if (!fs.existsSync(registryPath)) {
  console.error(`Missing feature registry ${registryPath}`);
  process.exit(1);
}

let features;
try {
  features = JSON.parse(fs.readFileSync(registryPath, "utf8"));
} catch (error) {
  console.error(`Cannot parse ${registryPath}: ${error.message}`);
  process.exit(1);
}

let tasks = [];
try {
  tasks = JSON.parse(
    fs.readFileSync("docs/governance/task-ledger.json", "utf8"),
  );
} catch (error) {
  issues.push(`Cannot read task ledger: ${error.message}`);
}

issues.push(...validateFeatures(features, tasks));

if (!issues.length) {
  const base = process.env.GOVERNANCE_BASE || "origin/main";
  const git = (...args) =>
    execFileSync("git", args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
  try {
    const sha = git(
      "rev-parse",
      "--verify",
      "--end-of-options",
      `${base}^{commit}`,
    ).trim();
    const baseline = JSON.parse(git("show", `${sha}:${registryPath}`));
    issues.push(...validateFeatureReservations(features, baseline));
  } catch {
    issues.push(`Cannot read feature registry from base ${base}.`);
  }
}

if (!issues.length) {
  const output = renderFeatures(features);
  const write = process.argv.includes("--write");
  if (write) {
    fs.writeFileSync(boardPath, output);
  } else if (
    !fs.existsSync(boardPath) ||
    fs.readFileSync(boardPath, "utf8").replaceAll("\r\n", "\n") !== output
  ) {
    issues.push("Stale feature board: run npm run features:write");
  }

  if (!fs.existsSync(controlFlowMapPath)) {
    issues.push(`Missing ${controlFlowMapPath}`);
  } else {
    const mapSource = fs.readFileSync(controlFlowMapPath, "utf8");
    if (write) {
      fs.writeFileSync(
        controlFlowMapPath,
        applyControlFlowProgress(features, mapSource),
      );
    } else {
      issues.push(
        ...validateControlFlowMap(features, mapSource, controlFlowMapPath),
      );
    }
  }
}

issues.forEach((issue) => console.error(issue));
console.log(
  `Features: ${Array.isArray(features) ? features.length : 0} features, ${issues.length} violations.`,
);
process.exitCode = issues.length ? 1 : 0;
