import { useEffect, useState } from "react";
import type { VisualControlStrategy } from "../../packages/creation-contracts/index.ts";
import { stageParameterSummary } from "../domain/stageGenerationParameters.ts";
import {
  stageApprovalGateFor,
  stageWorkItemCounts,
  type Stage,
  type StagePlan,
  type StageWorkItemKind,
  type StageWorkItemStatus,
} from "../domain/stagePlan";
import {
  stageToTicketPhase,
  type StageDecisionInput,
} from "../features/agent/index.ts";
import { Button } from "./ui";

const workStatusLabels: Record<StageWorkItemStatus, string> = {
  queued: "待执行",
  running: "执行中",
  partial: "部分成功",
  succeeded: "已成功",
  failed: "失败",
  cancelled: "已取消",
};
const workKindLabels: Record<StageWorkItemKind, string> = {
  text: "文本",
  image: "图片",
  video: "视频",
  audio: "音频",
  merge: "合并",
};
const controlLabels: Record<VisualControlStrategy, string> = {
  deterministic_local: "本机处理",
  mask_inpaint: "局部重绘",
  layered_composite: "分层合成",
  svg_composition_guide: "构图辅助",
  multi_reference_control: "多参考图",
  comfy_workflow: "ComfyUI 工作流",
  text_to_image: "文生图",
};

