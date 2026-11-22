import { useCallback, useRef, useState } from "react";
import UiIcon from "../UiIcon";
import { useDismissible } from "../useDismissible";
import type { CreationTask } from "../../features/creation/index.ts";
import {
  TaskPanelPopover,
  type PrototypeTask,
  type TaskFilter,
} from "./TaskPanelPopover";

function tasksForFilter(
  tasks: PrototypeTask[],
  filter: TaskFilter,
): PrototypeTask[] {
  if (filter === "全部") return tasks;
  if (filter === "执行中")
    return tasks.filter(
      (task) => task.status === "running" || task.status === "queued",
    );
  if (filter === "未完成")
    return tasks.filter(
      (task) => task.status !== "completed" && task.status !== "succeeded",
    );
  return tasks.filter(
    (task) =>
      task.status === "failed" ||
      task.status === "offline" ||
      task.status === "interrupted" ||
      task.status === "unknown",
  );
}

function liveTaskCard(task: CreationTask): PrototypeTask {
  const statusLabel =
    task.status === "running"
      ? "正在生成中"
      : task.status === "queued"
        ? task.error?.includes("暂停")
          ? "已暂停"
          : "排队中"
        : task.status === "partial"
          ? `${task.completedOutputs}/${task.requestedOutputs} 张已完成`
          : task.status === "succeeded"
            ? "已完成"
            : task.status === "unknown"
              ? "受理状态不明 · 需核对"
              : task.status === "cancelled"
                ? "已取消"
                : task.status === "offline"
                  ? "网络断开"
                  : task.status === "interrupted"
                    ? "上次未完成"
                    : "失败";
  return {
    id: task.id,
    status: task.status,
    statusLabel,
    image:
      task.status === "running" || task.status === "queued"
        ? "/design/figma/task-placeholder-running.png"
        : "/design/figma/task-placeholder-complete.png",
    task,
  };
}

export default function TaskPanel({
  onOpenTasks,
  tasks = [],
  onCancelTask,
  onRetryTask,
}: {
  onConfigure: () => void;
  onOpenTasks?: () => void;
  tasks?: CreationTask[];
  onCancelTask?: (taskId: string) => void;
  onRetryTask?: (taskId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TaskFilter>("全部");
  const [selectedTask, setSelectedTask] = useState<PrototypeTask | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = useCallback(() => {
    setOpen(false);
    setSelectedTask(null);
    ref.current
      ?.querySelector<HTMLButtonElement>(".task-button")
      ?.focus({ preventScroll: true });
  }, []);
  useDismissible(open, ref, dismiss);
  const displayTasks = tasks.map(liveTaskCard);
  const visibleTasks = tasksForFilter(displayTasks, tab);
  const currentSelected = selectedTask
    ? (displayTasks.find((task) => task.id === selectedTask.id) ?? null)
    : null;

  return (
    <div
      className="task-list-wrapper"
      ref={ref}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <button
        className="task-button"
        onClick={() => (open ? dismiss() : setOpen(true))}
        aria-expanded={open}
        aria-label="打开任务列表"
      >
        <UiIcon name="clipboard-list" size={20} />
        <span>任务列表</span>
      </button>
      {open && (
        <TaskPanelPopover
          tab={tab}
          setTab={setTab}
          visibleTasks={visibleTasks}
          selectedTask={currentSelected}
          tasks={tasks}
          setSelectedTask={setSelectedTask}
          onOpenTasks={onOpenTasks}
          onCancelTask={onCancelTask}
          onRetryTask={onRetryTask}
          onDismiss={dismiss}
        />
      )}
    </div>
  );
}
