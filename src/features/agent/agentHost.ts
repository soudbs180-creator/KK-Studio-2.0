import { guardAgentInstruction } from "./agentCreativeContext.ts";
import type { z } from "zod";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { attachmentNodeBatch } from "../../domain/nativeAgentTools.ts";
import { blobDataUrl } from "../../runtime/blobDataUrl.ts";
import type { CanvasCollectionItem } from "../../domain/canvasItems.ts";
import { createBrowserConfigToolHost } from "../providers/index.ts";
import type { createConfigToolHost } from "../providers/index.ts";
import {
  createPluginSettingsPort,
  type McpPluginProjection,
} from "../mcp/index.ts";
import { confirmAction } from "../../runtime/confirmAction.ts";
import { reconcileProjectCanvas } from "../../domain/projectCanvas.ts";
import {
  projectChatExecutionBlockReason,
  activeChat,
  updateActiveChat,
  type CreationProject,
} from "../creation/index.ts";
import {
  applyAgentOpsToItems,
  assertCanvasDelivery,
  buildAgentSnapshot,
} from "./agentCanvas.ts";
import type { AgentOpResult } from "./agentConnection.ts";
import type { AgentChatItem, CanvasAgentOp, ChatScope } from "./agentTypes.ts";
import { storeGeneratedAsset } from "../creation/index.ts";
import { appendImageTaskResults } from "../creation/index.ts";
import type { AgentCanvasView } from "./agentCanvasView.ts";
import type { PlanTool, StageOrchestrator } from "./orchestrator.ts";
import type { StagePlan } from "../../domain/stagePlan.ts";
import { sameJson } from "../creation/index.ts";
import { agentAnswerabilityError } from "./agentAnswerability.ts";
import type {
  AgentToolRuntime,
  AgentOpExecutionContext,
} from "./agentToolRuntime.ts";
import { prepareAgentOperationPlan } from "./agentOperationPlan.ts";
import { sumTokenUsage } from "../../domain/tokenUsage.ts";
import { closeWorkTicket, openWorkTicket } from "./superagentSession.ts";
import { agentOperationLockReason } from "./agentOperationLocks.ts";
import {
  createAgentCollaboration,
  type HeadlessTeamApproval,
} from "./delegation/agentCollaboration.ts";
import {
  executeReversePromptFlowCore,
  executeGetResultCore,
  reversePromptFlowInputSchema,
} from "./reversePromptFlow.ts";

export interface AgentHostOptions {
  mcpProjection?: McpPluginProjection;
  caption?: import("./reversePromptFlow.ts").ReversePromptFlowOptions["caption"];
  configTools?: ReturnType<typeof createConfigToolHost>;
  toolRuntime?: AgentToolRuntime;
  getScopeKey?(): string;
  getView?(): AgentCanvasView | null;
  getProject(): CreationProject | undefined;
  getProjects?(): readonly CreationProject[];
  getRevision?(): number;
  getExecutionBlockReason?(): string | undefined;
  getTeamBlockReason?(): string | undefined;
  authorizeTeam?(
    approval: HeadlessTeamApproval,
    signal: AbortSignal,
  ): Promise<boolean>;
  commit(project: CreationProject): void;
  flush?(): Promise<void>;
  flushForMutation?(
    acquire: (savedRevision: number) => Promise<void>,
  ): Promise<void>;
  generate(
    node: CanvasCollectionItem,
    prompt: string,
    signal?: AbortSignal,
    validate?: () => string | undefined,
  ): Promise<{ taskId?: string; error?: string }>;
  /** Stage 编排器：存在时宿主暴露 plan 工具面（A1）。 */
  orchestrator?: StageOrchestrator;
  /** 可选的模型白名单限制（或由当前活动会话获取）。 */
  modelAllowlist?: string[] | (() => string[] | undefined);
}

