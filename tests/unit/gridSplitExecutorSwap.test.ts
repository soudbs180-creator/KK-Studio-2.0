import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import type { AssetPort } from "../../packages/creation-contracts/index.ts";
import { createAppControlPlane } from "../../src/app/appControlPlane.ts";
import { createProject, createTask } from "../../src/domain/creationModel.ts";
import {
  createImageCapabilityRegistry,
  registerGridSplitPlanner,
  registerGridSplitTaskPort,
  resetGridSplitPlanner,
  resetGridSplitTaskPort,
  type CapabilityExecutionContext,
  type GridSplitBoundTask,
  type GridSplitPlannerPort,
} from "../../src/features/capabilities/index.ts";
import {
  emptySnapshot,
  parseSnapshot,
  serializeCreationSnapshot,
} from "../../src/features/creation/index.ts";
import {
  computeGridSplitCells,
  type OpenGridRaster,
} from "../../src/features/image-edit/index.ts";

const sourceId = "asset-1234567890abcdef12345678";
const grid = {
  width: 12,
  height: 6,
  rows: 2,
  cols: 3,
  derivedFromAssetId: sourceId,
};
const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP9sAAAAASUVORK5CYII=";

function projectWithImage() {
  const project = createProject({
    kind: "image",
    model: "fixture",
    prompt: "fixture",
    attachments: [],
  });
  project.items[0].assetId = sourceId;
  return project;
}

const fixturePlanner: GridSplitPlannerPort = (request) => {
  assert.deepEqual(request, grid);
  const total = 6;
  return {
    sourceWidth: 12,
    sourceHeight: 6,
    rows: 2,
    cols: 3,
    total,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    gutter: { x: 0, y: 0 },
    cells: Array.from({ length: total }, (_, cell) => {
      const index = cell + 1;
      const col = cell % 3;
      const row = Math.floor(cell / 3);
      const label = `#${index}`;
      return {
        index,
        row,
        col,
        label,
        crop: {
          x: col * 4,
          y: row * 3,
          width: 4,
          height: 3,
          regionIds: [`grid-${index}`],
        },
        lineage: {
          derivedFrom: sourceId,
          derivedFromAssetId: sourceId,
          gridIndex: index,
          label,
          gridShape: { rows: 2, cols: 3, total },
        },
      };
    }),
  };
};

test("the registry forwards the same scoped operation through either planner", async (t) => {
  const project = projectWithImage();
  const before = structuredClone(project);
  const task = createTask(project);
  const input = { projectId: project.id, taskId: task.id, grid };
  const submitted: GridSplitBoundTask[] = [];
  registerGridSplitTaskPort({
    resolveBinding: () => ({
      capabilityId: "image.grid-split",
      version: "1.0.0",
      adapter: "local",
      taskId: task.id,
    }),
    bindOperation: (task, operation) => ({ ...task, gridSplit: operation }),
  });
  t.after(() => {
    resetGridSplitPlanner();
    resetGridSplitTaskPort();
  });
  const context: CapabilityExecutionContext = {
    platform: "web",
    projectId: project.id,
    preparedTask: task,
    modelTraits: [],
    resources: [],
    availableAdapters: ["image.grid-split/local"],
    permissions: ["asset:read", "asset:write"],
    tasks: {
      submit: async (projectId, actual) => {
        assert.equal(projectId, project.id);
        assert.ok("gridSplit" in actual);
        submitted.push(actual as GridSplitBoundTask);
        return actual;
      },
    },
  };
  const registry = createImageCapabilityRegistry();
  for (const planner of [computeGridSplitCells, fixturePlanner]) {
    registerGridSplitPlanner(planner);
    assert.equal(
      await registry.run("image.grid-split", input, context),
      task.id,
    );
  }
  assert.equal(submitted.length, 2);
  assert.deepEqual(submitted[0].gridSplit, submitted[1].gridSplit);
  assert.deepEqual(project, before);

  registerGridSplitPlanner((request) => ({
    ...fixturePlanner(request),
    cells: [],
  }));
  await assert.rejects(registry.run("image.grid-split", input, context), {
    code: "grid_split_plan_invalid",
  });
  registerGridSplitPlanner((request) => {
    const plan = fixturePlanner(request);
    plan.cells[0].crop.x = request.width;
    return plan;
  });
  await assert.rejects(registry.run("image.grid-split", input, context), {
    code: "grid_split_plan_invalid",
  });
  const corruptPlans: Record<
    string,
    (plan: ReturnType<GridSplitPlannerPort>) => void
  > = {
    "wrong source": (plan) => {
      plan.cells[0].lineage.derivedFromAssetId = "other-asset";
    },
    "wrong source alias": (plan) => {
      plan.cells[0].lineage.derivedFrom = "other-asset";
    },
    "duplicate index": (plan) => {
      plan.cells[0].lineage.gridIndex = plan.cells[1].lineage.gridIndex;
    },
    "duplicate cell": (plan) => {
      plan.cells[0] = plan.cells[1];
    },
    "wrong grid shape": (plan) => {
      plan.cells[0].lineage.gridShape = { rows: 3, cols: 2, total: 6 };
    },
    "wrong source size": (plan) => {
      plan.sourceWidth += 1;
    },
  };
  for (const [name, corrupt] of Object.entries(corruptPlans)) {
    registerGridSplitPlanner((request) => {
      const plan = fixturePlanner(request);
      corrupt(plan);
      return plan;
    });
    await assert.rejects(
      registry.run("image.grid-split", input, context),
      { code: "grid_split_plan_invalid" },
      name,
    );
    assert.equal(submitted.length, 2, name);
  }
  registerGridSplitPlanner(fixturePlanner);
  await assert.rejects(
    registry.run("image.grid-split", input, {
      ...context,
      signal: AbortSignal.abort(),
    }),
    { name: "AbortError" },
  );
  resetGridSplitPlanner();
  await assert.rejects(registry.run("image.grid-split", input, context), {
    code: "grid_split_planner_not_configured",
  });
  assert.equal(submitted.length, 2);
});

