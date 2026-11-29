import { useMemo, useState } from "react";
import type { VisualPlan } from "../../packages/creation-contracts/index.ts";
import {
  visualDraftSkillLabels,
  visualRoleLabels,
} from "../domain/visualDirectionPlanning.ts";
import { compileVisualPlanToSvgGuide } from "../domain/visualPlanCompiler.ts";

export default function StageVisualDirection({ plan }: { plan: VisualPlan }) {
  const selected = plan.toolAndModelRouting.selectedSkillIds;
  const hasPreview =
    Boolean(plan.assetBindings.confirmedInputs) &&
    selected.includes("visual.svg-composition-control") &&
    plan.compositionAndWhitespace.safeWhitespaceZones.length > 0;
  const [open, setOpen] = useState(false);
  const guide = useMemo(() => {
    if (!open || !hasPreview) return undefined;
    try {
      const { svg } = compileVisualPlanToSvgGuide(plan);
      return `data:image/svg+xml,${encodeURIComponent(svg)}`;
    } catch {
      return null;
    }
  }, [open, hasPreview, plan]);
  const roles = [...new Set(plan.taskDependencies.map(({ role }) => role))];
  if (!hasPreview && !roles.length) return null;

  return (
    <details
      className="stage-plan-extra"
      data-pencil-node="M6D0t"
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{hasPreview ? "视觉分工与构图预览" : "视觉分工"}</summary>
      <div className="visual-inputs-group">
        {hasPreview && (
          <p>
            {visualRoleLabels.visual_director} ·{" "}
            {selected
              .filter((id) => id !== "visual.image-quality-assess")
              .map(
                (id) =>
                  visualDraftSkillLabels[
                    id as keyof typeof visualDraftSkillLabels
                  ],
              )
              .filter(Boolean)
              .join("、")}
          </p>
        )}
        {!hasPreview && roles.includes("visual_director") && (
          <p>{visualRoleLabels.visual_director} · 拟定方案及分析</p>
        )}
        {roles.includes("visual_designer") && (
          <p>{visualRoleLabels.visual_designer} · 服从计划与预算审批</p>
        )}
        {roles.includes("visual_reviewer") && (
          <p>{visualRoleLabels.visual_reviewer} · 核对归档结果，提交审核报告</p>
        )}
        {hasPreview && (
          <>
            <p>
              {plan.optics.lensMm} mm · {plan.optics.aperture} ·{" "}
              {plan.compositionAndWhitespace.layoutArchetype} · 至少{" "}
              {Math.round(
                plan.compositionAndWhitespace.minWhitespaceRatio * 100,
              )}
              % 留白
            </p>
            {guide && (
              <img
                className="stage-direction-preview"
                alt="构图示意图，标出主体区和留白区"
                src={guide}
              />
            )}
            {guide === null && <p role="status">构图示意图无法显示。</p>}
          </>
        )}
      </div>
    </details>
  );
}
