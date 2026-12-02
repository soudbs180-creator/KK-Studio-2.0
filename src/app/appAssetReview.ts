import type { AssetReview } from "../domain/assets.ts";
import {
  assetReviewSchema,
  confirmedAestheticMethods,
} from "../domain/assets.ts";
import type { CreationProject } from "../domain/creationTypes.ts";
import { loadStoredAsset } from "../features/creation/index.ts";
import { distillKnowledgeFromEvaluatedAsset } from "../domain/assetKnowledgeDistiller.ts";
import { memoryService } from "../features/memory/index.ts";
import { projectVisualInputsSchema } from "../domain/projectVisualInputs.ts";

export async function saveAppAssetReview(
  review: AssetReview,
  expected: string | undefined,
  getProject: () => CreationProject | undefined,
  update: (
    id: string,
    change: (project: CreationProject) => CreationProject,
  ) => void,
  flush: () => Promise<void>,
  writable: () => boolean,
) {
  const next = assetReviewSchema.parse(review);
  const { assetId, evaluationId } = next.evaluation;
  const projectId = getProject()?.id;
  if (!projectId || !writable()) throw Error("请先打开可写项目。");
  const original = await loadStoredAsset(assetId);
  if (original?.assetId !== assetId) throw Error("素材原件不可用。");
  const rules = next.analysis
    ? distillKnowledgeFromEvaluatedAsset({
        assetRef: {
          assetId,
          sha256: original.sha256,
          originalRef: assetId,
          mime: original.mime,
          source: original.source ?? "upload",
          tags: original.tags,
          derivedFromIds: [],
          projectId,
        },
        evaluation: next.evaluation,
        analysis: next.analysis,
        nowIso: next.evaluation.evaluatedAt,
      }).positiveRules
    : [];
  if (getProject()?.id !== projectId || !writable())
    throw Error("项目已切换或不可写。");
  update(projectId, (project) => {
    const inputs = project.visualInputs ?? {
      profiles: [],
      referencesByChat: {},
    };
    const reviews = inputs.assetReviews ?? [];
    const old = reviews.find((r) => r.evaluation.assetId === assetId);
    if (old?.evaluation.evaluationId !== expected)
      throw Error("评价已更新，请重新打开。");
    return {
      ...project,
      visualInputs: projectVisualInputsSchema.parse({
        ...inputs,
        assetReviews: [...reviews.filter((r) => r !== old), next],
      }),
    };
  });
  await flush();
  if (memoryService.isEnabled()) {
    const current = () =>
      getProject()?.id === projectId &&
      getProject()?.visualInputs?.assetReviews?.some(
        (item) => item.evaluation.evaluationId === evaluationId,
      ) === true;
    try {
      await memoryService.syncAssetMethods(
        projectId,
        assetId,
        evaluationId,
        confirmedAestheticMethods(next, rules),
        current,
      );
    } catch (error) {
      return {
        savedId: evaluationId,
        message:
          "评价已保存，项目记忆同步失败：" +
          (error instanceof Error ? error.message : "请重试"),
      };
    }
  }
  return { savedId: evaluationId, message: "评价已保存。" };
}
