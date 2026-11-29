import {
  type CreationTask,
  capabilityManifestSchema,
  capabilityTaskReferenceSchema,
} from "../../../packages/creation-contracts/index.ts";
import {
  CapabilityRegistryError,
  type CapabilityExecutor,
  type CapabilityParser,
} from "./capabilityRegistry.ts";

/**
 * Structural mirror of the image-edit grid split contract.
 *
 * R5 forbids importing image-edit from this slice, so the host injects the
 * real `computeGridSplitCells` (image-edit public entry) as a
 * GridSplitPlannerPort. These types stay structurally compatible with that
 * function without copying its implementation.
 */
export interface GridMarginValue {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export interface GridGutterValue {
  x: number;
  y: number;
}
export type GridOuterMarginInput = number | Partial<GridMarginValue>;
export type GridGutterInput = number | Partial<GridGutterValue>;

export interface GridSplitRequest {
  width: number;
  height: number;
  rows: number;
  cols: number;
  outerMarginPx?: GridOuterMarginInput;
  gutterPx?: GridGutterInput;
  derivedFromAssetId?: string;
  maxCells?: number;
}

export interface GridSplitCropView {
  x: number;
  y: number;
  width: number;
  height: number;
  regionIds: string[];
}
export interface GridSplitLineageView {
  derivedFrom?: string;
  derivedFromAssetId?: string;
  gridIndex: number;
  label: string;
  gridShape: { rows: number; cols: number; total: number };
}
export interface GridSplitCellView {
  index: number;
  row: number;
  col: number;
  label: string;
  crop: GridSplitCropView;
  lineage: GridSplitLineageView;
}
export interface GridSplitPlanView {
  sourceWidth: number;
  sourceHeight: number;
  rows: number;
  cols: number;
  total: number;
  margin: GridMarginValue;
  gutter: GridGutterValue;
  cells: GridSplitCellView[];
}

/** Host-injected real planner; the image-edit public entry satisfies this. */
export type GridSplitPlannerPort = (
  request: GridSplitRequest,
) => GridSplitPlanView;

let gridSplitPlanner: GridSplitPlannerPort | undefined;

/** Wire the real grid split planner (host binds image-edit public entry). */
export function registerGridSplitPlanner(port: GridSplitPlannerPort): void {
  if (typeof port !== "function")
    throw new Error("grid split planner must be a function");
  gridSplitPlanner = port;
}

/** Remove the planner; used by host reconfiguration and tests. */
export function resetGridSplitPlanner(): void {
  gridSplitPlanner = undefined;
}

/**
 * Host-prepared binding proving the task is a grid-split operation.
 * The host owns how this marker is stored; the executor only reads it through
 * the injected port and cross-checks it against the authoritative manifest.
 */
export interface GridSplitBinding {
  capabilityId: "image.grid-split";
  version: string;
  /** Adapter suffix; the resolved adapter id is `image.grid-split/<adapter>`. */
  adapter: string;
  taskId: string;
}

/** Durable operation record delivered to the execution end. */
export interface GridSplitOperationRecord {
  capabilityId: "image.grid-split";
  version: string;
  adapter: string;
  taskId: string;
  request: GridSplitRequest;
  plan: GridSplitPlanView;
}

/** A task bound to the grid-split operation; the host execution end reads gridSplit. */
export interface GridSplitBoundTask extends CreationTask {
  gridSplit: GridSplitOperationRecord;
}

/**
 * Host seam for task operation authority and plan binding.
 * The host retains task preparation and persistence; the executor never
 * fabricates a grid-split operation on an ordinary task.
 */
export interface GridSplitTaskPort {
  /** Return the host-prepared binding, or null when the task is not a grid-split operation. */
  resolveBinding(task: CreationTask): GridSplitBinding | null;
  /** Attach the validated operation so grid geometry, crop cells and lineage reach the execution end. */
  bindOperation(
    task: CreationTask,
    operation: GridSplitOperationRecord,
  ): GridSplitBoundTask;
}

let gridSplitTaskPort: GridSplitTaskPort | undefined;

/** Wire the host task port; fail-closed when absent. */
export function registerGridSplitTaskPort(port: GridSplitTaskPort): void {
  if (
    !port ||
    typeof port !== "object" ||
    typeof port.resolveBinding !== "function" ||
    typeof port.bindOperation !== "function"
  )
    throw new Error(
      "grid split task port must provide resolveBinding and bindOperation",
    );
  gridSplitTaskPort = port;
}

/** Remove the host task port; used by host reconfiguration and tests. */
export function resetGridSplitTaskPort(): void {
  gridSplitTaskPort = undefined;
}

export interface GridSplitCapabilityInput {
  projectId: string;
  taskId: string;
  grid: GridSplitRequest;
}

function positiveInt(value: unknown, label: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value <= 0
  )
    throw new Error(`${label} 必须为大于 0 的整数。`);
  return value;
}

