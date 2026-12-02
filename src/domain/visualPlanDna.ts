import type {
  VisualDnaProfile,
  VisualPlan,
} from "../../packages/creation-contracts/index.ts";
import type { CreationProject } from "./creationTypes.ts";
import { assembleOnDemandVisualContext } from "./visualContextAssembler.ts";

export function bindVisualDnaToPlan(
  plan: VisualPlan,
  profile: VisualDnaProfile,
  project: CreationProject,
): VisualPlan {
  const [binding] = plan.assetBindings.products;
  const product =
    plan.assetBindings.products.length === 1
      ? project.visualInputs?.profiles.find(
          (row) =>
            row.productId === binding.productId &&
            row.revision === binding.revision,
        )
      : undefined;
  const preferences = plan.softPreferences.filter(
    (preference) => !preference.sourceDnaRuleId,
  );
  const { appliedRules } = assembleOnDemandVisualContext(profile, {
    projectId: project.id,
    productId: product?.productId,
    brandId: product?.brandId,
    taskId: plan.planId,
    creativeMode: project.composerDraft?.creativeContextMode,
    maxSummaryChars: 800,
  });
  const available = Math.min(12, 32 - preferences.length);
  const rules = appliedRules.slice(0, available);
  const whitespace = rules.find(
    ({ parameters }) => parameters?.minSafeWhitespaceRatio !== undefined,
  )?.parameters?.minSafeWhitespaceRatio;
  return {
    ...plan,
    assetBindings: {
      ...plan.assetBindings,
      appliedDnaRuleRefs: rules.map(({ id, version }) => ({
        ruleId: id,
        version,
      })),
    },
    compositionAndWhitespace: {
      ...plan.compositionAndWhitespace,
      minWhitespaceRatio: Math.max(
        plan.compositionAndWhitespace.minWhitespaceRatio,
        whitespace ?? 0,
      ),
    },
    softPreferences: [
      ...preferences,
      ...rules.map(({ id, title, statement, confidence }, index) => ({
        id: `visual-dna-${index + 1}`,
        sourceDnaRuleId: id,
        preference: `${title}。 ${statement}`.slice(0, 300),
        weight: confidence,
      })),
    ],
  };
}

export function visualPlanDnaNotes(plan: VisualPlan) {
  const ids = new Set(
    plan.assetBindings.appliedDnaRuleRefs.map(({ ruleId }) => ruleId),
  );
  return plan.softPreferences.filter(
    ({ sourceDnaRuleId }) => sourceDnaRuleId && ids.has(sourceDnaRuleId),
  );
}
