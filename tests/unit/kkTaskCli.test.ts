import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import { replaceFileAtomic } from "../../scripts/governance/kk-task.mjs";
import {
  renderLedger,
  validateLedger,
} from "../../scripts/governance/ledger.mjs";

const script = path.resolve("scripts/governance/kk-task.mjs");
const bridgeScript = path.resolve("scripts/governance/ai-memory.mjs");

function fixture(t: TestContext) {
  const dir = mkdtempSync(path.join(tmpdir(), "kk-task-v3-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, KK_COORD_DIR: dir, KK_COORD_NO_GIT: "1" };
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: process.cwd(),
      env,
      encoding: "utf8",
    });
  assert.equal(run("init").status, 0);
  return { dir, run };
}

function task(dir: string, id: string) {
  return JSON.parse(readFileSync(path.join(dir, "ledger.json"), "utf8")).find(
    (entry: { id: string }) => entry.id === id,
  );
}

test("create, claim and reject a duplicate module claim", (t) => {
  const { dir, run } = fixture(t);
  assert.equal(
    run(
      "new",
      "--id",
      "T1",
      "--module",
      "governance",
      "--kind",
      "governance",
      "--title",
      "one",
      "--goal",
      "one",
      "--accept",
      "ok",
    ).status,
    0,
  );
  assert.equal(
    run(
      "new",
      "--id",
      "T2",
      "--module",
      "governance",
      "--kind",
      "governance",
      "--title",
      "two",
      "--goal",
      "two",
      "--accept",
      "ok",
    ).status,
    0,
  );
  assert.equal(
    run("claim", "T1", "--agent", "A", "--worktree", "C:/a", "--branch", "a")
      .status,
    0,
  );
  const rejected = run(
    "claim",
    "T2",
    "--agent",
    "B",
    "--worktree",
    "C:/b",
    "--branch",
    "b",
  );
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /locked by T1/);
  assert.equal(task(dir, "T1").lock.agent, "A");
});

test("kernel claims are globally mutually exclusive", (t) => {
  const { run } = fixture(t);
  for (const id of ["K1", "K2"])
    assert.equal(
      run(
        "new",
        "--id",
        id,
        "--module",
        "governance",
        "--kind",
        "kernel",
        "--title",
        id,
        "--goal",
        id,
        "--accept",
        "ok",
      ).status,
      0,
    );
  assert.equal(
    run(
      "new",
      "--id",
      "F1",
      "--module",
      "governance",
      "--kind",
      "fix",
      "--title",
      "F1",
      "--goal",
      "F1",
      "--accept",
      "ok",
    ).status,
    0,
  );
  assert.equal(
    run("claim", "K1", "--agent", "A", "--worktree", "C:/a", "--branch", "a")
      .status,
    0,
  );
  assert.equal(
    run("claim", "K2", "--agent", "B", "--worktree", "C:/b", "--branch", "b")
      .status,
    1,
  );
  assert.equal(
    run("claim", "F1", "--agent", "B", "--worktree", "C:/b", "--branch", "b")
      .status,
    1,
  );
  assert.equal(
    run(
      "submit",
      "K1",
      "--agent",
      "A",
      "--evidence",
      "docs/e.md",
      "--sha",
      "abc1234",
    ).status,
    0,
  );
  assert.equal(
    run("review", "K1", "--agent", "B", "--pass", "--note", "approved").status,
    0,
  );
  assert.equal(run("close", "K1", "--agent", "A").status, 0);
  assert.equal(
    run("claim", "K1", "--agent", "B", "--worktree", "C:/b", "--branch", "b")
      .status,
    1,
  );
});

test("a submitter cannot review their own task", (t) => {
  const { run } = fixture(t);
  assert.equal(
    run(
      "new",
      "--id",
      "R1",
      "--module",
      "governance",
      "--kind",
      "fix",
      "--title",
      "review",
      "--goal",
      "review",
      "--accept",
      "ok",
    ).status,
    0,
  );
  assert.equal(
    run("claim", "R1", "--agent", "A", "--worktree", "C:/a", "--branch", "a")
      .status,
    0,
  );
  assert.equal(
    run("submit", "R1", "--agent", "A", "--evidence", "e", "--sha", "abc")
      .status,
    0,
  );
  const rejected = run(
    "review",
    "R1",
    "--agent",
    "A",
    "--pass",
    "--note",
    "self",
  );
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /cannot review/);
  assert.equal(
    run("review", "R1", "--agent", "B", "--pass", "--note", "approved").status,
    0,
  );
});

