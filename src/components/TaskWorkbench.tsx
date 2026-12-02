import { useMemo, useState } from "react";
import { isFeatureEntryEnabled } from "../app/featureFlags.ts";
import type { ReviewComment } from "../domain/reviewWorkflow";
import type { CreationProject } from "../features/creation/index.ts";
import { requiredApprovalGates } from "../domain/agentWorkflow";
import TaskWorkbenchContent, {
  outputsFor,
  statusLabel,
} from "./TaskWorkbenchContent";
import type { StagePlanActions } from "./TaskWorkbenchStages";
import {
  resolveWorkbenchTab,
  visibleWorkbenchTabs,
  WORKBENCH_TAB_LABELS,
  type WorkbenchTab,
} from "./TaskWorkbenchVisibility";
import UiIcon from "./UiIcon";
import { Button, Badge } from "./ui";
import TaskStatusGroup, { taskStatusCopy } from "./TaskStatusGroup";
import {
  matchesTaskFilter,
  matchesTaskQuery,
  TASK_FILTERS,
  type TaskOverview,
} from "./taskOverview";
import ProjectVisualInputs, {
  type ProjectVisualInputActions,
} from "./ProjectVisualInputs";

export default function TaskWorkbench({
  project,
  onClose,
  onConfigure,
  onCancelTask,
  onPauseTask,
  canPauseTask,
  onResumeTask,
  onRetryTask,
  onRetryOutput,
  overview,
  onOverviewChange,
  onQueryTask,
  onCommentsChange,
  onStageDecision,
  onExecuteStage,
  onCancelStage,
  onRetryStage,
  onRequestPlanApproval,
  stageWriteDisabledReason,
  visualInputActions,
}: {
  project?: CreationProject;
  onClose: () => void;
  onConfigure: () => void;
  onCancelTask: (taskId: string) => void;
  onPauseTask: (taskId: string) => void;
  canPauseTask: (taskId: string) => boolean;
  onResumeTask: (taskId: string) => void;
  onRetryTask: (taskId: string) => void;
  onRetryOutput: (taskId: string, outputIndex: number) => void;
  overview: TaskOverview;
  onOverviewChange: (overview: TaskOverview) => void;
  onQueryTask?: (taskId: string) => Promise<void>;
  onCommentsChange: (comments: ReviewComment[]) => void;
  visualInputActions?: ProjectVisualInputActions;
} & StagePlanActions) {
  const [tab, setTab] = useState<WorkbenchTab>(
    overview.taskId ? "generate" : "queue",
  );
  const [visualInputsOpen, setVisualInputsOpen] = useState(false);
  const [preferredPlanId, setPreferredPlanId] = useState("");
  const allTasks = project?.tasks ?? [];
  const comments = project?.reviewComments ?? [];
  const reviewQueue = comments.filter((entry) => entry.reviewTaskId);
  const tasks = allTasks.filter(
    (task) =>
      matchesTaskFilter(task.status, overview.filter) &&
      matchesTaskQuery(task, statusLabel(task), overview.query),
  );
  const selected =
    tasks.find((task) => task.id === overview.taskId) ?? tasks.at(-1);
  const tabs = useMemo(() => visibleWorkbenchTabs(), []);
  const activeTab = resolveWorkbenchTab(tab);
  const kvisEnabled = isFeatureEntryEnabled("tasks/visual-inputs");
  const gates = useMemo(
    () =>
      selected
        ? requiredApprovalGates({
            privacyMode: selected.privacyMode,
            requestedOutputs: selected.requestedOutputs,
            providerBaseUrl: selected.providerBaseUrl,
          })
        : [],
    [selected],
  );
  return (
    <section
      className="task-workbench"
      data-testid="task-workbench"
      data-pencil-node="plYPI"
    >
      <header className="task-workbench-header" data-pencil-node="l9BMu">
        <div>
          <h2>任务工作台</h2>
          {project && <p>{project.name}</p>}
        </div>
        <button
          type="button"
          className="task-workbench-close kk-button kk-button--tertiary"
          aria-label="关闭任务工作台"
          data-kk-action="tasks.close-workbench"
          onClick={onClose}
        >
          <UiIcon name="close" size={16} />
        </button>
      </header>
      <TaskStatusGroup />
      <div className="task-workbench-layout">
        <aside
          className="task-queue"
          aria-label="任务队列"
          data-pencil-node="YOARo"
        >
          <div className="task-queue-heading">
            <span>任务队列</span>
            <strong>{tasks.length}</strong>
          </div>
          {allTasks.length > 0 && (
            <div className="task-workbench-find">
              <input
                type="search"
                aria-label="搜索任务"
                placeholder="搜索任务"
                value={overview.query}
                onChange={(event) =>
                  onOverviewChange({ ...overview, query: event.target.value })
                }
              />
              <select
                aria-label="任务状态"
                value={overview.filter}
                onChange={(event) => {
                  const filter = TASK_FILTERS.find(
                    (item) => item === event.target.value,
                  );
                  if (filter) onOverviewChange({ ...overview, filter });
                }}
              >
                {TASK_FILTERS.map((filter) => (
                  <option key={filter}>{filter}</option>
                ))}
              </select>
            </div>
          )}
          {tasks.length ? (
            tasks.map((task) => (
              <button
                type="button"
                key={task.id}
                className={`task-queue-item ${selected?.id === task.id ? "is-selected" : ""}`}
                aria-pressed={selected?.id === task.id}
                onClick={() =>
                  onOverviewChange({ ...overview, taskId: task.id })
                }
              >
                <span>{task.model || "未选模型"}</span>
                <Badge
                  height="16px"
                  variant={taskStatusCopy(task.status).variant}
                >
                  {statusLabel(task)}
                </Badge>
              </button>
            ))
          ) : (
            <p className="task-queue-empty">
              {allTasks.length
                ? "没有匹配的任务"
                : "暂无任务。连接模型后可从画布提交。"}
            </p>
          )}
          {!allTasks.length && activeTab !== "plan" && (
            <Button
              type="button"
              heightTier="40px"
              variant="primary"
              className="primary-button"
              onClick={onConfigure}
            >
              配置模型连接
            </Button>
          )}
          {reviewQueue.length > 0 && (
            <div className="task-review-queue">
              <h3>审核返工</h3>
              {reviewQueue.map((entry) => (
                <button
                  type="button"
                  key={entry.id}
                  onClick={() => {
                    onOverviewChange({
                      taskId: entry.sourceTaskId,
                      filter: "全部",
                      query: "",
                    });
                    setTab(
                      isFeatureEntryEnabled("tasks/export")
                        ? "export"
                        : "review",
                    );
                  }}
                >
                  <strong>
                    {entry.status === "done" ? "已完成" : "待处理"} ·{" "}
                    {entry.assignee}
                  </strong>
                  <span>{entry.content}</span>
                </button>
              ))}
            </div>
          )}
        </aside>
        <div className="task-workbench-main" data-pencil-node="Zbjui">
          <nav
            className="task-workbench-tabs"
            role="tablist"
            aria-label="任务阶段"
          >
            <div className="task-workbench-tab-options">
              {tabs.map((value) => (
                <button
                  type="button"
                  role="tab"
                  key={value}
                  aria-selected={activeTab === value}
                  className={activeTab === value ? "is-active" : ""}
                  onClick={() => setTab(value)}
                >
                  {WORKBENCH_TAB_LABELS[value]}
                </button>
              ))}
            </div>
          </nav>
          {activeTab === "plan" &&
            kvisEnabled &&
            project &&
            visualInputActions && (
              <div className="visual-inputs-entry">
                <Button
                  type="button"
                  variant="secondary"
                  heightTier="40px"
                  disabled={Boolean(stageWriteDisabledReason)}
                  onClick={() => setVisualInputsOpen(true)}
                >
                  产品档案与参考图
                </Button>
              </div>
            )}
          <TaskWorkbenchContent
            key={preferredPlanId}
            preferredPlanId={preferredPlanId}
            selected={selected}
            outputs={selected ? outputsFor(selected) : []}
            tab={activeTab}
            onPauseTask={onPauseTask}
            canPauseTask={canPauseTask}
            onCancelTask={onCancelTask}
            onResumeTask={onResumeTask}
            onRetryTask={onRetryTask}
            onRetryOutput={onRetryOutput}
            onQueryTask={onQueryTask}
            gates={gates}
            comments={comments}
            onCommentsChange={onCommentsChange}
            project={project}
            onStageDecision={onStageDecision}
            onExecuteStage={onExecuteStage}
            onCancelStage={onCancelStage}
            onRetryStage={onRetryStage}
            onRequestPlanApproval={onRequestPlanApproval}
            stageWriteDisabledReason={stageWriteDisabledReason}
          />
        </div>
      </div>
      {kvisEnabled && visualInputsOpen && project && visualInputActions && (
        <ProjectVisualInputs
          key={`${project.id}:${project.activeChatId}`}
          project={project}
          actions={visualInputActions}
          onClose={() => setVisualInputsOpen(false)}
          onDraft={(planId) => {
            setPreferredPlanId(planId);
            setVisualInputsOpen(false);
          }}
        />
      )}
    </section>
  );
}
