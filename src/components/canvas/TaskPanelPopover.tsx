import {
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { isTauri } from "@tauri-apps/api/core";
import TaskDetail from "./TaskDetail";
import UiIcon from "../UiIcon";
import { TASK_FILTERS, type TaskOverview } from "../taskOverview";
import type {
  CreationTask,
  CreationTaskStatus,
} from "../../features/creation/index.ts";

export type PrototypeTask = {
  id: string;
  status: CreationTaskStatus | "completed" | "running";
  date?: string;
  duration?: string;
  statusLabel?: string;
  image: string;
  previewOnLoad?: boolean;
  task?: CreationTask;
};

export function TaskPanelPopover({
  demo = false,
  overview,
  onOverviewChange,
  expanded,
  setExpanded,
  visibleTasks,
  selectedTask,
  tasks,
  setSelectedTask,
  onOpenTasks,
  onCancelTask,
  onRetryTask,
  onDismiss,
}: {
  demo?: boolean;
  overview: TaskOverview;
  onOverviewChange?: (overview: TaskOverview) => void;
  expanded: boolean;
  setExpanded: (value: boolean) => void;
  visibleTasks: PrototypeTask[];
  selectedTask: PrototypeTask | null;
  tasks?: readonly CreationTask[];
  setSelectedTask: Dispatch<SetStateAction<PrototypeTask | null>>;
  onOpenTasks?: (placement?: "canvas") => void;
  onCancelTask?: (taskId: string) => void;
  onRetryTask?: (taskId: string) => void;
  onDismiss: () => void;
}) {
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const openInWorkbench = !demo && isTauri() ? onOpenTasks : undefined;
  const { filter, query } = overview;
  const [page, setPage] = useState(1);
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const update = () => {
      const container = panel.parentElement;
      const trigger =
        container?.querySelector<HTMLButtonElement>(".task-button");
      if (!container || !trigger) return;
      const anchor = trigger.getBoundingClientRect();
      const origin = container.getBoundingClientRect();
      panel.style.top = `${anchor.bottom - origin.top - container.clientTop + 8}px`;
      panel.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - panel.offsetWidth - 8)) - origin.left - container.clientLeft}px`;
      const gap = parseFloat(getComputedStyle(panel).paddingBottom);
      const available = Math.max(
        0,
        window.innerHeight - panel.getBoundingClientRect().top - gap,
      );
      panel.style.setProperty(
        "--task-panel-available-height",
        `${available}px`,
      );
    };
    update();
    const observer = new ResizeObserver(update);
    const hud = panel.closest(".canvas-hud");
    if (hud) observer.observe(hud);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);
  const pageSize = 12;
  const pageCount = Math.ceil(visibleTasks.length / pageSize);
  const currentPage = Math.max(1, Math.min(page, pageCount));
  const start = (currentPage - 1) * pageSize;
  return (
    <section
      ref={panelRef}
      className={expanded ? "task-panel is-expanded" : "task-panel"}
      aria-label="任务列表"
      data-pencil-node={
        openInWorkbench ? "j1zGwg" : expanded ? "k9VIw" : "YOARo"
      }
      data-name="Runtime / Tasks"
    >
      <div className="task-panel-heading" data-name="标题">
        <span>{demo ? "任务状态 · 本地演示" : "任务状态"}</span>
        <button
          className="task-panel-close"
          type="button"
          aria-label="关闭任务列表"
          onClick={onDismiss}
        >
          <UiIcon name="close" size={16} />
        </button>
      </div>
      <label className="task-panel-search">
        <UiIcon name="search" size={12} />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            onOverviewChange?.({ ...overview, query: event.target.value });
            setPage(1);
            setSelectedTask(null);
          }}
          placeholder="搜索任务"
          aria-label="搜索任务"
          spellCheck={false}
        />
      </label>
      <div className="task-panel-tabs" data-name="任务栏选择">
        {TASK_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            className={"task-tab " + (filter === value ? "active" : "")}
            aria-pressed={filter === value}
            onClick={() => {
              setSelectedTask(null);
              onOverviewChange?.({ ...overview, filter: value });
              setPage(1);
            }}
          >
            {value}
          </button>
        ))}
      </div>
      {visibleTasks.length > 0 ? (
        <div
          className="task-grid"
          data-pencil-node="gt0uJ"
          data-name="如果有生成出来的图片展示"
        >
          {(expanded
            ? visibleTasks.slice(start, start + pageSize)
            : visibleTasks.slice(-4)
          ).map((task) => (
            <button
              key={task.id}
              type="button"
              className={`task-card ${task.status === "running" ? "is-running" : ""} ${task.previewOnLoad ? "is-previewed" : ""}`}
              aria-label={
                task.task
                  ? `查看任务 ${task.id}`
                  : task.status === "running"
                    ? "查看正在生成中的演示任务"
                    : `查看演示任务 ${task.date}`
              }
              aria-expanded={
                openInWorkbench ? undefined : selectedTask?.id === task.id
              }
              data-kk-action="tasks.open-detail"
              onClick={(event) => {
                onOverviewChange?.({ ...overview, taskId: task.id });
                if (task.task && openInWorkbench) {
                  onDismiss();
                  openInWorkbench("canvas");
                  return;
                }
                detailTrigger.current = event.currentTarget;
                setSelectedTask(selectedTask?.id === task.id ? null : task);
              }}
              title={
                task.task
                  ? `${task.statusLabel} · ${task.task.providerName ?? "连接未绑定"}`
                  : "本地演示任务 · 不会上传或保存到服务器"
              }
            >
              <span className="task-card-thumb">
                <img
                  className="task-card-image"
                  src={task.image}
                  width={10}
                  height={10}
                  alt=""
                  draggable={false}
                />
                {task.previewOnLoad && (
                  <span className="task-card-preview">点击查看</span>
                )}
              </span>
              <span className="task-card-info">
                {task.task || task.status === "running" ? (
                  <span className="task-card-status">{task.statusLabel}</span>
                ) : (
                  <>
                    <span className="task-card-title">{task.date}</span>
                    <span className="task-card-status">{task.duration}</span>
                  </>
                )}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="task-filter-empty" role="status">
          {query.trim()
            ? "没有匹配的任务"
            : filter === "全部"
              ? "暂无任务"
              : `暂无${filter}任务`}
        </div>
      )}
      {expanded && pageCount > 1 && (
        <nav className="task-history-pagination" aria-label="任务历史分页">
          <button
            type="button"
            className="kk-button kk-button--secondary"
            disabled={currentPage === 1}
            title={currentPage === 1 ? "已是第一页" : "上一页"}
            data-kk-action="task-page-prev"
            onClick={() => {
              setSelectedTask(null);
              setPage(currentPage - 1);
            }}
          >
            上一页
          </button>
          <span aria-live="polite">
            第 {currentPage} / {pageCount} 页
          </span>
          <button
            type="button"
            className="kk-button kk-button--secondary"
            disabled={currentPage === pageCount}
            title={currentPage === pageCount ? "已是最后一页" : "下一页"}
            data-kk-action="task-page-next"
            onClick={() => {
              setSelectedTask(null);
              setPage(currentPage + 1);
            }}
          >
            下一页
          </button>
        </nav>
      )}
      {selectedTask && (
        <TaskDetail
          selectedTask={selectedTask}
          tasks={tasks}
          onCancelTask={onCancelTask}
          onRetryTask={onRetryTask}
          onClose={() => setSelectedTask(null)}
          trigger={detailTrigger}
        />
      )}
      <div className="task-panel-actions">
        <button
          type="button"
          className="task-workbench-link"
          aria-pressed={expanded}
          onClick={() => {
            setSelectedTask(null);
            setPage(1);
            setExpanded(!expanded);
          }}
        >
          {expanded ? "收起批次列表" : "展开批次列表"}
        </button>
        {onOpenTasks && (
          <button
            type="button"
            className="task-workbench-link"
            onClick={() => {
              onDismiss();
              onOpenTasks();
            }}
          >
            打开任务工作台
          </button>
        )}
      </div>
    </section>
  );
}