test("logs fold the oldest entries after fifty", (t) => {
  const { dir, run } = fixture(t);
  assert.equal(
    run(
      "new",
      "--id",
      "L1",
      "--module",
      "governance",
      "--kind",
      "governance",
      "--title",
      "logs",
      "--goal",
      "logs",
      "--accept",
      "ok",
    ).status,
    0,
  );
  for (let i = 0; i < 51; i += 1)
    assert.equal(run("log", "L1", "--agent", "A", "--note", `n${i}`).status, 0);
  assert.equal(task(dir, "L1").log.length, 50);
  const archived = JSON.parse(
    readFileSync(path.join(dir, "archive", "logs", "L1.json"), "utf8"),
  );
  assert.equal(archived.length, 2);
  assert.equal(archived[0].action, "CREATE");
});

test("board stays within forty lines and folds extra work", (t) => {
  const { dir, run } = fixture(t);
  for (let i = 0; i < 40; i += 1) {
    assert.equal(
      run(
        "new",
        "--id",
        `B${i}`,
        "--module",
        "governance",
        "--kind",
        "governance",
        "--title",
        `b${i}`,
        "--goal",
        `b${i}`,
        "--accept",
        "ok",
      ).status,
      0,
    );
    assert.equal(
      run("block", `B${i}`, "--agent", "A", "--note", "waiting").status,
      0,
    );
  }
  assert.equal(run("board").status, 0);
  const board = readFileSync(path.join(dir, "BOARD.md"), "utf8");
  assert.ok(board.split(/\r?\n/).length - 1 <= 40);
  assert.match(board, /待办见 ledger\.json/);
});

test("import preserves legacy fields while archiving old closed work", (t) => {
  const { dir, run } = fixture(t);
  const source = path.join(dir, "source.json");
  writeFileSync(
    source,
    JSON.stringify([
      {
        id: "OLD",
        title: "old",
        goal: "g",
        scope: "s",
        owner: "A",
        branch: "b",
        worktree: "w",
        updated: "2020-01-01",
        status: "DONE",
        verification: "done",
        acceptance: ["a"],
        dependencies: [],
        affectedModules: [],
        evidence: [],
        verificationResult: "PASS",
        legacy: { keep: true },
      },
      {
        id: "LIVE",
        title: "live",
        goal: "g",
        scope: "s",
        owner: "A",
        branch: "b",
        worktree: "w",
        updated: "2026-11-11",
        status: "TODO",
        verification: "todo",
        acceptance: ["a"],
        dependencies: [],
        affectedModules: [],
        evidence: [],
        verificationResult: "NOT_VERIFIED",
        legacy: { keep: true },
      },
    ]),
  );
  assert.equal(run("import", "--from", source).status, 0);
  assert.deepEqual(task(dir, "LIVE").legacy, { keep: true });
  assert.equal(task(dir, "OLD"), undefined);
  const archived = JSON.parse(
    readFileSync(path.join(dir, "archive", "2020-01.json"), "utf8"),
  );
  assert.deepEqual(archived[0].legacy, { keep: true });
});

test("snapshot merges active and archived tasks and renders valid TASK_LEDGER.md", (t) => {
  const { dir, run } = fixture(t);
  const source = path.join(dir, "source.json");
  writeFileSync(
    source,
    JSON.stringify([
      {
        id: "OLD",
        title: "old",
        goal: "g",
        scope: "s",
        owner: "A",
        branch: "b",
        worktree: "w",
        updated: "2020-01-01",
        status: "DONE",
        verification: "verified",
        acceptance: ["a"],
        dependencies: [],
        affectedModules: ["governance"],
        evidence: ["RULES.md"],
        verificationResult: "PASS",
      },
      {
        id: "LIVE",
        title: "live",
        goal: "g",
        scope: "s",
        owner: "A",
        branch: "b",
        worktree: "w",
        updated: "2026-11-11",
        status: "TODO",
        verification: "NOT_VERIFIED",
        acceptance: ["a"],
        dependencies: ["OLD"],
        affectedModules: ["governance"],
        evidence: [],
        verificationResult: "NOT_VERIFIED",
      },
    ]),
  );
  assert.equal(run("import", "--from", source).status, 0);
  assert.equal(
    run("log", "LIVE", "--agent", "A", "--note", "progress").status,
    0,
  );
  const target = path.join(dir, "repo-snapshot");
  assert.equal(run("snapshot", "--into", target).status, 0);
  const exported = JSON.parse(
    readFileSync(
      path.join(target, "docs", "governance", "task-ledger.json"),
      "utf8",
    ),
  );
  assert.equal(exported.length, 2);
  assert.deepEqual(validateLedger(exported), []);
  const md = readFileSync(
    path.join(target, "docs", "governance", "TASK_LEDGER.md"),
    "utf8",
  );
  assert.equal(md.replaceAll("\r\n", "\n"), renderLedger(exported));
});