function nonNegativeInt(value: unknown, label: string): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    !Number.isInteger(value) ||
    value < 0
  )
    throw new Error(`${label} 必须为大于或等于 0 的整数。`);
  return value;
}

function marginInput(value: unknown): GridOuterMarginInput {
  if (typeof value === "number") return nonNegativeInt(value, "outerMarginPx");
  if (value && typeof value === "object") {
    const m = value as Record<string, unknown>;
    return {
      top: m.top === undefined ? 0 : nonNegativeInt(m.top, "outerMarginPx.top"),
      right:
        m.right === undefined
          ? 0
          : nonNegativeInt(m.right, "outerMarginPx.right"),
      bottom:
        m.bottom === undefined
          ? 0
          : nonNegativeInt(m.bottom, "outerMarginPx.bottom"),
      left:
        m.left === undefined ? 0 : nonNegativeInt(m.left, "outerMarginPx.left"),
    };
  }
  throw new Error("outerMarginPx 格式无效。");
}

function gutterInput(value: unknown): GridGutterInput {
  if (typeof value === "number") return nonNegativeInt(value, "gutterPx");
  if (value && typeof value === "object") {
    const g = value as Record<string, unknown>;
    return {
      x: g.x === undefined ? 0 : nonNegativeInt(g.x, "gutterPx.x"),
      y: g.y === undefined ? 0 : nonNegativeInt(g.y, "gutterPx.y"),
    };
  }
  throw new Error("gutterPx 格式无效。");
}

function parseGridSplitRequest(value: unknown): GridSplitRequest {
  if (!value || typeof value !== "object")
    throw new Error("宫格切分参数 grid 缺失。");
  const g = value as Record<string, unknown>;
  const request: GridSplitRequest = {
    width: positiveInt(g.width, "width"),
    height: positiveInt(g.height, "height"),
    rows: positiveInt(g.rows, "rows"),
    cols: positiveInt(g.cols, "cols"),
  };
  if (g.outerMarginPx !== undefined)
    request.outerMarginPx = marginInput(g.outerMarginPx);
  if (g.gutterPx !== undefined) request.gutterPx = gutterInput(g.gutterPx);
  if (g.derivedFromAssetId !== undefined) {
    if (
      typeof g.derivedFromAssetId !== "string" ||
      !g.derivedFromAssetId.trim()
    )
      throw new Error("derivedFromAssetId 必须为非空字符串。");
    request.derivedFromAssetId = g.derivedFromAssetId.trim();
  }
  if (g.maxCells !== undefined)
    request.maxCells = positiveInt(g.maxCells, "maxCells");
  return request;
}

/**
 * Capability input parser: task reference plus grid parameters.
 * The reference schema is strict, so its fields are parsed from a subset.
 */
export const gridSplitTaskReferenceParser: CapabilityParser = {
  parse(value: unknown): GridSplitCapabilityInput {
    const raw = (value && typeof value === "object" ? value : {}) as Record<
      string,
      unknown
    >;
    const reference = capabilityTaskReferenceSchema.parse({
      projectId: raw.projectId,
      taskId: raw.taskId,
    });
    return {
      projectId: reference.projectId,
      taskId: reference.taskId,
      grid: parseGridSplitRequest(raw.grid),
    };
  },
};

export const gridSplitCapabilityManifest = capabilityManifestSchema.parse({
  id: "image.grid-split",
  enabled: true,
  version: "1.0.0",
  title: "宫格切分",
  kind: "builtin",
  input: "image.grid-split.task-reference",
  output: "creation.task-id",
  requires: {
    permissions: ["asset:read", "asset:write"],
    modelTraits: [],
    resources: [],
  },
  adapters: [
    {
      id: "image.grid-split/local",
      kind: "local-algo",
      priority: 0,
      compat: "^1.6.0",
    },
  ],
  task: { progress: false, cancellable: true, resumable: false },
  lineage: { inputRoles: ["base"], relation: "derivedFrom" },
  uses: [],
  platforms: ["desktop", "web"],
  degrade:
    "需要宿主注入的宫格切分 Port（image-edit 公开入口 computeGridSplitCells）与任务 Port。",
  card: "docs/features/feat-035-image-mask-editing.md",
});