async function archiveHost(t: TestContext, raster: OpenGridRaster) {
  const fixture = projectWithImage();
  const snapshot = {
    ...emptySnapshot(),
    version: 3 as const,
    activeProjectId: fixture.id,
    projects: [fixture],
  };
  const persist = (project: typeof fixture) =>
    JSON.stringify(
      serializeCreationSnapshot({ ...snapshot, projects: [project] }),
    );
  const saved = persist(fixture);
  const project = parseSnapshot(saved).projects[0];
  const original = {
    assetId: sourceId,
    sha256: "a".repeat(64),
    mime: "image/png",
    preview: png,
    tags: [],
    source: "upload" as const,
    provenance: { generatedAt: new Date(0).toISOString() },
  };
  const stored = new Map([[sourceId, original]]);
  const writes: Array<Parameters<AssetPort["write"]>[0]> = [];
  const plane = createAppControlPlane({
    getProject: () => project,
    getProjects: () => [project],
    getRuntimeContext: () => ({}),
    getPlanTools: () => [],
    isProjectWritable: () => true,
    canDecompose: () => false,
    deliverDecomposition: async () => assert.fail("unexpected canvas delivery"),
    decomposition: {
      id: "fixture",
      decompose: async () => assert.fail("unused"),
    },
    gridRaster: raster,
    assets: {
      read: async (assetId) => stored.get(assetId) ?? null,
      async write(request) {
        writes.push(request);
        const slice = { ...original, assetId: `slice-${writes.length}` };
        stored.set(slice.assetId, slice);
        return slice;
      },
    },
  });
  t.after(() => plane.dispose());
  await plane.ready;
  const input = { assetId: sourceId, rows: 2 };
  return {
    project,
    writes,
    saved,
    persist: () => persist(project),
    readOriginal: () => stored.get(sourceId),
    archive: () => plane.projection.invoke("kk_archive_grid_split", input),
    invoke: (signal: AbortSignal) =>
      plane.actions.invokeTool("kk_archive_grid_split", input, {
        callId: "fixture-grid",
        workspaceRoot: "",
        signal,
      }),
  };
}

test("the archive action writes only derived assets and leaves its source node unchanged", async (t) => {
  let closed = 0;
  const host = await archiveHost(t, async (source) => {
    assert.equal(source, png);
    return {
      width: 12,
      height: 6,
      async slice(crop) {
        assert.equal(crop.width, 4);
        assert.equal(crop.height, 3);
        return png;
      },
      close() {
        closed++;
      },
    };
  });
  const before = structuredClone(host.project);
  const original = structuredClone(host.readOriginal());
  const receipt = await host.archive();
  assert.ok(Array.isArray(receipt));
  assert.deepEqual(
    receipt.map((slice) => slice.assetId),
    ["slice-1", "slice-2", "slice-3", "slice-4", "slice-5", "slice-6"],
  );
  assert.ok(
    host.writes.every(
      ({ parentId, source }) => parentId === sourceId && source === png,
    ),
  );
  assert.equal(host.writes.length, 6);
  assert.equal(closed, 1);
  assert.deepEqual(host.project, before);
  const reopened = parseSnapshot(host.persist());
  assert.deepEqual(reopened, parseSnapshot(host.saved));
  assert.equal(reopened.projects[0].items[0].assetId, sourceId);
  assert.deepEqual(host.readOriginal(), original);
});

const rejectedOutputs = {
  cancelled: /cancelled|aborted/i,
  "stale source": /原图已变化/,
  "non-PNG output": /无法编码为 PNG/,
};
for (const [failure, message] of Object.entries(rejectedOutputs)) {
  test(
    `the archive action rejects ${failure} before writing a slice`,
    { timeout: 5000 },
    async (t) => {
      const entered = Promise.withResolvers<void>();
      const resume = Promise.withResolvers<void>();
      const released = Promise.withResolvers<void>();
      const cancellation = new AbortController();
      const host = await archiveHost(t, async () => ({
        width: 12,
        height: 6,
        async slice() {
          entered.resolve();
          await resume.promise;
          return failure === "non-PNG output"
            ? "data:image/jpeg;base64,AAAA"
            : png;
        },
        close() {
          released.resolve();
        },
      }));
      const original = structuredClone(host.readOriginal());
      const attempt = host.invoke(cancellation.signal);
      await entered.promise;
      if (failure === "cancelled") cancellation.abort();
      if (failure === "stale source")
        host.project.items[0].assetId = "new-source";
      const expected = structuredClone(host.project);
      resume.resolve();
      const result = await attempt;
      assert.equal(result.ok, false);
      assert.match(result.error?.message ?? "", message);
      await released.promise;
      assert.equal(host.writes.length, 0);
      assert.deepEqual(host.project, expected);
      assert.deepEqual(host.readOriginal(), original);
    },
  );
}
