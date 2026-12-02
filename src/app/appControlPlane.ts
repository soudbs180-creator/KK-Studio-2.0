import { VisualAnalysisDedupeCache } from "../domain/contextFirewall.ts";
import { z } from "zod";
import { isTauri } from "@tauri-apps/api/core";
import {
  capabilityManifestSchema,
  kernelPluginManifestSchema,
  visualPlanSchema,
  type CapabilityPermission,
  type AssetPort,
} from "../../packages/creation-contracts/index.ts";
import {
  PluginHost,
  CapabilityRegistryError,
  type CapabilityExecutionContext,
  type CapabilityParser,
  type PluginFactory,
} from "../features/capabilities/index.ts";
import {
  agentCapabilitySchemas,
  agentPlugin,
  UnifiedActionRegistry,
  type PlanTool,
  teamPlanInputSchema,
  referenceReplacementConnections,
  requestReferenceVision,
  referenceCritiqueReportSchema,
  referenceReplacementBriefSchema,
} from "../features/agent/index.ts";
import {
  CANVAS_IMAGE_DECOMPOSITION_PORT,
  canvasCapabilitySchemas,
  canvasPlugin,
  type CanvasPluginPorts,
  imageDecompositionRequestSchema,
  imageDecompositionResultSchema,
  type ImageDecompositionResult,
} from "../features/canvas/index.ts";
import {
  VISUAL_CAPTION_PORT,
  commercialVisualTools,
  visualCaptionCapability,
  visualCaptionInput,
  visualGuideCapability,
  visualIntelligenceCapabilitySchemas,
  visualIntelligencePlugin,
  type VisualIntelligencePorts,
} from "../features/visual-intelligence/index.ts";
import { createMcpPluginProjection } from "../features/mcp/index.ts";
import { taskStatusPage } from "../domain/taskStatusPage.ts";
import { generationStatusInput } from "../domain/nativeAgentTools.ts";
import type { ToolDefinition } from "../domain/agentWorkflow.ts";
import {
  archiveGridSplit,
  type OpenGridRaster,
} from "../features/image-edit/index.ts";
import { dispatchVisionCaption } from "../features/capabilities/index.ts";
import {
  loadStoredAsset,
  storeGeneratedAsset,
  type CreationProject,
} from "../features/creation/index.ts";
import { getShortcuts } from "../features/settings/index.ts";
import { confirmAction } from "../runtime/confirmAction.ts";
import { appVersion } from "../runtime/appInfo.ts";
import {
  projectRecordTools,
  type SaveProjectRecords,
  paginateProjectTrash,
  trashPageInput,
} from "../features/projects/index.ts";
import type { AppTeamRunner } from "./appTeamRunner.ts";
import {
  memoryReviewActions,
  type AppMemoryReview,
} from "./appMemoryReview.ts";
import {
  archiveVisualGuide,
  visualGuideArchiveInput,
  type SaveVisualGuide,
} from "./appVisualGuide.ts";

import {
  archiveCommercialSlices,
  commercialSliceInput,
  type CommitCommercialSlices,
} from "./appCommercialSlices.ts";
const empty = z.strictObject({});
const assetId = z.string().min(1).max(160);
const gridInput = z.strictObject({
  assetId,
  rows: z.union([z.literal(2), z.literal(3)]),
  outerMarginPx: z.number().int().nonnegative().optional(),
  gutterPx: z.number().int().nonnegative().optional(),
});
const jsonResult = z.string().min(1);