test("close enforces independent REVIEW_PASS binding on latest submission", (t) => {
  const { dir, run } = fixture(t);
  assert.equal(
    run(
      "new",
      "--id",
      "C1",
      "--module",
      "governance",
      "--kind",
      "fix",
      "--title",
      "close",
      "--goal",
      "g",
      "--accept",
      "ok",
    ).status,
    0,
  );
  assert.equal(
    run("claim", "C1", "--agent", "A", "--worktree", "C:/a", "--branch", "a")
      .status,
    0,
  );
  assert.equal(run("close", "C1", "--agent", "A").status, 1);

  assert.equal(
    run("submit", "C1", "--agent", "A", "--evidence", "e1", "--sha", "sha1")
      .status,
    0,
  );
  assert.equal(
    run("review", "C1", "--agent", "A", "--pass", "--note", "self").status,
    1,
  );
  assert.equal(run("close", "C1", "--agent", "A").status, 1);
  assert.equal(task(dir, "C1").status, "REVIEW");
  assert.equal(task(dir, "C1").lock.agent, "A");

  assert.equal(
    run("review", "C1", "--agent", "B", "--fail", "--note", "needs fix").status,
    0,
  );
  assert.equal(run("close", "C1", "--agent", "B").status, 1);
  assert.equal(run("close", "C1", "--agent", "A").status, 1);

  assert.equal(
    run("review", "C1", "--agent", "B", "--pass", "--note", "lgtm").status,
    0,
  );
  assert.equal(
    run("submit", "C1", "--agent", "A", "--evidence", "e2", "--sha", "sha2")
      .status,
    0,
  );
  assert.equal(run("close", "C1", "--agent", "A").status, 1);
  assert.equal(run("close", "C1", "--agent", "B").status, 1);

  assert.equal(
    run("review", "C1", "--agent", "B", "--pass", "--note", "reverified")
      .status,
    0,
  );
  assert.equal(run("close", "C1", "--agent", "A", "--sha", "sha2").status, 0);
  assert.equal(task(dir, "C1").status, "DONE");
  assert.equal(task(dir, "C1").verificationResult, "PASS");
  assert.equal(task(dir, "C1").lock, null);
});

test("doctor and snapshot fail loudly on corrupted archives and malformed archive logs", (t) => {
  const { dir, run } = fixture(t);
  const source = path.join(dir, "source.json");
  writeFileSync(
    source,
    JSON.stringify([
      {
        id: "OLD",
        title: "old",
        goal: "g",
        scope: "s",
        owner: "A",
        branch: "b",
        worktree: "w",
        updated: "2020-01-01",
        status: "DONE",
        verification: "verified",
        acceptance: ["a"],
        dependencies: [],
        affectedModules: ["governance"],
        evidence: ["RULES.md"],
        verificationResult: "PASS",
      },
    ]),
  );
  assert.equal(run("import", "--from", source).status, 0);
  const archiveFile = path.join(dir, "archive", "2020-01.json");
  const original = JSON.parse(readFileSync(archiveFile, "utf8"));
  writeFileSync(archiveFile, JSON.stringify({ tasks: original }));

  const doc = run("doctor");
  assert.equal(doc.status, 1);
  assert.match(doc.stderr, /must contain a JSON array/);

  const target = path.join(dir, "bad-snapshot");
  const snap = run("snapshot", "--into", target);
  assert.equal(snap.status, 1);
  assert.equal(
    existsSync(path.join(target, "docs", "governance", "task-ledger.json")),
    false,
  );

  writeFileSync(archiveFile, JSON.stringify(original));
  assert.equal(run("doctor").status, 0);
  writeFileSync(path.join(dir, "archive", "logs", "BAD.json"), "{broken");
  assert.equal(run("doctor").status, 1);
});

