import { analyzeAppProductImage } from "./appProductImageAnalysis.ts";
import { snapshotDesktopVisualRules } from "./appVisualDna.ts";
import { prepareDirectedVisualDraft } from "../domain/visualDirectionPlanning.ts";
import { isConnectionReady } from "../domain/providerConnections.ts";
import { loadStoredAsset } from "../features/creation/index.ts";
import {
  createConfirmedVisualDraft,
  projectVisualReferences,
  saveProjectProduct,
  saveProjectVisualReferences,
} from "../domain/projectVisualInputs.ts";
import { enabledModelsForConnection } from "../features/models/index.ts";
import {
  readProviderConnections,
  projectChatView,
  sameJson,
  type CreationProject,
  type CreationSnapshot,
} from "../features/creation/index.ts";
import type { ProjectVisualInputActions } from "../components/ProjectVisualInputs.tsx";
import type { createStageOrchestrator } from "../features/agent/index.ts";
function visualDraftModels() {
  const counts = new Map<string, number>();
  for (const connection of readProviderConnections()) {
    if (!isConnectionReady(connection)) continue;
    for (const model of enabledModelsForConnection(connection)) {
      if (model.kind === "image")
        counts.set(model.id, (counts.get(model.id) ?? 0) + 1);
    }
  }
  return [...counts].filter(([, count]) => count === 1).map(([id]) => id);
}

export function createWorkbenchVisualInputs(
  activeProject: CreationProject,
  creationRef: { current: CreationSnapshot },
  updateProject: (
    id: string,
    change: (project: CreationProject) => CreationProject,
  ) => void,
  flush: () => Promise<unknown>,
  stageOrchestrator: Pick<
    ReturnType<typeof createStageOrchestrator>,
    "proposeVisualPlan"
  >,
): ProjectVisualInputActions {
  function readVisualInputProject(projectId: string, chatId?: string) {
    const current = creationRef.current;
    const project = current.projects.find(({ id }) => id === projectId);
    if (
      !project ||
      current.activeProjectId !== projectId ||
      !chatId ||
      project.activeChatId !== chatId
    )
      throw new Error("画布对话已切换，请重新打开设计输入。");
    return projectChatView(project);
  }

  async function assertArchivedImages(ids: string[]) {
    const images = await Promise.all([...new Set(ids)].map(loadStoredAsset));
    if (images.some((image) => !image?.mime.startsWith("image/")))
      throw new Error("参考原图缺失，请重新归档图片。");
  }

  return {
    models: visualDraftModels(),
    analyzeProduct(assetId, signal) {
      return analyzeAppProductImage(
        assetId,
        () =>
          readVisualInputProject(activeProject.id, activeProject.activeChatId),
        signal,
      );
    },
    async saveProduct(profile) {
      await assertArchivedImages([profile.canonicalAssetId]);
      readVisualInputProject(activeProject.id, activeProject.activeChatId);
      updateProject(activeProject.id, (project) => ({
        ...project,
        visualInputs: saveProjectProduct(project, profile),
        updatedAt: Date.now(),
      }));
      await flush();
    },
    async saveReferences(refs, previous) {
      await assertArchivedImages(refs.map(({ assetId }) => assetId));
      const project = readVisualInputProject(
        activeProject.id,
        activeProject.activeChatId,
      );
      if (!sameJson(projectVisualReferences(project), previous))
        throw new Error("参考图用途已变化，请重新确认。");
      updateProject(project.id, (current) => ({
        ...current,
        visualInputs: saveProjectVisualReferences(current, refs),
        updatedAt: Date.now(),
      }));
      await flush();
    },
    async createDraft(goal, productId, modelId) {
      const project = readVisualInputProject(
        activeProject.id,
        activeProject.activeChatId,
      );
      const draft = createConfirmedVisualDraft(
        project,
        goal,
        productId,
        modelId,
      );
      await assertArchivedImages(
        draft.assetBindings.confirmedInputs!.references.map(
          ({ assetId }) => assetId,
        ),
      );
      const withRules = await snapshotDesktopVisualRules(draft, project);
      readVisualInputProject(project.id, project.activeChatId);
      const saved = stageOrchestrator.proposeVisualPlan(
        prepareDirectedVisualDraft(withRules, project),
        null,
      );
      await flush();
      return saved.id;
    },
  };
}
