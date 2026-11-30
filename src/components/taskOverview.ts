import type {
  CreationTask,
  CreationTaskStatus,
} from "../features/creation/index.ts";

export const TASK_FILTERS = ["全部", "执行中", "已完成", "异常"] as const;
export type TaskFilter = (typeof TASK_FILTERS)[number];
export type TaskOverview = {
  filter: TaskFilter;
  query: string;
  taskId?: string;
};
export const DEFAULT_TASK_OVERVIEW: TaskOverview = {
  filter: "全部",
  query: "",
};

export function matchesTaskFilter(
  status: CreationTaskStatus,
  filter: TaskFilter,
) {
  if (filter === "全部") return true;
  if (filter === "执行中") return status === "running" || status === "queued";
  if (filter === "已完成") return status === "succeeded";
  return [
    "failed",
    "partial",
    "offline",
    "interrupted",
    "unknown",
    "cancelled",
  ].includes(status);
}

export function matchesTaskQuery(
  task: CreationTask,
  status: string,
  query: string,
) {
  return [
    task.id,
    task.prompt,
    task.model,
    task.kind,
    task.providerName,
    task.status,
    status,
  ]
    .join(" ")
    .toLocaleLowerCase()
    .includes(query.trim().toLocaleLowerCase());
}
