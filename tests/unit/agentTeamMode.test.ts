import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import {
  createAgentRegistry,
  createDispatcher,
} from "../../src/features/agent-dispatch/index.ts";
import { applyCanvasOperation } from "../../src/domain/canvasOperationReducer.ts";
import { CanvasOpSchema } from "../../src/domain/canvasOperationSchema.ts";
import type { CanvasOperationState } from "../../src/domain/canvasOperationState.ts";
import { runAgentLoop } from "../../src/domain/agentLoop.ts";
import {
  createAgentCollaboration,
  type TeamApproval,
} from "../../src/features/agent/delegation/agentCollaboration.ts";
import { DelegationPipeline } from "../../src/features/agent/delegation/delegationPipeline.ts";
import { subscribeTeamEvents } from "../../src/features/agent/delegation/runDelegatedTeam.ts";
import type {
  TeamPlan,
  TeamPorts,
} from "../../src/features/agent/delegation/teamContract.ts";
import { createAppControlPlane } from "../../src/app/appControlPlane.ts";
import { createAppTeamRunner } from "../../src/app/appTeamRunner.ts";
import {
  readProviderConnections,
  writeProviderConnections,
  type CreationProject,
} from "../../src/features/creation/index.ts";
import { writeGatewayPreferences } from "../../src/features/ai-gateway/index.ts";

const asset = "asset-" + "a".repeat(24);
const otherAsset = "asset-" + "b".repeat(24);
const task = (id: string, dependsOn: string[] = []) => ({
  id,
  goal: id,
  role: "writer",
  capability: "text.generate",
  dependsOn,
});
const plan = (partial: Partial<TeamPlan> = {}): TeamPlan => ({
  mode: "pipeline",
  supervisorId: "lead",
  maxRounds: 3,
  tasks: [task("b", ["a"]), task("a")],
  ...partial,
});
const newSignal = () => new AbortController().signal;
function ports(override: Partial<TeamPorts> = {}): TeamPorts {
  const registry = createAgentRegistry(
    ["writer-a", "writer-b"].map((id) => ({
      id,
      kind: "ollama",
      roleHint: "worker",
      health: "ok",
      capabilities: ["text.generate"],
      costTier: "free",
      quota: { exhausted: false },
    })),
  );
  return {
    dispatcher: createDispatcher({ registry }),
    budgetFor: () => ({ budgetClass: "free" }),
    isProjectAsset: (ref) => ref === asset,
    bindWorker: () => async () => ({ done: true }),
    review: async () => "approve",
    ...override,
  };
}

test("pipeline transfers only structured foldback and project-owned asset references in dependency order", async () => {
  const executed: string[] = [];
  const pipeline = new DelegationPipeline();
  const report = await pipeline.runTeam(
    plan(),
    ports({
      bindWorker: (_agent, work) => async (history) => {
        executed.push(work.taskId);
        if (work.taskId === "b") {
          assert.deepEqual(work.assetRefs, [asset]);
          const input = history.map(({ content }) => content).join("\n");
          assert.match(input, /compact result/);
          assert.doesNotMatch(input, /unshared reasoning|private field/);
        }
        return {
          done: true,
          finalSummary: "unshared reasoning",
          structuredData: { text: "compact result", hidden: "private field" },
          artifactRefs: [asset, otherAsset, "https://example.test/asset"],
        };
      },
    }),
    newSignal(),
    {},
  );
  assert.deepEqual(executed, ["a", "b"]);
  assert.deepEqual(report.topology, [
    { taskId: "a", dependsOn: [] },
    { taskId: "b", dependsOn: ["a"] },
  ]);
  assert.equal(report.stop, "accepted");
  assert.equal(report.decisions[0]?.reviewedBy, "human");
  assert.deepEqual(report.results[0]?.assetRefs, [asset]);
  assert.equal(pipeline.getSandbox(`${report.runId}:1:a`), undefined);
});

test("swarm runs independent work on two available agents and gates the join", async () => {
  const started = new Set<string>();
  let release!: () => void;
  const barrier = new Promise<void>((resolve) => {
    release = resolve;
  });
  const pipeline = new DelegationPipeline({ defaultMaxConcurrency: 2 });
  const report = await pipeline.runTeam(
    plan({
      mode: "swarm",
      tasks: [task("join", ["a", "b"]), task("a"), task("b")],
    }),
    ports({
      bindWorker: (_agent, work) => async () => {
        started.add(work.taskId);
        if (work.taskId !== "join") {
          if (started.size === 2) release();
          await barrier;
        } else assert.equal(started.size, 3);
        return { done: true };
      },
    }),
    AbortSignal.timeout(1000),
    {},
  );
  assert.equal(report.stop, "accepted");
  assert.equal(
    new Set(report.results.slice(0, 2).map(({ agentId }) => agentId)).size,
    2,
  );
});

