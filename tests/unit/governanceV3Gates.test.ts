import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";
import {
  checkLedgerWriteGuard,
  checkModules,
  checkModulesAndLists,
  checkOrphanLists,
} from "../../scripts/governance/check-modules-and-lists.mjs";

const VALID_CARD = `# Demo（module: demo）

## 定位
演示模块。

## 对外接口
- index.ts

## 依赖
- contracts

## 当前状态
- 2026-11-11 ACTIVE

## 决策与坑
- 禁止跨模块导入。
`;

function createFixture(t: TestContext) {
  const root = mkdtempSync(path.join(tmpdir(), "gov-v3-gates-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "config"), { recursive: true });
  mkdirSync(path.join(root, "src/features/demo"), { recursive: true });
  mkdirSync(path.join(root, "docs/superpowers/plans"), { recursive: true });
  mkdirSync(path.join(root, "docs/changes/2026-10-01-legacy"), {
    recursive: true,
  });
  mkdirSync(path.join(root, "docs/changes/2026-11-12-new-task"), {
    recursive: true,
  });
  mkdirSync(path.join(root, "docs/governance"), { recursive: true });

  writeFileSync(
    path.join(root, "config/modules.json"),
    JSON.stringify({
      schemaVersion: 1,
      modules: [
        {
          id: "demo",
          kind: "plugin",
          paths: ["src/features/demo"],
          featureIds: [],
          card: "src/features/demo/MODULE.md",
          status: "ACTIVE",
          interface: "stable",
        },
      ],
    }),
  );
  writeFileSync(path.join(root, "src/features/demo/MODULE.md"), VALID_CARD);
  writeFileSync(
    path.join(root, "docs/superpowers/plans/active.md"),
    "> parent: TASK-DEMO-001 · owner: Codex\n# Active plan\n",
  );
  writeFileSync(
    path.join(root, "docs/changes/2026-10-01-legacy/plan.md"),
    "# Legacy plan without parent\n",
  );
  writeFileSync(
    path.join(root, "docs/changes/2026-11-12-new-task/plan.md"),
    "> parent: TASK-NEW-001\n# New plan\n",
  );
  writeFileSync(
    path.join(root, "docs/governance/legacy-document-index.json"),
    JSON.stringify({ schema_version: 1, entries: [] }),
  );
  return root;
}

test("governance v3 gates pass on compliant module registry, cards, and plans", (t) => {
  const root = createFixture(t);
  assert.deepEqual(
    checkModulesAndLists(root, { skipGitGuard: true }).issues,
    [],
  );
});

test("module byte budgets include CRLF on both Linux and Windows checkouts", (t) => {
  const root = createFixture(t);
  const card = path.join(root, "src/features/demo/MODULE.md");
  const lf = VALID_CARD + "x".repeat(4000 - Buffer.byteLength(VALID_CARD));
  for (const content of [lf, lf.replace(/\n/g, "\r\n")]) {
    writeFileSync(card, content);
    assert.ok(
      checkModules(root).some((issue) =>
        issue.includes("exceeds 4000 byte budget"),
      ),
    );
  }
});

test("checkModules rejects oversized MODULE.md, missing headings, uncovered dirs, and overlapping paths", (t) => {
  const root = createFixture(t);
  writeFileSync(
    path.join(root, "src/features/demo/MODULE.md"),
    `${VALID_CARD}\n${"x".repeat(4500)}`,
  );
  let issues = checkModules(root);
  assert.ok(issues.some((issue) => issue.includes("exceeds 4000 byte budget")));

  writeFileSync(
    path.join(root, "src/features/demo/MODULE.md"),
    "# Demo\n## 定位\n## 对外接口\n## 依赖\n## 当前状态\n",
  );
  issues = checkModules(root);
  assert.ok(
    issues.some((issue) =>
      issue.includes("missing required section '## 决策与坑'"),
    ),
  );

  writeFileSync(path.join(root, "src/features/demo/MODULE.md"), VALID_CARD);
  mkdirSync(path.join(root, "src/features/unregistered"), { recursive: true });
  issues = checkModules(root);
  assert.ok(
    issues.some((issue) => issue.includes("uncovered feature directory")),
  );

  writeFileSync(
    path.join(root, "config/modules.json"),
    JSON.stringify({
      schemaVersion: 1,
      modules: [
        {
          id: "demo",
          kind: "plugin",
          paths: ["src/features/demo"],
          featureIds: [],
          card: "src/features/demo/MODULE.md",
          status: "ACTIVE",
          interface: "stable",
        },
        {
          id: "dup",
          kind: "plugin",
          paths: ["src/features/demo"],
          featureIds: [],
          card: "src/features/unregistered/MODULE.md",
          status: "ACTIVE",
          interface: "stable",
        },
      ],
    }),
  );
  mkdirSync(path.join(root, "src/features/unregistered"), { recursive: true });
  writeFileSync(
    path.join(root, "src/features/unregistered/MODULE.md"),
    VALID_CARD,
  );
  issues = checkModules(root);
  assert.ok(issues.some((issue) => issue.includes("overlaps module demo")));
});

test("checkOrphanLists rejects plans and post-cutoff change plans missing parent header unless legacy-indexed", (t) => {
  const root = createFixture(t);
  const orphanPlan = path.join(root, "docs/superpowers/plans/orphan.md");
  writeFileSync(orphanPlan, "# Orphan plan without parent\n");
  writeFileSync(
    path.join(root, "docs/changes/2026-11-12-new-task/plan.md"),
    "# Missing parent\n",
  );

  let issues = checkOrphanLists(root);
  assert.ok(issues.some((issue) => issue.includes("plans/orphan.md")));
  assert.ok(
    issues.some((issue) => issue.includes("2026-11-12-new-task/plan.md")),
  );

  writeFileSync(
    path.join(root, "docs/governance/legacy-document-index.json"),
    JSON.stringify({
      schema_version: 1,
      entries: [
        {
          kind: "legacy_superpowers_plan",
          path: "docs/superpowers/plans/orphan.md",
          status: "superseded",
          supersededBy: "BOARD.md",
        },
      ],
    }),
  );
  writeFileSync(
    path.join(root, "docs/changes/2026-11-12-new-task/plan.md"),
    "> parent: TASK-NEW-001\n# Fixed\n",
  );
  issues = checkOrphanLists(root);
  assert.deepEqual(issues, []);
});

test("checkLedgerWriteGuard rejects direct task-ledger.json edits on code branches unless snapshot-authorized", () => {
  const blocked = checkLedgerWriteGuard({
    branch: "feat/some-feature",
    commitMessage: "feat: edit stuff",
    changedFiles: ["docs/governance/task-ledger.json"],
    allowSnapshot: false,
  });
  assert.equal(blocked.length, 1);
  assert.match(blocked[0], /must not edit task-ledger\.json directly/);

  assert.deepEqual(
    checkLedgerWriteGuard({
      branch: "feat/some-feature",
      commitMessage: "chore(governance): sync [ledger-snapshot]",
      changedFiles: ["docs/governance/task-ledger.json"],
      allowSnapshot: false,
    }),
    [],
  );
  assert.deepEqual(
    checkLedgerWriteGuard({
      branch: "coord/ledger",
      commitMessage: "task(T1): CLAIM",
      changedFiles: ["docs/governance/task-ledger.json"],
      allowSnapshot: false,
    }),
    [],
  );
  assert.deepEqual(
    checkLedgerWriteGuard({
      branch: "feat/some-feature",
      commitMessage: "feat: sync",
      changedFiles: ["docs/governance/task-ledger.json"],
      allowSnapshot: true,
    }),
    [],
  );
});

test("checkModulesAndLists enforces real git task-ledger.json guard on post-v3 commits", (t) => {
  const root = createFixture(t);
  writeFileSync(path.join(root, "docs/governance/task-ledger.json"), "[]\n");
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git("init", "-b", "feat/demo");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Tester");
  git("add", "-A");
  git("commit", "-m", "base");
  const baseSha = git("rev-parse", "HEAD");

  writeFileSync(path.join(root, "docs/governance/task-ledger.json"), "[{}]\n");
  let issues = checkModulesAndLists(root, { baseSha }).issues;
  assert.ok(issues.some((i) => i.includes("must not edit task-ledger.json")));

  git("add", "docs/governance/task-ledger.json");
  git("commit", "-m", "chore: direct edit");
  issues = checkModulesAndLists(root, { baseSha }).issues;
  assert.ok(issues.some((i) => i.includes("must not edit task-ledger.json")));

  git("commit", "--amend", "-m", "chore: sync [ledger-snapshot]");
  issues = checkModulesAndLists(root, { baseSha }).issues;
  assert.deepEqual(issues, []);
});

test("checkOrphanLists enforces output/** and .tmp/board/** list-like files", (t) => {
  const root = createFixture(t);
  mkdirSync(path.join(root, "output"), { recursive: true });
  mkdirSync(path.join(root, ".tmp/board"), { recursive: true });
  const outBacklog = path.join(root, "output/new-backlog.md");
  const tmpBoard = path.join(root, ".tmp/board/new-board.md");
  writeFileSync(outBacklog, "# Orphan output backlog\n");
  writeFileSync(tmpBoard, "# Orphan tmp board\n");

  const issues = checkOrphanLists(root);
  assert.ok(issues.some((issue) => issue.includes("output/new-backlog.md")));
  assert.ok(issues.some((issue) => issue.includes(".tmp/board/new-board.md")));

  writeFileSync(outBacklog, "> parent: TASK-OUT-001\n# Tracked\n");
  writeFileSync(tmpBoard, "> parent: TASK-TMP-001\n# Tracked\n");
  assert.deepEqual(checkOrphanLists(root), []);
});

test("checkModules detects parent/child nested path overlaps in either order without sibling false positives", (t) => {
  for (const childFirst of [false, true]) {
    const root = createFixture(t);
    mkdirSync(path.join(root, "src/features/demo/nested"), { recursive: true });
    mkdirSync(path.join(root, "src/features/demo-extra"), { recursive: true });
    writeFileSync(
      path.join(root, "src/features/demo/nested/MODULE.md"),
      VALID_CARD,
    );
    writeFileSync(
      path.join(root, "src/features/demo-extra/MODULE.md"),
      VALID_CARD,
    );
    const parentMod = {
      id: "demo",
      kind: "plugin",
      paths: ["src/features/demo"],
      featureIds: [],
      card: "src/features/demo/MODULE.md",
      status: "ACTIVE",
      interface: "stable",
    };
    const childMod = {
      id: "nested",
      kind: "plugin",
      paths: ["src/features/demo/nested"],
      featureIds: [],
      card: "src/features/demo/nested/MODULE.md",
      status: "ACTIVE",
      interface: "stable",
    };
    writeFileSync(
      path.join(root, "config/modules.json"),
      JSON.stringify({
        schemaVersion: 1,
        modules: childFirst ? [childMod, parentMod] : [parentMod, childMod],
      }),
    );
    const overlapIssues = checkModules(root);
    assert.ok(overlapIssues.some((issue) => issue.includes("overlaps module")));

    const siblingMod = {
      id: "demo-extra",
      kind: "plugin",
      paths: ["src/features/demo-extra"],
      featureIds: [],
      card: "src/features/demo-extra/MODULE.md",
      status: "ACTIVE",
      interface: "stable",
    };
    writeFileSync(
      path.join(root, "config/modules.json"),
      JSON.stringify({ schemaVersion: 1, modules: [parentMod, siblingMod] }),
    );
    assert.deepEqual(checkModules(root), []);
  }
});

test("checkModulesAndLists catches direct ledger edits inside merge commits while allowing clean snapshot merges", (t) => {
  const root = createFixture(t);
  writeFileSync(path.join(root, "docs/governance/task-ledger.json"), "[]\n");
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  git("init", "-b", "feat/demo");
  git("config", "user.email", "test@example.com");
  git("config", "user.name", "Tester");
  git("add", "-A");
  git("commit", "-m", "base");
  const baseSha = git("rev-parse", "HEAD");

  git("checkout", "-b", "side");
  writeFileSync(path.join(root, "side.txt"), "side\n");
  git("add", "side.txt");
  git("commit", "-m", "side work");

  git("checkout", "feat/demo");
  writeFileSync(path.join(root, "main.txt"), "main\n");
  git("add", "main.txt");
  git("commit", "-m", "main work");

  git("merge", "--no-commit", "--no-ff", "side");
  writeFileSync(
    path.join(root, "docs/governance/task-ledger.json"),
    '[{"id":"EVIL-MERGE"}]\n',
  );
  git("add", "docs/governance/task-ledger.json");
  git("commit", "-m", "merge fixture with direct ledger edit");

  const blocked = checkModulesAndLists(root, { baseSha }).issues;
  assert.ok(blocked.some((i) => i.includes("must not edit task-ledger.json")));

  git("reset", "--hard", "HEAD~1");
  git("checkout", "side");
  writeFileSync(
    path.join(root, "docs/governance/task-ledger.json"),
    '[{"id":"SNAP"}]\n',
  );
  git("add", "docs/governance/task-ledger.json");
  git("commit", "-m", "chore: legal snapshot [ledger-snapshot]");

  git("checkout", "feat/demo");
  git("merge", "--no-ff", "side", "-m", "merge authorized snapshot branch");
  assert.deepEqual(checkModulesAndLists(root, { baseSha }).issues, []);
});

test("checkOrphanLists enforces container output/** and .tmp/board/** while exempting pre-cutoff archives", (t) => {
  const container = mkdtempSync(path.join(tmpdir(), "gov-v3-container-"));
  t.after(() => rmSync(container, { recursive: true, force: true }));
  const worktreeRoot = path.join(container, ".worktrees/TASK-DEMO");
  mkdirSync(path.join(worktreeRoot, "docs/governance"), { recursive: true });
  writeFileSync(
    path.join(worktreeRoot, "docs/governance/legacy-document-index.json"),
    JSON.stringify({ schema_version: 1, entries: [] }),
  );
  mkdirSync(path.join(container, "output/legacy-20261111"), {
    recursive: true,
  });
  mkdirSync(path.join(container, "output/next-20261112"), { recursive: true });
  mkdirSync(path.join(container, ".tmp/board"), { recursive: true });

  writeFileSync(
    path.join(container, "output/legacy-20261111/old-board.md"),
    "# Legacy before cutoff\n",
  );
  const newBacklog = path.join(container, "output/r2-new-backlog.md");
  const nextTodo = path.join(container, "output/next-20261112/new-todo.md");
  const tmpBoard = path.join(container, ".tmp/board/r2-new-board.md");
  writeFileSync(newBacklog, "# Missing parent backlog\n");
  writeFileSync(nextTodo, "# Post-cutoff missing parent todo\n");
  writeFileSync(tmpBoard, "# Missing parent tmp board\n");

  const issues = checkOrphanLists(worktreeRoot);
  assert.equal(issues.length, 3);
  assert.ok(
    issues.some((i) => i.includes("container/output/r2-new-backlog.md")),
  );
  assert.ok(
    issues.some((i) =>
      i.includes("container/output/next-20261112/new-todo.md"),
    ),
  );
  assert.ok(
    issues.some((i) => i.includes("container/.tmp/board/r2-new-board.md")),
  );

  writeFileSync(newBacklog, "> parent: TASK-CNT-001\n# Tracked\n");
  writeFileSync(nextTodo, "> parent: TASK-CNT-002\n# Tracked\n");
  writeFileSync(
    path.join(worktreeRoot, "docs/governance/legacy-document-index.json"),
    JSON.stringify({
      schema_version: 1,
      entries: [
        {
          kind: "legacy_container_board",
          path: "container/.tmp/board/r2-new-board.md",
          status: "superseded",
          supersededBy: "BOARD.md",
        },
      ],
    }),
  );
  assert.deepEqual(checkOrphanLists(worktreeRoot), []);
});
