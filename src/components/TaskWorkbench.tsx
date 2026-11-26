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
  type WorkbenchTab,
} from "./TaskWorkbenchVisibility";
import UiIcon from "./UiIcon";
import { Button, Badge } from "./ui";

const TAB_LABELS: Record<WorkbenchTab, string> = {
  queue: "Queue",
  prompt: "Prompt",
  generate: "Generate",
  review: "Review",
  export: "Export",
  plan: "Plan",
};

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
  onCommentsChange,
  onStageDecision,
  onExecuteStage,
  onCancelStage,
  onRetryStage,
  onRequestPlanApproval,
  stageWriteDisabledReason,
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
  onCommentsChange: (comments: ReviewComment[]) => void;
} & StagePlanActions) {
  const [tab, setTab] = useState<WorkbenchTab>("queue");
  const [selectedId, setSelectedId] = useState(project?.tasks.at(-1)?.id ?? "");
  const tasks = project?.tasks ?? [];
  const selected = tasks.find((task) => task.id === selectedId) ?? tasks.at(-1);
  const outputs = selected ? outputsFor(selected) : [];
  const tabs = useMemo(() => visibleWorkbenchTabs(), []);
  const activeTab = resolveWorkbenchTab(tab);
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
      data-pencil-node="j1zGwg"
    >
      <header className="task-workbench-header" data-pencil-node="ecq9a">
        <div>
          <span className="task-workbench-eyebrow">批次输出与阶段审批</span>
          <h2>任务工作台</h2>
          <p>{project?.name ?? "尚未选择项目"} · 队列、批量结果与来源检查</p>
        </div>
        <button
          type="button"
          className="task-workbench-close kk-button kk-button--tertiary"
          aria-label="关闭任务工作台"
          onClick={onClose}
        >
          <UiIcon name="close" />
        </button>
      </header>
      <div className="task-workbench-layout">
        <aside className="task-queue" aria-label="任务队列" data-pencil-node="YOARo">
          <div className="task-queue-heading">
            <span>任务队列</span>
            <strong>{tasks.length}</strong>
          </div>
          {tasks.length ? (
            tasks.map((task) => (
              <button
                type="button"
                key={task.id}
                className={`task-queue-item ${selected?.id === task.id ? "is-selected" : ""}`}
                aria-pressed={selected?.id === task.id}
                onClick={() => setSelectedId(task.id)}
              >
                <span>{task.model || "未选模型"}</span>
                <Badge height="16px" variant="neutral">
                  {statusLabel(task)}
                </Badge>
              </button>
            ))
          ) : (
            <p className="task-queue-empty">
              暂无任务。连接模型后可从画布提交。
            </p>
          )}
          {!tasks.length && activeTab !== "plan" && (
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
          {(project?.reviewComments ?? []).some(
            (entry) => entry.reviewTaskId,
          ) && (
            <div className="task-review-queue">
              <h3>Review Tasks</h3>
              {project?.reviewComments
                ?.filter((entry) => entry.reviewTaskId)
                .map((entry) => (
                  <button
                    type="button"
                    key={entry.id}
                    onClick={() => {
                      setSelectedId(entry.sourceTaskId);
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
        <div className="task-workbench-main">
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
                  {TAB_LABELS[value]}
                </button>
              ))}
            </div>
          </nav>
          <TaskWorkbenchContent
            selected={selected}
            outputs={outputs}
            tab={activeTab}
            onPauseTask={onPauseTask}
            canPauseTask={canPauseTask}
            onCancelTask={onCancelTask}
            onResumeTask={onResumeTask}
            onRetryTask={onRetryTask}
            onRetryOutput={onRetryOutput}
            gates={gates}
            comments={project?.reviewComments ?? []}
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
      <footer className="task-workbench-footer">
        成本、审批与评论以本地任务快照为准；真实供应商账单尚未接入。
      </footer>
    </section>
  );
}