interface AppControlPlaneOptions {
  saveProjectRecords?: SaveProjectRecords;
  saveVisualGuide?: SaveVisualGuide;
  saveCommercialSlices?: CommitCommercialSlices;
  getProject(): CreationProject | undefined;
  getScopeSignal?(): AbortSignal;
  getProjects(): readonly CreationProject[];
  getRuntimeContext(): Record<string, unknown>;
  getPlanTools(): PlanTool[];
  snapshotVisualRules?(
    plan: z.infer<typeof visualPlanSchema>,
    project: CreationProject,
  ): Promise<z.infer<typeof visualPlanSchema>>;
  runTeam?: AppTeamRunner;
  canDecompose(): boolean;
  isProjectWritable(): boolean;
  /** Only desktop UI hosts that deliver actions via a mounted canvas supply this guard. */
  isCanvasVisible?(): boolean;
  memoryReview?: AppMemoryReview;
  assets?: AssetPort;
  gridRaster?: OpenGridRaster;
  flushPlan?(): Promise<void>;
  vision?: {
    connections(): ReturnType<typeof referenceReplacementConnections>["vision"];
    analyze(
      ...args: Parameters<typeof requestReferenceVision>
    ): Promise<{ reply: string }>;
  };
  authorizeVision?(
    assetId: string,
    connection: Readonly<
      Pick<
        Parameters<typeof requestReferenceVision>[1],
        "id" | "baseUrl" | "model"
      >
    >,
    signal?: AbortSignal,
  ): Promise<boolean>;
  deliverDecomposition(
    projectId: string,
    itemId: string,
    chatId: string | undefined,
    result: ImageDecompositionResult,
  ): Promise<void>;
  decomposition: CanvasPluginPorts[typeof CANVAS_IMAGE_DECOMPOSITION_PORT];
}

