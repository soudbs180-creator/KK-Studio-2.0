import type { ComponentProps } from "react";
import type { WorkbenchController } from "./useWorkbenchController.ts";
import { saveAppAssetReview } from "./appAssetReview.ts";
import { storyboardAssets } from "../features/workflows/index.ts";
import { workspaceAssets } from "../domain/assets";
import {
  restoreAssetFromTrash,
  softDeleteAssetToTrash,
} from "../runtime/assetTrashStore";
import type { shellPanels } from "./shellRouteLoaders.ts";
export function workbenchAssetBindings(
  model: WorkbenchController,
): Pick<
  ComponentProps<typeof shellPanels.assets>,
  "onSaveReview" | "assets" | "onDeleteAsset" | "onRestoreAsset"
> {
  const {
    assets,
    subjects,
    setSubjects,
    setTrashedAssets,
    persistence,
    creation,
    creationRef,
    activeProject,
    updateProject,
    conversationDisabledReason,
  } = model;
  return {
    onSaveReview:
      activeProject && !conversationDisabledReason
        ? (review, expected) =>
            saveAppAssetReview(
              review,
              expected,
              () =>
                creationRef.current.projects.find(
                  (p) =>
                    p.id === activeProject.id &&
                    p.id === creationRef.current.activeProjectId,
                ),
              updateProject,
              persistence.flush,
              () => !persistence.getWriteBlockReason(),
            )
        : undefined,
    assets: [
      ...(activeProject
        ? workspaceAssets(activeProject, creation.projects, assets)
        : assets),
      ...storyboardAssets(activeProject?.items ?? []),
    ],
    onDeleteAsset: (assetId) => {
      const asset =
        assets.find((item) => item.id === assetId) ??
        subjects.find((item) => item.id === assetId);
      if (!asset) {
        throw new Error("找不到要移入垃圾箱的素材。");
      }
      setTrashedAssets(softDeleteAssetToTrash(asset));
    },
    onRestoreAsset: (assetId) => {
      const { records, restored } = restoreAssetFromTrash(assetId);
      setTrashedAssets(records);
      if (!restored) {
        throw new Error("垃圾箱中找不到该素材。");
      }
      if (
        restored.type === "subject" &&
        !subjects.some((item) => item.id === restored.id)
      ) {
        setSubjects((current) => [...current, restored]);
      }
    },
  };
}

export function workbenchPromptBindings(
  model: WorkbenchController,
): Pick<ComponentProps<typeof shellPanels.prompts>, "onApply"> {
  const { active, creationRef, activeProject, updateProject, updateHomeDraft } =
    model;
  return {
    onApply: (text) => {
      const project = active === "workspace" ? activeProject : undefined;
      const draft = project?.composerDraft ?? creationRef.current.homeDraft;
      const prompt = [draft.prompt.trimEnd(), text]
        .filter(Boolean)
        .join("\n\n");
      if (prompt.length > 4000)
        return "加入后超过 4,000 字符，请先精简草稿或选择更短的提示词。";
      if (project)
        updateProject(project.id, (current) => ({
          ...current,
          composerDraft: {
            ...current.composerDraft,
            prompt,
            updatedAt: Date.now(),
          },
          updatedAt: Date.now(),
        }));
      else
        updateHomeDraft({
          ...draft,
          prompt,
          updatedAt: Date.now(),
        });
    },
  };
}

export function workbenchReviewBindings(
  model: WorkbenchController,
): Pick<ComponentProps<typeof shellPanels.tasks>, "onCommentsChange"> {
  const { activeProject, updateProject } = model;
  return {
    onCommentsChange: (reviewComments) => {
      if (activeProject)
        updateProject(activeProject.id, (project) => ({
          ...project,
          reviewComments,
          updatedAt: Date.now(),
        }));
    },
  };
}
