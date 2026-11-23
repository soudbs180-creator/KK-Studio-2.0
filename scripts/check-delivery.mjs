import { execFileSync } from "node:child_process";
import { checkDeliveryFiles } from "./governance/delivery.mjs";
import { checkAcceptancePackage } from "./governance/acceptance-evidence.mjs";

const args = process.argv.slice(2);
const option = (name) =>
  args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
const base = option("--base");
const head = option("--head") || "HEAD";
const branch = option("--branch") || process.env.HEAD_BRANCH;
if (
  !base ||
  !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(base) ||
  !(head === "HEAD" || /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(head))
) {
  console.error(
    "Usage: node scripts/check-delivery.mjs --base <full SHA> [--head <full SHA>] [--branch <task branch>]",
  );
  process.exit(1);
}
const git = (argv) =>
  execFileSync("git", argv, {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
try {
  git(["rev-parse", "--verify", `${base}^{commit}`]);
  git(["rev-parse", "--verify", `${head}^{commit}`]);
  git(["merge-base", "--is-ancestor", base, head]);
  const changed = git([
    "diff",
    "--name-only",
    "--no-renames",
    "--diff-filter=ACDMRT",
    "-z",
    `${base}...${head}`,
    "--",
  ])
    .split("\0")
    .filter(Boolean);
  const acceptanceHistoryPaths = git([
    "log",
    "--format=",
    "--name-only",
    "-z",
    "--no-renames",
    "--full-history",
    "--diff-merges=first-parent",
    base + ".." + head,
    "--",
    ":(glob)docs/changes/*/acceptance/**",
  ])
    .split("\0")
    .filter(Boolean);
  let headLedger;
  let baseLedger;
  let ledgerError;
  try {
    headLedger = JSON.parse(
      git(["show", `${head}:docs/governance/task-ledger.json`]).trim(),
    );
    baseLedger = JSON.parse(
      git(["show", `${base}:docs/governance/task-ledger.json`]).trim(),
    );
    if (!Array.isArray(headLedger) || !Array.isArray(baseLedger))
      throw new Error("Task ledger must be a top-level array.");
  } catch {
    ledgerError = "Cannot read task ledger at both base and HEAD.";
  }
  const pathsAt = (revision) =>
    new Set(
      git(["ls-tree", "-r", "-t", "--name-only", "-z", revision])
        .split("\0")
        .filter(Boolean),
    );
  const headPaths = pathsAt(head);
  const basePaths = pathsAt(base);
  const headExists = (file) => headPaths.has(file);
  const baseExists = (file) => basePaths.has(file);
  const issues = checkDeliveryFiles(
    [...changed, ...acceptanceHistoryPaths],
    headExists,
    baseExists,
    {
      isLegacyExempt: (name) =>
        headExists(`docs/changes/${name}/legacy-incomplete.md`),
      headLedger,
      baseLedger,
      branch,
      checkAcceptance: (directory, isNew) =>
        checkAcceptancePackage(directory, {
          isNew,
          base,
          head,
          git,
          readBlob: (oid) =>
            execFileSync("git", ["cat-file", "blob", oid], {
              maxBuffer: 128 * 1024 * 1024,
              stdio: ["ignore", "pipe", "pipe"],
            }),
        }),
    },
  );
  if (ledgerError) issues.push(ledgerError);
  issues.forEach((issue) => console.error(issue));
  console.log(
    `Delivery: ${changed.length} files; ${issues.length} violations. Structure only; not proof of review quality.`,
  );
  process.exitCode = issues.length ? 1 : 0;
} catch (error) {
  console.error(
    "Cannot resolve delivery revisions or read delivery evidence. Fetch full history and use current PR base/head SHA.",
  );
  console.error(error.message);
  process.exitCode = 1;
}
