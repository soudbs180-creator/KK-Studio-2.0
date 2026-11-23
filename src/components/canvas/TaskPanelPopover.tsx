import {
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import TaskDetail from "./TaskDetail";
import UiIcon from "../UiIcon";
import type {
  CreationTask,
  CreationTaskStatus,
} from "../../features/creation/index.ts";

export type TaskFilter = "全部" | "执行中" | "未完成" | "失败";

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
  tab,
  setTab,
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
  tab: TaskFilter;
  setTab: Dispatch<SetStateAction<TaskFilter>>;
  visibleTasks: PrototypeTask[];
  selectedTask: PrototypeTask | null;
  tasks?: readonly CreationTask[];
  setSelectedTask: Dispatch<SetStateAction<PrototypeTask | null>>;
  onOpenTasks?: () => void;
  onCancelTask?: (taskId: string) => void;
  onRetryTask?: (taskId: string) => void;
  onDismiss: () => void;
}) {
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [query, setQuery] = useState("");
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
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const searchedTasks = normalizedQuery
    ? visibleTasks.filter((task) => {
        const searchable = [
          task.id,
          task.status,
          task.statusLabel,
          task.date,
          task.duration,
          task.task?.prompt,
          task.task?.model,
          task.task?.kind,
          task.task?.providerName,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase();
        return searchable.includes(normalizedQuery);
      })
    : visibleTasks;
  const pageSize = 12;
  const pageCount = Math.ceil(searchedTasks.length / pageSize);
  const currentPage = Math.max(1, Math.min(page, pageCount));
  const start = (currentPage - 1) * pageSize;
  return (
    <section
      ref={panelRef}
      className="task-panel"
      aria-label="任务列表"
      data-node-id="437:64052"
      data-name="Runtime / Tasks"
    >
      <div
        className="task-panel-heading"
        data-node-id="398:25710"
        data-name="标题"
      >
        <span data-node-id="398:25592">
          {demo ? "任务状态 · 本地演示" : "任务状态"}
        </span>
        <button
          className="task-panel-close"
          type="button"
          aria-label="关闭任务列表"
          onClick={onDismiss}
          data-figma-node="1164:16172"
        >
          <UiIcon name="close" size={16} />
        </button>
      </div>
      <label className="task-panel-search" data-node-id="1763:367">
        <UiIcon name="search" size={12} />
        <input
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
            setSelectedTask(null);
          }}
          placeholder="搜索任务"
          aria-label="搜索任务"
          spellCheck={false}
        />
      </label>
      <div
        className="task-panel-tabs"
        data-node-id="398:25690"
        data-name="任务栏选择"
      >
        {(["全部", "执行中", "未完成", "失败"] as TaskFilter[]).map((value) => (
          <button
            key={value}
            type="button"
            className={"task-tab " + (tab === value ? "active" : "")}
            aria-pressed={tab === value}
            onClick={() => {
              setSelectedTask(null);
              setTab(value);
              setPage(1);
            }}
          >
            {value}
          </button>
        ))}
      </div>
      {searchedTasks.length > 0 ? (
        <div
          className="task-grid"
          data-node-id="398:25593"
          data-name="如果有生成出来的图片展示"
        >
          {searchedTasks.slice(start, start + pageSize).map((task) => (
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
              aria-expanded={selectedTask?.id === task.id}
              onClick={(event) => {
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
          {normalizedQuery ? "没有匹配的任务" : `暂无${tab}任务`}
        </div>
      )}
      {pageCount > 1 && (
        <nav className="task-history-pagination" aria-label="任务历史分页">
          <button
            type="button"
            className="kk-button kk-button--secondary"
            disabled={currentPage === 1}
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
      {onOpenTasks && (
        <p className="task-panel-hint">点击卡片查看详情 · 失败后可重试</p>
      )}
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
    </section>
  );
}
