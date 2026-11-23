import assert from "node:assert/strict";
import test from "node:test";
import { createProject, createTask } from "../../src/domain/creationModel.ts";
import { computeGridSplitCells } from "../../src/features/image-edit/index.ts";
import type {
  CreationTask,
  GridSplitBinding,
  GridSplitBoundTask,
  GridSplitTaskPort,
} from "../../src/features/capabilities/index.ts";
import {
  createImageCapabilityRegistry,
  registerGridSplitPlanner,
  resetGridSplitPlanner,
  registerGridSplitTaskPort,
  resetGridSplitTaskPort,
} from "../../src/features/capabilities/index.ts";

type HostPreparedTask = CreationTask & {
  gridSplitBinding?: GridSplitBinding;
};

function makeTask(): CreationTask {
  return createTask(
    createProject({
      kind: "image",
      model: "fixture",
      prompt: "fixture",
      attachments: [],
    }),
  );
}

/** A real, behavior-exercising in-memory host adapter (not a no-op stub). */
function createHostTaskPort(): GridSplitTaskPort {
  return {
    resolveBinding(task) {
      return (task as HostPreparedTask).gridSplitBinding ?? null;
    },
    bindOperation(task, operation) {
      return { ...task, gridSplit: operation };
    },
  };
}

/** Host preparation: mark the task as a grid-split operation before dispatch. */
function prepareGridSplitTask(task: CreationTask): HostPreparedTask {
  return {
    ...task,
    gridSplitBinding: {
      capabilityId: "image.grid-split",
      version: "1.0.0",
      adapter: "local",
      taskId: task.id,
    },
  };
}

function wireHost(t: Parameters<NonNullable<Parameters<typeof test>[1]>>[0]) {
  registerGridSplitPlanner((request) => computeGridSplitCells(request));
  registerGridSplitTaskPort(createHostTaskPort());
  t.after(() => {
    resetGridSplitPlanner();
    resetGridSplitTaskPort();
  });
}

function makeContext(
  task: CreationTask,
  permissions: readonly string[] = ["asset:read", "asset:write"],
) {
  const submitted: CreationTask[] = [];
  const context = {
    platform: "web" as const,
    projectId: "project",
    preparedTask: task,
    permissions,
    modelTraits: [],
    resources: [],
    availableAdapters: ["image.grid-split/local"],
    tasks: {
      async submit(projectId: string, actual: CreationTask) {
        assert.equal(projectId, "project");
        submitted.push(actual);
        return actual;
      },
    },
  };
  return { context, submitted };
}

test("image.grid-split is registered with the local-algo adapter and resolves", () => {
  const registry = createImageCapabilityRegistry();
  const resolution = registry.resolve("image.grid-split", {
    platform: "desktop",
    modelTraits: [],
    resources: [],
    availableAdapters: ["image.grid-split/local"],
  });
  assert.equal(resolution.manifest.id, "image.grid-split");
  assert.equal(resolution.adapter.kind, "local-algo");
  assert.equal(resolution.adapter.id, "image.grid-split/local");
});

test("grid-split binds the real plan (geometry + lineage) and it reaches the execution end", async (t) => {
  wireHost(t);
  const registry = createImageCapabilityRegistry();
  const task = prepareGridSplitTask(makeTask());
  const { context, submitted } = makeContext(task);

  const id = await registry.run(
    "image.grid-split",
    {
      projectId: "project",
      taskId: task.id,
      grid: { width: 1000, height: 800, rows: 2, cols: 3 },
    },
    context,
  );

  assert.equal(id, task.id);
  assert.equal(submitted.length, 1);
  const bound = submitted[0] as GridSplitBoundTask;
  // The submitted object is the bound task, not the original.
  assert.notEqual(submitted[0], task);
  assert.ok(bound.gridSplit, "execution end must receive the grid operation");
  const op = bound.gridSplit;
  assert.equal(op.capabilityId, "image.grid-split");
  assert.equal(op.version, "1.0.0");
  assert.equal(op.plan.total, 6);
  assert.equal(op.plan.cells.length, 6);
  // Real crop geometry and source lineage are preserved for every cell.
  op.plan.cells.forEach((cell, index) => {
    assert.ok(cell.crop.width > 0 && cell.crop.height > 0);
    assert.equal(cell.lineage.gridIndex, index + 1);
    assert.equal(cell.lineage.label, `#${index + 1}`);
  });
});

