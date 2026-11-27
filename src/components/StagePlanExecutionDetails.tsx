import { stageWorkItemCounts, type Stage } from "../domain/stagePlan.ts";
import { stageParameterSummary } from "../domain/stageGenerationParameters.ts";
import { stageToTicketPhase } from "../features/agent/index.ts";

export default function StagePlanExecutionDetails({
  stage,
  revision,
}: {
  stage: Stage;
  revision: number;
}) {
  const counts = stageWorkItemCounts(stage);
  return (
    <details className="stage-plan-extra">
      <summary>执行详情</summary>
      <div>
        <p>
          {counts.succeeded} / {counts.total} 工作项已成功 · {counts.failed}{" "}
          项失败
        </p>
        <p>
          版本 {revision} ·{" "}
          {stageToTicketPhase(stage.status, stage.planApprovedAt !== undefined)}
        </p>
        {stage.executionMandate && <p>授权编号：{stage.executionMandate.id}</p>}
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
  );
}