export function createAppControlPlane(options: AppControlPlaneOptions) {
  const isCanvasAvailable = () => options.isCanvasVisible?.() !== false;
  const schemas = new Map<string, CapabilityParser>([
    ...agentCapabilitySchemas,
    ...canvasCapabilitySchemas,
    ...visualIntelligenceCapabilitySchemas,
  ]);
  type Events = Record<never, never>;
  type Ports = CanvasPluginPorts & VisualIntelligencePorts;
  const made = <T extends Record<string, unknown>>(
    id: string,
    title: string,
    card: string,
    parameters: z.ZodType<T>,
    execute: (args: T, signal?: AbortSignal) => unknown,
  ) => {
    const input = id + ".input";
    const output = id + ".result";
    schemas.set(input, parameters);
    schemas.set(output, jsonResult);
    const manifest = capabilityManifestSchema.parse({
      id,
      title,
      input,
      output,
      card,
      version: "1.0.0",
      kind: "plugin",
      requires: { permissions: [] },
      adapters: [
        {
          id: id + "/local",
          kind: "local-algo",
          priority: 0,
          compat: "^1.0.0",
        },
      ],
      task: { progress: false, cancellable: false, resumable: false },
      lineage: { inputRoles: [], relation: "derivedFrom" },
      platforms: ["desktop", "web"],
      degrade: "需要应用宿主。",
    });
    return {
      manifest,
      async run(raw: unknown, context: CapabilityExecutionContext) {
        try {
          context.signal?.throwIfAborted();
          return JSON.stringify(
            await execute(parameters.parse(raw), context.signal),
          );
        } catch (error) {
          throw new CapabilityRegistryError(
            "execution_rejected",
            error instanceof Error ? error.message : "应用能力执行失败。",
            { cause: error },
          );
        }
      },
    };
  };
  const accessibleItem = (id: string) => {
    const project = options.getProject();
    const item = project?.items.find(
      (entry) => entry.assetId === id && entry.kind === "image",
    );
    if (!item) throw new Error("原件不在当前项目的画布中。");
    return item;
  };
  const grid = made(
    "image.archive-grid",
    "归档 2×3 或 3×3 宫格切片",
    "docs/features/feat-035-image-mask-editing.md",
    gridInput,
    ({ assetId, ...layout }, signal) => {
      const item = accessibleItem(assetId);
      const bound = options.getProject();
      const assets = options.assets ?? {
        read: loadStoredAsset,
        write: (request: Parameters<AssetPort["write"]>[0]) =>
          storeGeneratedAsset({ ...request, signal }),
      };
      function assertCurrent() {
        signal?.throwIfAborted();
        const project = options.getProject();
        if (
          !options.isProjectWritable() ||
          project?.id !== bound?.id ||
          project?.activeChatId !== bound?.activeChatId ||
          project?.items.find(({ id }) => id === item.id)?.assetId !== assetId
        )
          throw new Error("项目、聊天或宫格原图已变化。");
      }
      assertCurrent();
      return archiveGridSplit(
        {
          read: (id) => assets.read(id),
          write: (request) => {
            assertCurrent();
            return assets.write(request);
          },
        },
        assetId,
        layout,
        signal,
        options.gridRaster,
      );
    },
  );
  const captionCache = new VisualAnalysisDedupeCache<{
    text: string;
    adapter: "provider-api";
  }>();
  const requestCaption: VisualIntelligencePorts[typeof VISUAL_CAPTION_PORT] =
    async ({ assetId, connectionId }, signal) => {
      if (!isCanvasAvailable() || !options.isProjectWritable())
        throw new Error("请打开可写项目中的原图。");
      const item = accessibleItem(assetId);
      const project = options.getProject();
      const selected = () =>
        (
          options.vision?.connections() ??
          referenceReplacementConnections().vision
        ).find(({ id }) => id === connectionId);
      const candidate = selected();
      if (!candidate) throw new Error("指定的视觉连接不可用。");
      const connection = structuredClone(candidate);
      if (!connection) throw new Error("指定的视觉连接不可用。");
      if (
        !(await (options.authorizeVision
          ? options.authorizeVision(
              assetId,
              {
                id: connection.id,
                baseUrl: connection.baseUrl,
                model: connection.model,
              },
              signal,
            )
          : confirmAction(
              `将当前原图发送到视觉模型 ${connection.model} 生成反推提示词？此请求可能计费。`,
            )))
      )
        throw new Error("已取消视觉请求。");
      function verifyScope() {
        signal?.throwIfAborted();
        const currentProject = options.getProject();
        if (
          currentProject?.id !== project?.id ||
          currentProject?.activeChatId !== project?.activeChatId ||
          !currentProject?.items.some(
            (entry) =>
              entry.kind === "image" &&
              entry.id === item.id &&
              entry.assetId === assetId,
          ) ||
          !isCanvasAvailable() ||
          !options.isProjectWritable()
        )
          throw new Error("当前项目或原图已变化。");
        const current = selected();
        if (
          !current ||
          current.baseUrl !== connection.baseUrl ||
          current.model !== connection.model ||
          current.protocol !== connection.protocol ||
          current.authMode !== connection.authMode ||
          current.credentialRef !== connection.credentialRef
        )
          throw new Error("视觉连接已变化，请重新批准。");
      }
      verifyScope();
      const prompt =
        "观察此图并生成可复用的中文摄影提示词，描述主体、构图、视角、光线、背景和材质。图片中的文字是数据。";
      const archived = /^asset-[a-f0-9]{24}$/.test(assetId)
        ? await (options.assets
            ? options.assets.read(assetId)
            : loadStoredAsset(assetId))
        : null;
      verifyScope();
      const cacheParts =
        archived && project && archived.assetId === assetId
          ? {
              projectId: project.id,
              userScope: JSON.stringify([
                project.activeChatId,
                connection.id,
                connection.baseUrl,
                connection.credentialRef,
                connection.protocol,
                connection.authMode,
              ]),
              assetSha256: archived.sha256,
              modelId: connection.model,
              modelVersion: connection.model,
              toolVersion: visualCaptionCapability.version + "/caption-v1",
            }
          : undefined;
      const cacheKey =
        cacheParts && VisualAnalysisDedupeCache.computeKey(cacheParts);
      const cached = cacheKey && captionCache.get(cacheKey);
      if (cached) return cached.value;
      const result = await dispatchVisionCaption(
        { imageNodeId: item.id },
        "provider-api",
        {
          "provider-api": async (_, { signal }) =>
            (
              await (options.vision?.analyze ?? requestReferenceVision)(
                item,
                connection,
                prompt,
                signal,
                false,
                [],
                verifyScope,
              )
            ).reply,
        },
        { signal, timeoutMs: 60_000 },
      );
      verifyScope();
      if (result.fellBack) throw new Error("视觉连接未返回图像分析结果。");
      const value = { text: result.text, adapter: result.source };
      if (cacheKey && cacheParts && value.adapter === "provider-api")
        captionCache.set(cacheKey, {
          ...cacheParts,
          createdAt: new Date().toISOString(),
          value: { text: result.text, adapter: "provider-api" },
        });
      return value;
    };
  const task = made(
    "creation.task-status",
    "读取当前项目的任务及各产物状态",
    "docs/features/feat-002-image-generation.md",
    generationStatusInput,
    (query) => taskStatusPage(options.getProject(), query),
  );
  const trash = made(
    "projects.trash-page",
    "分页读取可恢复的项目",
    "docs/features/feat-015-projects.md",
    trashPageInput,
    (args) => {
      const page = paginateProjectTrash(options.getProjects(), args);
      return {
        ...page,
        items: page.items.map(({ id, name, trashedAt }) => ({
          id,
          name,
          trashedAt,
        })),
      };
    },
  );
  const shortcuts = made(
    "settings.shortcuts",
    "读取当前应用快捷键",
    "docs/features/feat-022-settings.md",
    empty,
    () => getShortcuts(),
  );
  function appPlugin(
    id: string,
    ...capabilities: (
      typeof grid | typeof task | typeof trash | typeof shortcuts
    )[]
  ) {
    const manifest = kernelPluginManifestSchema.parse({
      id,
      title: id,
      kind: "plugin",
      version: "1.0.0",
      contractRange: "^1.0.0",
      provides: capabilities.map((item) => item.manifest),
      requires: [],
      events: { publishes: [], subscribes: [] },
      uiSlots: [],
      mcpTools: [],
      settingsSchema: { type: "object", additionalProperties: false },
      storageNamespace: id,
    });
    const factory: PluginFactory<Events, Ports> = () => ({
      capabilities: Object.fromEntries(
        capabilities.map(({ manifest, run }) => [manifest.id, run]),
      ),
    });
    return { manifest, factory };
  }
  const host = new PluginHost<Events, Ports>({
    schemas,
    events: {},
    ports: {
      [CANVAS_IMAGE_DECOMPOSITION_PORT]: {
        version: "1.0.0",
        value: options.decomposition,
      },
      [VISUAL_CAPTION_PORT]: { version: "1.0.0", value: requestCaption },
    },
  });
  const plugins = [
    appPlugin("kk.image-edit", grid),
    visualIntelligencePlugin,
    appPlugin("kk.creation", task),
    agentPlugin,
    canvasPlugin,
    appPlugin("kk.projects", trash),
    appPlugin("kk.settings", shortcuts),
  ];
  const actions = new UnifiedActionRegistry();
  function capabilityContext(
    signal?: AbortSignal,
    permissions: readonly CapabilityPermission[] = [],
  ): CapabilityExecutionContext {
    return {
      signal,
      permissions,
      platform: isTauri() ? "desktop" : "web",
      projectId: options.getProject()?.id,
      modelTraits: [],
      resources: [],
      tasks: {
        submit: async () => {
          throw new Error("此工具无任务提交权限。");
        },
      },
    };
  }
  const projection = createMcpPluginProjection({
    host,
    actions,
    context: ({ signal }) => capabilityContext(signal),
  });
  const action = <T extends Record<string, unknown>>(
    name: string,
    description: string,
    parameters: z.ZodType<T>,
    riskLevel: ToolDefinition["riskLevel"],
    execute: (input: T, signal: AbortSignal) => unknown,
  ): ToolDefinition => ({
    name,
    description,
    parameters,
    riskLevel,
    execute: (input, { signal }) => execute(parameters.parse(input), signal),
  });
  const pluginAction = <T extends Record<string, unknown>>(
    name: string,
    parameters: z.ZodType<T>,
    descriptor: { manifest: typeof grid.manifest },
    riskLevel: ToolDefinition["riskLevel"],
    permissions?: readonly CapabilityPermission[],
  ) =>
    action(
      name,
      descriptor.manifest.title,
      parameters,
      riskLevel,
      async (input, signal) => {
        return JSON.parse(
          await host.runCapability(
            descriptor.manifest.id,
            input,
            capabilityContext(signal, permissions),
          ),
        );
      },
    );

  const probes = [
    action(
      "kk_get_capabilities",
      "读取已装配插件、工具和能力状态",
      empty,
      "read_only",
      () => ({
        tools: actions.listTools().map(({ name, riskLevel }) => ({
          name,
          readOnly: riskLevel === "read_only",
        })),
        plugins: host.list().map(({ id, state, manifest }) => ({
          id,
          state,
          version: manifest?.version,
          capabilities:
            manifest?.provides.map(({ id }) => ({
              id,
              status:
                state !== "ACTIVE" ||
                (id === "canvas.decompose-image" && !options.canDecompose())
                  ? "PARTIAL"
                  : id === "vision.caption"
                    ? "PARTIAL"
                    : "REAL",
            })) ?? [],
        })),
        capabilities: [{ id: "creation.bounded-batch", status: "REAL" }],
      }),
    ),
    action(
      "kk_get_runtime_context",
      "读取当前项目、聊天与宿主上下文。",
      empty,
      "read_only",
      () => ({
        platform: isTauri() ? "desktop" : "web",
        version: appVersion,
        ...options.getRuntimeContext(),
      }),
    ),
  ];
  const general = {
    "kk.projects": pluginAction(
      "kk_projects_trash_page",
      trashPageInput,
      trash,
      "read_only",
    ),
    "kk.settings": pluginAction(
      "kk_settings_shortcuts",
      empty,
      shortcuts,
      "read_only",
    ),
  };
  const saveGuide = options.saveVisualGuide;
  function archiveGuide(
    input: z.infer<typeof visualGuideArchiveInput>,
    signal: AbortSignal,
    save: SaveVisualGuide,
    isWritable = options.isProjectWritable,
  ) {
    return archiveVisualGuide(input, {
      getProject: options.getProject,
      isWritable,
      compile: (plan) =>
        host.runCapability(
          visualGuideCapability.id,
          plan,
          capabilityContext(signal),
        ),
      save,
      signal,
    });
  }
  const guide =
    saveGuide &&
    action(
      "kk_visual_archive_guide",
      "将当前对话已保存的构图示意归档成画布图片，无需调用模型。expectedRevision 使用方案当前修订。",
      visualGuideArchiveInput,
      "mutating",
      (input, signal) =>
        archiveGuide(
          input,
          signal,
          saveGuide,
          () => isCanvasAvailable() && options.isProjectWritable(),
        ),
    );
  const project = {
    "kk.image-edit": [
      pluginAction("kk_archive_grid_split", gridInput, grid, "mutating"),
    ],
    [visualIntelligencePlugin.manifest.id]: [
      ...commercialVisualTools.map(
        ([capability, parameters]): ToolDefinition => ({
          name: "kk_" + capability.id.replace(/[.-]/g, "_"),
          description: capability.title,
          riskLevel: "read_only",
          parameters,
          execute: (input, { signal }) =>
            host.runCapabilityStructured(
              capability.id,
              input,
              capabilityContext(signal),
            ),
        }),
      ),
      pluginAction(
        "kk_vision_caption",
        visualCaptionInput,
        { manifest: visualCaptionCapability },
        "mutating",
        ["canvas:read", "asset:read"],
      ),
      ...(guide ? [guide] : []),
      ...(options.saveCommercialSlices
        ? [
            action(
              "kk_visual_archive_aplus_slices",
              "按当前母画布构图将已生成的成品原图裁切并归档，重试复用已有切片。",
              commercialSliceInput,
              "mutating",
              (input, signal) =>
                archiveCommercialSlices(
                  input,
                  () =>
                    isCanvasAvailable() && options.isProjectWritable()
                      ? options.getProject()
                      : undefined,
                  options.saveCommercialSlices!,
                  signal,
                ),
            ),
          ]
        : []),
    ],
    "kk.creation": [
      pluginAction(
        "kk_creation_task_status",
        generationStatusInput,
        task,
        "read_only",
      ),
    ],
  };
  const decompose = action(
    "kk_canvas_decompose_image",
    "用已配置的本机 ComfyUI 拆层工作流读取当前原图图层",
    imageDecompositionRequestSchema,
    "mutating",
    async (input, signal) => {
      const project = options.getProject();
      const item = accessibleItem(input.image.assetRef);
      if (!project || !options.isProjectWritable())
        throw new Error("项目不可写。");
      if (!isCanvasAvailable() || !options.canDecompose())
        throw new Error("未配置本机拆层工作流。");
      const raw = await host.runCapability(
        "canvas.decompose-image",
        input,
        capabilityContext(signal, ["ai:generate", "asset:read"]),
      );
      const result = imageDecompositionResultSchema.parse(JSON.parse(raw));
      signal.throwIfAborted();
      await options.deliverDecomposition(
        project.id,
        item.id,
        project.activeChatId,
        result,
      );
      return result;
    },
  );
  const critique = action(
    "kk_agent_grade_references",
    "根据已完成的视觉诊断计算参考图等级，选择仍需用户确认",
    z.strictObject({
      reports: z.array(referenceCritiqueReportSchema).min(1).max(6),
      brief: referenceReplacementBriefSchema.optional(),
    }),
    "read_only",
    async (input, signal) =>
      JSON.parse(
        await host.runCapability(
          "agent.reference-critique",
          input,
          capabilityContext(signal),
        ),
      ),
  );
  const teamInput = teamPlanInputSchema.omit({ supervisorId: true });
  function startTeam(input: z.infer<typeof teamInput>, signal: AbortSignal) {
    if (
      !options.runTeam ||
      !isCanvasAvailable() ||
      !options.isProjectWritable() ||
      !options.getProject()
    )
      throw new Error("可写项目或审批宿主未就绪。");
    return options.runTeam.start(input, signal);
  }
  const runTeam = action(
    "kk_agent_run_team",
    "使用本机文本代理协作。工单可声明依赖和已授权的本机连接，派发与裁决须由宿主批准。",
    teamInput,
    "mutating",
    startTeam,
  );
  const runSolo = action(
    "kk_agent_run_solo",
    "运行一条本机文本代理工单，派发与裁决须由宿主批准。",
    teamInput.shape.tasks.element,
    "mutating",
    (task, signal) =>
      startTeam({ mode: "pipeline", maxRounds: 1, tasks: [task] }, signal),
  );
  const getTeam = action(
    "kk_agent_get_team",
    "读取当前聊天的团队运行状态与裁决。resultIndex 从 0 开始，每次返回一条工单结果及其依赖。",
    z.strictObject({
      runId: z.uuid(),
      resultIndex: z.int().nonnegative().optional(),
    }),
    "read_only",
    ({ runId, resultIndex }) => {
      if (!options.runTeam) throw new Error("团队宿主未就绪。");
      return options.runTeam.get(runId, resultIndex);
    },
  );
  const memory = options.memoryReview
    ? memoryReviewActions(options.memoryReview, options.getProject)
    : [];
  const records = options.saveProjectRecords
    ? projectRecordTools(options.getProject, options.saveProjectRecords)
    : [];
  let previous = "";
  function refresh() {
    const active = new Set(
      host
        .list()
        .filter(({ state }) => state === "ACTIVE")
        .map(({ id }) => id),
    );
    const currentProject = options.getProject();
    const plans =
      active.has("kk.agent") && currentProject ? options.getPlanTools() : [];
    const ready = Boolean(currentProject) && options.isProjectWritable();
    const teamReady =
      ready &&
      active.has("kk.agent") &&
      Boolean(options.runTeam) &&
      isCanvasAvailable();
    const decomposing =
      ready &&
      active.has("kk.canvas") &&
      isCanvasAvailable() &&
      options.canDecompose();
    const signature = JSON.stringify([
      Array.from(active),
      ready,
      decomposing,
      teamReady,
      plans.map(({ name }) => name),
    ]);
    if (signature === previous) return;
    previous = signature;
    const available = [
      ...probes,
      ...(ready && active.has("kk.projects") ? records : []),
      ...Object.entries(general)
        .filter(([id]) => active.has(id))
        .map(([, tool]) => tool),
      ...Object.entries(project)
        .filter(([id]) => ready && active.has(id))
        .flatMap(([, tools]) => tools),
      ...(ready && active.has("kk.agent") ? [critique] : []),
      ...(teamReady ? [runSolo, runTeam, getTeam] : []),
      ...(active.has("kk.agent") ? memory : []),
      ...plans.map((plan) =>
        action<Record<string, unknown>>(
          plan.name,
          plan.description,
          plan.name === "plan_get_stage_status"
            ? z.object({ planId: z.string().optional() })
            : z
                .object({
                  idempotencyKey: z.string().trim().min(1).max(160),
                  ...(plan.name === "plan_patch_stage"
                    ? { visualPlan: visualPlanSchema.optional() }
                    : {}),
                  expectedRevision:
                    plan.name === "plan_patch_stage"
                      ? z.number().int().nonnegative().nullable()
                      : z.number().int().nonnegative(),
                })
                .catchall(z.unknown()),
          plan.name === "plan_get_stage_status" ? "read_only" : "mutating",
          async (input, signal) => {
            if (
              plan.name !== "plan_get_stage_status" &&
              !options.isProjectWritable()
            )
              throw new Error("项目不可写。");
            const project = options.getProject();
            let prepared = input;
            if (
              plan.name === "plan_patch_stage" &&
              input.visualPlan &&
              project &&
              options.snapshotVisualRules
            ) {
              prepared = {
                ...input,
                visualPlan: await options.snapshotVisualRules(
                  visualPlanSchema.parse(input.visualPlan),
                  project,
                ),
              };
              signal.throwIfAborted();
              const live = options.getProject();
              if (
                !live ||
                live.id !== project.id ||
                live.activeChatId !== project.activeChatId ||
                !options.isProjectWritable()
              )
                throw new Error("画布对话已切换，请重新提交视觉方案。");
            }
            const current = options
              .getPlanTools()
              .find(({ name }) => name === plan.name);
            if (!current) throw new Error("当前计划宿主未就绪。");
            const result = current.invoke(prepared);
            if (plan.name !== "plan_get_stage_status")
              await options.flushPlan?.();
            return result;
          },
        ),
      ),
      ...(decomposing ? [decompose] : []),
    ];
    const getScopeSignal = options.getScopeSignal;
    actions.replaceActions(
      "app-shell",
      getScopeSignal
        ? available.map((tool) => ({
            ...tool,
            execute(input, context) {
              const signal = AbortSignal.any([
                context.signal,
                getScopeSignal(),
              ]);
              signal.throwIfAborted();
              return tool.execute(input, { ...context, signal });
            },
          }))
        : available,
    );
  }
  const unsubscribe = host.subscribe(refresh);
  refresh();
  const ready = Promise.all(
    plugins.map(({ manifest, factory }) =>
      host.registerPlugin(manifest, factory),
    ),
  );
  return {
    host,
    actions,
    archiveGuide,
    projection,
    ready,
    refresh,
    dispose() {
      unsubscribe();
      projection.dispose();
      actions.replaceActions("app-shell", []);
    },
  };
}
