import { useEffect, useState } from "react";
import type { VisualReviewReport } from "../../packages/creation-contracts/index.ts";
import type { Stage, StagePlan } from "../domain/stagePlan.ts";
import {
  isDirectionReview,
  visualDirectionRows,
} from "../features/agent/index.ts";
import { loadAssetPreview } from "../features/creation/index.ts";
import { Button } from "./ui";

const categoryLabels: Record<string, string> = {
  product_identity_consistency: "产品身份",
  component_count_and_topology: "组件与结构",
  product_proportion_geometry: "比例与形状",
  human_pose_and_product_usage: "姿势与产品用法",
  requirement_fulfillment: "需求覆盖",
  unmasked_content_preservation: "遮罩外内容",
  protected_marking_integrity: "保护标识",
  gibberish_text_or_deformation: "文字与变形",
  composition_and_whitespace: "构图与留白",
  material_and_lighting_realism: "材质与光线",
  brand_style_consistency: "品牌风格",
  visual_dna_alignment: "视觉偏好",
};
const statuses = {
  passed: "通过",
  failed: "拦截",
  unverified: "未验证",
  needs_polish: "待打磨",
};
const verdicts: Record<VisualReviewReport["verdict"], string> = {
  approved: "通过",
  needs_targeted_repair: "待定向修复",
  rejected_replan: "需重新规划",
  requires_human_review: "待人工核验",
};
const remedies: Record<string, string> = {
  localized_inpaint: "局部重绘",
  restore_protected_pixels: "恢复保护区",
  outpaint_whitespace: "扩图补足留白",
  switch_svg_control: "切换构图控制",
  replace_editable_text_layer: "改为可编辑文字",
  replan_optics_or_pose: "重规划光学或姿态",
  human_takeover: "交由人工核对",
};
const percent = (value: number) => `${Math.round(value * 100)}%`;

function Location({
  region,
}: {
  region?: { x: number; y: number; width: number; height: number };
}) {
  if (!region) return null;
  return (
    <p>
      位置距左 {percent(region.x)}、距上 {percent(region.y)}，宽{" "}
      {percent(region.width)}、高 {percent(region.height)}
    </p>
  );
}

function ReportDetails({
  report,
  label = "审核依据",
}: {
  report: VisualReviewReport;
  label?: string;
}) {
  return (
    <details className="stage-plan-extra" data-report-id={report.reportId}>
      <summary>{label}</summary>
      <div>
        <p>
          {verdicts[report.verdict]} · 综合审美{" "}
          {percent(report.overallSoftScore)}
        </p>
        <p>{report.summary}</p>
        {report.requiresHumanJudgment && <p>还需要人工核验。</p>}
        <h4>硬约束</h4>
        {report.hardChecks.map((check, index) => (
          <div className="stage-item-meta" key={`${check.id}-${index}`}>
            <p>
              <strong>{categoryLabels[check.category]}</strong> ·{" "}
              {statuses[check.status]} · 置信度 {percent(check.confidence)}
            </p>
            <p>{check.evidenceSummary}</p>
            <p>
              核验规则 {check.violatedRuleId}
              {check.referenceAssetId &&
                ` · 参考原图 ${check.referenceAssetId}`}
            </p>
            <Location region={check.region} />
            {check.remediation !== "none" && (
              <p>{remedies[check.remediation]}</p>
            )}
            {check.repairInstruction && <p>{check.repairInstruction}</p>}
            {check.requiresHumanJudgment && <p>此项需人工核验。</p>}
          </div>
        ))}
        <h4>审美评分</h4>
        {report.softScores.map((score, index) => (
          <div className="stage-item-meta" key={`${score.category}-${index}`}>
            <p>
              <strong>{categoryLabels[score.category]}</strong> ·{" "}
              {statuses[score.status]}
              {score.status !== "unverified" && ` · ${percent(score.score)}`} ·
              置信度 {percent(score.confidence)}
            </p>
            <p>{score.rationale}</p>
            {score.relatedDnaRuleId && <p>关联偏好 {score.relatedDnaRuleId}</p>}
            {score.suggestion && <p>{score.suggestion}</p>}
            <Location region={score.region} />
          </div>
        ))}
        <h4>审核记录</h4>
        <p>候选原图 {report.candidateAssetId}</p>
        <p>
          报告 {report.reportId} · 方案 {report.planId} · 版本{" "}
          {report.schemaVersion}
        </p>
        <p>
          <time dateTime={report.reviewedAt}>{report.reviewedAt}</time>
        </p>
      </div>
    </details>
  );
}