test("mutations refresh BOARD.md without manual board command", (t) => {
  const { dir, run } = fixture(t);
  const initialBoard = readFileSync(path.join(dir, "BOARD.md"), "utf8");
  assert.equal(
    run(
      "new",
      "--id",
      "M1",
      "--module",
      "governance",
      "--kind",
      "governance",
      "--title",
      "board auto",
      "--goal",
      "g",
      "--accept",
      "ok",
    ).status,
    0,
  );
  assert.equal(
    run("claim", "M1", "--agent", "A", "--worktree", "C:/a", "--branch", "a")
      .status,
    0,
  );
  const updatedBoard = readFileSync(path.join(dir, "BOARD.md"), "utf8");
  assert.notEqual(updatedBoard, initialBoard);
  assert.match(updatedBoard, /\| M1 \| governance \|/);
});

test("snapshot fails loudly and leaves target untouched on inner archive corruption", (t) => {
  const { dir, run } = fixture(t);
  const source = path.join(dir, "source.json");
  writeFileSync(
    source,
    JSON.stringify([
      {
        id: "A1",
        title: "a1",
        goal: "g",
        scope: "s",
        owner: "A",
        branch: "b",
        worktree: "w",
        updated: "2020-01-01",
        status: "DONE",
        verification: "verified",
        acceptance: ["a"],
        dependencies: [],
        affectedModules: ["governance"],
        evidence: ["RULES.md"],
        verificationResult: "PASS",
      },
      {
        id: "A2",
        title: "a2",
        goal: "g",
        scope: "s",
        owner: "A",
        branch: "b",
        worktree: "w",
        updated: "2020-01-01",
        status: "DONE",
        verification: "verified",
        acceptance: ["a"],
        dependencies: [],
        affectedModules: ["governance"],
        evidence: ["RULES.md"],
        verificationResult: "PASS",
      },
    ]),
  );
  assert.equal(run("import", "--from", source).status, 0);
  const archiveFile = path.join(dir, "archive", "2020-01.json");
  const validArchive = JSON.parse(readFileSync(archiveFile, "utf8"));

  const preExistingTarget = path.join(dir, "existing-snap");
  assert.equal(run("snapshot", "--into", preExistingTarget).status, 0);
  const baselineLedger = readFileSync(
    path.join(preExistingTarget, "docs", "governance", "task-ledger.json"),
    "utf8",
  );

  for (const variant of [
    [{}, validArchive[1]],
    [null, validArchive[1]],
    [validArchive[0], { ...validArchive[1], id: validArchive[0].id }],
    [
      {
        ...validArchive[0],
        lock: { agent: "A", worktree: "w", branch: "b", since: "2026-11-11" },
      },
      validArchive[1],
    ],
  ]) {
    writeFileSync(archiveFile, JSON.stringify(variant));
    assert.equal(run("doctor").status, 1);
    assert.equal(run("snapshot", "--into", preExistingTarget).status, 1);
    assert.equal(
      readFileSync(
        path.join(preExistingTarget, "docs", "governance", "task-ledger.json"),
        "utf8",
      ),
      baselineLedger,
    );
  }
});

test("atomic file replacement preserves original file and cleans temp files on rename EPERM", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "kk-task-atomic-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, "ledger.json");
  const originalContent = '[{"id":"KEEP-ME"}]\n';
  writeFileSync(target, originalContent);

  const failingFs = {
    mkdirSync,
    writeFileSync,
    existsSync,
    rmSync,
    renameSync() {
      const error = new Error(
        "EPERM: operation not permitted",
      ) as NodeJS.ErrnoException;
      error.code = "EPERM";
      throw error;
    },
  } as unknown as Parameters<typeof replaceFileAtomic>[2];

  assert.throws(
    () => replaceFileAtomic(target, '[{"id":"NEW"}]\n', failingFs),
    /EPERM/,
  );
  assert.equal(readFileSync(target, "utf8"), originalContent);
  assert.deepEqual(readdirSync(dir), ["ledger.json"]);
});