test("grid-split rejects an ordinary image task without submitting (P1 regression)", async (t) => {
  wireHost(t);
  const registry = createImageCapabilityRegistry();
  const ordinary = makeTask(); // no grid-split binding
  const { context, submitted } = makeContext(ordinary);

  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: ordinary.id,
        grid: { width: 900, height: 900, rows: 2, cols: 3 },
      },
      context,
    ),
    (err: unknown) =>
      err instanceof Error &&
      (err as { code?: string }).code === "invalid_task_reference",
  );
  assert.equal(submitted.length, 0);
});

test("grid-split produces distinct bound plans for 2x3 and 3x3 requests", async (t) => {
  wireHost(t);
  const registry = createImageCapabilityRegistry();
  const task = prepareGridSplitTask(makeTask());
  const { context, submitted } = makeContext(task);

  for (const rows of [2, 3]) {
    await registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: task.id,
        grid: { width: 900, height: 900, rows, cols: 3 },
      },
      context,
    );
  }
  assert.equal(submitted.length, 2);
  const totals = submitted.map(
    (s) =>
      (s as CreationTask & { gridSplit: { plan: { total: number } } }).gridSplit
        .plan.total,
  );
  assert.deepEqual(totals, [6, 9]);
  assert.notDeepEqual(submitted[0], submitted[1]);
});

test("grid-split rejects invalid grid math from the real planner without submitting", async (t) => {
  wireHost(t);
  const registry = createImageCapabilityRegistry();
  const task = prepareGridSplitTask(makeTask());
  const { context, submitted } = makeContext(task);

  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: task.id,
        grid: { width: 100, height: 100, rows: 8, cols: 8, maxCells: 4 },
      },
      context,
    ),
    /上限/,
  );
  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: task.id,
        grid: { width: 10, height: 10, rows: 2, cols: 2, gutterPx: 9 },
      },
      context,
    ),
    /可用像素不足/,
  );
  assert.equal(submitted.length, 0);
});

test("grid-split enforces task identity and permission guards", async (t) => {
  wireHost(t);
  const registry = createImageCapabilityRegistry();
  const task = prepareGridSplitTask(makeTask());
  const { context } = makeContext(task);

  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "other",
        taskId: task.id,
        grid: { width: 100, height: 100, rows: 2, cols: 2 },
      },
      context,
    ),
  );
  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: "task-other",
        grid: { width: 100, height: 100, rows: 2, cols: 2 },
      },
      context,
    ),
  );
  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: task.id,
        grid: { width: 100, height: 100, rows: 2, cols: 2 },
      },
      { ...context, permissions: [] },
    ),
  );
});

test("grid-split rejects a binding whose version/adapter does not match", async (t) => {
  wireHost(t);
  const registry = createImageCapabilityRegistry();
  const base = makeTask();
  const mismatched: HostPreparedTask = {
    ...base,
    gridSplitBinding: {
      capabilityId: "image.grid-split",
      version: "9.9.9",
      adapter: "local",
      taskId: base.id,
    },
  };
  const { context, submitted } = makeContext(mismatched);

  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: base.id,
        grid: { width: 100, height: 100, rows: 2, cols: 2 },
      },
      context,
    ),
    /不匹配/,
  );
  assert.equal(submitted.length, 0);
});

test("grid-split honestly fails when no planner is injected (no fake pass)", async () => {
  resetGridSplitPlanner();
  registerGridSplitTaskPort(createHostTaskPort());
  const registry = createImageCapabilityRegistry();
  const task = prepareGridSplitTask(makeTask());
  const { context } = makeContext(task);
  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: task.id,
        grid: { width: 100, height: 100, rows: 2, cols: 2 },
      },
      context,
    ),
    (err: unknown) =>
      err instanceof Error &&
      (err as { code?: string }).code === "grid_split_planner_not_configured",
  );
  resetGridSplitTaskPort();
});

test("grid-split honestly fails when no host task port is injected (no fake pass)", async () => {
  registerGridSplitPlanner((request) => computeGridSplitCells(request));
  resetGridSplitTaskPort();
  const registry = createImageCapabilityRegistry();
  const task = prepareGridSplitTask(makeTask());
  const { context } = makeContext(task);
  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: task.id,
        grid: { width: 100, height: 100, rows: 2, cols: 2 },
      },
      context,
    ),
    (err: unknown) =>
      err instanceof Error &&
      (err as { code?: string }).code === "grid_split_task_port_not_configured",
  );
  resetGridSplitPlanner();
});

test("grid-split input parser rejects malformed payloads", async (t) => {
  wireHost(t);
  const registry = createImageCapabilityRegistry();
  const task = prepareGridSplitTask(makeTask());
  const { context } = makeContext(task);
  await assert.rejects(
    registry.run(
      "image.grid-split",
      {
        projectId: "project",
        taskId: task.id,
        grid: { width: -1, height: 100, rows: 2, cols: 2 },
      },
      context,
    ),
  );
});