test("supervisor rework stops on the round limit or unchanged structured results", async () => {
  for (const { limit, stop } of [
    { limit: 2, stop: "round_limit" },
    { limit: 4, stop: "no_progress" },
  ]) {
    const report = await new DelegationPipeline().runTeam(
      plan({ mode: "supervisor", maxRounds: limit }),
      ports({ propose: () => "rework" }),
      newSignal(),
      {},
    );
    assert.equal(report.stop, stop);
    assert.deepEqual(
      report.decisions.map(({ round }) => round),
      [1, 2],
    );
    assert.equal(report.decisions[1]?.outcome, stop);
  }
});

test("rejects cycles, missing dependencies, foreign assets and prevents directly resuming past a denied budget", async () => {
  const pipeline = new DelegationPipeline();
  for (const tasks of [
    [task("a", ["b"]), task("b", ["a"])],
    [task("a", ["not-present"])],
    [{ ...task("a"), assetRefs: [otherAsset] }],
  ]) {
    await assert.rejects(
      pipeline.runTeam(plan({ tasks }), ports(), newSignal(), {}),
    );
  }
  const report = await pipeline.runTeam(
    plan(),
    ports({
      budgetFor: () => ({ budgetClass: "paid", estimatedCost: 1 }),
      bindWorker: () => assert.fail("worker must not start"),
    }),
    newSignal(),
    {},
  );
  assert.equal(report.stop, "rejected");
  assert.equal(report.results[0]?.reason, "budget_confirmation");
  assert.equal(report.results[1]?.reason, "dependency_failed");
});

function host(confirm?: (approval: TeamApproval) => boolean) {
  const pipeline = new DelegationPipeline();
  let scope = "a";
  let state: CanvasOperationState = {
    items: [],
    canvas: {
      version: 1,
      positions: {},
      edges: [],
      viewport: { x: 0, y: 0, scale: 1 },
    },
    selectedNodeIds: [],
    snapEnabled: false,
    minimapVisible: false,
    screen: { width: 1024, height: 768 },
  };
  const view = {
    getState: () => ({ selectedNodeIds: [], viewport: state.canvas.viewport }),
    setViewport() {},
    selectNodes() {},
    async executeOperation(raw: unknown) {
      const event = CanvasOpSchema.parse(raw);
      state = applyCanvasOperation(state, event);
      return { success: true, op: event.op };
    },
  };
  const collaboration = createAgentCollaboration({
    pipeline,
    getScope: () => scope,
    getView: () => view,
    isProjectAsset: () => false,
    getBlockReason: () => undefined,
  });
  if (confirm)
    collaboration.subscribe(() => {
      const approval = collaboration.pendingApproval();
      if (approval) collaboration.decide(approval, confirm(approval));
    });
  return {
    collaboration,
    read: () => state,
    move: () => {
      scope = "b";
      collaboration.cancelStale();
    },
  };
}

test("host runs solo on AgentLoop and writes real cards, edges and human return to the canvas reducer", async () => {
  const prompts: TeamApproval[] = [];
  const { collaboration, read } = host((approval) => {
    prompts.push(approval);
    if (prompts.length === 1) return true;
    assert.ok(read().items.some(({ title }) => title.includes("等待审批")));
    return false;
  });
  assert.equal(collaboration.runSolo, runAgentLoop);
  const report = await collaboration.runTeam(plan(), ports());
  assert.equal(report.stop, "returned");
  assert.equal(prompts.length, 2);
  const { items, canvas } = read();
  assert.equal(items.length, 4);
  assert.equal(canvas.edges.length, 4);
  assert.match(items[0]!.title, /已打回/);
  assert.ok(items.some(({ title }) => /人工打回/.test(title)));
  assert.ok(
    canvas.edges.some(
      ({ source, target }) => source.endsWith(":a") && target.endsWith(":b"),
    ),
  );
  assert.equal(collaboration.isRunning(), false);
});

