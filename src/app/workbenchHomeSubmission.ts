import { isTauri } from "@tauri-apps/api/core";
import {
  isAutoRouting,
  resolvePickerAutoSelection,
  type ModelSelection,
} from "../features/models/index.ts";
import { homeModelSelection } from "../domain/modelSelection";
import {
  createProject,
  emptyDraft,
  type CreateProjectInput,
  readProviderConnections,
} from "../features/creation/index.ts";
import {
  updateProjectChatView,
  agentConnection,
  desktopAgentLifecycle,
  clearSentPendingDraft,
  configureAgentProxy,
  prepareAgentAttachments,
  codexGenerationPrompt,
} from "../features/agent/index.ts";
import type { WorkbenchLayoutPorts } from "./useWorkbenchLayout.ts";
import type { WorkbenchProjectPorts } from "./useWorkbenchProject.ts";
import type { WorkbenchConversationActionsPorts } from "./workbenchConversationActions.ts";

function validateHomeCodexPreconditions(
  input: CreateProjectInput,
  submitLocked: boolean,
  saveState: string,
): string | undefined {
  if (submitLocked) return "正在开始创作，请稍候。";
  if (!["saved", "saving"].includes(saveState))
    return "请先处理项目读取或保存提示，当前未提交生成。";
  if (!input.prompt.trim() || input.prompt.length > 4000)
    return "请输入 1 至 4,000 字的创作提示词。";
  if (input.privacyMode && input.privacyMode !== "byok_local")
    return "当前隐私模式不允许 Codex 账号调用，草稿与参考图已保留。";
  if (!navigator.onLine) return "当前离线，草稿与参考图已保留。";
  const state = agentConnection.getState();
  if (state.sending || state.preparing || state.pendingApproval)
    return "请先完成或停止当前 Agent 任务，再开始新项目。";
  return undefined;
}

export function workbenchHomeSubmission(
  layout: WorkbenchLayoutPorts,
  project: WorkbenchProjectPorts,
  drafts: WorkbenchConversationActionsPorts,
) {
  const { setActive, activePageRef, setChat } = layout;
  const {
    persistence,
    creationRef,
    commitCreation,
    saveStateRef,
    homeCodexStarting,
    activeProjectIdRef,
    replaceCanvasItems,
    updateProject,
    submitImageCommand,
    submitLock,
  } = project;
  const { updateHomeDraft } = drafts;
  async function executeHomeCodexProject(
    input: CreateProjectInput,
    selection: ModelSelection,
  ): Promise<string | undefined> {
    const previousProjectId = creationRef.current.activeProjectId;
    const draftAtStart = creationRef.current.homeDraft;
    const attachments = input.attachments.map((item) => ({ ...item }));
    submitLock.current = true;
    homeCodexStarting.current = true;
    try {
      codexGenerationPrompt(input.prompt, selection, input.outputCount);
      // Validate immutable originals locally before creating a project or a turn.
      await prepareAgentAttachments(attachments, {
        signal: new AbortController().signal,
      });
      if (
        activePageRef.current !== "landing" ||
        creationRef.current.activeProjectId !== previousProjectId
      )
        return "页面或项目已切换，当前未提交；首页草稿仍保留。";
      const created = createProject({
        prompt: input.prompt.trim(),
        requirementSheets: input.requirementSheets,
        commercialGuides: input.commercialGuides,
        model: "",
        modelSelection: selection,
        kind: "image",
        attachments,
        privacyMode: input.privacyMode,
        outputCount: input.outputCount,
      });
      // Keep an unsent Agent draft in the project if connection or send fails.
      const project = updateProjectChatView(created, () => ({
        ...created,
        ...(isTauri() ? { messages: [] } : {}),
        composerDraft: {
          ...created.composerDraft,
          prompt: input.prompt.trim(),
          pendingAgent: true,
          conversationChannel: "codex" as const,
        },
      }));
      commitCreation({
        ...creationRef.current,
        projects: [project, ...creationRef.current.projects],
        activeProjectId: project.id,
      });
      activeProjectIdRef.current = project.id;
      const transitionToWorkspace = () => {
        if (
          creationRef.current.activeProjectId !== project.id ||
          activePageRef.current !== "landing"
        )
          return;
        activePageRef.current = "workspace";
        setActive("workspace");
        setChat(true);
        replaceCanvasItems(project.items);
      };
      if (
        typeof document !== "undefined" &&
        "startViewTransition" in document
      ) {
        const transition = (
          document as Document & {
            startViewTransition: (cb: () => void) => {
              updateCallbackDone: Promise<void>;
            };
          }
        ).startViewTransition(transitionToWorkspace);
        await transition.updateCallbackDone;
      } else {
        transitionToWorkspace();
      }
      agentConnection.syncProject();
      await persistence.flush();
      const ownsProject = () =>
        creationRef.current.activeProjectId === project.id &&
        activePageRef.current === "workspace";
      if (!ownsProject()) return "项目已切换，当前未发送；原项目草稿仍保留。";
      configureAgentProxy(
        agentConnection,
        import.meta.env.VITE_KK_AGENT_PROXY === "1",
      );
      await desktopAgentLifecycle.connect(true, project.id);
      if (!ownsProject()) return "项目已切换，当前未发送；原项目草稿仍保留。";
      const currentProject = project;
      const result = await agentConnection.sendMessage(input.prompt.trim(), {
        selection,
        outputCount: input.outputCount,
        attachments,
        canvasSource: { nodeId: project.items[0].id, kind: "image" },
        isTemporary: Boolean(
          currentProject?.activeChatId &&
          currentProject.chats?.[currentProject.activeChatId]?.isTemporary,
        ),
      });
      if (!result.ok) return result.error ?? "发送未确认，草稿仍保留。";
      updateProject(project.id, (current) =>
        clearSentPendingDraft(
          current,
          project.composerDraft,
          project.activeChatId,
        ),
      );
      if (creationRef.current.homeDraft === draftAtStart)
        updateHomeDraft(emptyDraft());
      await persistence.flush();
      return undefined;
    } catch (error) {
      return error instanceof Error
        ? error.message
        : "无法连接 Codex，草稿仍保留。";
    } finally {
      homeCodexStarting.current = false;
      submitLock.current = false;
    }
  }

  async function handleCreateProject(
    input: CreateProjectInput,
  ): Promise<string | undefined> {
    const draftSelection = homeModelSelection(input);
    const selection = isAutoRouting(draftSelection)
      ? resolvePickerAutoSelection(
          input.kind === "text" ? "chat" : "image",
          readProviderConnections(),
          agentConnection.getState().status === "connected",
        )
      : draftSelection;
    if (!selection)
      return "请在模型设置中启用对应能力的模型，或登录 CLI 账号。草稿已保留。";
    if (selection !== draftSelection)
      input = {
        ...input,
        model: selection.model,
        modelSelection: selection,
        providerConnectionId: selection.connectionId,
      };
    if (selection.source === "api")
      return submitImageCommand({
        origin: "home",
        input: {
          ...input,
          model: selection.model,
          providerConnectionId: selection.connectionId,
        },
      });
    const error = validateHomeCodexPreconditions(
      input,
      submitLock.current,
      saveStateRef.current,
    );
    if (error) return error;
    return executeHomeCodexProject(input, selection);
  }
  return { handleCreateProject };
}
