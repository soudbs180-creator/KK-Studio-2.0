import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { createHeadlessApp } from "../../src/app/headlessApp.ts";
import {
  createProject,
  emptySnapshot,
  normalizeProviderConnection,
  type CreationSnapshot,
} from "../../src/features/creation/index.ts";
import {
  InMemoryMemoryDriver,
  MemoryService,
  createKkMemoryStore,
  fingerprintFor,
  formatNamespaceKey,
} from "../../src/features/memory/index.ts";
import { createHeadlessProjectStore } from "../../src/runtime/headlessProjectStore.ts";
import { createHeadlessMcpServer } from "../../vendor/canvas-agent/src/server/mcp.ts";
import { step, visualPlan } from "../support/kvisPlanFixture.ts";

const require = createRequire(
  new URL("../../vendor/canvas-agent/package.json", import.meta.url),
);
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { InMemoryTransport } = require("@modelcontextprotocol/sdk/inMemory.js");

function project(name: string) {
  return createProject({
    prompt: name,
    kind: "image",
    model: "images",
    attachments: [],
  });
}

test(
  "the no-DOM host executes SDK calls, guarded mutations and solo/team receipts against one store",
  { timeout: 15_000 },
  async (t) => {
    assert.equal(typeof document, "undefined");
    assert.equal(typeof window, "undefined");
    const source = "asset-1234567890abcdef12345678";
    const current = project("headless");
    const other = project("other");
    const node = current.items[0];
    node.id = "project-headlessk-12345678-prompt";
    node.assetId = source;
    current.chats![current.activeChatId!].modelAllowlist = ["local-text"];

    let durable: CreationSnapshot = {
      ...emptySnapshot(),
      activeProjectId: current.id,
      projects: [current, other],
    };
    const store = createHeadlessProjectStore(
      durable,
      async (snapshot, expectedRevision) => {
        assert.equal(expectedRevision, durable.revision);
        durable = structuredClone(snapshot);
      },
    );
    let pausedRead:
      | {
          entered: PromiseWithResolvers<void>;
          finish: PromiseWithResolvers<void>;
        }
      | undefined;
    const driver = new InMemoryMemoryDriver();
    const readMemory = driver.read.bind(driver);
    driver.read = async (namespace) => {
      if (pausedRead) {
        const { entered, finish } = pausedRead;
        entered.resolve();
        await finish.promise;
      }
      return readMemory(namespace);
    };
    const memory = createKkMemoryStore({ driver });
    const service = new MemoryService({
      storage: memory.asMemoryStorage(),
      storageForNamespace: (ns) => memory.asMemoryStorage(ns),
    });
    const namespace = formatNamespaceKey("project", current.id);
    const content = "用暖色背景";
    await memory.addRecord(
      {
        content,
        memoryType: "user_preference",
        confidence: 1,
        fingerprint: await fingerprintFor(content),
        source: "manual_user",
        active: true,
      },
      namespace,
    );
    let requests = 0;
    let throttled = false;
    const server = createServer(async (req, res) => {
      if (req.url === "/v1/chat/completions") {
        requests++;
        if (throttled) {
          res.writeHead(429, { "retry-after": "60" }).end();
          return;
        }
        res
          .writeHead(200, { "content-type": "text/event-stream" })
          .end(
            'data: {"choices":[{"delta":{"content":"local worker result"},"finish_reason":null}]}\n\ndata: [DONE]\n\n',
          );
        return;
      }
      res.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => {
      server.close();
      server.closeAllConnections();
    });
    const url = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
    const connection = normalizeProviderConnection({
      id: "local",
      provider: "fixture",
      kind: "user_byok",
      displayName: "Loopback",
      baseUrl: url + "/v1",
      model: "local-text",
      protocol: "openai-chat",
      authMode: "none",
      state: "active",
      concurrencyLimit: 1,
      capabilities: {
        modalities: ["text"],
        operations: ["generate"],
        async: false,
      },
    });
    assert.ok(connection);
    let leased = false;
    let memoryAllowed = false;
    let visionAllowed = false;
    let visionCalls = 0;
    let teamAllowed = false;
    let closes = 0;
    const approvals: Array<number | undefined> = [];
    const writes: string[] = [];
    const raster = { width: 12, height: 6, assetRef: source };
    const frame = { x: 0, y: 0, width: 1, height: 1 };
    const layer = { locked: false, visible: true, opacity: 1, frame };
    const preview =
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP9sAAAAASUVORK5CYII=";
    const asset = {
      assetId: source,
      preview,
      mime: "image/png",
      source: "upload" as const,
      isAiGenerated: false,
    };
    const workspace = createHeadlessApp({
      store,
      teamProvider: {
        readConnections: () => [connection],
        async reserve(binding) {
          assert.equal(binding.id, connection.id);
          assert.equal(binding.localText, true);
          assert.equal(leased, false);
          leased = true;
          return {
            assertCurrent() {
              assert.equal(leased, true);
            },
            release() {
              leased = false;
            },
          };
        },
      },
      assets: {
        read: async () => asset,
        async write(request) {
          assert.equal(request.parentId, source);
          assert.equal(request.source, preview);
          writes.push(request.parentId!);
          return { ...asset, assetId: "slice-" + writes.length };
        },
      },
      async gridRaster() {
        return {
          width: 12,
          height: 6,
          async slice(crop) {
            assert.equal(crop.width, 4);
            assert.equal(crop.height, 3);
            return preview;
          },
          close() {
            closes++;
          },
        };
      },
      canDecompose: () => true,
      decomposition: {
        id: "engine",
        async decompose({ image }) {
          assert.deepEqual(image, raster);
          return {
            sourceImage: image,
            background: {
              ...layer,
              id: "bg",
              kind: "Background",
              assetRef: "asset-aaaaaaaaaaaaaaaaaaaaaaaa",
            },
            subjectForeground: {
              ...layer,
              id: "fg",
              kind: "SubjectForeground",
              assetRef: "asset-bbbbbbbbbbbbbbbbbbbbbbbb",
            },
            editableText: [],
          };
        },
      },
      async authorizeTeam({ round, plan, review }) {
        if (round) assert.ok(review?.results.length);
        assert.ok(
          plan.tasks.every(({ capability }) => capability === "text.generate"),
        );
        approvals.push(round);
        return teamAllowed;
      },
      authorizeVision: async () => visionAllowed,
      vision: {
        connections: () => [connection],
        async analyze(item, selected) {
          assert.equal(item.id, node.id);
          assert.equal(selected.id, connection.id);
          visionCalls++;
          return { reply: "Neutral studio light" };
        },
      },
      generate: async () => {
        throw new Error("unexpected generation");
      },
      memoryReview: {
        service,
        async authorize() {
          return memoryAllowed;
        },
      },
    });
    t.after(() => workspace.dispose());
    assert.deepEqual(
      (await workspace.ready).map(({ id, state }) => [id, state]),
      [
        ["kk.image-edit", "ACTIVE"],
        ["kk.visual-intelligence", "ACTIVE"],
        ["kk.creation", "ACTIVE"],
        ["kk.agent", "ACTIVE"],
        ["kk.canvas", "ACTIVE"],
        ["kk.projects", "ACTIVE"],
        ["kk.settings", "ACTIVE"],
      ],
    );

    async function connect(profile: "assets" | "plan" | "config") {
      const mcp = createHeadlessMcpServer(workspace.mcp, profile);
      const client = new Client({ name: "headless-test", version: "1" });
      const [peer, transport] = InMemoryTransport.createLinkedPair();
      await mcp.connect(transport);
      await client.connect(peer);
      t.after(async () => {
        await client.close();
        await mcp.close();
      });
      return client;
    }
    const [assets, plan, config] = await Promise.all([
      connect("assets"),
      connect("plan"),
      connect("config"),
    ]);
    assert.ok(
      !(await assets.listTools()).tools.some(({ name }: { name: string }) =>
        name.startsWith("kk_memory_"),
      ),
    );
    async function call(
      client: typeof assets,
      name: string,
      args: Record<string, unknown> = {},
    ) {
      const reply = await client.callTool({ name, arguments: args });
      assert.ok(!reply.isError, JSON.stringify(reply));
      return JSON.parse(reply.content[0].text);
    }
    const proposal = visualPlan([
      step("generate", "generate", "visual_designer"),
    ]);
    proposal.projectId = store.getProject()!.id;
    const accepted = await call(plan, "plan_patch_stage", {
      visualPlan: proposal,
      expectedRevision: null,
      idempotencyKey: "kvis-sdk-fixture",
    });
    assert.equal(accepted.ok, true);
    const published = durable.projects[0].stagePlans?.find(
      ({ id }) => id === proposal.planId,
    );
    assert.equal(published?.stages[0].status, "plan_review");
    assert.deepEqual(
      JSON.stringify(published?.visual?.proposal),
      JSON.stringify(proposal),
    );
    const createdDoc = await call(assets, "kk_document_write", {
      mode: "create",
      name: "脚本",
      requestId: "sdk-one",
      content: "初稿",
    });
    const catalog = await call(assets, "kk_document_list");
    assert.equal(catalog[0].resourceId, createdDoc.resourceId);
    const nextDoc = await call(assets, "kk_document_write", {
      mode: "patch",
      requestId: "sdk-two",
      resourceId: createdDoc.resourceId,
      baseVersionId: createdDoc.versionId,
      baseRevision: createdDoc.contentRevision,
      edits: [{ exact: "初稿", replacement: "终稿" }],
    });
    assert.notEqual(nextDoc.versionId, createdDoc.versionId);
    const old = await call(assets, "kk_document_get", {
      resourceId: createdDoc.resourceId,
      versionId: createdDoc.versionId,
      history: true,
    });
    assert.equal(old.content, "初稿");
    assert.equal(old.versions.length, 2);
    const stale = await assets.callTool({
      name: "kk_document_write",
      arguments: {
        mode: "replace",
        requestId: "sdk-stale",
        resourceId: createdDoc.resourceId,
        baseVersionId: createdDoc.versionId,
        baseRevision: createdDoc.contentRevision,
        content: "不应写入",
      },
    });
    assert.ok(stale.isError || stale.content[0].text.includes("冲突"));
    const emptyTypes = await call(assets, "kk_composition_type_list");
    assert.deepEqual(emptyTypes, []);
    const group = await call(assets, "kk_composition_edit", {
      action: "ensure",
      typeId: "镜头",
      name: "序列",
      operations: [
        {
          action: "add_member",
          role: "文稿",
          clientMemberKey: "script",
          resourceId: createdDoc.resourceId,
        },
      ],
    });
    assert.equal(
      (await call(assets, "kk_composition_get", { compositionIds: [group.id] }))
        .items[0].members[0].role,
      "文稿",
    );
    assert.equal(
      (await call(assets, "kk_composition_search", { text: "脚本" })).items[0]
        .id,
      group.id,
    );
    const batch = await call(assets, "kk_composition_edit", {
      action: "batch",
      commands: Array.from({ length: 54 }, (_, index) => ({
        action: "ensure",
        typeId: "sequence",
        name: `分镜 ${index + 1}`,
      })),
    });
    assert.ok(
      Array.isArray(batch.results),
      JSON.stringify(batch).slice(0, 1050),
    );
    assert.equal(batch.results.length, 54);
    assert.equal(batch.summaryOnly, true);
    const archived = batch.results[5];
    await call(assets, "kk_composition_edit", {
      action: "set_lifecycle",
      compositionId: archived.id,
      expectedRevision: archived.revision,
      lifecycle: "archived",
    });
    const largeItem = await call(assets, "kk_composition_edit", {
      action: "ensure",
      typeId: "reference",
      name: "长属性",
      attributes: Object.fromEntries(
        Array.from({ length: 25 }, (_, index) => [
          `key${index}`,
          "长".repeat(200),
        ]),
      ),
    });
    assert.equal(largeItem.summaryOnly, true);
    const singleHit = await call(assets, "kk_composition_search", {
      type: "reference",
    });
    assert.deepEqual(singleHit.items, [
      {
        id: largeItem.id,
        revision: largeItem.revision,
        name: "长属性",
        typeId: "reference",
        summaryOnly: true,
      },
    ]);
    const first = await call(assets, "kk_composition_search", {
      type: "sequence",
    });
    assert.ok(first.items.length > 0 && first.items.length <= 50);
    const last = await call(assets, "kk_composition_search", {
      type: "sequence",
      cursor: first.nextCursor,
    });
    assert.equal(first.items.length + last.items.length, 53);
    assert.equal(last.nextCursor, undefined);
    const visible = new Set(
      [...first.items, ...last.items].map((item) => item.id),
    );
    assert.equal(visible.size, 53);
    assert.ok(!visible.has(archived.id));
    const inactive = await call(assets, "kk_composition_search", {
      type: "sequence",
      lifecycle: ["archived"],
    });
    assert.deepEqual(
      inactive.items.map((item) => item.id),
      [archived.id],
    );
    assert.deepEqual(
      await call(assets, "kk_composition_type_list", { text: "QUEN" }),
      [{ id: "sequence", label: "sequence" }],
    );
    async function waitForRun(runId: string, resultIndex?: number) {
      for (let attempt = 0; attempt < 100; attempt++) {
        const result = await call(plan, "kk_agent_get_team", {
          runId,
          resultIndex,
        });
        if (result.status !== "active") return result;
        await delay(20);
      }
      assert.fail("CLI team receipt never settled");
    }

    const start = {
      id: "first",
      role: "writer",
      capability: "text.generate",
      goal: "Write a product caption",
    };
    const denied = await call(plan, "kk_agent_run_solo", start);
    assert.equal((await waitForRun(denied.runId)).status, "returned");
    assert.equal(requests, 0);
    teamAllowed = true;
    const solo = await call(plan, "kk_agent_run_solo", start);
    assert.equal(
      (await waitForRun(solo.runId, 0)).result.output.text,
      "local worker result",
    );
    const team = await call(plan, "kk_agent_run_team", {
      mode: "pipeline",
      maxRounds: 1,
      tasks: [
        start,
        { ...start, id: "second", dependsOn: ["first"], role: "reviewer" },
      ],
    });
    const result = await waitForRun(team.runId, 1);
    assert.equal(result.status, "accepted");
    assert.deepEqual(result.dependsOn, ["first"]);
    assert.equal(result.decision.reviewedBy, "human");
    assert.equal(requests, 3);
    assert.deepEqual(approvals, [undefined, undefined, 1, undefined, 1]);

    throttled = true;
    const quota = await call(plan, "kk_agent_run_solo", start);
    assert.equal((await waitForRun(quota.runId, 0)).status, "rejected");
    const cooled = await call(plan, "kk_agent_run_solo", start);
    assert.equal(
      (await waitForRun(cooled.runId, 0)).result.reason,
      "unavailable",
    );
    assert.equal(requests, 4);

    const invokeMemoryList = () =>
      config.callTool({
        name: "kk_memory_list",
        arguments: { scope: "project" },
      });
    assert.equal((await invokeMemoryList()).isError, true);
    memoryAllowed = true;
    const [entry] = (await call(config, "kk_memory_list", { scope: "project" }))
      .records;
    const edit = {
      scope: "project",
      id: entry.id,
      expectedFingerprint: entry.fingerprint,
    };
    assert.equal(
      (await call(config, "kk_memory_edit", { ...edit, content: "用中性色调" }))
        .status,
      "edited",
    );
    assert.equal(
      (await config.callTool({ name: "kk_memory_delete", arguments: edit }))
        .isError,
      true,
    );
    const [edited] = (
      await call(config, "kk_memory_list", { scope: "project" })
    ).records;
    const updated = { ...edit, expectedFingerprint: edited.fingerprint };
    assert.equal(
      (await call(config, "kk_memory_delete", updated)).status,
      "deleted",
    );
    assert.equal((await service.load(namespace)).records[0].active, false);
    assert.equal(
      (await call(config, "kk_memory_restore", updated)).status,
      "restored",
    );
    assert.equal((await service.load(namespace)).records[0].active, true);

    const grid = await call(assets, "kk_archive_grid_split", {
      assetId: source,
      rows: 2,
    });
    assert.deepEqual(
      grid.map(
        ({ lineage }: { lineage: { gridIndex: number } }) => lineage.gridIndex,
      ),
      [1, 2, 3, 4, 5, 6],
    );
    assert.equal(closes, 1);
    const layers = await call(assets, "kk_canvas_decompose_image", {
      image: raster,
      sourceKind: "original",
      parameters: { maxTextLayers: 0 },
    });
    assert.equal(layers.background.assetRef, "asset-aaaaaaaaaaaaaaaaaaaaaaaa");
    assert.ok(durable.projects[0].items[0].layeredImage);
    const beforeReference = durable.revision;
    const deniedReference = await assets.callTool({
      name: "canvas_create_reverse_prompt_flow",
      arguments: { imageNodeId: node.id, prompt: "sk-fixture-sensitive-text" },
    });
    assert.equal(deniedReference.isError, true);
    assert.equal(durable.revision, beforeReference);
    const implicitVision = await assets.callTool({
      name: "canvas_create_reverse_prompt_flow",
      arguments: { imageNodeId: node.id },
    });
    assert.equal(implicitVision.isError, true);
    const describe = { assetId: source, connectionId: connection.id };
    const deniedVision = await assets.callTool({
      name: "kk_vision_caption",
      arguments: describe,
    });
    assert.equal(deniedVision.isError, true);
    assert.equal(visionCalls, 0);
    assert.equal(durable.revision, beforeReference);
    visionAllowed = true;
    const description = await call(assets, "kk_vision_caption", describe);
    assert.equal(visionCalls, 1);
    const reference = await call(assets, "canvas_create_reverse_prompt_flow", {
      imageNodeId: node.id,
      prompt: description.text,
    });
    assert.equal(reference.connections.length, 2);
    const status = await call(assets, "kk_creation_task_status");
    assert.deepEqual(status, { total: 0, tasks: [] });
    assert.ok(
      durable.projects[0].items.some(({ id }) => id === reference.configNodeId),
    );
    assert.equal(
      await workspace.host.unregisterPlugin("kk.visual-intelligence"),
      true,
    );
    const remainingTools = (await assets.listTools()).tools.map(
      ({ name }) => name,
    );
    assert.equal(remainingTools.includes("kk_vision_caption"), false);
    assert.equal(remainingTools.includes("kk_archive_grid_split"), true);

    let internalSteps = 0;
    const internal = await workspace.agent.collaboration.runSolo({
      maxSteps: 1,
      async step() {
        const receipt = await workspace.actions.invokeTool(
          "kk_creation_task_status",
          {},
          {
            callId: "internal",
            signal: new AbortController().signal,
            workspaceRoot: "",
          },
        );
        assert.equal(receipt.ok, true);
        assert.deepEqual(receipt.data, { total: 0, tasks: [] });
        internalSteps++;
        return { status: "done" };
      },
    });
    assert.equal(internal.stopReason, "done");
    assert.equal(internalSteps, 1);

    const grade = await call(assets, "kk_agent_grade_references", {
      reports: [
        {
          referenceId: source,
          compositionScore: 1,
          colorContrastScore: 1,
          safeWhitespaceRatio: 0.5,
          whitespaceEnoughForCopy: true,
          styleFitScore: 1,
          verdict: "suitable",
          strengths: [],
          risks: [],
          textOverlayStrategy: "editable_text_layer",
        },
      ],
    });
    assert.ok(grade);

    assert.ok(
      (await assets.listTools()).tools.some(
        ({ name }: { name: string }) =>
          name === "canvas_create_reverse_prompt_flow",
      ),
    );
    async function bounceWhileReading<T>(
      execute: () => Promise<T>,
    ): Promise<T> {
      const entered = Promise.withResolvers<void>();
      const finish = Promise.withResolvers<void>();
      pausedRead = { entered, finish };
      const attempt = execute();
      await entered.promise;
      store.selectProject(other.id);
      store.selectProject(current.id);
      pausedRead = undefined;
      finish.resolve();
      return attempt;
    }
    const inFlight = await bounceWhileReading(() =>
      config.callTool({
        name: "kk_memory_delete",
        arguments: updated,
      }),
    );
    assert.equal(inFlight.isError, true);
    const internalWrite = await bounceWhileReading(() =>
      workspace.actions.invokeTool("kk_memory_delete", updated, {
        callId: "internal-bound",
        signal: new AbortController().signal,
        workspaceRoot: "",
      }),
    );
    assert.equal(internalWrite.ok, false);
    assert.equal((await service.load(namespace)).records[0].active, true);
    assert.equal((await assets.listTools()).tools.length, 0);
    assert.equal((await config.listTools()).tools.length, 0);
    store.selectProject(other.id);
    await assert.rejects(
      workspace.projection.invoke("kk_agent_get_team", { runId: team.runId }),
      /MCP_ACTION_FAILED/,
    );
    await assert.rejects(
      workspace.projection.invoke("kk_archive_grid_split", {
        assetId: source,
        rows: 2,
      }),
      /MCP_ACTION_FAILED/,
    );
  },
);

test("headless persistence serializes CAS revisions and keeps an unsuccessful write recoverable", async () => {
  const current = project("store");
  const initial = {
    ...emptySnapshot(),
    activeProjectId: current.id,
    projects: [current],
  };
  const expected: number[] = [];
  let fail = true;
  const store = createHeadlessProjectStore(initial, async (_, revision) => {
    expected.push(revision);
    if (fail) throw new Error("fixture CAS");
  });
  store.commit({ ...current, name: "pending" });
  await assert.rejects(store.flush(), /fixture CAS/);
  assert.throws(() => store.commit(current), /重试保存/);
  fail = false;
  await Promise.all([store.flush(), store.flush()]);
  assert.equal(store.getBlockReason(), undefined);
  assert.deepEqual(expected, [initial.revision, initial.revision]);
  assert.equal(store.getProject()?.name, "pending");
});
