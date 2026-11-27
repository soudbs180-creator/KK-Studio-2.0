import { useEffect, useRef, useState } from "react";
import {
  pendingStageApprovals,
  stagePlanProgress,
  type StageStatus,
} from "../domain/stagePlan";
import type { CreationProject } from "../features/creation/index.ts";
import {
  isDirectionFinish,
  type StageDecisionInput,
} from "../features/agent/index.ts";
import { visualPlanBudget } from "../domain/visualPlanBudget.ts";
import StagePlanDetail from "./StagePlanDetail";
import StageWorkbenchModal from "./StageWorkbenchModal";

export const stageStatusLabels: Record<StageStatus, string> = {
  doing: "待执行 / 执行中",
  plan_review: "等待计划审批",
  blocked: "已阻断",
  result_review: "等待结果审批",
  done: "已完成",
};

export interface StagePlanActions {
  preferredPlanId?: string;
  onExecuteStage?: (
    projectId: string,
    planId: string,
    stageIndex: number,
    revision: number,
  ) => Promise<void>;
  onCancelStage?: (projectId: string) => void;
  onStageDecision: (
    projectId: string,
    input: StageDecisionInput,
  ) => Promise<void>;
  onRetryStage: (
    projectId: string,
    planId: string,
    stageIndex: number,
    expectedRevision: number,
  ) => Promise<void>;
  onRequestPlanApproval: (
    projectId: string,
    planId: string,
    stageIndex: number,
    expectedRevision: number,
  ) => Promise<void>;
  stageWriteDisabledReason?: string;
}

export default function TaskWorkbenchStages({
  project,
  onStageDecision,
  onExecuteStage,
  onCancelStage,
  onRetryStage,
  onRequestPlanApproval,
  stageWriteDisabledReason,
  preferredPlanId = "",
}: StagePlanActions & { project?: CreationProject }) {
  const [planId, setPlanId] = useState(preferredPlanId);
  const [stageIndex, setStageIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const busyRef = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const plans = project?.stagePlans ?? [];
  const plan = plans.find((item) => item.id === planId) ?? plans[0];
  const pending = plan ? pendingStageApprovals(plan) : [];
  const stage =
    plan?.stages.find((item) => item.index === stageIndex) ??
    plan?.stages.find((item) => item.index === pending[0]?.stageIndex) ??
    plan?.stages[0];
  const progress = plan ? stagePlanProgress(plan) : null;
  const budget =
    plan?.visual && project ? visualPlanBudget(plan, project.tasks) : undefined;
  const limit = plan?.visual?.proposal.budgetAndFallback.maxEstimatedCostUsd;

  async function run(action: () => Promise<void>) {
    if (busyRef.current || stageWriteDisabledReason) return;
    busyRef.current = true;
    if (stage) setStageIndex(stage.index);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (mounted.current) setNotice("阶段已更新");
    } catch (cause) {
      if (mounted.current)
        setError(cause instanceof Error ? cause.message : "阶段操作失败。");
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  return (
    <section
      className="stage-plan-panel"
      aria-label="阶段计划"
      data-testid="stage-plan-panel"
    >
      {!project || !plan || !stage || !progress ? (
        <div className="stage-plan-empty">
          <h3>暂无阶段计划</h3>
          <p>在协同对话中提出设计方案，或打开已有方案的项目。</p>
        </div>
      ) : (
        <>
          <header className="stage-plan-heading">
            {plans.length === 1 ? (
              <h3>{plan.title}</h3>
            ) : (
              <label>
                阶段计划
                <select
                  value={plan.id}
                  disabled={busy}
                  onChange={(event) => {
                    setPlanId(event.target.value);
                    setStageIndex(null);
                    setError("");
                    setNotice("");
                  }}
                >
                  {plans.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <p>
              {progress.done} / {progress.total} 阶段已完成 ·{" "}
              {progress.pendingApprovals} 项待审批
            </p>
            {budget &&
              (limit !== undefined ||
                budget.accountedUsd > 0 ||
                budget.unknown > 0) && (
                <p>
                  已入账 {budget.actualUsd.toFixed(2)} USD · 待核对估算{" "}
                  {budget.reservedUsd.toFixed(2)} USD
                  {budget.unknown > 0 && ` · ${budget.unknown} 笔费用未知`}
                  {limit !== undefined && ` · 上限 ${limit.toFixed(2)} USD`}
                </p>
              )}
          </header>
          {plan.stages.length > 1 && (
            <ol className="stage-plan-timeline" aria-label="计划阶段">
              {plan.stages.map((item, index) => (
                <li key={item.index}>
                  <button
                    type="button"
                    aria-pressed={item.index === stage.index}
                    onClick={() => setStageIndex(item.index)}
                  >
                    <strong>
                      阶段 {index + 1}：{item.name}
                    </strong>
                    <span>
                      {isDirectionFinish(plan, item) &&
                      !plan.visual?.directionSelection
                        ? "等待方向选择"
                        : stageStatusLabels[item.status]}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          )}
          {stageWriteDisabledReason && (
            <p className="stage-plan-error" role="alert">
              {stageWriteDisabledReason}
            </p>
          )}
          {error && (
            <p className="stage-plan-error" role="alert">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          <StagePlanDetail
            onExecute={
              onExecuteStage
                ? () =>
                    run(() =>
                      onExecuteStage(
                        project.id,
                        plan.id,
                        stage.index,
                        plan.revision,
                      ),
                    )
                : undefined
            }
            onCancel={
              onCancelStage ? () => onCancelStage(project.id) : undefined
            }
            key={`${plan.id}-${stage.index}`}
            plan={plan}
            stage={stage}
            busy={busy}
            disabledReason={stageWriteDisabledReason}
            onDecision={(input) =>
              run(async () => {
                await onStageDecision(project.id, input);
                if (input.directionReportId) setStageIndex(null);
              })
            }
            onRetry={() =>
              run(async () => {
                await onRetryStage(
                  project.id,
                  plan.id,
                  stage.index,
                  plan.revision,
                );
                if (plan.visual?.takenOverAt !== undefined) setStageIndex(null);
              })
            }
            onRequestPlanApproval={() =>
              run(() =>
                onRequestPlanApproval(
                  project.id,
                  plan.id,
                  stage.index,
                  plan.revision,
                ),
              )
            }
          />
          <StageWorkbenchModal projectId={project.id} />
        </>
      )}
    </section>
  );
}