/** MCP 请求通过 KK 领域和任务入口落地，不直接持有 Provider 凭据。 */
export function createAgentHost(options: AgentHostOptions) {
  let configTools = options.configTools;
  const getExecutionBlockReason = () =>
    options.getExecutionBlockReason?.() ??
    projectChatExecutionBlockReason(options.getProject());
  const getChatScope = (): ChatScope | null => {
    const project = options.getProject();
    return project
      ? { projectId: project.id, chatId: project.activeChatId ?? null }
      : null;
  };
  const scopeKey = () =>
    options.getScopeKey?.() ?? JSON.stringify(getChatScope());
  const collaboration = createAgentCollaboration({
    pipeline: options.toolRuntime?.delegationPipeline,
    getScope: () => (getChatScope() ? scopeKey() : undefined),
    getBlockReason: () =>
      options.getTeamBlockReason?.() ?? getExecutionBlockReason(),
    getView: () => options.getView?.(),
    authorize: options.authorizeTeam,
    isProjectAsset: (ref) =>
      options.getProject()?.items.some((item) => item.assetId === ref) ?? false,
  });
  const getModelAllowlist = (): string[] | undefined => {
    const project = options.getProject();
    const override =
      typeof options.modelAllowlist === "function"
        ? options.modelAllowlist()
        : options.modelAllowlist;
    const allowed =
      override !== undefined
        ? override
        : project?.chats
          ? (project.chats[project.activeChatId ?? ""]?.modelAllowlist ?? [])
          : undefined;
    return allowed === undefined
      ? undefined
      : Array.isArray(allowed) &&
          allowed.every((model) => typeof model === "string")
        ? [...allowed]
        : [];
  };
  const assertExecutable = () => {
    const reason = getExecutionBlockReason();
    if (reason) throw new Error(reason);
  };
  let canvasClock: { revision: number; inputs: readonly unknown[] } | undefined;
  function getCanvasRevision() {
    const revision = options.getRevision?.();
    const project = options.getProject();
    if (revision === undefined || !project) return revision;
    const chat = activeChat(project);
    // The storage counter advances on every transcript delta. Tool preconditions
    // follow the canvas and its authoring context, not the transcript.
    const inputs = [
      project.id,
      project.name,
      project.activeChatId,
      chat?.mainAgent,
      chat?.agentThreadId ?? project.agentThreadId,
      chat?.modelAllowlist,
      project.items,
      project.canvas,
      project.tasks,
      project.model,
      project.providerCredentialRef,
    ];
    const previous = canvasClock;
    if (
      previous &&
      inputs.every((input, index) => input === previous.inputs[index])
    )
      return previous.revision;
    canvasClock = {
      revision: Math.max(revision, (previous?.revision ?? -1) + 1),
      inputs,
    };
    return canvasClock.revision;
  }
  async function runMutation<T>(
    revision: number,
    signal: AbortSignal | undefined,
    execute: (assertCurrent: () => void) => Promise<T>,
    getRevision: (() => number | undefined) | undefined = options.getRevision,
    flushAfter = true,
  ): Promise<T> {
    const scope = scopeKey();
    const check = () => {
      signal?.throwIfAborted();
      assertExecutable();
      if (scopeKey() !== scope || getRevision?.() !== revision)
        throw new Error("ERR_REV_CONFLICT");
    };
    const run = async () => {
      check();
      const result = await execute(check);
      if (flushAfter) await options.flush?.();
      return result;
    };
    if (!isTauri()) {
      if (!globalThis.navigator?.locks) return run();
      return navigator.locks.request("kk:agent:creation", { signal }, run);
    }
    check();
    const owner = crypto.randomUUID();
    try {
      const acquire = async (expectedRevision: number) => {
        check();
        try {
          await invoke("agent_mutation_begin", { expectedRevision, owner });
        } catch (error) {
          throw new Error(
            typeof error === "string" ? error : "ERR_AGENT_MUTATION_LOCK",
            { cause: error },
          );
        }
      };
      if (options.flushForMutation) await options.flushForMutation(acquire);
      else {
        const storageRevision = options.getRevision?.();
        if (storageRevision === undefined) throw new Error("ERR_REV_CONFLICT");
        await options.flush?.();
        await acquire(storageRevision);
      }
      return await run();
    } finally {
      await invoke("agent_mutation_end", { owner });
    }
  }

  const host = {
    ...(options.mcpProjection
      ? {
          getMcpTools: () => options.mcpProjection!.snapshot(),
          subscribeMcpTools: (listener: () => void) =>
            options.mcpProjection!.subscribe(listener),
          async executeMcpTool(
            name: string,
            input: Record<string, unknown>,
            signal?: AbortSignal,
          ) {
            assertExecutable();
            const revision = options.getRevision?.();
            const execute = () =>
              options.mcpProjection!.invoke(name, input, signal);
            if (
              revision !== undefined &&
              [
                "plan_patch_stage",
                "plan_update_stage_state",
                "plan_replan",
              ].includes(name)
            )
              return runMutation(revision, signal, execute);
            return execute();
          },
        }
      : {}),
    async importAttachmentNodes(
      batch: z.infer<typeof attachmentNodeBatch>,
      read: (id: string) => Promise<Blob>,
      signal: AbortSignal,
    ) {
      assertExecutable();
      const scope = scopeKey();
      const { nodes } = attachmentNodeBatch.parse(batch);
      if (new Set(nodes.map(({ id }) => id)).size !== nodes.length)
        throw new Error("附件节点 ID 重复。");
      const items = await Promise.all(
        nodes.map(async (node): Promise<CanvasCollectionItem> => {
          const source = await blobDataUrl(await read(node.attachmentId));
          signal.throwIfAborted();
          const asset = await storeGeneratedAsset({
            source,
            sourceKind: "upload",
            isAiGenerated: false,
            tags: [],
            signal,
          });
          return {
            id: node.id,
            kind: "image",
            title: node.title,
            description: "会话附件",
            assetId: asset.assetId,
            preview: asset.preview,
            referenceOnly: true,
            canvasPresentation: {
              width: Math.max(80, node.width),
              height: Math.max(44, node.height),
            },
          };
        }),
      );
      assertExecutable();
      signal.throwIfAborted();
      const current = options.getProject();
      if (!current || scope !== scopeKey())
        throw new Error("项目或会话已切换。");
      if (items.some(({ id }) => current.items.some((item) => item.id === id)))
        throw new Error("画布已存在相同的附件节点。");
      const positions = { ...current.canvas.positions };
      for (const { id, position } of nodes) positions[id] = position;
      options.commit({
        ...current,
        updatedAt: Date.now(),
        items: [...current.items, ...items],
        canvas: { ...current.canvas, positions },
      });
      await options.flush?.();
      return { nodes: items.map(({ id, assetId }) => ({ id, assetId })) };
    },
    async executeConfigTool(
      name: string,
      input: unknown,
      signal?: AbortSignal,
    ) {
      assertExecutable();
      configTools ??= createBrowserConfigToolHost(
        options.mcpProjection
          ? createPluginSettingsPort(
              options.mcpProjection,
              window.localStorage,
              (ids) =>
                confirmAction(
                  `确认修改插件设置：${ids.join("、")}？修改前会保存可撤销快照。`,
                ),
            )
          : undefined,
      );
      return configTools.execute(name, input, signal);
    },
    async executeReversePromptFlow(input: unknown, signal?: AbortSignal) {
      assertExecutable();
      const project = options.getProject();
      if (!project) throw new Error("没有活动项目");
      const boundScope = scopeKey();
      if (options.caption) {
        const request = reversePromptFlowInputSchema.parse(input);
        if (request.autoRun)
          throw new Error("请先创建反推流程，再通过画布生成工具确认执行。");
        if (
          !project.items.some(
            ({ id, kind, assetId }) =>
              id === request.imageNodeId && kind === "image" && assetId,
          )
        )
          throw new Error(
            "请先将原图归档到当前画布，再用原图节点 ID 建立流程。",
          );
      }
      const { nextProject, result } = await executeReversePromptFlowCore(
        project,
        input,
        {
          generate: options.generate,
          signal,
          modelAllowlist: getModelAllowlist(),
          caption: options.caption,
        },
      );
      signal?.throwIfAborted();
      assertExecutable();
      if (
        boundScope !== scopeKey() ||
        (options.caption && options.getProject() !== project)
      )
        throw new Error("项目或画布已变化，请重新读取后再建立反推流程。");
      options.commit(nextProject);
      await options.flush?.();
      options.getView?.()?.selectNodes?.([result.configNodeId]);
      return result as unknown as Record<string, unknown>;
    },
    async executeGetResult(input: unknown, signal?: AbortSignal) {
      assertExecutable();
      const project = options.getProject();
      if (!project) throw new Error("没有活动项目");
      const result = await executeGetResultCore(project, input, {
        signal,
        getProject: options.getProject,
      });
      return result as unknown as Record<string, unknown>;
    },
    getChatScope,
    getCreativeMode: () =>
      activeChat(options.getProject())?.draft.creativeContextMode ??
      options.getProject()?.composerDraft.creativeContextMode ??
      ("smart" as const),
    async guardCreativeInstruction(
      ...args: Parameters<
        NonNullable<
          import("./agentConnection.ts").AgentBridge["guardCreativeInstruction"]
        >
      >
    ) {
      const project = options.getProject();
      if (!project) throw new Error("当前项目已关闭。");
      return guardAgentInstruction(project, ...args);
    },
    getExecutionAdapter: () => activeChat(options.getProject())?.mainAgent,
    getExecutionBlockReason,
    getModelAllowlist,
    readAgentThread() {
      if (getExecutionBlockReason()) return;
      const project = options.getProject();
      return project?.chats
        ? activeChat(project)?.agentThreadId
        : project?.agentThreadId;
    },
    knownAgentProjects() {
      if (getExecutionBlockReason()) return [];
      return (options.getProjects?.() ?? [])
        .filter((project) => !projectChatExecutionBlockReason(project))
        .flatMap<{
          projectId: string;
          chatId: string | null;
          threadId?: string;
        }>((project) =>
          project.chats
            ? Object.values(project.chats).map((chat) => ({
                projectId: project.id,
                chatId: chat.id,
                threadId: chat.agentThreadId,
              }))
            : [
                {
                  projectId: project.id,
                  chatId: null,
                  threadId: project.agentThreadId,
                },
              ],
        );
    },
    async saveAgentThread(threadId: string, projectId: string) {
      assertExecutable();
      const project = options.getProject();
      if (!project || project.id !== projectId)
        throw new Error("项目已切换，未保存到其他项目。");
      if (!/^[A-Za-z0-9_-]{1,160}$/.test(threadId))
        throw new Error("Agent 线程身份无效，未保存。");
      if (
        (options.getProjects?.() ?? [project]).some((candidate) =>
          candidate.chats
            ? Object.values(candidate.chats).some(
                (chat) =>
                  chat.agentThreadId === threadId &&
                  (candidate.id !== project.id ||
                    chat.id !== project.activeChatId),
              )
            : candidate.agentThreadId === threadId &&
              candidate.id !== project.id,
        )
      )
        throw new Error("线程属于其他聊天，未改写当前聊天的归属。");
      if (project.chats) {
        if (activeChat(project)?.agentThreadId !== threadId)
          options.commit(
            updateActiveChat(project, (chat) => ({
              ...chat,
              agentThreadId: threadId,
              updatedAt: Date.now(),
            })),
          );
      } else if (project.agentThreadId !== threadId)
        options.commit({
          ...project,
          agentThreadId: threadId,
          updatedAt: Date.now(),
        });
      await options.flush?.();
    },
    readAgentMessages(): AgentChatItem[] {
      const project = options.getProject();
      return (activeChat(project)?.messages ?? []).map(
        ({ content, ...message }) =>
          ({ ...message, text: content }) as AgentChatItem,
      );
    },
    async saveAgentMessages(messages: AgentChatItem[], scope: ChatScope) {
      assertExecutable();
      const project = options.getProject();
      if (
        !project ||
        project.id !== scope.projectId ||
        (project.activeChatId ?? null) !== scope.chatId
      )
        throw new Error("聊天已切换，未保存到其他聊天。");
      if (!project.chats) return;
      const ownThread = activeChat(project)?.agentThreadId;
      if (
        ownThread &&
        messages.some(
          (message) => message.threadId && message.threadId !== ownThread,
        )
      )
        throw new Error("历史包含其他聊天的线程，原件已保留。");
      if (
        messages.some(
          (message) =>
            !message ||
            typeof message.text !== "string" ||
            typeof message.id !== "string" ||
            !message.id ||
            !["user", "assistant", "system", "tool", "error"].includes(
              message.role,
            ),
        )
      )
        throw new Error("聊天历史格式无效，原件已保留。");
      const nextMessages = messages.map(({ text, ...message }) => ({
        ...message,
        content: text,
      }));
      if (
        !sameJson(
          JSON.parse(JSON.stringify(activeChat(project)?.messages ?? null)),
          JSON.parse(JSON.stringify(nextMessages)),
        )
      )
        options.commit(
          updateActiveChat(project, (chat) => ({
            ...chat,
            messages: nextMessages,
            tokenUsage: sumTokenUsage(nextMessages),
            updatedAt: Date.now(),
          })),
        );
      await options.flush?.();
    },
    readGoogleConversation() {
      if (getExecutionBlockReason()) return;
      const project = options.getProject();
      const chat = activeChat(project);
      if (!chat) return project?.googleConversation;
      const context = chat.googleConversation as
        | import("../../domain/googleConversation.ts").GoogleConversation
        | undefined;
      return context
        ? {
            ...context,
            messages: chat.messages
              .slice(-200)
              .map(({ content, ...message }) => ({
                ...message,
                text: content,
              })) as typeof context.messages,
          }
        : undefined;
    },
    saveGoogleConversation(
      record: import("../../domain/googleConversation.ts").GoogleConversation,
      projectId: string,
    ) {
      assertExecutable();
      const project = options.getProject();
      if (!project || project.id !== projectId)
        throw new Error("项目已切换，未保存旧会话。");
      if (project.chats) {
        const { messages, ...context } = record;
        options.commit(
          updateActiveChat(project, (chat) => {
            const merged = [...chat.messages];
            for (const { text, ...message } of messages) {
              const index = merged.findIndex(
                (previous) => previous.id === message.id,
              );
              if (index < 0) merged.push({ ...message, content: text });
              else
                merged[index] = { ...merged[index], ...message, content: text };
            }
            return {
              ...chat,
              googleConversation: context,
              messages: merged,
              updatedAt: Date.now(),
            };
          }),
        );
      } else
        options.commit({
          ...project,
          googleConversation: record,
          updatedAt: Date.now(),
        });
    },
    hasGeneratedImage(id: string) {
      const project = options.getProject();
      return Boolean(
        project?.agentGeneratedImageIds?.includes(id) ||
        project?.items.some((item) => item.id === id),
      );
    },
    /** 当前项目的编排计划（只读权威来源，供 UI/Agent 状态条）。 */
    stagePlans(): StagePlan[] {
      return options.getProject()?.stagePlans ?? [];
    },
    /** Stage 编排器工具面（A1）；未注入编排器时返回空（不提供计划能力）。 */
    planTools(): PlanTool[] {
      return options.orchestrator && !getExecutionBlockReason()
        ? options.orchestrator.planTools()
        : [];
    },
    async importGeneratedImage(input: {
      id: string;
      blob: Blob;
      projectId: string;
      signal: AbortSignal;
      sourceNodeId?: string;
      provider?: "Google Gemini";
      model?: string;
      effectiveModel?: string;
    }): Promise<void> {
      assertExecutable();
      const boundScope = scopeKey();
      const project = options.getProject();
      if (!project || project.id !== input.projectId || input.signal.aborted)
        throw new Error("项目或连接已变化，未导入旧图片");
      if (
        project.items.some((item) => item.id === input.id) ||
        project.agentGeneratedImageIds?.includes(input.id)
      )
        return;
      const source = await blobDataUrl(input.blob);
      assertExecutable();
      if (boundScope !== scopeKey() || input.signal.aborted)
        throw new Error("项目或聊天已切换，未导入旧图片");
      const imageModel =
        input.effectiveModel?.trim() || input.model?.trim() || "图片模型未报告";
      const executor = input.provider ?? "Codex 内置生图";
      const asset = await storeGeneratedAsset({
        source,
        provider: executor,
        model: imageModel,
        sourceJobId: input.id,
        signal: input.signal,
      });
      const current = options.getProject();
      assertExecutable();
      if (
        !current ||
        current.id !== input.projectId ||
        boundScope !== scopeKey() ||
        input.signal.aborted
      )
        throw new Error("项目已切换，图片已归档但未写入其他画布");
      // 归档期间另一完成通知可能已导入同一图片，提交前再次检查幂等身份。
      if (
        current.items.some((item) => item.id === input.id) ||
        current.agentGeneratedImageIds?.includes(input.id)
      )
        return;
      const item: CanvasCollectionItem = {
        id: input.id,
        kind: "image",
        title: imageModel,
        description: `${imageModel} · 来源：${executor}`,
        model: imageModel,
        assetId: asset.assetId,
        preview: asset.preview,
        generationStatus: "ready",
        result: {
          id: input.id,
          kind: "image",
          title: imageModel,
          description: `${imageModel} · 来源：${executor}`,
          model: imageModel,
          src: asset.preview,
          source: "provider",
        },
      };
      const nextProject = appendImageTaskResults(
        current,
        [item],
        input.sourceNodeId,
      );
      assertCanvasDelivery({
        nodeId: item.id,
        project: nextProject,
        label: "Agent 图片产物",
        requireAssetId: true,
      });
      options.commit({
        ...nextProject,
        agentGeneratedImageIds: [
          ...(current.agentGeneratedImageIds ?? []),
          input.id,
        ],
        updatedAt: Date.now(),
      });
    },
    getSnapshot() {
      const project = options.getProject();
      if (!project) return null;
      const snapshot = buildAgentSnapshot(project.items, {
        projectId: project.id,
        title: project.name,
        canvas: project.canvas,
        selectedNodeIds: options.getView?.()?.getState().selectedNodeIds,
      });
      const revision = getCanvasRevision();
      if (revision !== undefined) snapshot.revision = revision;
      snapshot.threadId = project.chats
        ? activeChat(project)?.agentThreadId
        : project.agentThreadId;
      const view = options.getView?.()?.getState();
      if (view) snapshot.viewport = { ...view.viewport };
      for (const node of snapshot.nodes) {
        const task = project.tasks
          .slice()
          .reverse()
          .find((item) => item.sourceItemId === node.id);
        if (task)
          node.metadata.generationTask = {
            id: task.id,
            status: task.status,
            error: task.error,
          };
      }
      return snapshot;
    },
    async applyOps(
      ops: CanvasAgentOp[],
      context?: AgentOpExecutionContext,
    ): Promise<AgentOpResult> {
      if (context?.mutation) {
        const { mutation, ...execution } = context;
        const op = ops.length === 1 ? ops[0] : undefined;
        const savesBeforePublish =
          op?.type === "canvas_operation" &&
          op.operation.op === "compose_design";
        return runMutation(
          mutation.expectedRevision,
          context.signal,
          (assertMutationCurrent) =>
            applyRevisionedBatch(ops, { ...execution, assertMutationCurrent }),
          getCanvasRevision,
          !savesBeforePublish,
        );
      }
      const result: AgentOpResult = { applied: [], rejected: [], tasks: [] };
      const projectId = options.getProject()?.id;
      const boundScope = scopeKey();
      const allowedAtStart = getModelAllowlist();
      const allowedForTurn =
        context?.modelAllowlist === undefined
          ? undefined
          : Array.isArray(context.modelAllowlist) &&
              context.modelAllowlist.every((model) => typeof model === "string")
            ? [...context.modelAllowlist]
            : [];
      async function generateOperation(
        op: Extract<CanvasAgentOp, { type: "run_generation" }>,
        project: CreationProject,
      ) {
        const node = project.items.find((item) => item.id === op.nodeId);
        if (!node) {
          result.rejected.push({ op, reason: "生成节点不存在" });
          return;
        }

        if (
          node.plugin ||
          !["image", "text", "video", "audio"].includes(op.mode ?? node.kind) ||
          (op.mode && op.mode !== node.kind)
        ) {
          result.rejected.push({
            op,
            reason:
              "此节点的生成模式暂未接入，请使用已配置模型的图片、文案、视频或音频节点",
          });
          return;
        }
        const requestedModel = op.model ?? node.model;
        const raw = op.prompt ?? node.prompt ?? node.description;
        const validate = (): string | undefined => {
          if (context?.signal.aborted) return "已取消，未受理生成任务";
          const blocked = getExecutionBlockReason();
          if (blocked) return blocked;
          if (boundScope !== scopeKey())
            return "项目或聊天已切换，未受理生成任务";
          const current = options.getProject();
          if (!current?.items.some((item) => item.id === op.nodeId))
            return "生成节点已删除";
          const locked = agentOperationLockReason(
            op,
            current.items,
            current.canvas.edges,
          );
          if (locked) return locked;
          const referenceError = agentAnswerabilityError(
            current
              ? buildAgentSnapshot(current.items, {
                  projectId: current.id,
                  title: current.name,
                  canvas: current.canvas,
                })
              : null,
            raw,
            [op.nodeId],
          );
          if (referenceError) return referenceError;
          return [allowedAtStart, allowedForTurn, getModelAllowlist()].some(
            (allowed) =>
              allowed !== undefined &&
              (!requestedModel || !allowed.includes(requestedModel)),
          )
            ? `模型 ${requestedModel || "未指定"} 不在允许调用的模型白名单中`
            : undefined;
        };
        const denied = validate();
        if (denied) {
          result.rejected.push({
            op,
            reason: denied,
          });
          return;
        }
        let ticketId: string | undefined;
        try {
          const prompt = raw
            .replace(/@\[node:([\w-]+)\]/g, (_token, id: string) => {
              const reference = project.items.find((item) => item.id === id);
              if (!reference) throw new Error("提示词引用节点不存在：" + id);
              if (reference.kind !== "text") return "";
              return (
                reference.result?.text ??
                reference.prompt ??
                reference.description
              );
            })
            .trim();
          if (!prompt) throw new Error("生成提示词为空");
          ticketId = openWorkTicket(project.id, {
            id: `gen:${node.id}:${crypto.randomUUID()}`,
            threadId: project.id,
            text: prompt,
            source: "canvas",
            explicit: true,
          });
          const targetNode = op.model ? { ...node, model: op.model } : node;
          const accepted = await options.generate(
            targetNode,
            prompt,
            context?.signal,
            validate,
          );
          if (accepted.error || !accepted.taskId)
            throw new Error(accepted.error || "生成任务未受理");
          closeWorkTicket(project.id, ticketId, "ready");
          result.applied.push(op);
          result.tasks!.push({
            taskId: accepted.taskId,
            nodeId: node.id,
            status: "queued",
          });
        } catch (error) {
          closeWorkTicket(project.id, ticketId, "failed");
          result.rejected.push({
            op,
            reason: error instanceof Error ? error.message : "生成失败",
          });
        }
      }
      function applyViewOperation(
        op: Extract<CanvasAgentOp, { type: "select_nodes" | "set_viewport" }>,
        project: CreationProject,
      ) {
        try {
          const view = options.getView?.();
          if (!view) throw new Error("当前画布控件尚未就绪。");
          if (op.type === "select_nodes") {
            if (
              !Array.isArray(op.ids) ||
              op.ids.some(
                (id) =>
                  typeof id !== "string" ||
                  !project.items.some((item) => item.id === id),
              )
            )
              throw new Error("选择的画布节点不存在。");
            view.selectNodes([...new Set(op.ids)]);
          } else {
            const raw = op.viewport;
            const viewport = raw && {
              x: raw.x,
              y: raw.y,
              scale: "k" in raw ? raw.k : raw.scale,
            };
            if (
              !viewport ||
              ![viewport.x, viewport.y, viewport.scale].every(
                Number.isFinite,
              ) ||
              viewport.scale < 0.2 ||
              viewport.scale > 4
            )
              throw new Error("视口必须为有限坐标，缩放范围为 20%–400%。");
            view.setViewport({ ...viewport });
          }
          result.applied.push(op);
        } catch (error) {
          result.rejected.push({
            op,
            reason: error instanceof Error ? error.message : "画布操作失败",
          });
        }
      }
      async function applyAtomicOperation(
        op: Extract<CanvasAgentOp, { type: "canvas_operation" }>,
      ) {
        const execute = options.getView?.()?.executeOperation;
        if (!execute)
          result.rejected.push({ op, reason: "画布操作宿主未连接" });
        else {
          const operation = op.operation;
          const run =
            operation.op === "compose_design" ? operation.payload.run : null;
          const receipt = await execute(
            operation.op === "compose_design" &&
              context?.textModel &&
              run &&
              typeof run === "object" &&
              !Array.isArray(run)
              ? {
                  ...operation,
                  payload: {
                    ...operation.payload,
                    run: {
                      ...run,
                      textModel: context.textModel,
                    },
                  },
                }
              : operation,
            context?.assertMutationCurrent,
          );
          if (receipt.success) {
            result.applied.push(op);
            if (receipt.data !== undefined)
              (result.outputs ??= []).push({
                operationIndex: ops.indexOf(op),
                data: receipt.data,
              });
          } else
            result.rejected.push({
              op,
              reason: receipt.error ?? "画布操作失败",
            });
        }
      }
      for (const op of ops) {
        const blocked = getExecutionBlockReason();
        if (blocked || boundScope !== scopeKey()) {
          result.rejected.push({
            op,
            reason: blocked ?? "项目或聊天已切换，未执行旧会话操作",
          });
          continue;
        }
        if (context?.signal.aborted) {
          result.rejected.push({ op, reason: "已取消，未执行操作" });
          continue;
        }
        const project = options.getProject();
        if (!project || project.id !== projectId) {
          result.rejected.push({ op, reason: "项目已切换或没有活动项目" });
          continue;
        }
        if (op.type === "run_generation") {
          await generateOperation(op, project);
          continue;
        }
        if (op.type === "canvas_operation") {
          await applyAtomicOperation(op);
          continue;
        }
        if (op.type === "select_nodes" || op.type === "set_viewport") {
          applyViewOperation(op, project);
          continue;
        }
        const translated = applyAgentOpsToItems(
          project.items,
          [op],
          project.canvas.edges,
        );
        result.applied.push(...translated.applied);
        result.rejected.push(...translated.rejected);
        if (!translated.applied.length) continue;
        options.commit(translateProject(project, translated));
      }
      return result;
    },
  };
  function translateProject(
    project: CreationProject,
    translated: ReturnType<typeof applyAgentOpsToItems>,
  ): CreationProject {
    const canvas = reconcileProjectCanvas(project.canvas, translated.items);
    let edges = canvas.edges.filter(
      (edge) =>
        !translated.connections.removeIds.includes("*") &&
        !translated.connections.removeIds.includes(edge.id),
    );
    for (const edge of translated.connections.add) {
      if (
        !edges.some(
          (item) => item.source === edge.source && item.target === edge.target,
        )
      )
        edges = [
          ...edges,
          {
            ...edge,
            id: edge.id ?? "agent-" + crypto.randomUUID(),
            kind: "reference",
          },
        ];
    }
    return {
      ...project,
      items: translated.items,
      canvas: {
        ...canvas,
        positions: { ...canvas.positions, ...translated.positions },
        edges,
      },
      updatedAt: Date.now(),
    };
  }

  async function applyRevisionedBatch(
    ops: CanvasAgentOp[],
    context: AgentOpExecutionContext,
  ): Promise<AgentOpResult> {
    if (ops.length === 1) return host.applyOps(ops, context);
    if (ops.every((op) => op.type === "canvas_operation")) {
      const operations = ops.flatMap(({ operation }) => {
        if (operation.op === "compose_design")
          throw new Error("设计合成须单独提交并重新读取 revision");
        return operation.op === "batch_apply"
          ? operation.payload.operations
          : [operation];
      });
      const result = await host.applyOps(
        [
          {
            type: "canvas_operation",
            operation: { op: "batch_apply", payload: { operations } },
          },
        ],
        context,
      );
      return { ...result, applied: result.rejected.length ? [] : ops };
    }
    if (
      ops.some(({ type }) =>
        [
          "canvas_operation",
          "select_nodes",
          "set_viewport",
          "run_generation",
        ].includes(type),
      )
    )
      throw new Error(
        "有外部副作用或不同画布操作格式，请分次提交并重新读取 revision。",
      );
    let project = options.getProject();
    if (!project) throw new Error("ERR_REV_CONFLICT");
    for (const op of ops) {
      const translated = applyAgentOpsToItems(
        project.items,
        [op],
        project.canvas.edges,
      );
      if (!translated.applied.length || translated.rejected.length)
        return { applied: [], rejected: translated.rejected, tasks: [] };
      project = translateProject(project, translated);
    }
    options.commit(project);
    return { applied: ops, rejected: [], tasks: [] };
  }

  return {
    ...host,
    collaboration,
    subscribeStatusline: options.toolRuntime?.subscribe.bind(
      options.toolRuntime,
    ),
    applyOps: (ops: CanvasAgentOp[], context?: AgentOpExecutionContext) =>
      options.toolRuntime
        ? options.toolRuntime.applyOps(
            prepareAgentOperationPlan(
              ops,
              options.getProject(),
              host.getSnapshot(),
            ),
            context,
            (boundOps, execution) => host.applyOps(boundOps, execution),
            host.getSnapshot,
          )
        : host.applyOps(ops, context),
  };
}
