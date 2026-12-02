import { confirmSkillDraftSave } from "./skillDraftSave.ts";
import { type ModelSelection } from "../features/models/index.ts";
import {
  applySkillInstructions,
  type SkillRecord,
} from "../features/skills/index.ts";
import {
  activeChat,
  projectChatView,
  type CreationDraft,
  type ChatItemDraft,
  sameJson,
  readProviderConnections,
} from "../features/creation/index.ts";
import { updateProjectChatView } from "../features/agent/index.ts";
import type { WorkbenchProjectPorts } from "./useWorkbenchProject.ts";

export function workbenchConversationActions(project: WorkbenchProjectPorts) {
  const {
    persistence,
    creationRef,
    commitCreation,
    activeProjectIdRef,
    activeProject,
    replaceCanvasItems,
    updateProject,
    submitImageCommand,
  } = project;
  function updateHomeDraft(
    draft: CreationDraft,
    changes?: Partial<CreationDraft>,
  ): void {
    const next = {
      ...creationRef.current,
      homeDraft: {
        ...(changes ? creationRef.current.homeDraft : draft),
        ...changes,
        updatedAt: Date.now(),
      },
    };
    commitCreation(next, changes);
  }
  async function applySkillToHome(record: SkillRecord): Promise<string> {
    const blocked = persistence.getWriteBlockReason();
    if (blocked) return blocked;
    const draft = creationRef.current.homeDraft;
    try {
      updateHomeDraft({
        ...draft,
        prompt: applySkillInstructions(draft.prompt, record),
        updatedAt: Date.now(),
      });
    } catch (error) {
      console.warn("[App] Failed to apply skill to home draft:", error);
      return "应用失败：Skill 指令与当前草稿合计超过 4000 字，原草稿未改变。";
    }
    return confirmSkillDraftSave(persistence.flush, "首页");
  }
  async function applySkillToProject(record: SkillRecord): Promise<string> {
    const blocked = persistence.getWriteBlockReason();
    if (blocked) return blocked;
    const project = creationRef.current.projects.find(
      (item) => item.id === creationRef.current.activeProjectId,
    );
    if (!project) return "当前没有可应用的项目草稿。";
    try {
      updateProject(project.id, (current) => ({
        ...current,
        composerDraft: {
          ...current.composerDraft,
          prompt: applySkillInstructions(current.composerDraft.prompt, record),
          updatedAt: Date.now(),
        },
        updatedAt: Date.now(),
      }));
    } catch (error) {
      console.warn("[App] Failed to apply skill to project draft:", error);
      return "应用失败：Skill 指令与当前项目草稿合计超过 4000 字，原草稿未改变。";
    }
    return confirmSkillDraftSave(persistence.flush, "项目");
  }
  async function handleSendMessage(message: string): Promise<boolean | string> {
    const project = creationRef.current.projects.find(
      (project) => project.id === activeProjectIdRef.current,
    );
    if (!project) return false;
    const draft = projectChatView(project).composerDraft;
    let connectionId =
      draft.providerConnectionId ??
      (draft.modelSelection?.source === "api"
        ? draft.modelSelection.connectionId
        : undefined);
    if (project.chats && !connectionId) {
      const binding = activeChat(project)?.legacyProviderBinding as
        | {
            providerBaseUrl?: string;
            providerCredentialRef?: string;
            providerProtocol?: string;
            providerAuthMode?: string;
            providerConnectionId?: string;
          }
        | undefined;
      const matching =
        binding &&
        typeof binding.providerBaseUrl === "string" &&
        typeof binding.providerCredentialRef === "string"
          ? readProviderConnections().filter(
              (connection) =>
                connection.baseUrl === binding.providerBaseUrl &&
                connection.credentialRef === binding.providerCredentialRef &&
                (!binding.providerConnectionId ||
                  connection.id === binding.providerConnectionId) &&
                (!binding.providerProtocol ||
                  connection.protocol === binding.providerProtocol) &&
                (!binding.providerAuthMode ||
                  connection.authMode === binding.providerAuthMode),
            )
          : [];
      if (matching.length !== 1)
        return "请为当前聊天明确选择模型连接；不会借用其他聊天的账号，草稿仍保留。";
      connectionId = matching[0].id;
    }
    const error = await submitImageCommand({
      origin: "chat",
      input: {
        prompt: message,
        model: draft.model || project.model,
        providerConnectionId: connectionId,
        kind: draft.kind,
        media: draft.media,
        attachments: draft.attachments,
        imageSize: draft.kind === "image" ? draft.imageSize : undefined,
        privacyMode: draft.privacyMode,
        outputCount: draft.outputCount,
      },
    });
    return error ?? true;
  }
  function handleProjectDraftChange(
    draft: CreationDraft,
    expected?: CreationDraft,
  ): boolean {
    if (!activeProject) return false;
    const projectId = activeProject.id;
    const chatId = activeProject.activeChatId;
    const legacy = activeProject.chats === undefined && chatId === undefined;
    const legacyDraft = activeProject.composerDraft;
    let applied: CreationDraft | ChatItemDraft | undefined;
    updateProject(projectId, (project) => {
      if (legacy) {
        if (
          creationRef.current.version !== 2 ||
          project.chats !== undefined ||
          project.activeChatId !== undefined ||
          JSON.stringify(project.composerDraft) !==
            JSON.stringify(expected ?? legacyDraft)
        )
          return project;
        const composerDraft = { ...draft, updatedAt: Date.now() };
        applied = composerDraft;
        return {
          ...project,
          composerDraft,
          updatedAt: Date.now(),
        };
      }
      if (!chatId || !project.chats?.[chatId]) return project;
      const scoped = projectChatView({ ...project, activeChatId: chatId });
      if (
        expected &&
        !sameJson(
          {
            ...scoped.composerDraft,
            text:
              (scoped.composerDraft as ChatItemDraft).text ??
              scoped.composerDraft.prompt,
          },
          {
            ...expected,
            text: (expected as ChatItemDraft).text ?? expected.prompt,
          },
        )
      )
        return project;
      const updated = updateProjectChatView(scoped, (current) => ({
        ...current,
        composerDraft: { ...draft, updatedAt: Date.now() },
        updatedAt: Date.now(),
      }));
      applied = updated.chats?.[chatId]?.draft;
      return projectChatView({
        ...updated,
        activeChatId: project.activeChatId,
      });
    });
    const saved = creationRef.current.projects.find(
      ({ id }) => id === projectId,
    );
    return (
      applied !== undefined &&
      (chatId ? saved?.chats?.[chatId]?.draft : saved?.composerDraft) ===
        applied
    );
  }

  function handleProjectModelChange(
    model: string,
    selection?: ModelSelection,
  ): void {
    if (!activeProject) return;
    const updated = updateProjectChatView(activeProject, () => ({
      ...activeProject,
      composerDraft: {
        ...activeProject.composerDraft,
        model,
        kind:
          selection?.kind && selection.kind !== "unknown"
            ? selection.kind
            : activeProject.composerDraft.kind,
        modelSelection: selection ?? { source: "api", model },
        conversationChannel: "direct" as const,
        pendingAgent: undefined,
        providerConnectionId: selection?.connectionId,
        updatedAt: Date.now(),
      },
      updatedAt: Date.now(),
    }));
    commitCreation({
      ...creationRef.current,
      projects: creationRef.current.projects.map((project) =>
        project.id === updated.id ? updated : project,
      ),
    });
    replaceCanvasItems(updated.items);
  }
  function handleSelectChat(chatId: string): void {
    if (!activeProject) return;
    updateProject(activeProject.id, (proj) =>
      projectChatView({
        ...proj,
        activeChatId: chatId,
        updatedAt: Date.now(),
      }),
    );
  }

  function handleDeleteMessage(messageId: string): void {
    if (!activeProject) return;
    updateProject(activeProject.id, (project) => {
      const activeChatId = project.activeChatId;
      if (activeChatId && project.chats && project.chats[activeChatId]) {
        const chat = project.chats[activeChatId];
        return {
          ...project,
          chats: {
            ...project.chats,
            [activeChatId]: {
              ...chat,
              messages: chat.messages.filter((m) => m.id !== messageId),
              updatedAt: Date.now(),
            },
          },
          messages: project.messages.filter(
            (message) => message.id !== messageId,
          ),
          updatedAt: Date.now(),
        };
      }
      return {
        ...project,
        messages: project.messages.filter(
          (message) => message.id !== messageId,
        ),
        updatedAt: Date.now(),
      };
    });
  }
  return {
    updateHomeDraft,
    applySkillToHome,
    applySkillToProject,
    handleSendMessage,
    handleProjectDraftChange,
    handleProjectModelChange,
    handleSelectChat,
    handleDeleteMessage,
  };
}
export type WorkbenchConversationActionsPorts = ReturnType<
  typeof workbenchConversationActions
>;
