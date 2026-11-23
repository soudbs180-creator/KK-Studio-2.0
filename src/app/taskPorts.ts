import { isReplacement } from "./useReferenceReplacementTasks.ts";
import type { AgentConversationProps } from "../components/AgentConversationMessages.tsx";
import { imageCapabilitiesForSelection } from "../features/models/index.ts";
import { readProviderConnections } from "../integrations/providers/providerStore.ts";
import type { ModelSelection } from "../../packages/creation-contracts/index.ts";
import type React from "react";
import type { SetStateAction } from "react";
import type {
  CreationProject,
  CreationSnapshot,
} from "../domain/creationTypes.ts";
import type { Asset } from "../domain/assets.ts";
import type { SaveState } from "../features/creation/index.ts";
import type { CanvasCollectionItem } from "../domain/canvasItems.ts";
import {
  agentConnection,
  clearSentPendingDraft,
  sendProjectAgentMessage,
} from "../features/agent/index.ts";
import { loadStoredAsset } from "../features/creation/index.ts";

/** App composition owns the concrete services; feature code only receives these ports. */
export function canvasPorts(
  items: CanvasCollectionItem[] | undefined,
  flush?: () => Promise<void>,
) {
  return {
    items,
    flush,
    assets: { read: loadStoredAsset },
    agent: agentConnection,
    modelCapabilities: (selection: ModelSelection) =>
      imageCapabilitiesForSelection(selection, readProviderConnections()),
  };
}

export function submitPorts(homeModelConfig: {
  model: string;
  configured: boolean;
}) {
  return {
    homeModelConfig,
    generateFromCanvas: agentConnection.generateFromCanvas,
  };
}

export interface AppTaskCoordinationParams {
  creationRef: React.MutableRefObject<CreationSnapshot>;
  updateProject: (
    id: string,
    update: (project: CreationProject) => CreationProject,
  ) => void;
  commitCreation: (snapshot: CreationSnapshot) => void;
  persistence: {
    state: SaveState;
    flush: () => Promise<void>;
    loadEpoch?: number;
  };
  activeProjectIdRef: React.MutableRefObject<string | null | undefined>;
  replaceCanvasItems: (
    action: SetStateAction<CanvasCollectionItem[]>,
  ) => CanvasCollectionItem[];
  setAssets: React.Dispatch<SetStateAction<Asset[]>>;
  homeModelConfig: {
    model: string;
    configured: boolean;
  };
  saveState: string;
  onOpenSettingsProviders: () => void;
  onNavigateToWorkspace: () => void;
}

export function projectAgentComposerPorts({
  project,
  creationRef,
  updateProject,
  submitReferences,
  cancelReferences,
  retryTask,
}: {
  project: CreationProject;
  creationRef: AppTaskCoordinationParams["creationRef"];
  updateProject: AppTaskCoordinationParams["updateProject"];
  submitReferences: NonNullable<
    AgentConversationProps["referenceReplacement"]
  >["submit"];
  cancelReferences: NonNullable<
    AgentConversationProps["referenceReplacement"]
  >["cancel"];
  retryTask: (projectId: string, taskId: string) => void;
}): Pick<
  AgentConversationProps,
  "canvasImages" | "referenceReplacement" | "onSend"
> {
  const { id: projectId, activeChatId: chatId } = project;
  return {
    canvasImages: project.items.filter(
      (item) => item.kind === "image" && item.assetId,
    ),
    referenceReplacement: chatId
      ? {
          projectId,
          chatId,
          tasks: project.tasks.filter(
            (task) => task.originChatId === chatId && isReplacement(task),
          ),
          submit: submitReferences,
          cancel: cancelReferences,
          retry: (taskId) => retryTask(projectId, taskId),
        }
      : undefined,
    onSend: async (message, attachments, selection) => {
      const snapshot = creationRef.current;
      const current = snapshot.projects.find((entry) => entry.id === projectId);
      if (
        current?.activeChatId !== chatId ||
        snapshot.activeProjectId !== projectId
      )
        return { ok: false, error: "聊天已切换，未发送；原草稿仍保留。" };
      const draftAtSend = current?.composerDraft;
      const result = await sendProjectAgentMessage(
        agentConnection,
        current,
        message,
        attachments,
        selection,
      );
      if (result.ok)
        updateProject(projectId, (entry) =>
          clearSentPendingDraft(entry, draftAtSend, chatId),
        );
      return result;
    },
  };
}
