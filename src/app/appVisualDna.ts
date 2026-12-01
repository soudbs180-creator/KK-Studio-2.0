import { isTauri } from "@tauri-apps/api/core";
import {
  createInitialVisualDnaProfile,
  type VisualPlan,
} from "../../packages/creation-contracts/index.ts";
import type { CreationProject } from "../domain/creationTypes.ts";
import { bindVisualDnaToPlan } from "../domain/visualPlanDna.ts";
import { createVisualDnaStore } from "../features/memory/index.ts";

const store = createVisualDnaStore();

export async function snapshotDesktopVisualRules(
  plan: VisualPlan,
  project: CreationProject,
) {
  if (!isTauri() || plan.projectId !== project.id) return plan;
  if (project.composerDraft?.creativeContextMode === "fresh_creative")
    return bindVisualDnaToPlan(plan, createInitialVisualDnaProfile(), project);
  const previous = project.stagePlans?.find(({ id }) => id === plan.planId)
    ?.visual?.proposal;
  if (previous) {
    return {
      ...plan,
      assetBindings: {
        ...plan.assetBindings,
        appliedDnaRuleRefs: previous.assetBindings.appliedDnaRuleRefs,
      },
      compositionAndWhitespace: {
        ...plan.compositionAndWhitespace,
        minWhitespaceRatio: Math.max(
          plan.compositionAndWhitespace.minWhitespaceRatio,
          previous.compositionAndWhitespace.minWhitespaceRatio,
        ),
      },
      softPreferences: [
        ...plan.softPreferences.filter(
          ({ sourceDnaRuleId }) => !sourceDnaRuleId,
        ),
        ...previous.softPreferences.filter(
          ({ sourceDnaRuleId }) => sourceDnaRuleId,
        ),
      ],
    };
  }
  const profile = await store.read();
  return profile ? bindVisualDnaToPlan(plan, profile, project) : plan;
}