test("host confirms and executes the same captured topology even if its caller mutates a plan during review", async () => {
  const input = plan({ tasks: [task("original")] });
  const { collaboration } = host(() => {
    input.tasks[0] = task("replaced");
    return true;
  });
  const report = await collaboration.runTeam(input, ports());
  assert.deepEqual(report.topology, [{ taskId: "original", dependsOn: [] }]);
});

test("human takeover during active work blocks subsequent branches and a stale chat does not get late cards", async () => {
  for (const move of [false, true]) {
    const fixture = host(() => true);
    const { collaboration, read } = fixture;
    let started!: () => void;
    const running = new Promise<void>((resolve) => {
      started = resolve;
    });
    const pending = collaboration.runTeam(
      plan(),
      ports({
        bindWorker: (_agent, job) => async () => {
          assert.equal(job.taskId, "a");
          started();
          await new Promise<void>(() => {});
          return { done: true };
        },
      }),
    );
    await running;
    const before = structuredClone(read());
    if (move) fixture.move();
    else assert.equal(collaboration.takeOver(), true);
    const report = await pending;
    assert.equal(report.stop, move ? "interrupted" : "takeover");
    assert.ok(report.results.every(({ status }) => status === "interrupted"));
    if (move) assert.deepEqual(read(), before);
    else assert.match(read().items[0]!.title, /已接管/);
  }
});

test("team event observers cannot mutate another subscriber or prevent policy progress", async () => {
  const scope = {};
  const observed: string[] = [];
  subscribeTeamEvents(scope, (event) => {
    if (event.kind === "task") event.taskId = "mutated";
    throw new Error("failed subscriber");
  });
  subscribeTeamEvents(scope, (event) => {
    if (event.kind === "task") observed.push(event.taskId);
  });
  await new DelegationPipeline().runTeam(plan(), ports(), newSignal(), scope);
  assert.deepEqual(new Set(observed), new Set(["a", "b"]));
});

test("credential-like foldback is stopped before dependency dispatch, canvas persistence and result paging", async () => {
  for (const payload of [
    "eyJmb28iOiJiYXIifQ.Zml4dHVyZQ.c2ln",
    "文案 https://fixture:placeholder@example.test/path",
    "https://example.test/search?q=fixture",
  ]) {
    const { collaboration, read } = host(() => true);
    const report = await collaboration.runTeam(
      plan(),
      ports({
        bindWorker: (_agent, job) => async () => {
          assert.equal(job.taskId, "a");
          return { done: true, structuredData: { text: payload } };
        },
      }),
    );
    assert.equal(report.stop, "rejected");
    assert.equal(report.results[0]?.reason, "sensitive_output");
    assert.equal(report.results[1]?.reason, "dependency_failed");
    assert.equal(JSON.stringify(report).includes(payload), false);
    assert.equal(JSON.stringify(read()).includes(payload), false);
  }
});

test("MCP mounts the team tool only on a writable, visible project canvas", async () => {
  let visible = false;
  const project = { id: "fixture" } as CreationProject;
  const { collaboration } = host();
  const runner = createAppTeamRunner(
    collaboration,
    () => [],
    () => "project/chat",
  );
  const plane = createAppControlPlane({
    getProject: () => project,
    getProjects: () => [project],
    getRuntimeContext: () => ({}),
    getPlanTools: () => [],
    isProjectWritable: () => true,
    isCanvasVisible: () => visible,
    canDecompose: () => false,
    deliverDecomposition: async () => {},
    decomposition: {
      id: "fixture",
      async decompose() {
        throw new Error("unused");
      },
    },
    runTeam: runner,
  });
  try {
    await plane.ready;
    assert.equal(plane.actions.hasTool("kk_agent_run_team"), false);
    visible = true;
    plane.refresh();
    const report = await plane.projection.invoke("kk_agent_run_team", {
      mode: "pipeline",
      maxRounds: 1,
      tasks: [task("a")],
    });
    assert.match(JSON.stringify(report), /started/);
    assert.equal(plane.actions.hasTool("kk_agent_run_team"), true);
    assert.equal(plane.actions.hasTool("kk_agent_get_team"), true);
    visible = false;
    plane.refresh();
    assert.equal(plane.actions.hasTool("kk_agent_run_team"), false);
  } finally {
    plane.dispose();
  }
});