export default function StagePlanDetail({
  plan,
  stage,
  busy,
  disabledReason,
  onDecision,
  onExecute,
  onCancel,
  onRetry,
  onRequestPlanApproval,
}: {
  plan: StagePlan;
  stage: Stage;
  busy: boolean;
  disabledReason?: string;
  onDecision: (input: StageDecisionInput) => Promise<void>;
  onExecute?: () => Promise<void>;
  onCancel?: () => void;
  onRetry: () => Promise<void>;
  onRequestPlanApproval: () => Promise<void>;
}) {
  const [rework, setRework] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  useEffect(() => {
    setRework(false);
    setSelectedIds([]);
  }, [plan.revision]);
  const gate = stageApprovalGateFor(stage);
  const counts = stageWorkItemCounts(stage);
  const proposal = plan.visual?.proposal;
  const strategy = proposal?.toolAndModelRouting.primaryControlStrategy;
  const ratio = proposal?.outputSpec.ratio;
  const goal =
    strategy && stage.goal === `${ratio} · ${strategy}`
      ? `${ratio} · ${controlLabels[strategy]}`
      : stage.goal;
  const takenOver = plan.visual?.takenOverAt !== undefined;
  const disabled = busy || takenOver || Boolean(disabledReason);
  const needsPlanApproval =
    stage.approvalGate === "plan" && stage.planApprovedAt === undefined;
  const decide = (decision: "approve" | "reject", ids?: string[]) => {
    if (!gate) return;
    void onDecision({
      planId: plan.id,
      stageIndex: stage.index,
      expectedRevision: plan.revision,
      gate,
      decision,
      ...(ids ? { reworkItems: ids.map((id) => ({ id })) } : {}),
    });
  };
  function renderExecution() {
    if (takenOver)
      return (
        <div className="stage-plan-actions">
          <Button
            variant="primary"
            heightTier="40px"
            disabled={busy || Boolean(disabledReason)}
            onClick={() => void onRetry()}
          >
            按当前画布重排
          </Button>
          <p className="stage-plan-guidance">
            已交还人工。重排会保留已归档结果，并重新确认后续工作。
          </p>
        </div>
      );
    if (stage.status !== "doing") return null;
    const interrupt = busy && onCancel;
    const action =
      interrupt || (needsPlanApproval ? onRequestPlanApproval : onExecute);
    const label = interrupt
      ? plan.visual
        ? "人工接管"
        : "取消执行"
      : needsPlanApproval
        ? "重新提交计划审批"
        : "执行已批准阶段";
    return (
      <>
        <p className="stage-plan-guidance">
          {needsPlanApproval
            ? "计划审批尚未通过，请重新提交计划审批。"
            : "已有结果会保留，执行前将核对本次请求。"}
        </p>
        {action && (
          <div className="stage-plan-actions">
            <Button
              variant={interrupt ? "secondary" : "primary"}
              heightTier="40px"
              disabled={!interrupt && disabled}
              onClick={() => void action()}
            >
              {label}
            </Button>
          </div>
        )}
      </>
    );
  }
  return (
    <section
      className="stage-plan-detail"
      aria-label={`阶段详情：${stage.name}`}
      data-pencil-node="OOVDf"
    >
      <header className="stage-plan-summary">
        <h3>{stage.name}</h3>
        {goal && <p>{goal}</p>}
        {stage.status === "plan_review" && (
          <p className="stage-plan-guidance">
            等待计划审批。提交前会核对请求范围和预算。
          </p>
        )}
      </header>
      {stage.resultSummary && <p>{stage.resultSummary}</p>}
      {stage.workItems.length > 0 && (
        <ul className="stage-work-items">
          {stage.workItems.map((item, index) => (
            <li key={item.id}>
              <div className="stage-work-item-heading">
                <strong>
                  {index + 1} ·{" "}
                  {item.visualStep?.kind === "review"
                    ? "视觉审核"
                    : workKindLabels[item.kind]}
                </strong>
                <span>{workStatusLabels[item.status]}</span>
              </div>
              {item.prompt && <p>{item.prompt}</p>}
              {item.reworkPrompt && <p>返工指令：{item.reworkPrompt}</p>}
              {item.error && (
                <p className="stage-plan-error">失败原因：{item.error}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="stage-plan-controls">
        {renderExecution()}
        {gate && !rework && !takenOver && (
          <div className="stage-plan-actions">
            <Button
              variant="primary"
              heightTier="40px"
              disabled={disabled}
              onClick={() => decide("approve")}
            >
              {busy ? "处理中…" : gate === "plan" ? "核对并执行" : "批准结果"}
            </Button>
            <Button
              heightTier="40px"
              disabled={disabled}
              onClick={() => {
                if (gate === "plan") decide("reject");
                else {
                  setSelectedIds(stage.workItems.map((item) => item.id));
                  setRework(true);
                }
              }}
            >
              {gate === "plan" ? "拒绝计划" : "返工结果"}
            </Button>
          </div>
        )}
        {rework && gate === "result" && (
          <div className="stage-rework-confirm">
            <h4>
              {stage.workItems.length ? "确认返工范围" : "确认拒绝阶段结果"}
            </h4>
            <p>
              {stage.workItems.length
                ? "所选工作项及依赖它们的后续结果将重新审阅；原始提示词保留。"
                : "当前阶段没有工作项；拒绝后将撤回阶段摘要，等待重新审阅。"}
            </p>
            {stage.workItems.map((item) => (
              <label key={item.id}>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(item.id)}
                  disabled={disabled}
                  onChange={(event) =>
                    setSelectedIds((ids) =>
                      event.target.checked
                        ? [...ids, item.id]
                        : ids.filter((id) => id !== item.id),
                    )
                  }
                />
                返工 {item.id}
              </label>
            ))}
            {stage.workItems.length > 0 && !selectedIds.length && (
              <p>请至少选择一个返工工作项。</p>
            )}
            <div className="stage-plan-actions">
              <Button
                variant="primary"
                heightTier="40px"
                disabled={
                  disabled ||
                  (stage.workItems.length > 0 && !selectedIds.length)
                }
                onClick={() => decide("reject", selectedIds)}
              >
                {stage.workItems.length ? "确认返工" : "确认拒绝阶段结果"}
              </Button>
              <Button
                heightTier="40px"
                disabled={busy}
                onClick={() => setRework(false)}
              >
                取消返工
              </Button>
            </div>
          </div>
        )}
        {stage.status === "blocked" && !takenOver && (
          <div className="stage-plan-actions">
            <Button
              variant="primary"
              heightTier="40px"
              disabled={disabled}
              onClick={() => void onRetry()}
            >
              解除阻断
            </Button>
            <p>
              重置失败、部分成功或已取消的工作项；已成功结果保留，不会自动提交生成。
            </p>
          </div>
        )}
      </div>
      <details className="stage-plan-extra">
        <summary>执行详情</summary>
        <div>
          <p>
            {counts.succeeded} / {counts.total} 工作项已成功 · {counts.failed}{" "}
            项失败
          </p>
          <p>
            版本 {plan.revision} ·{" "}
            {stageToTicketPhase(
              stage.status,
              stage.planApprovedAt !== undefined,
            )}
          </p>
          {stage.executionMandate && (
            <p>授权编号：{stage.executionMandate.id}</p>
          )}
          {stage.workItems.map((item) => (
            <div key={item.id} className="stage-item-meta">
              <strong>{item.id}</strong>
              <p>模型：{item.model || "尚未配置"}</p>
              <p>{stageParameterSummary(item)}</p>
              {item.taskId && <p>任务：{item.taskId}</p>}
              {item.dependencies.length > 0 && (
                <p>依赖：{item.dependencies.join("、")}</p>
              )}
              {item.assetId && <p>归档资产：{item.assetId}</p>}
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}