export const executeGridSplitCapability: CapabilityExecutor = async (
  input,
  context,
  adapter,
) => {
  context.signal?.throwIfAborted();
  const parsed = input as GridSplitCapabilityInput;
  if (!parsed || typeof parsed !== "object" || !parsed.grid)
    throw new CapabilityRegistryError("invalid_payload", "宫格切分输入无效。");
  const task = context.preparedTask;
  if (
    !task ||
    parsed.projectId !== context.projectId ||
    parsed.taskId !== task.id ||
    task.kind !== "image" ||
    task.status !== "queued" ||
    task.submissionState !== "intent"
  )
    throw new CapabilityRegistryError(
      "invalid_task_reference",
      "宫格切分任务引用不匹配，未提交。",
    );

  const planner = gridSplitPlanner;
  if (!planner)
    throw new CapabilityRegistryError(
      "grid_split_planner_not_configured",
      "宫格切分 Port 未注入，拒绝伪造结果。",
    );
  const taskPort = gridSplitTaskPort;
  if (!taskPort)
    throw new CapabilityRegistryError(
      "grid_split_task_port_not_configured",
      "宫格宿主任务 Port 未注入，拒绝提交。",
    );

  // Host authority: an ordinary image task (or any other operation) has no
  // grid-split binding and is rejected rather than forwarded to the execution end.
  const binding = taskPort.resolveBinding(task);
  if (!binding)
    throw new CapabilityRegistryError(
      "invalid_task_reference",
      "普通图片任务未绑定宫格切分操作，拒绝提交。",
    );
  if (
    binding.capabilityId !== gridSplitCapabilityManifest.id ||
    binding.version !== gridSplitCapabilityManifest.version ||
    binding.taskId !== task.id ||
    adapter.id !== `${gridSplitCapabilityManifest.id}/${binding.adapter}`
  )
    throw new CapabilityRegistryError(
      "invalid_task_reference",
      "宫格切分操作绑定与能力/版本/适配器不匹配，未提交。",
    );

  // Real planning: the injected planner validates grid math and returns
  // deterministic, non-overlapping crop cells with source lineage.
  const grid = parsed.grid;
  const plan = planner(structuredClone(grid));
  if (
    !plan ||
    plan.sourceWidth !== grid.width ||
    plan.sourceHeight !== grid.height ||
    plan.rows !== grid.rows ||
    plan.cols !== grid.cols ||
    plan.total !== grid.rows * grid.cols ||
    !Array.isArray(plan.cells) ||
    plan.cells.length !== plan.total
  )
    throw new CapabilityRegistryError(
      "grid_split_plan_invalid",
      "宫格切分计划与请求不一致，未提交。",
    );
  const seenIndexes = new Set<number>();
  for (const cell of plan.cells) {
    const crop = cell?.crop;
    if (
      !crop ||
      ![crop.x, crop.y, crop.width, crop.height].every(Number.isSafeInteger) ||
      crop.x < 0 ||
      crop.y < 0 ||
      crop.width <= 0 ||
      crop.height <= 0 ||
      crop.x + crop.width > grid.width ||
      crop.y + crop.height > grid.height ||
      !Array.isArray(crop.regionIds)
    )
      throw new CapabilityRegistryError(
        "grid_split_plan_invalid",
        "宫格切分计划缺少有效裁切矩形，未提交。",
      );
    const { index, row, col, lineage } = cell;
    if (
      !Number.isSafeInteger(index) ||
      index < 1 ||
      index > plan.total ||
      seenIndexes.has(index) ||
      row !== Math.floor((index - 1) / grid.cols) ||
      col !== (index - 1) % grid.cols ||
      lineage?.gridIndex !== index ||
      lineage.label !== cell.label ||
      lineage.derivedFromAssetId !== grid.derivedFromAssetId ||
      (lineage.derivedFrom !== undefined &&
        lineage.derivedFrom !== grid.derivedFromAssetId) ||
      lineage.gridShape?.rows !== grid.rows ||
      lineage.gridShape.cols !== grid.cols ||
      lineage.gridShape.total !== plan.total
    )
      throw new CapabilityRegistryError(
        "grid_split_plan_invalid",
        "宫格切分计划的来源、格序或格形与请求不一致，未提交。",
      );
    seenIndexes.add(index);
  }

  const operation: GridSplitOperationRecord = {
    capabilityId: gridSplitCapabilityManifest.id,
    version: gridSplitCapabilityManifest.version,
    adapter: binding.adapter,
    taskId: task.id,
    request: parsed.grid,
    plan,
  };
  const boundTask = taskPort.bindOperation(task, operation);
  if (
    boundTask.id !== task.id ||
    !boundTask.gridSplit ||
    boundTask.gridSplit.plan !== plan
  )
    throw new CapabilityRegistryError(
      "grid_split_binding_lost",
      "宿主未保留宫格切分计划，拒绝提交。",
    );

  context.signal?.throwIfAborted();
  const submitted = await context.tasks.submit(parsed.projectId, boundTask);
  if (submitted.id !== task.id)
    throw new CapabilityRegistryError(
      "invalid_task_identity",
      "宫格切分任务身份已变化。",
    );
  return submitted.id;
};
