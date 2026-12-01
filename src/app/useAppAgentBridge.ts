import React, { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { publishCommercialSlices } from "./appCommercialSlices.ts";
import { compileCommercialSheet } from "./commercialSheet.ts";
import { createAppControlPlane } from "./appControlPlane.ts";
import { snapshotDesktopVisualRules } from "./appVisualDna.ts";
import {
  appComfyDecomposition,
  findDecompositionWorkflow,
} from "./appComfyDecomposition.ts";
import { applyDecompositionReceipt } from "./appDecompositionDelivery.ts";
import type { WorkflowRecord } from "../features/comfyui/index.ts";
import type { AgentCanvasBinding } from "../components/canvas/useAgentCanvasView";
import { type CanvasCollectionItem } from "../domain/canvasItems";
import {
  agentConnection,
  configureAgentProxy,
  createAgentHost,
  createStageOrchestrator,
  createStageExecution,
  desktopAgentLifecycle,
  googleAgentConnection,
  referenceReplacementConnections,
  findVisualRepairStage,
  type StageOrchestrator,
  AgentToolRuntime,
} from "../features/agent/index.ts";
import {
  readProviderConnections,
  snapshotWriteBlockReason,
  useCreationStorage,
  useImageCommandSubmission,
  type CreationProject,
} from "../features/creation/index.ts";
import type { PluginAi } from "../features/plugins/index.ts";
import {
  injectPluginCss,
  pluginLoader,
  setPluginRuntime,
} from "../features/plugins/index.ts";
import { appVersion } from "../runtime/appInfo";
import { authorizeVisualBudget } from "./appVisualBudget.ts";
import { stageGenerationParameters } from "../domain/stageGenerationParameters.ts";
import { isConnectionReady } from "../domain/providerConnections.ts";
import { enabledModelsForConnection } from "../features/models/index.ts";
import { type AppTaskCoordinationParams } from "./taskPorts.ts";
import { createAppTeamRunner, type AppTeamRunner } from "./appTeamRunner.ts";
import { requestAppVisualReviews } from "./appVisualReview.ts";

interface AppAgentBridgeParams extends Pick<
  AppTaskCoordinationParams,
  "creationRef" | "updateProject" | "replaceCanvasItems" | "saveState"
> {
  activeProjectIdRef: React.MutableRefObject<string | null>;
  cancelTask: (id: string) => void;
  retryTask: (projectId: string, taskId: string) => void;
  persistence: ReturnType<typeof useCreationStorage>;
  saveStateRef: React.MutableRefObject<string>;
  homeCodexStarting: React.MutableRefObject<boolean>;
  activeProject: CreationProject | undefined;
  workflows: readonly WorkflowRecord[];
  screen: string;
  modal: string;
  conversationDisabledReason: string | undefined;
  desktopAgentState: ReturnType<typeof desktopAgentLifecycle.getState>;
  submitImageCommand: ReturnType<
    typeof useImageCommandSubmission
  >["submitImageCommand"];
}
export function useAppAgentBridge({
  creationRef,
  activeProjectIdRef,
  updateProject,
  replaceCanvasItems,
  saveState,
  persistence,
  saveStateRef,
  homeCodexStarting,
  activeProject,
  workflows,
  screen,
  modal,
  conversationDisabledReason,
  desktopAgentState,
  submitImageCommand,
  cancelTask,
  retryTask,
}: AppAgentBridgeParams) {
  const creation = persistence.creation;
  const stageOrchestrator = useMemo<StageOrchestrator>(
    () =>
      createStageOrchestrator({
        getProject: () =>
          creationRef.current.projects.find(
            (project) => project.id === activeProjectIdRef.current,
          ),
        commit: (project) => {
          if (
            saveStateRef.current !== "saved" &&
            saveStateRef.current !== "saving"
          )
            throw new Error("项目尚未保存成功，请先处理项目恢复提示。");
          updateProject(project.id, () => project);
          if (activeProjectIdRef.current === project.id)
            replaceCanvasItems(project.items);
        },
      }),
    [],
  );

  const agentSubmitRef = useRef<
    (
      node: CanvasCollectionItem,
      prompt: string,
      signal?: AbortSignal,
      validate?: () => string | undefined,
    ) => Promise<{ taskId?: string; error?: string }>
  >(async () => ({ error: "生成入口未就绪" }));
  const agentViewRef = useRef<AgentCanvasBinding | null>(null);
  const runTeamRef = useRef<AppTeamRunner | null>(null);
  const agentToolRuntime = useMemo(
    () =>
      new AgentToolRuntime({
        getScope: () => {
          const project = creationRef.current.projects.find(
            (item) => item.id === activeProjectIdRef.current,
          );
          return project
            ? JSON.stringify([project.id, project.activeChatId ?? null])
            : "";
        },
        getBlockReason: () =>
          persistence.getWriteBlockReason() ??
          snapshotWriteBlockReason(creationRef.current),
      }),
    [],
  );
  const live = useRef({ workflows, screen, modal, conversationDisabledReason });
  live.current = { workflows, screen, modal, conversationDisabledReason };
  const controlPlane = useMemo(() => {
    const getProject = () =>
      creationRef.current.projects.find(
        (project) =>
          project.id === activeProjectIdRef.current &&
          project.trashedAt === undefined,
      );
    const isProjectWritable = () =>
      ["saving", "saved"].includes(saveStateRef.current) &&
      !persistence.getWriteBlockReason() &&
      !snapshotWriteBlockReason(creationRef.current) &&
      !live.current.conversationDisabledReason;
    return createAppControlPlane({
      getProject,
      snapshotVisualRules: snapshotDesktopVisualRules,
      isProjectWritable,
      async saveProjectRecords(id, previous, next) {
        if (!isProjectWritable() || getProject()?.id !== id)
          throw Error("项目不可写或已切换。");
        updateProject(id, (project) => {
          if (project.projectRecords !== previous)
            throw Error("项目资料已修改，请重新读取。");
          return { ...project, projectRecords: next };
        });
        await persistence.flush();
      },
      async saveCommercialSlices(project, nodes, binding) {
        if (!isProjectWritable() || getProject() !== project)
          throw Error("画布已变化，请重新读取。");
        const next = publishCommercialSlices(project, nodes, binding);
        if (next !== project) {
          updateProject(project.id, (current) => ({
            ...current,
            items: next.items,
            canvas: next.canvas,
            updatedAt: next.updatedAt,
          }));
          replaceCanvasItems(next.items);
        }
        await persistence.flush();
      },
      async saveVisualGuide(project, item) {
        if (!isProjectWritable() || getProject() !== project)
          throw new Error("画布已修改，请重新读取方案。");
        if (!project.items.some(({ id }) => id === item.id)) {
          const items = [...project.items, item];
          updateProject(project.id, (current) => ({
            ...current,
            items,
            updatedAt: Date.now(),
          }));
          replaceCanvasItems(items);
        }
        await persistence.flush();
      },
      isCanvasVisible: () =>
        live.current.screen === "workspace" && !live.current.modal,
      getProjects: () => creationRef.current.projects,
      runTeam: {
        start(plan, signal) {
          if (!runTeamRef.current) throw new Error("团队宿主未就绪。");
          return runTeamRef.current.start(plan, signal);
        },
        get(runId, index) {
          if (!runTeamRef.current) throw new Error("团队宿主未就绪。");
          return runTeamRef.current.get(runId, index);
        },
      },
      getPlanTools: () =>
        isProjectWritable() && getProject()
          ? stageOrchestrator.planTools()
          : [],
      canDecompose: () =>
        Boolean(findDecompositionWorkflow(live.current.workflows)),
      decomposition: appComfyDecomposition(() => live.current.workflows),
      getRuntimeContext: () => {
        const project = getProject();
        const view =
          project && agentViewRef.current?.projectId === project.id
            ? agentViewRef.current.view.getState()
            : null;
        return {
          screen: live.current.screen,
          modal: live.current.modal || null,
          projectId: project?.id ?? null,
          chatId: project?.activeChatId ?? null,
          writable: isProjectWritable(),
          canvas: view,
        };
      },
      async deliverDecomposition(projectId, itemId, chatId, result) {
        if (!isProjectWritable()) throw new Error("项目不可写。");
        const updated = applyDecompositionReceipt(
          getProject(),
          projectId,
          itemId,
          chatId,
          result,
        );
        updateProject(projectId, () => updated);
        replaceCanvasItems(updated.items);
        await persistence.flush();
      },
    });
  }, [stageOrchestrator]);
  useEffect(
    () => controlPlane.refresh(),
    [
      controlPlane,
      workflows,
      activeProject?.id,
      activeProject?.activeChatId,
      saveState,
      conversationDisabledReason,
      screen,
      modal,
    ],
  );
  const agentCanvasBridge = useMemo(
    () =>
      createAgentHost({
        toolRuntime: agentToolRuntime,
        getTeamBlockReason: () => {
          const { screen, modal, conversationDisabledReason } = live.current;
          if (screen !== "workspace" || modal) return "请打开当前项目的画布。";
          return (
            conversationDisabledReason ??
            (["saved", "saving"].includes(saveStateRef.current)
              ? undefined
              : "项目尚未保存，请先处理项目恢复提示。")
          );
        },
        mcpProjection: controlPlane.projection,
        caption: async () => {
          throw new Error(
            "请先用画布的反推提示词分析原图，或明确提供已有提示词。",
          );
        },
        getView: () =>
          agentViewRef.current?.projectId === activeProjectIdRef.current
            ? agentViewRef.current.view
            : null,
        getProject: () =>
          creationRef.current.projects.find(
            (item) => item.id === activeProjectIdRef.current,
          ),
        getProjects: () => creationRef.current.projects,
        getRevision: () => creationRef.current.revision,
        getExecutionBlockReason: () =>
          persistence.getWriteBlockReason() ??
          snapshotWriteBlockReason(creationRef.current),
        flush: () => persistence.flush(),
        flushForMutation: (acquire) => persistence.flush(acquire),
        commit: (project) => {
          updateProject(project.id, () => project);
          if (activeProjectIdRef.current === project.id)
            replaceCanvasItems(project.items);
        },
        generate: (node, prompt, signal, validate) =>
          agentSubmitRef.current(node, prompt, signal, validate),
        orchestrator: stageOrchestrator,
      }),
    [stageOrchestrator, agentToolRuntime, controlPlane],
  );
  runTeamRef.current = useMemo(
    () =>
      createAppTeamRunner(
        agentCanvasBridge.collaboration,
        agentCanvasBridge.getModelAllowlist,
        () => JSON.stringify(agentCanvasBridge.getChatScope()),
      ),
    [agentCanvasBridge],
  );
  agentSubmitRef.current = async (node, prompt, signal, validate) => {
    const project = creationRef.current.projects.find(
      (item) => item.id === activeProjectIdRef.current,
    );
    const defaultTarget =
      !node.model && node.kind === "text"
        ? readProviderConnections()
            .filter(
              (c) =>
                isConnectionReady(c) &&
                (!node.providerConnectionId ||
                  c.id === node.providerConnectionId) &&
                (!project?.providerCredentialRef ||
                  c.credentialRef === project.providerCredentialRef),
            )
            .flatMap((c) =>
              enabledModelsForConnection(c)
                .filter((m) => m.kind === "text")
                .map((m) => ({ id: c.id, model: m.id })),
            )[0]
        : undefined;
    const model =
      node.model ||
      (node.kind === "text" ? defaultTarget?.model : project?.model);
    if (!model) return { error: "请先在模型设置中启用对应能力的模型。" };
    let taskId: string | undefined;
    const error = await submitImageCommand(
      {
        origin: "canvas",
        input: {
          sourceItemId: node.id,
          prompt,
          model,
          count: Number(node.parameters?.count ?? 1),
          providerConnectionId: node.providerConnectionId ?? defaultTarget?.id,
          signal: signal ?? new AbortController().signal,
        },
      },
      (id) => {
        taskId = id;
      },
      validate,
    );
    return { taskId, error };
  };
  useEffect(() => {
    agentCanvasBridge.collaboration.cancelStale();
    agentConnection.syncProject();
    googleAgentConnection.syncProject();
  }, [
    creation.activeProjectId,
    activeProject?.activeChatId,
    activeProject?.chats?.[activeProject.activeChatId ?? ""]?.mainAgent,
    conversationDisabledReason,
    saveState,
    screen,
    modal,
    persistence.loadEpoch,
    agentCanvasBridge,
  ]);
  useEffect(() => {
    const timer = setTimeout(() => agentConnection.pushState(), 100);
    return () => clearTimeout(timer);
  }, [activeProject]);
  const pluginAi: PluginAi = {
    async generateImage(prompt, options) {
      const project = creationRef.current.projects.find(
        (item) => item.id === activeProjectIdRef.current,
      );
      if (!project) throw new Error("请先新建或打开项目后再使用插件生成。");
      const message = await submitImageCommand({
        origin: "plugin",
        input: {
          prompt,
          model: options?.model ?? project.model,
          kind: "image",
          attachments: [],
          privacyMode: project?.composerDraft.privacyMode,
          outputCount: 1,
        },
      });
      if (message) throw new Error(message);
      return { images: [] };
    },
    async generateVideo(prompt, options) {
      const project = creationRef.current.projects.find(
        (item) => item.id === activeProjectIdRef.current,
      );
      if (!project) throw new Error("请先新建或打开项目后再使用插件生成。");
      const message = await submitImageCommand({
        origin: "plugin",
        input: {
          prompt,
          model: options?.model ?? project.model,
          kind: "video",
          attachments: [],
          privacyMode: project?.composerDraft.privacyMode,
          outputCount: 1,
        },
      });
      if (message) throw new Error(message);
      return { url: "", mimeType: "video/mp4" };
    },
    generateText() {
      return Promise.reject(new Error("插件文本生成请通过对话面板执行"));
    },
  };
  useEffect(() => {
    agentConnection.setBridge(agentCanvasBridge);
    googleAgentConnection.setBridge(agentCanvasBridge);
    pluginLoader.setBridge(agentCanvasBridge);
    return () => {
      agentConnection.setBridge(null);
      googleAgentConnection.setBridge(null);
      pluginLoader.setBridge(null);
    };
  }, [agentCanvasBridge]);
  useEffect(() => {
    if (
      !homeCodexStarting.current &&
      (saveState === "saved" || saveState === "saving")
    )
      void desktopAgentLifecycle.ensure();
  }, [
    creation.activeProjectId,
    persistence.loadEpoch,
    saveState,
    agentCanvasBridge,
    desktopAgentState.pending,
  ]);
  useEffect(() => {
    if (
      creation.activeProjectId &&
      configureAgentProxy(
        agentConnection,
        import.meta.env.VITE_KK_AGENT_PROXY === "1",
      )
    ) {
      void agentConnection.connect();
    }
  }, [creation.activeProjectId]);
  useEffect(() => {
    setPluginRuntime({
      React: React as typeof import("react"),
      jsx: React.createElement,
      Fragment: React.Fragment,
      version: appVersion,
      emit: pluginLoader.getBus().emit,
      on: pluginLoader.getBus().on,
      injectCSS: injectPluginCss,
    });
    pluginLoader.setAi(pluginAi);
    void pluginLoader.ensurePluginsLoaded();
  }, []);

  const stageExecution = useMemo(
    () =>
      createStageExecution({
        getProject: () =>
          creationRef.current.projects.find(
            (p) => p.id === activeProjectIdRef.current,
          ),
        orchestrator: stageOrchestrator,
        commit: (p) => {
          updateProject(p.id, () => p);
          replaceCanvasItems(p.items);
        },
        flush: persistence.flush,
        archiveVisualGuide: controlPlane.archiveGuide,
        reviewVisualWork: (input, signal) =>
          requestAppVisualReviews(input, signal, () =>
            creationRef.current.projects.find(
              ({ id }) => id === activeProjectIdRef.current,
            ),
          ),
        async approveVisualBudget(
          { project, stagePlan, stage, connections },
          signal,
        ) {
          const routes = readProviderConnections();
          const works = stage.workItems.flatMap((work) => {
            if (work.status === "succeeded" || !work.model) return [];
            const task = project.tasks.find(({ id }) => id === work.taskId);
            const id = connections.get(work.id) ?? task?.providerConnectionId;
            const connection = routes.find((route) => route.id === id);
            if (!connection)
              throw new Error("原绑定模型连接不可用，请核对任务。");
            if (
              task &&
              ["queued", "running", "succeeded"].includes(task.status)
            )
              return [];
            const units =
              task?.status === "partial"
                ? Math.max(1, task.requestedOutputs - task.completedOutputs)
                : Number(stageGenerationParameters(work).count);
            return [{ id: work.id, model: work.model, connection, units }];
          });
          const scope = (route: (typeof routes)[number]) => [
            route.id,
            route.baseUrl,
            route.protocol,
            route.authMode,
            route.credentialRef,
            route.kind,
          ];
          const approval = await authorizeVisualBudget({
            title: "确认视觉阶段预算",
            summary:
              stage.name +
              " · " +
              works.reduce((sum, work) => sum + work.units, 0) +
              " 项输出" +
              (stagePlan.visual?.directionSelection &&
              stage.workItems.some(
                ({ visualStep }) =>
                  visualStep?.id ===
                  stagePlan.visual?.proposal.directionComparison?.finishStepId,
              )
                ? "\n精绘会将所选方向的归档草稿作为唯一参考原图。"
                : ""),
            plan: stagePlan,
            project,
            works,
            signal,
            enforceLimit:
              stagePlan.visual?.proposal.directionComparison?.drafts.some(
                ({ stepId }) => stage.workItems.some(({ id }) => id === stepId),
              ),
          });
          if (!approval) return false;
          return {
            quotes: approval.quotes,
            validate(current, plan, workId, reserved) {
              const expected = works.find(
                (work) => work.id === workId,
              )?.connection;
              const live = readProviderConnections().find(
                (route) => route.id === expected?.id,
              );
              if (
                expected &&
                (!live ||
                  JSON.stringify(scope(live)) !==
                    JSON.stringify(scope(expected)))
              )
                throw new Error("模型连接已变化，请重新确认预算。");
              approval.validate(current, plan, workId, reserved);
            },
          };
        },
        resolveConnection: (work) => {
          const candidates = readProviderConnections().filter(
            (connection) =>
              connection.state !== "disabled" &&
              connection.state !== "quarantined" &&
              enabledModelsForConnection(connection).some(
                (model) => model.id === work.model && model.kind === work.kind,
              ),
          );
          if (candidates.length !== 1)
            throw new Error(
              "阶段模型必须对应唯一的已配置连接，请在设置中核对模型及账号后再批准",
            );
          return candidates[0].id;
        },
        generate: (node, prompt, signal, validateScope) =>
          agentSubmitRef.current(node, prompt, signal, validateScope),
        cancelTask,
        retryTask: (projectId, taskId) => {
          const before = new Set(
            creationRef.current.projects
              .find((p) => p.id === projectId)
              ?.tasks.map((t) => t.id),
          );
          retryTask(projectId, taskId);
          return creationRef.current.projects
            .find((p) => p.id === projectId)
            ?.tasks.find((t) => !before.has(t.id))?.id;
        },
      }),
    [stageOrchestrator, controlPlane],
  );
  const seenRepairReviews = useRef(new Set<string>());
  useEffect(() => {
    if (saveState !== "saved" || !activeProject) return;
    const repair = findVisualRepairStage(activeProject, {
      excludeTaskIds: seenRepairReviews.current,
    });
    if (!repair) return;
    for (const id of repair.repairTaskIds) seenRepairReviews.current.add(id);
    // Refusal or provider failure leaves the repair available through the stage's retry action.
    void stageExecution
      .execute(activeProject.id, { ...repair, repairOnly: true })
      .catch(() => {});
  }, [activeProject, saveState, stageExecution]);
  const { collaboration } = agentCanvasBridge;
  const teamRunning = useSyncExternalStore(
    collaboration.subscribe,
    collaboration.isRunning,
  );
  const teamApproval = useSyncExternalStore(
    collaboration.subscribe,
    collaboration.pendingApproval,
  );
  function runCanvasAction(
    name: string,
    input: Record<string, unknown>,
    signal: AbortSignal,
  ) {
    controlPlane.refresh();
    const tool = controlPlane.actions.getTool(name);
    if (!tool) throw Error("请打开可写项目，等待保存完成。");
    return tool.execute(input, {
      callId: crypto.randomUUID(),
      workspaceRoot: "",
      signal,
    });
  }
  return {
    compileCommercialSheet: async (
      ...args: Parameters<
        import("../features/creation/index.ts").CompileCommercialSheet
      >
    ) => {
      await controlPlane.ready;
      return compileCommercialSheet(controlPlane.host, ...args);
    },
    async runRecordAction(name: string, input: Record<string, unknown>) {
      if (!/^kk_(?:document|composition)_/.test(name))
        throw Error("未知项目资料操作。");
      return runCanvasAction(name, input, new AbortController().signal);
    },
    visionCaption: {
      connections: () =>
        referenceReplacementConnections().vision.map(
          ({ id, displayName, model }) => ({
            id,
            label: `${displayName} · ${model}`,
          }),
        ),
      async analyze(
        assetId: string,
        connectionId: string,
        signal: AbortSignal,
      ) {
        const result = await runCanvasAction(
          "kk_vision_caption",
          { assetId, connectionId },
          signal,
        );
        signal.throwIfAborted();
        if (
          !result ||
          typeof result !== "object" ||
          !("text" in result) ||
          typeof result.text !== "string" ||
          !result.text.trim()
        ) {
          throw new Error("视觉连接未返回图像分析结果。");
        }
        return result.text.trim();
      },
    },
    agentViewRef,
    stageOrchestrator,
    stageExecution,
    retryVisualReview(
      projectId: string,
      planId: string,
      stageIndex: number,
      expectedRevision: number,
    ) {
      const project = creationRef.current.projects.find(
        ({ id }) => id === activeProjectIdRef.current,
      );
      if (
        project?.id !== projectId ||
        !findVisualRepairStage(project, { planId, stageIndex })
      )
        return;
      return stageExecution.execute(projectId, {
        planId,
        stageIndex,
        expectedRevision,
        repairOnly: true,
      });
    },
    collaboration,
    teamRunning,
    teamApproval,
  };
}
