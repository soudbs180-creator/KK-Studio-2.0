import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";
import { checkDeliveryFiles } from "../../scripts/governance/delivery.mjs";

const change = "docs/changes/2026-09-20-example/";
const manifest = [
  "intent.md",
  "spec.md",
  "plan.md",
  "verification.md",
  "review.md",
].map((f) => change + f);
const changed = [
  "src/App.tsx",
  "docs/PROGRESS.md",
  "docs/governance/task-ledger.json",
  ...manifest,
];
const repoRoot = fileURLToPath(new URL("../..", import.meta.url));
const deliveryScript = path.join(repoRoot, "scripts", "check-delivery.mjs");
test("delivery accepts a complete scoped artifact package", () => {
  assert.deepEqual(
    checkDeliveryFiles(
      changed,
      (f: string) =>
        manifest.includes(f) ||
        f === "docs/PROGRESS.md" ||
        f === "docs/governance/task-ledger.json",
    ),
    [],
  );
});
test("delivery cannot substitute unrelated historical files for a missing current review", () => {
  const current = manifest.filter((f) => !f.endsWith("review.md"));
  assert.match(
    checkDeliveryFiles(changed, (f: string) => current.includes(f)).join(),
    /review/,
  );
});
test("every changed package must be complete; an unrelated complete package cannot satisfy a partial one", () => {
  const other = "docs/changes/2026-09-19-old/";
  const completeOther = [
    "intent.md",
    "spec.md",
    "plan.md",
    "verification.md",
    "review.md",
  ].map((f) => other + f);
  const partialCurrent = manifest.filter((f) => !f.endsWith("review.md"));
  const result = checkDeliveryFiles(
    [
      "src/App.tsx",
      "docs/PROGRESS.md",
      "docs/governance/task-ledger.json",
      ...completeOther,
      ...partialCurrent,
    ],
    (file: string) =>
      completeOther.includes(file) || partialCurrent.includes(file),
    (file: string) => file === "docs/changes/2026-09-19-old",
  );
  assert.match(
    result.join("\n"),
    /2026-09-20-example.*review|2026-09-20-example.*incomplete/s,
  );
});
test("a changed package must update both verification and review", () => {
  const result = checkDeliveryFiles(
    [
      "src/App.tsx",
      "docs/PROGRESS.md",
      "docs/governance/task-ledger.json",
      ...manifest.filter(
        (file) =>
          !file.endsWith("verification.md") && !file.endsWith("review.md"),
      ),
    ],
    (file: string) => manifest.includes(file),
  );
  assert.match(result.join(), /verification\.md/);
  assert.match(result.join(), /review\.md/);
});
test("historical packages alone cannot pass, while a new package must bind to a changed ledger task", () => {
  const oldPackage = "docs/changes/2026-09-19-old/";
  const oldFiles = manifest.map((file) => file.replace(change, oldPackage));
  const ledgerTask = {
    id: "TASK-NEW",
    branch: "feat/TASK-NEW-work",
    evidence: [`${change}verification.md`],
  };
  const complete = [...changed, ...oldFiles];
  const baseExists = (file: string) => file === "docs/changes/2026-09-19-old";
  const exists = (file: string) => complete.includes(file);
  assert.match(
    checkDeliveryFiles(
      [
        "src/App.tsx",
        "docs/PROGRESS.md",
        "docs/governance/task-ledger.json",
        ...oldFiles,
      ],
      exists,
      baseExists,
    ).join(),
    /new dated change package/,
  );
  assert.deepEqual(
    checkDeliveryFiles(complete, exists, baseExists, {
      headLedger: [ledgerTask],
      baseLedger: [],
      branch: ledgerTask.branch,
    }),
    [],
  );
  assert.match(
    checkDeliveryFiles(complete, exists, baseExists, {
      headLedger: [ledgerTask],
      baseLedger: [],
      branch: "fix/other",
    }).join(),
    /bound to a changed task-ledger/,
  );
});
test("an explicit legacy marker permits a historical snapshot package while a current package stays strict", () => {
  const historical = "docs/changes/2026-10-09-capacity-errors/";
  const historicalMarker = historical + "legacy-incomplete.md";
  const current = "docs/changes/2026-09-20-current/";
  const currentFiles = [
    "intent.md",
    "spec.md",
    "plan.md",
    "verification.md",
    "review.md",
  ].map((file) => current + file);
  const ledgerTask = {
    id: "TASK-HISTORICAL-SNAPSHOT",
    branch: "fix/TASK-HISTORICAL-SNAPSHOT",
    evidence: [current + "verification.md"],
  };
  const files = [
    "docs/PROGRESS.md",
    "docs/governance/task-ledger.json",
    historicalMarker,
    ...currentFiles,
  ];
  assert.deepEqual(
    checkDeliveryFiles(
      files,
      (file: string) => files.includes(file),
      () => false,
      {
        headLedger: [ledgerTask],
        baseLedger: [],
        branch: ledgerTask.branch,
        isLegacyExempt: (name: string) => name === "2026-10-09-capacity-errors",
      },
    ),
    [],
  );
});
test("an unknown package cannot self-exempt with a legacy marker", () => {
  const packageDir = "docs/changes/2099-01-01-future/";
  const marker = packageDir + "legacy-incomplete.md";
  const files = [
    "docs/PROGRESS.md",
    "docs/governance/task-ledger.json",
    marker,
  ];
  const issues = checkDeliveryFiles(
    files,
    (file: string) => files.includes(file),
    () => false,
    {
      headLedger: [],
      baseLedger: [],
      branch: "fix/future",
      isLegacyExempt: () => true,
    },
  );
  assert.match(issues.join("\n"), /must add intent\.md|must be bound/);
});
test("delivery rejects code-only PR and missing current ledger update", () => {
  const result = checkDeliveryFiles(["src/App.tsx"], () => true).join();
  assert.match(result, /dated/);
  assert.match(result, /PROGRESS/);
  assert.match(result, /ledger/);
});
test("delivery blocks secret/generated payloads and competing locks but permits an env example", () => {
  const bad = [
    "config/.env.production",
    ".git/hooks/post-commit",
    "dist/index.html",
    ".worktrees/task/src/a.ts",
    "coverage/lcov.info",
    "private/key.pem",
    "release/app.exe",
    "pnpm-lock.yaml",
    "node_modules/.env.example",
  ];
  const result = checkDeliveryFiles(
    [...changed, ...bad, ".env.example"],
    (f: string) =>
      manifest.includes(f) ||
      bad.includes(f) ||
      f === ".env.example" ||
      f === "docs/PROGRESS.md" ||
      f === "docs/governance/task-ledger.json",
  );
  assert.equal(result.length, 9);
  assert.match(result.join(), /node_modules.*\.env\.example/);
  assert.equal(
    result.filter((message: string) => message.endsWith(".env.example")).length,
    1,
  );
  const sourceCredentialModule = "src/features/ai-gateway/credentials.ts";
  const sourceResult = checkDeliveryFiles(
    [...changed, sourceCredentialModule],
    (file: string) =>
      manifest.includes(file) ||
      file === sourceCredentialModule ||
      file === "docs/PROGRESS.md" ||
      file === "docs/governance/task-ledger.json",
  );
  assert.equal(
    sourceResult.some((message: string) =>
      message.includes(sourceCredentialModule),
    ),
    false,
  );
});
test("deleting a secret/generated file or competing lock is allowed, but deleting required governance files is not", () => {
  const deleted = [
    "config/.env.production",
    "dist/index.html",
    "pnpm-lock.yaml",
  ];
  const result = checkDeliveryFiles(
    [...changed, ...deleted],
    (file: string) =>
      manifest.includes(file) &&
      file !== "docs/PROGRESS.md" &&
      file !== "docs/governance/task-ledger.json",
  );
  assert.equal(
    result.filter((message: string) => message.includes("Forbidden")).length,
    0,
  );
  assert.equal(
    result.filter((message: string) => message.includes("Only package-lock"))
      .length,
    0,
  );
  assert.match(result.join(), /PROGRESS/);
  assert.match(result.join(), /ledger/);
});
test("delivery rejects path traversal and alternate Windows path spellings", () => {
  const bad = [
    "../.env",
    "C:/repo/.env",
    "docs\\changes\\escape\\intent.md",
    "docs/changes/x/../review.md",
  ];
  const result = checkDeliveryFiles([...changed, ...bad], (f: string) =>
    manifest.includes(f),
  );
  assert.equal(
    result.filter((message: string) =>
      message.startsWith("Invalid delivery path"),
    ).length,
    bad.length,
  );
});
test("delivery CLI rejects an unknown base instead of treating it as an empty review", () => {
  const head = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd: repoRoot,
    encoding: "utf8",
  }).trim();
  const result = spawnSync(
    process.execPath,
    [deliveryScript, "--base", "a".repeat(40), "--head", head],
    { cwd: repoRoot, encoding: "utf8" },
  );
  assert.notEqual(result.status, 0);
  assert.match(
    `${result.stdout}${result.stderr}`,
    /Cannot resolve delivery revisions/,
  );
});
test("delivery CLI includes a pure deletion in the real diff", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "kk-delivery-delete-"));
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim();
    git("init", "-q", "-b", "main");
    git("config", "user.email", "test@example.invalid");
    git("config", "user.name", "Delivery Test");
    fs.writeFileSync(path.join(repo, "removed.txt"), "remove me\n");
    git("add", "removed.txt");
    git("commit", "-qm", "base");
    const base = git("rev-parse", "HEAD");
    fs.rmSync(path.join(repo, "removed.txt"));
    git("commit", "-am", "delete");
    const head = git("rev-parse", "HEAD");
    const result = spawnSync(
      process.execPath,
      [deliveryScript, "--base", base, "--head", head],
      { cwd: repo, encoding: "utf8" },
    );
    assert.notEqual(result.status, 0);
    assert.match(result.stdout + result.stderr, /Delivery: 1 files/);
    assert.match(result.stdout + result.stderr, /dated|PROGRESS|ledger/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test("delivery CLI binds a new package to the changed task and rejects stale base, history reuse and invalid ledger", () => {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "kk-delivery-binding-"));
  try {
    const git = (...args: string[]) =>
      execFileSync("git", args, {
        cwd: repo,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }).trim();
    const write = (file: string, body: string | Buffer) => {
      fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
      fs.writeFileSync(path.join(repo, file), body);
    };
    const commit = () => {
      git("add", ".");
      git("commit", "-qm", "fixture");
      return git("rev-parse", "HEAD");
    };
    const run = (base: string, head: string, branch = "codex/TASK-TEST-002") =>
      spawnSync(
        process.execPath,
        [deliveryScript, "--base", base, "--head", head, "--branch", branch],
        { cwd: repo, encoding: "utf8" },
      );
    git("init", "-q", "-b", "main");
    git("config", "user.email", "test@example.invalid");
    git("config", "user.name", "Delivery Test");
    for (const file of manifest) write(file, "historical record\n");
    const draft = "docs/changes/2026-09-19-draft/";
    write(draft + "intent.md", "intent only\n");
    write("docs/PROGRESS.md", "base\n");
    write("docs/governance/task-ledger.json", "[]\n");
    const base = commit();
    write(change + "review.md", "touched old review\n");
    write(change + "verification.md", "touched old verification\n");
    write("docs/PROGRESS.md", "current\n");
    const current = "docs/changes/2026-09-20-next/";
    write(
      "docs/governance/task-ledger.json",
      JSON.stringify([
        {
          id: "TASK-TEST-002",
          branch: "codex/TASK-TEST-002",
          evidence: [current + "verification.md"],
        },
      ]),
    );
    const historicalHead = commit();
    const historical = run(base, historicalHead);
    assert.notEqual(historical.status, 0);
    assert.match(historical.stderr, /historical packages cannot/);
    for (const file of manifest)
      write(file.replace(change, current), "current record\n");
    const roundFile = current + "acceptance/round-1.json";
    const evidenceFile = current + "acceptance/round-1/run.log";
    const liveCase = {
      id: "validate-delivery",
      platform: "cli",
      entryPoint: "node scripts/check-delivery.mjs --base <base SHA>",
      action: "Run the delivery CLI against a complete committed package.",
      expected: "The CLI prints zero violations and exits with code 0.",
      observed: "The CLI printed zero violations and exited with code 0.",
      status: "pass",
      requiredEvidence: ["runtime-log"],
      evidence: [{ type: "runtime-log", file: "run.log" }],
    };
    const writeRound = (file: string, round: number, cases = [liveCase]) =>
      write(file, JSON.stringify({ round, cases }));
    const noContractHead = commit();
    const noContract = run(base, noContractHead);
    assert.notEqual(noContract.status, 0);
    assert.match(noContract.stderr, /expected consecutive round-N\.json/);

    for (const entryPoint of [
      "npm test",
      "npm run typecheck",
      "npm run lint",
      "npm run governance:check",
      "npm run index:check",
      "npm --silent run typecheck",
      "CI workflow quality",
      "gh run view 123456 --json conclusion",
      "gh api repos/kkstudio/kkstudio/actions/runs/123456 --jq .conclusion",
      "gh workflow view quality",
      "curl https://api.github.com/repos/kkstudio/kkstudio/check-runs",
    ]) {
      writeRound(roundFile, 1, [{ ...liveCase, entryPoint }]);
      const gateAsAcceptance = run(base, commit());
      assert.notEqual(gateAsAcceptance.status, 0);
      assert.match(gateAsAcceptance.stderr, /gates are auxiliary only/);
      git("reset", "--hard", noContractHead);
    }

    const mobileCase = {
      ...liveCase,
      id: "observe-mobile-view",
      platform: "mobile",
      device: { model: "Pixel 7 emulator", os: "Android 15" },
      entryPoint: "Playwright Chromium Pixel 7 emulation",
      requiredEvidence: ["screenshot"],
      evidence: [{ type: "screenshot", file: "pixel.png" }],
    };
    writeRound(roundFile, 1, [mobileCase]);
    const emulatedMobile = run(base, commit());
    assert.notEqual(emulatedMobile.status, 0);
    assert.match(
      emulatedMobile.stderr,
      /mobile acceptance requires a physical device/,
    );
    git("reset", "--hard", noContractHead);

    writeRound(roundFile, 1, [
      { ...liveCase, requiredEvidence: ["runtime-log", "screenshot"] },
    ]);
    write(evidenceFile, "Delivery: 8 files; 0 violations.\n");
    const incomplete = run(base, commit());
    assert.notEqual(incomplete.status, 0);
    assert.match(
      incomplete.stderr,
      /uncertain; missing valid evidence: screenshot/,
    );
    git("reset", "--hard", noContractHead);

    writeRound(roundFile, 1);
    write(evidenceFile, "> kk-studio@2.1.66 test\nTAP version 13\n");
    const mislabeled = run(base, commit());
    assert.notEqual(mislabeled.status, 0);
    assert.match(
      mislabeled.stderr,
      /uncertain; missing valid evidence: runtime-log/,
    );

    git("reset", "--hard", noContractHead);
    writeRound(roundFile, 1);
    write(evidenceFile, '{"conclusion":"success"}\n');
    const ciSummary = run(base, commit());
    assert.notEqual(ciSummary.status, 0);
    assert.match(
      ciSummary.stderr,
      /uncertain; missing valid evidence: runtime-log/,
    );
    git("reset", "--hard", noContractHead);

    const physicalCase = {
      ...mobileCase,
      entryPoint:
        "Safari on a physical iPhone 15 at the default phone viewport",
      device: { model: "iPhone 15", os: "iOS 18" },
    };
    const npmDeliveryCase = {
      ...liveCase,
      entryPoint: "npm run delivery:check -- --base <base SHA>",
    };
    writeRound(roundFile, 1, [npmDeliveryCase, physicalCase]);
    write(
      current + "acceptance/round-1/pixel.png",
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a73sAAAAASUVORK5CYII=",
        "base64",
      ),
    );
    write(evidenceFile, "Delivery: 8 files; 0 violations.\n");
    const head = commit();
    const accepted = run(base, head);
    assert.equal(accepted.status, 0, accepted.stderr);
    const wrongBranch = run(base, head, "codex/TASK-OTHER");
    assert.notEqual(wrongBranch.status, 0);
    assert.match(wrongBranch.stderr, /bound.*task-ledger.*branch/);

    const followup = "docs/changes/2026-09-21-followup/";
    for (const file of manifest)
      write(file.replace(change, followup), "follow-up record\n");
    write("docs/PROGRESS.md", "follow-up\n");
    write(
      "docs/governance/task-ledger.json",
      JSON.stringify([
        {
          id: "TASK-TEST-003",
          branch: "codex/TASK-TEST-002",
          evidence: [followup + "verification.md"],
        },
      ]),
    );
    writeRound(current + "acceptance/round-2.json", 2);
    write(
      current + "acceptance/round-2/run.log",
      "Delivery rerun: 0 violations.\n",
    );
    writeRound(followup + "acceptance/round-1.json", 1);
    write(
      followup + "acceptance/round-1/run.log",
      "Delivery follow-up: 0 violations.\n",
    );
    const appended = commit();
    const appendedResult = run(head, appended);
    assert.equal(appendedResult.status, 0, appendedResult.stderr);

    write(draft + "intent.md", "updated intent only\n");
    const planningOnly = run(head, commit());
    assert.equal(planningOnly.status, 0, planningOnly.stderr);
    git("reset", "--hard", appended);

    write(
      draft + "verification.md",
      "first verification of an existing draft\n",
    );
    const newlyVerifiedDraft = run(head, commit());
    assert.notEqual(newlyVerifiedDraft.status, 0);
    assert.match(
      newlyVerifiedDraft.stderr,
      /2026-09-19-draft\/acceptance: expected consecutive round-N\.json/,
    );
    git("reset", "--hard", appended);

    writeRound(change + "acceptance/round-1.json", 1);
    const backfill = run(head, commit());
    assert.notEqual(backfill.status, 0);
    assert.match(
      backfill.stderr,
      /legacy verification packages cannot be backfilled/,
    );
    git("reset", "--hard", appended);

    write(current + "acceptance/round-1/added-later.log", "Late proof.\n");
    const addedLate = run(head, commit());
    assert.notEqual(addedLate.status, 0);
    assert.match(
      addedLate.stderr,
      /added-later\.log: submitted round evidence is immutable/,
    );
    git("reset", "--hard", appended);

    writeRound(roundFile, 1, [{ ...liveCase, observed: "Different answer." }]);
    write(evidenceFile, "Edited in place.\n");
    const rewrittenHead = commit();
    const rewrite = run(head, rewrittenHead);
    assert.notEqual(rewrite.status, 0);
    assert.match(
      rewrite.stderr,
      /round-1\.json: submitted round evidence is immutable/,
    );
    assert.match(
      rewrite.stderr,
      /run\.log: submitted round evidence is immutable/,
    );
    const samePr = run(base, rewrittenHead);
    assert.notEqual(samePr.status, 0);
    assert.match(
      samePr.stderr,
      /round-1\.json: submitted round evidence is immutable/,
    );
    git("reset", "--hard", head);

    writeRound(roundFile, 1, [
      { ...liveCase, observed: "Temporarily edited." },
    ]);
    commit();
    git("checkout", head, "--", roundFile);
    git(
      "checkout",
      appended,
      "--",
      followup,
      "docs/PROGRESS.md",
      "docs/governance/task-ledger.json",
    );
    const restoredRound = run(head, commit());
    assert.notEqual(restoredRound.status, 0);
    assert.match(
      restoredRound.stderr,
      /round-1\.json: submitted round evidence is immutable/,
    );
    git("reset", "--hard", head);
    write("docs/governance/task-ledger.json", "null\n");
    const invalid = run(base, commit());
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /Cannot read task ledger/);
    git("checkout", "-qb", "upstream", base);
    write("upstream.txt", "new main change\n");
    const stale = run(commit(), head);
    assert.notEqual(stale.status, 0);
    assert.match(stale.stderr, /Cannot resolve delivery revisions/);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
