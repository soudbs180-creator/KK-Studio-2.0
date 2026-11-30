import type { CreationTask } from "@kk-studio/creation-contracts";
import { taskLabels } from "./Status.tsx";

export const taskGroups = ["全部", "执行中", "已完成", "异常"] as const;
export type TaskGroup = (typeof taskGroups)[number];
export function matchesTask(
  task: CreationTask,
  query: string,
  group: TaskGroup,
) {
  const active = task.status === "queued" || task.status === "running";
  const completed = task.status === "succeeded";
  const matchesGroup =
    group === "全部" ||
    (group === "执行中" && active) ||
    (group === "已完成" && completed) ||
    (group === "异常" && !active && !completed);
  return (
    matchesGroup &&
    [task.id, task.prompt, task.model, taskLabels[task.status]]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase())
  );
}
