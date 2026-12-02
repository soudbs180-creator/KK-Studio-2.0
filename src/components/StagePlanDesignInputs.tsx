import {
  REFERENCE_USE_LABELS,
  type VisualPlan,
} from "../../packages/creation-contracts/index.ts";
import { visualPlanDnaNotes } from "../domain/visualPlanDna.ts";
import { VisualInputThumbnail } from "./VisualReferenceEditor";
import StageVisualDirection from "./StageVisualDirection";

export default function StagePlanDesignInputs({
  proposal,
}: {
  proposal: VisualPlan;
}) {
  const confirmed = proposal.assetBindings.confirmedInputs;
  const productVersion = proposal.assetBindings.products[0]?.revision;
  const rules = visualPlanDnaNotes(proposal);
  const refs = proposal.assetBindings.appliedDnaRuleRefs;
  return (
    <>
      <StageVisualDirection key={proposal.planId} plan={proposal} />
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
      {rules.length > 0 && (
        <details className="stage-plan-extra">
          <summary>本次生效的视觉规则</summary>
          <ul className="visual-inputs-list">
            {rules.map((rule) => (
              <li key={rule.sourceDnaRuleId}>
                {rule.preference} · 第{" "}
                {
                  refs.find(({ ruleId }) => ruleId === rule.sourceDnaRuleId)
                    ?.version
                }{" "}
                版
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}