test("coord lock protects aged locks held by a live pid and reclaims dead pid locks", (t) => {
  const { dir, run } = fixture(t);
  const lockFile = path.join(dir, ".lock");
  writeFileSync(
    lockFile,
    JSON.stringify({
      pid: process.pid,
      token: "live-holder-token",
      at: new Date().toISOString(),
    }),
  );
  const oldTime = new Date(Date.now() - 35_000);
  utimesSync(lockFile, oldTime, oldTime);

  const blocked = run(
    "new",
    "--id",
    "LIVE1",
    "--module",
    "governance",
    "--kind",
    "governance",
    "--title",
    "t",
    "--goal",
    "g",
    "--accept",
    "ok",
  );
  assert.equal(blocked.status, 1);
  assert.match(blocked.stderr, /locked/);
  assert.equal(
    JSON.parse(readFileSync(lockFile, "utf8")).token,
    "live-holder-token",
  );
  assert.equal(task(dir, "LIVE1"), undefined);

  writeFileSync(
    lockFile,
    JSON.stringify({
      pid: 99_999_999,
      token: "dead-holder-token",
      at: new Date().toISOString(),
    }),
  );
  const reclaimedTime = new Date(Date.now() - 2_000);
  utimesSync(lockFile, reclaimedTime, reclaimedTime);

  const recovered = run(
    "new",
    "--id",
    "DEAD1",
    "--module",
    "governance",
    "--kind",
    "governance",
    "--title",
    "t",
    "--goal",
    "g",
    "--accept",
    "ok",
  );
  assert.equal(recovered.status, 0);
  assert.equal(task(dir, "DEAD1")?.id, "DEAD1");
  assert.equal(existsSync(lockFile), false);
});

test("kernel-classified modules enforce global serialization even with non-kernel task kind", (t) => {
  const repoRoot = mkdtempSync(path.join(tmpdir(), "kk-task-kernel-mod-"));
  const coordDir = mkdtempSync(path.join(tmpdir(), "kk-task-kernel-coord-"));
  t.after(() => {
    rmSync(repoRoot, { recursive: true, force: true });
    rmSync(coordDir, { recursive: true, force: true });
  });
  mkdirSync(path.join(repoRoot, "config"), { recursive: true });
  writeFileSync(
    path.join(repoRoot, "config", "modules.json"),
    JSON.stringify({
      schemaVersion: 1,
      modules: [
        {
          id: "contracts",
          kind: "kernel",
          paths: ["packages/contracts"],
          card: "packages/contracts/MODULE.md",
        },
        {
          id: "canvas",
          kind: "plugin",
          paths: ["src/features/canvas"],
          card: "src/features/canvas/MODULE.md",
        },
      ],
    }),
  );
  const env = {
    ...process.env,
    KK_COORD_DIR: coordDir,
    KK_COORD_NO_GIT: "1",
    KK_TASK_REPO_ROOT: repoRoot,
  };
  const run = (...args: string[]) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: repoRoot,
      env,
      encoding: "utf8",
    });

  assert.equal(run("init").status, 0);
  assert.equal(
    run(
      "new",
      "--id",
      "KF1",
      "--module",
      "contracts",
      "--kind",
      "fix",
      "--title",
      "kf1",
      "--goal",
      "g",
      "--accept",
      "ok",
    ).status,
    0,
  );
  assert.equal(
    run(
      "new",
      "--id",
      "PF1",
      "--module",
      "canvas",
      "--kind",
      "fix",
      "--title",
      "pf1",
      "--goal",
      "g",
      "--accept",
      "ok",
    ).status,
    0,
  );

  assert.equal(
    run("claim", "KF1", "--agent", "A", "--worktree", "C:/a", "--branch", "a")
      .status,
    0,
  );
  const blockedPlugin = run(
    "claim",
    "PF1",
    "--agent",
    "B",
    "--worktree",
    "C:/b",
    "--branch",
    "b",
  );
  assert.equal(blockedPlugin.status, 1);
  assert.match(blockedPlugin.stderr, /kernel lock held by KF1/);

  assert.equal(run("release", "KF1", "--agent", "A").status, 0);
  assert.equal(
    run("claim", "PF1", "--agent", "B", "--worktree", "C:/b", "--branch", "b")
      .status,
    0,
  );
  const blockedKernel = run(
    "claim",
    "KF1",
    "--agent",
    "A",
    "--worktree",
    "C:/a",
    "--branch",
    "a",
  );
  assert.equal(blockedKernel.status, 1);
  assert.match(
    blockedKernel.stderr,
    /kernel task requires all other locks to be released/,
  );
});