function DirectionPreview({
  assetId,
  title,
}: {
  assetId?: string;
  title: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    setPreview(null);
    if (assetId)
      void loadAssetPreview(assetId, "image/png", abort.signal)
        .then((result) => {
          if (!abort.signal.aborted) setPreview(result);
        })
        .catch(() => {});
    return () => abort.abort();
  }, [assetId]);
  return preview ? (
    <img
      className="stage-direction-preview"
      src={preview}
      alt={`${title}草稿`}
    />
  ) : null;
}

export default function StageVisualReviews({
  plan,
  stage,
  canSelect,
  onSelect,
}: {
  plan: StagePlan;
  stage: Stage;
  canSelect: boolean;
  onSelect: (reportId: string) => void;
}) {
  if (!stage.workItems.some(({ visualStep }) => visualStep?.kind === "review"))
    return null;
  const archive = plan.visual?.reviewReports ?? [];
  const receiptIds = new Set(
    stage.workItems.flatMap(
      ({ visualReviewReceipts }) =>
        visualReviewReceipts?.map(({ reportId }) => reportId) ?? [],
    ),
  );
  const comparison = isDirectionReview(plan, stage);
  const rows = comparison ? visualDirectionRows(plan) : [];
  const recommended = rows.find(({ grade }) => grade === "A");
  const visibleReportIds = new Set(
    rows.flatMap(({ versions }) => versions.map(({ reportId }) => reportId)),
  );
  const historical = comparison
    ? archive.filter(({ reportId }) => !visibleReportIds.has(reportId))
    : archive.filter(({ reportId }) => !receiptIds.has(reportId));
  if (!comparison && !receiptIds.size && !historical.length) return null;
  return (
    <>
      {comparison ? (
        <ul
          className="stage-work-items stage-direction-grid"
          aria-label="方向草稿对照"
          data-pencil-node="dQn1L"
        >
          {rows.map((row) => {
            const title = `方向 ${row.letter}`;
            const label = `${title} · ${row.title}`;
            const selected =
              plan.visual?.directionSelection?.draftStepId === row.stepId;
            return (
              <li key={row.stepId} aria-label={label}>
                <strong>{label}</strong>
                <DirectionPreview assetId={row.assetId} title={title} />
                <p>
                  {selected
                    ? "已选定"
                    : row.report
                      ? row.grade === "C"
                        ? "硬约束拦截"
                        : verdicts[row.report.verdict]
                      : "等待审核"}
                  {!selected && recommended?.stepId === row.stepId && " · 推荐"}
                </p>
                {row.report && (
                  <ReportDetails
                    label={`${title}审核依据`}
                    report={row.report}
                  />
                )}
                {row.versions.length > 1 && (
                  <details className="stage-plan-extra">
                    <summary>历史审核</summary>
                    <div>
                      {row.versions.slice(0, -1).map((report, index) => (
                        <ReportDetails
                          key={report.reportId}
                          label={`第 ${index + 1} 次审核`}
                          report={report}
                        />
                      ))}
                    </div>
                  </details>
                )}
                {canSelect && row.grade === "A" && row.report && (
                  <Button
                    heightTier="40px"
                    onClick={() => onSelect(row.report!.reportId)}
                  >
                    选定{title}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        archive
          .filter(({ reportId }) => receiptIds.has(reportId))
          .map((report, index) => (
            <ReportDetails
              key={report.reportId}
              label={`候选审核报告 ${index + 1}`}
              report={report}
            />
          ))
      )}
      {receiptIds.size >
        archive.filter(({ reportId }) => receiptIds.has(reportId)).length && (
        <p className="stage-plan-guidance">部分旧审核仅保留结论。</p>
      )}
      {historical.length > 0 && (
        <details className="stage-plan-extra">
          <summary>归档审核报告</summary>
          <div>
            {historical.map((report, index) => (
              <ReportDetails
                key={report.reportId}
                label={`归档报告 ${index + 1}`}
                report={report}
              />
            ))}
          </div>
        </details>
      )}
    </>
  );
}
