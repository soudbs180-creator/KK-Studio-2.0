import {
  createInitialVisualDnaProfile,
  extractProductIdentityDigest,
  type CreativeContextMode,
} from "../../../packages/creation-contracts/index.ts";
import { assembleGuardedCreativeContext } from "../../domain/contextFirewall.ts";
import type { CreationProject } from "../../domain/creationTypes.ts";
import {
  latestProductProfiles,
  projectVisualReferences,
} from "../../domain/projectVisualInputs.ts";
import { createVisualDnaStore, memoryService } from "../memory/index.ts";

function confirmedChatProducts(
  project: CreationProject,
  assetIds: readonly string[],
) {
  const selected = new Set([
    ...assetIds,
    ...projectVisualReferences(project).map((ref) => ref.assetId),
  ]);
  return latestProductProfiles(project)
    .filter((profile) => selected.has(profile.canonicalAssetId))
    .map((profile) => extractProductIdentityDigest(profile));
}

export async function guardAgentInstruction(
  project: CreationProject,
  mode: CreativeContextMode,
  instruction: string,
  direction: string,
  assetIds: string[],
  traceId: string,
) {
  const initial = createInitialVisualDnaProfile();
  const profile =
    mode === "fresh_creative" || typeof window === "undefined"
      ? initial
      : ((await createVisualDnaStore().read()) ?? {
          ...initial,
          rules: initial.rules.filter((rule) => rule.scope === "system_safety"),
        });
  const reviewed = project.visualInputs?.assetReviews ?? [];
  const methods =
    mode !== "fresh_creative"
      ? (await memoryService.readProjectAestheticMethods(project.id)).filter(
          (method) =>
            reviewed.some(
              ({ evaluation }) =>
                evaluation.evaluationId === method.sourceTurnId,
            ),
        )
      : [];
  return assembleGuardedCreativeContext({
    memories: methods.slice(-8).map((method) => ({
      id: method.id,
      content: method.content,
      approved: true,
      scope: "aesthetic_style",
    })),
    traceId,
    mode,
    projectId: project.id,
    dnaProfile: profile,
    userGoal: instruction,
    explicitUserDirection: direction,
    referenceAssetIds: assetIds,
    products: confirmedChatProducts(project, assetIds),
  }).compactContextBlock;
}