test("app team runner pins authorized loopback workers with pooled routing enabled", async (t) => {
  const storage = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } as Storage;
  for (const [name, value] of Object.entries({
    localStorage,
    window: Object.assign(new EventTarget(), { localStorage }),
  })) {
    const existing = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (existing) Object.defineProperty(globalThis, name, existing);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const requests: { url: string | undefined; body: string }[] = [];
  let rateLimitNext = false;
  let longResult = false;
  const server = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += String(chunk);
    requests.push({ url: request.url, body });
    if (rateLimitNext) {
      rateLimitNext = false;
      response.writeHead(429).end();
      return;
    }
    if (!/^\/(draft|review)\/v1\/chat\/completions$/.test(request.url ?? "")) {
      response.writeHead(500).end();
      return;
    }
    const content = longResult
      ? "结果".repeat(400)
      : request.url?.includes("draft")
        ? "draft output"
        : "review output";
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(
      `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\ndata: [DONE]\n\n`,
    );
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  assert.equal(
    writeGatewayPreferences({
      mode: "smart",
      maskOutbound: false,
      cursor: 0,
      routeMode: "pooled",
      gatewayUrl: `${origin}/unexpected-pool/v1`,
    }),
    true,
  );
  writeProviderConnections(
    ["draft", "review"].map((id) => ({
      id,
      provider: "fixture",
      kind: "user_byok",
      displayName: id,
      baseUrl: `${origin}/${id}/v1`,
      model: `local-${id}`,
      protocol: "openai-chat",
      authMode: "none",
      state: "active",
      concurrencyLimit: 1,
      capabilities: {
        modalities: ["text"],
        operations: ["generate"],
        async: false,
      },
    })),
  );
  const { collaboration } = host(() => true);
  let scope = "project/chat";
  const run = createAppTeamRunner(
    collaboration,
    () => ["local-draft", "local-review"],
    () => scope,
  );
  const caller = new AbortController();
  const launch = run.start(
    {
      mode: "pipeline",
      maxRounds: 1,
      tasks: [
        { ...task("b", ["a"]), workerId: "review" },
        { ...task("a"), workerId: "draft" },
      ],
    },
    caller.signal,
  );
  assert.deepEqual(run.get(launch.runId), {
    runId: launch.runId,
    status: "active",
  });
  caller.abort();
  await settled(launch.runId);
  assert.equal(run.get(launch.runId).status, "accepted");
  assert.deepEqual(
    [0, 1].map((index) => run.get(launch.runId, index).result?.output?.text),
    ["draft output", "review output"],
  );
  assert.deepEqual(
    requests.map(({ url }) => url),
    ["/draft/v1/chat/completions", "/review/v1/chat/completions"],
  );
  assert.match(requests[1]!.body, /draft output/);
  assert.ok(readProviderConnections().every(({ activeJobs }) => !activeJobs));
  const sameChannel = run.start(
    {
      mode: "swarm",
      maxRounds: 1,
      tasks: [task("one"), task("two")].map((item) => ({
        ...item,
        workerId: "draft",
      })),
    },
    newSignal(),
  );
  await settled(sameChannel.runId);
  assert.equal(run.get(sameChannel.runId).status, "accepted");
  assert.equal(
    requests.filter(({ url }) => url?.includes("/draft/")).length,
    3,
  );

  longResult = true;
  const large = run.start(
    {
      mode: "pipeline",
      maxRounds: 1,
      tasks: Array.from({ length: 8 }, (_, index) => task(`large-${index}`)),
    },
    newSignal(),
  );
  await settled(large.runId);
  assert.equal(run.get(large.runId).resultCount, 8);
  const page = run.get(large.runId, 7);
  assert.equal(page.result?.output?.text.length, 800);
  assert.ok(Buffer.byteLength(JSON.stringify(page)) < 10_000);
  scope = "project/another-chat";
  assert.throws(() => run.get(large.runId), /当前聊天/);
  scope = "project/chat";

  rateLimitNext = true;
  const requestCount = requests.length;
  const cooldown = run.start(
    {
      mode: "swarm",
      maxRounds: 1,
      tasks: [task("first"), task("queued")].map((item) => ({
        ...item,
        workerId: "draft",
      })),
    },
    newSignal(),
  );
  await settled(cooldown.runId);
  assert.equal(run.get(cooldown.runId).status, "rejected");
  assert.equal(requests.length, requestCount + 1);

  async function settled(runId: string) {
    for (let wait = 0; wait < 100; wait++) {
      if (run.get(runId).status !== "active") return;
      await delay(10);
    }
    assert.fail("team run did not settle");
  }
});
