import { useEffect, useState } from "react";
import {
  REFERENCE_USE_LABELS,
  type VisualControlStrategy,
} from "../../packages/creation-contracts/index.ts";
import {
  stageApprovalGateFor,
  type Stage,
  type StagePlan,
} from "../domain/stagePlan";
import {
  isDirectionFinish,
  isDirectionReview,
  type StageDecisionInput,
} from "../features/agent/index.ts";
import StagePlanExecutionDetails from "./StagePlanExecutionDetails";
import StageVisualReviews from "./StageVisualReviews";
import StagePlanWorkItems from "./StagePlanWorkItems";
import { Button } from "./ui";
import { VisualInputThumbnail } from "./VisualReferenceEditor";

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
  const proposal = plan.visual?.proposal;
  const confirmed = proposal?.assetBindings.confirmedInputs;
  const productVersion = proposal?.assetBindings.products[0]?.revision;
  const strategy = proposal?.toolAndModelRouting.primaryControlStrategy;
  const ratio = proposal?.outputSpec.ratio;
  const goal =
    strategy && stage.goal === `${ratio} · ${strategy}`
      ? `${ratio} · ${controlLabels[strategy]}`
      : stage.goal;
  const takenOver = plan.visual?.takenOverAt !== undefined;
  const disabled = busy || takenOver || Boolean(disabledReason);
  const comparison = isDirectionReview(plan, stage);
  const finish = isDirectionFinish(plan, stage);
  const needsPlanApproval =
    stage.approvalGate === "plan" && stage.planApprovedAt === undefined;
  const decide = (
    decision: "approve" | "reject",
    ids?: string[],
    directionReportId?: string,
  ) => {
    if (!gate) return;
    void onDecision({
      planId: plan.id,
      stageIndex: stage.index,
      expectedRevision: plan.revision,
      gate,
      decision,
      ...(directionReportId ? { directionReportId } : {}),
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
    if (finish && !plan.visual?.directionSelection)
      return (
        <p className="stage-plan-guidance">
          请先在方向比选中选择一个通过审核的方向。
        </p>
      );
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
      {confirmed && (
        <section
          className="visual-inputs-group"
          aria-label="本次设计输入"
          data-pencil-node="wauiJ"
        >
          <h4>本次设计输入</h4>
          {confirmed.productBrief && (
            <details>
              <summary>产品档案 · 第 {productVersion} 版</summary>
              <p>{confirmed.productBrief}</p>
            </details>
          )}
          <ul className="visual-inputs-list">
            {confirmed.references.map(({ assetId, role, feature }) => (
              <li className="visual-inputs-row" key={assetId}>
                <VisualInputThumbnail assetId={assetId} />
                <p>
                  仅影响{REFERENCE_USE_LABELS[role]} · {feature}
                </p>
              </li>
            ))}
          </ul>
          <p className="stage-plan-guidance">
            试稿发送已确认的要点。参考原图留在本地。
          </p>
        </section>
      )}
      {stage.resultSummary && <p>{stage.resultSummary}</p>}
      {!comparison && stage.workItems.length > 0 && (
        <StagePlanWorkItems items={stage.workItems} finish={finish} />
      )}
      <StageVisualReviews
        plan={plan}
        stage={stage}
        canSelect={comparison && gate === "result" && !disabled && !rework}
        onSelect={(id) => decide("approve", undefined, id)}
      />
      <div className="stage-plan-controls">
        {renderExecution()}
        {gate && !rework && !takenOver && (
          <div className="stage-plan-actions">
            {!(comparison && gate === "result") && (
              <Button
                variant="primary"
                heightTier="40px"
                disabled={disabled}
                onClick={() => decide("approve")}
              >
                {busy ? "处理中…" : gate === "plan" ? "核对并执行" : "批准结果"}
              </Button>
            )}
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
      <StagePlanExecutionDetails stage={stage} revision={plan.revision} />
    </section>
  );
}