test("ai-memory bridge fails closed on malformed or wrapped ledger.json in read and check", (t) => {
  const { dir } = fixture(t);
  const runBridge = (...args: string[]) =>
    spawnSync(process.execPath, [bridgeScript, ...args], {
      cwd: process.cwd(),
      env: { ...process.env, KK_COORD_DIR: dir, KK_COORD_NO_GIT: "1" },
      encoding: "utf8",
    });

  assert.equal(runBridge("check").status, 0);
  assert.equal(runBridge("read").status, 0);

  for (const broken of ["{broken-json", JSON.stringify({ tasks: [] })]) {
    writeFileSync(path.join(dir, "ledger.json"), broken);
    const readRes = runBridge("read");
    assert.equal(readRes.status, 1);
    assert.match(readRes.stderr, /FAIL/);

    const checkRes = runBridge("check");
    assert.equal(checkRes.status, 1);
    assert.match(checkRes.stderr, /FAIL/);
  }
});

test("delegated handoff records coordinator actor, requires approval ref, and unblocks claim/submit", (t) => {
  const { dir, run } = fixture(t);
  assert.equal(
    run(
      "new",
      "--id",
      "K-HANDOFF",
      "--module",
      "capabilities",
      "--kind",
      "kernel",
      "--title",
      "delegated handoff",
      "--goal",
      "transfer lock without impersonation",
      "--accept",
      "ok",
      "--agent",
      "Doubao",
    ).status,
    0,
  );
  assert.equal(
    run(
      "claim",
      "K-HANDOFF",
      "--agent",
      "Doubao",
      "--worktree",
      "C:/wt",
      "--branch",
      "feat/w1",
    ).status,
    0,
  );
  assert.equal(
    run(
      "submit",
      "K-HANDOFF",
      "--agent",
      "Doubao",
      "--evidence",
      "r1.md",
      "--sha",
      "sha1",
    ).status,
    0,
  );
  assert.equal(
    run("review", "K-HANDOFF", "--agent", "Codex", "--fail", "--note", "p1")
      .status,
    0,
  );

  const missingApproval = run(
    "handoff",
    "K-HANDOFF",
    "--from",
    "Doubao",
    "--to",
    "Codex-Repair",
    "--by",
    "Antigravity",
    "--note",
    "missing approval",
  );
  assert.equal(missingApproval.status, 1);
  assert.match(missingApproval.stderr, /requires --approval/);
  assert.equal(task(dir, "K-HANDOFF").lock.agent, "Doubao");

  const conflictingActors = run(
    "handoff",
    "K-HANDOFF",
    "--from",
    "Doubao",
    "--to",
    "Codex-Repair",
    "--by",
    "Antigravity",
    "--agent",
    "Other",
    "--approval",
    "user-ok",
    "--note",
    "conflict",
  );
  assert.equal(conflictingActors.status, 1);
  assert.match(conflictingActors.stderr, /conflicting --by and --agent/);

  const handedOff = run(
    "handoff",
    "K-HANDOFF",
    "--from",
    "Doubao",
    "--to",
    "Codex-Repair",
    "--by",
    "Antigravity",
    "--approval",
    "user-2026-11-12",
    "--note",
    "user approved takeover",
  );
  assert.equal(handedOff.status, 0);
  const current = task(dir, "K-HANDOFF");
  assert.equal(current.lock.agent, "Codex-Repair");
  assert.equal(current.owner, "Codex-Repair");
  assert.equal(current.ownerRole, "task-owner:Codex-Repair");
  assert.equal(current.handoffTo, "Codex-Repair");
  const handoffLog = current.log.at(-1);
  assert.equal(handoffLog.action, "HANDOFF");
  assert.equal(handoffLog.agent, "Antigravity");
  assert.equal(handoffLog.delegatedFrom, "Doubao");
  assert.equal(handoffLog.approval, "user-2026-11-12");

  assert.equal(
    run(
      "claim",
      "K-HANDOFF",
      "--agent",
      "Codex-Repair",
      "--worktree",
      "C:/wt",
      "--branch",
      "feat/w1",
    ).status,
    0,
  );
  assert.equal(
    run(
      "submit",
      "K-HANDOFF",
      "--agent",
      "Codex-Repair",
      "--evidence",
      "r2.md",
      "--sha",
      "sha2",
    ).status,
    0,
  );
  assert.equal(run("doctor").status, 0);
});
