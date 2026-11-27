import type { VisualReviewReport } from "../../packages/creation-contracts/index.ts";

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
export const visualVerdictLabels: Record<
  VisualReviewReport["verdict"],
  string
> = {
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

export function StageVisualReportBody({
  report,
}: {
  report: VisualReviewReport;
}) {
  return (
    <div className="stage-visual-report">
      <p>
        {visualVerdictLabels[report.verdict]} · 综合审美{" "}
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
            {check.referenceAssetId && ` · 参考原图 ${check.referenceAssetId}`}
          </p>
          <Location region={check.region} />
          {check.remediation !== "none" && <p>{remedies[check.remediation]}</p>}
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
  );
}

export default function StageVisualReportDetails({
  report,
  label,
}: {
  report: VisualReviewReport;
  label: string;
}) {
  return (
    <details className="stage-plan-extra" data-report-id={report.reportId}>
      <summary>{label}</summary>
      <StageVisualReportBody report={report} />
    </details>
  );
}
