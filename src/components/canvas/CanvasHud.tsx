import type { ReactNode } from "react";
import { isTauri } from "@tauri-apps/api/core";
import UiIcon from "../UiIcon";
import TaskPanel from "./TaskPanel";
import type { TaskOverview } from "../taskOverview";
import type { CreationTask } from "../../features/creation/index.ts";
import "../../styles/canvas-hud.css";

/** Screen-space controls wrap together when the usable canvas becomes narrow. */
export default function CanvasHud({
  projectStatus,
  teamActions,
  chatOpen,
  onChat,
  onConfigure,
  onOpenTasks,
  taskOverview,
  onTaskOverviewChange,
  tasks,
  onCancelTask,
  onRetryTask,
  viewMode: controlledViewMode,
  onViewModeChange,
  children,
}: {
  projectStatus?: ReactNode;
  teamActions?: ReactNode;
  chatOpen: boolean;
  onChat: () => void;
  onConfigure: () => void;
  onOpenTasks?: (placement?: "canvas") => void;
  taskOverview?: TaskOverview;
  onTaskOverviewChange?: (overview: TaskOverview) => void;
  tasks?: CreationTask[];
  onCancelTask?: (taskId: string) => void;
  onRetryTask?: (taskId: string) => void;
  viewMode?: "canvas" | "browser";
  onViewModeChange?: (mode: "canvas" | "browser") => void;
  children: ReactNode;
}) {
  const viewMode = controlledViewMode ?? "canvas";
  const native = isTauri();

  return (
    <div
      className="canvas-hud"
      data-pencil-node="foRa2"
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
    >
      <div className="canvas-hud-left">
        <div
          className="canvas-view-mode-toggle"
          role="radiogroup"
          aria-label="视图切换"
          data-pencil-node="foRa2"
        >
          <button
            type="button"
            role="radio"
            aria-label="画布"
            title="画布"
            aria-checked={viewMode === "canvas"}
            className={`canvas-view-mode-btn ${viewMode === "canvas" ? "active" : ""}`}
            onClick={() => onViewModeChange?.("canvas")}
          >
            <img src="/design/figma/canvas-view.svg" alt="" />
            {viewMode !== "canvas" && <span>画布</span>}
          </button>
          <button
            type="button"
            role="radio"
            aria-label="浏览器"
            title={onViewModeChange ? "浏览器" : "浏览器视图暂不可用"}
            disabled={!onViewModeChange}
            aria-checked={viewMode === "browser"}
            className={`canvas-view-mode-btn ${viewMode === "browser" ? "active" : ""}`}
            onClick={() => onViewModeChange?.("browser")}
          >
            <img src="/design/figma/browser-view.svg" alt="" />
            {viewMode !== "browser" && <span>浏览器</span>}
          </button>
        </div>
        <TaskPanel
          onConfigure={onConfigure}
          onOpenTasks={onOpenTasks}
          overview={taskOverview}
          onOverviewChange={onTaskOverviewChange}
          tasks={tasks}
          onCancelTask={onCancelTask}
          onRetryTask={onRetryTask}
          compactBadge={native}
          projectStatus={native ? projectStatus : undefined}
        />
        {!native && <div className="canvas-hud-actions">{projectStatus}</div>}
      </div>
      <div className="canvas-hud-right">
        {children}
        <button
          className={`chat-reopen ${chatOpen ? "only-narrow" : ""}`}
          aria-label="打开对话"
          title="打开对话"
          onClick={onChat}
        >
          <UiIcon name="message-square" size={28} />
        </button>
      </div>
      {teamActions && (
        <div
          className="canvas-hud-team-actions"
          role="group"
          aria-label="团队操作"
        >
          {teamActions}
        </div>
      )}
    </div>
  );
}
