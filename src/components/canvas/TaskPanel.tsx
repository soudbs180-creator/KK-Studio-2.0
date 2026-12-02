import { useCallback, useRef, useState, type ReactNode } from "react";
import UiIcon from "../UiIcon";
import { useDismissible } from "../useDismissible";
import type { CreationTask } from "../../features/creation/index.ts";
import { TaskPanelPopover, type PrototypeTask } from "./TaskPanelPopover";
import {
  DEFAULT_TASK_OVERVIEW,
  matchesTaskFilter,
  matchesTaskQuery,
  type TaskOverview,
} from "../taskOverview";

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
  overview = DEFAULT_TASK_OVERVIEW,
  onOverviewChange,
  tasks = [],
  onCancelTask,
  onRetryTask,
  compactBadge = false,
  projectStatus,
}: {
  onConfigure: () => void;
  onOpenTasks?: (placement?: "canvas") => void;
  overview?: TaskOverview;
  onOverviewChange?: (overview: TaskOverview) => void;
  tasks?: CreationTask[];
  onCancelTask?: (taskId: string) => void;
  onRetryTask?: (taskId: string) => void;
  compactBadge?: boolean;
  projectStatus?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [selectedTask, setSelectedTask] = useState<PrototypeTask | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const dismiss = useCallback(() => {
    setOpen(false);
    setExpanded(false);
    setSelectedTask(null);
    ref.current
      ?.querySelector<HTMLButtonElement>(".task-button")
      ?.focus({ preventScroll: true });
  }, []);
  useDismissible(open, ref, dismiss);
  const displayTasks = tasks.map(liveTaskCard);
  const visibleTasks = displayTasks.filter(
    (card) =>
      card.task &&
      matchesTaskFilter(card.task.status, overview.filter) &&
      matchesTaskQuery(card.task, card.statusLabel ?? "", overview.query),
  );
  const currentSelected = selectedTask
    ? (displayTasks.find((task) => task.id === selectedTask.id) ?? null)
    : null;

  return (
    <div
      className="task-list-wrapper"
      data-compact-badge={compactBadge || undefined}
      data-pencil-node={compactBadge ? "z9RB4A" : undefined}
      ref={ref}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <button
        className="task-button"
        data-kk-action="canvas.open-task-panel"
        onClick={() => (open ? dismiss() : setOpen(true))}
        aria-expanded={open}
        aria-label="打开任务列表"
      >
        <UiIcon name="clipboard-list" size={20} />
        {!compactBadge && (
          <span>任务列表{tasks.length > 0 ? ` (${tasks.length})` : ""}</span>
        )}
      </button>
      {compactBadge && projectStatus && (
        <div className="canvas-hud-actions">{projectStatus}</div>
      )}
      {open && (
        <TaskPanelPopover
          overview={overview}
          onOverviewChange={onOverviewChange}
          expanded={expanded}
          setExpanded={setExpanded}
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
