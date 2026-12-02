import {
  AgentToolRuntime,
  createAgentHost,
  createStageOrchestrator,
  type AgentHostOptions,
} from "../features/agent/index.ts";
import type { HeadlessProjectStore } from "../runtime/headlessProjectStore.ts";
import { createAppControlPlane } from "./appControlPlane.ts";
import { applyDecompositionReceipt } from "./appDecompositionDelivery.ts";
import { createAppTeamRunner, type AppTeamProvider } from "./appTeamRunner.ts";

type PlaneOptions = Parameters<typeof createAppControlPlane>[0];
type HeadlessOptions = Pick<
  PlaneOptions,
  | "assets"
  | "canDecompose"
  | "decomposition"
  | "gridRaster"
  | "memoryReview"
  | "vision"
> & {
  store: HeadlessProjectStore;
  authorizeTeam: NonNullable<AgentHostOptions["authorizeTeam"]>;
  authorizeVision: NonNullable<PlaneOptions["authorizeVision"]>;
  teamProvider: AppTeamProvider;
  generate: AgentHostOptions["generate"];
};

/** Local host for an authenticated MCP connection or an in-process Agent. */
export function createHeadlessApp(options: HeadlessOptions) {
  const { store } = options;
  const { getProject, getBlockReason, commit, flush } = store;
  const projectScope = () => {
    const project = getProject();
    return project
      ? JSON.stringify([project.id, project.activeChatId ?? null])
      : "";
  };
  const executionScope = () =>
    JSON.stringify([projectScope(), store.getScopeVersion()]);
  const orchestrator = createStageOrchestrator({ getProject, commit });
  const toolRuntime = new AgentToolRuntime({
    getScope: executionScope,
    getBlockReason,
  });
  const plane = createAppControlPlane({
    ...options,
    getProject,
    getScopeSignal: store.getScopeSignal,
    async saveProjectRecords(id, previous, next) {
      const project = getProject();
      if (!project || project.id !== id || project.projectRecords !== previous)
        throw Error("项目资料已修改或已切换。");
      commit({ ...project, projectRecords: next });
      await flush();
    },
    getProjects: () => store.getSnapshot().projects,
    isProjectWritable: () => Boolean(getProject()) && !getBlockReason(),
    getPlanTools: () => orchestrator.planTools(),
    flushPlan: flush,
    getRuntimeContext: () => {
      const project = getProject();
      return {
        projectId: project?.id ?? null,
        chatId: project?.activeChatId ?? null,
        revision: store.getSnapshot().revision,
        writable: Boolean(project) && !getBlockReason(),
      };
    },
    runTeam: {
      start: (plan, signal) => runner.start(plan, signal),
      get: (id, index) => runner.get(id, index),
    },
    async deliverDecomposition(projectId, itemId, chatId, result) {
      commit(
        applyDecompositionReceipt(
          getProject(),
          projectId,
          itemId,
          chatId,
          result,
        ),
      );
      await flush();
    },
  });
  const agent = createAgentHost({
    getProject,
    getScopeKey: executionScope,
    getProjects: () => store.getSnapshot().projects,
    getRevision: () => store.getSnapshot().revision,
    getExecutionBlockReason: getBlockReason,
    authorizeTeam: options.authorizeTeam,
    mcpProjection: plane.projection,
    async caption({ prompt }) {
      const description = prompt?.trim();
      if (!description || description.length > 4000)
        throw new Error("请提供 1 至 4,000 字的视觉描述。");
      return description;
    },
    generate: options.generate,
    orchestrator,
    toolRuntime,
    commit,
    flush,
  });
  const runner = createAppTeamRunner(
    agent.collaboration,
    agent.getModelAllowlist,
    projectScope,
    options.teamProvider,
  );
  const unsubscribe = store.subscribe(() => {
    agent.collaboration.cancelStale();
    plane.refresh();
  });
  return {
    ...plane,
    agent,
    mcp: {
      getScope: executionScope,
      getMcpTools: plane.projection.snapshot,
      subscribeMcpTools(listener: () => void) {
        const stopProjection = plane.projection.subscribe(listener);
        const stopScope = store.subscribe(listener);
        return () => {
          stopProjection();
          stopScope();
        };
      },
      executeMcpTool: agent.executeMcpTool!,
      executeReversePromptFlow: agent.executeReversePromptFlow,
      executeGetResult: agent.executeGetResult,
    },
    store,
    dispose() {
      agent.collaboration.takeOver();
      unsubscribe();
      plane.dispose();
    },
  };
}
