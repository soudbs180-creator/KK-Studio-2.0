import assert from "node:assert/strict";
import test from "node:test";
import { createAgentHost } from "../../src/features/agent/agentHost.ts";
import { createProject } from "../../src/features/creation/model.ts";

test("canonical chat thread and transcript never borrow the project's stale root", async () => {
  let project = createProject({
    kind: "text",
    prompt: "",
    model: "",
    attachments: [],
  });
  const first = project.chats![project.activeChatId!];
  first.agentThreadId = "chat-thread";
  project.chats!.other = {
    ...first,
    id: "other",
    agentThreadId: "other-thread",
    messages: [
      { id: "untouched", role: "assistant", content: "other history" },
    ],
  };
  project.agentThreadId = "stale-root";
  const host = createAgentHost({
    getProject: () => project,
    getProjects: () => [project],
    commit: (next) => {
      project = next;
    },
    generate: async () => ({}),
  });
  assert.equal(host.readAgentThread(), "chat-thread");
  await host.saveAgentThread("chat-thread-updated", project.id);
  assert.equal(project.chats![first.id].agentThreadId, "chat-thread-updated");
  await host.saveAgentMessages(
    [
      {
        id: "answer",
        role: "assistant",
        text: "durable answer",
        threadId: "chat-thread-updated",
      },
    ],
    { projectId: project.id, chatId: first.id },
  );
  assert.equal(project.chats![first.id].messages[0].content, "durable answer");
  assert.equal(project.chats!.other.agentThreadId, "other-thread");
  assert.equal(project.chats!.other.messages[0].content, "other history");
  await assert.rejects(
    host.saveAgentThread("other-thread", project.id),
    /其他聊天/,
  );
  await assert.rejects(
    host.saveAgentMessages(
      [
        {
          id: "foreign",
          role: "assistant",
          text: "foreign",
          threadId: "other-thread",
        },
      ],
      { projectId: project.id, chatId: first.id },
    ),
    /其他聊天/,
  );
  assert.equal(project.chats![first.id].agentThreadId, "chat-thread-updated");
  await assert.rejects(
    host.saveAgentMessages([{ id: "late", role: "assistant", text: "late" }], {
      projectId: project.id,
      chatId: "other",
    }),
    /聊天/,
  );
});
function harness() {
  let project = createProject({
    kind: "image",
    prompt: "test",
    model: "image-model",
    attachments: [],
  });
  const calls: Array<{ nodeId: string; prompt: string }> = [];
  const host = createAgentHost({
    getProject: () => project,
    commit: (next) => {
      project = next;
    },
    generate: async (node, prompt) => {
      calls.push({ nodeId: node.id, prompt });
      return { taskId: "task-1" };
    },
    modelAllowlist: ["image-model"],
  });
  return { host, calls, getProject: () => project };
}

test("同时到达的生图归档只提交一次，后续重放不会重复标记", async (t) => {
  const globals = ["window", "FileReader"] as const;
  const previous = globals.map((key) =>
    Object.getOwnPropertyDescriptor(globalThis, key),
  );
  t.after(() =>
    globals.forEach((key, index) => {
      const descriptor = previous[index];
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }),
  );
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let bothArrived!: () => void;
  const arrived = new Promise<void>((resolve) => {
    bothArrived = resolve;
  });
  let writes = 0;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      __TAURI_INTERNALS__: {
        invoke: async (command: string, args: { metadata: unknown }) => {
          assert.equal(command, "asset_store");
          if (++writes === 2) bothArrived();
          await pending;
          return args.metadata;
        },
      },
    },
  });
  Object.defineProperty(globalThis, "FileReader", {
    configurable: true,
    value: class {
      result = "";
      onload?: () => void;
      readAsDataURL(blob: Blob) {
        void blob.arrayBuffer().then((bytes) => {
          this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString("base64")}`;
          this.onload?.();
        });
      }
    },
  });
  let project = createProject({
    kind: "image",
    prompt: "test",
    model: "",
    attachments: [],
  });
  let commits = 0;
  const host = createAgentHost({
    getProject: () => project,
    commit: (next) => {
      project = next;
      commits++;
    },
    generate: async () => ({ taskId: "unused" }),
  });
  const input = {
    id: "codex-image-1",
    blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
    projectId: project.id,
    signal: new AbortController().signal,
    effectiveModel: "doubao-seedream-4-5-250828",
  };
  const imports = [
    host.importGeneratedImage(input),
    host.importGeneratedImage(input),
  ];
  await arrived;
  release();
  await Promise.all(imports);
  assert.equal(commits, 1);
  assert.equal(project.items.filter((item) => item.id === input.id).length, 1);
  assert.equal(
    project.items.find((item) => item.id === input.id)?.model,
    input.effectiveModel,
  );
  assert.equal(
    project.items.find((item) => item.id === input.id)?.result?.model,
    input.effectiveModel,
  );
  assert.deepEqual(project.agentGeneratedImageIds, [input.id]);
  await host.importGeneratedImage(input);
  assert.equal(writes, 2);
  assert.equal(commits, 1);
});

test("图片归档缺少素材身份时拒绝提交到画布", async (t) => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const previousFileReader = Object.getOwnPropertyDescriptor(
    globalThis,
    "FileReader",
  );
  t.after(() => {
    if (previousWindow)
      Object.defineProperty(globalThis, "window", previousWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (previousFileReader)
      Object.defineProperty(globalThis, "FileReader", previousFileReader);
    else Reflect.deleteProperty(globalThis, "FileReader");
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      __TAURI_INTERNALS__: {
        invoke: async () => ({
          sha256: "a".repeat(64),
          mime: "image/png",
          tags: ["AI生成"],
          provenance: { generatedAt: new Date().toISOString() },
        }),
      },
    },
  });
  Object.defineProperty(globalThis, "FileReader", {
    configurable: true,
    value: class {
      result = "";
      onload?: () => void;
      readAsDataURL(blob: Blob) {
        void blob.arrayBuffer().then((bytes) => {
          this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString("base64")}`;
          this.onload?.();
        });
      }
    },
  });
  const project = createProject({
    kind: "image",
    prompt: "test",
    model: "",
    attachments: [],
  });
  let commits = 0;
  const host = createAgentHost({
    getProject: () => project,
    commit: () => {
      commits++;
    },
    generate: async () => ({ taskId: "unused" }),
  });
  await assert.rejects(
    host.importGeneratedImage({
      id: "codex-image-invalid",
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }),
      projectId: project.id,
      signal: new AbortController().signal,
    }),
    /尚未注册素材资产/,
  );
  assert.equal(commits, 0);
});

test("视口与多选由真实宿主执行并反映在下一次快照", async () => {
  const { getProject } = harness();
  const ids = getProject().items.map((item) => item.id);
  let selectedNodeIds: string[] = [];
  let viewport = { x: 0, y: 0, scale: 1 };
  const host = createAgentHost({
    getProject,
    commit: () => {},
    generate: async () => ({ taskId: "unused" }),
    getView: () => ({
      getState: () => ({ selectedNodeIds, viewport }),
      selectNodes: (next: string[]) => {
        selectedNodeIds = next;
      },
      setViewport: (next: typeof viewport) => {
        viewport = next;
      },
    }),
  });
  const result = await host.applyOps([
    { type: "select_nodes", ids },
    { type: "set_viewport", viewport: { x: 123, y: -45, k: 0.6 } },
  ]);
  assert.deepEqual(result.rejected, []);
  assert.equal(result.applied.length, 2);
  assert.deepEqual(host.getSnapshot()?.selectedNodeIds, ids);
  assert.deepEqual(host.getSnapshot()?.viewport, viewport);
  const bad = await host.applyOps([
    { type: "select_nodes", ids: ["missing"] },
    { type: "set_viewport", viewport: { x: Infinity, y: 0, scale: 1 } },
    { type: "set_viewport", viewport: { x: 0, y: 0, scale: 10 } },
  ]);
  assert.equal(bad.rejected.length, 3);
  assert.deepEqual(selectedNodeIds, ids);
  await host.applyOps([{ type: "select_nodes", ids: [] }]);
  assert.deepEqual(host.getSnapshot()?.selectedNodeIds, []);
});
test("同一毫秒的无 ID 新节点保持独立身份与布局", async (t) => {
  t.mock.method(Date, "now", () => 1234);
  const { host, getProject } = harness();
  const result = await host.applyOps([
    { type: "add_node", nodeType: "image" },
    { type: "add_node", nodeType: "image" },
  ]);
  assert.equal(result.applied.length, 2);
  assert.equal(result.rejected.length, 0);
  const items = getProject().items.slice(-2);
  assert.notEqual(items[0].id, items[1].id);
  assert.notDeepEqual(
    getProject().canvas.positions[items[0].id],
    getProject().canvas.positions[items[1].id],
  );
});
test("同批新建配置及提示词后生成，返回真实任务 ID", async () => {
  const { host, calls, getProject } = harness();
  const result = await host.applyOps([
    {
      type: "add_node",
      id: "prompt-1",
      nodeType: "text",
      metadata: { content: "优化后的产品图" },
    },
    {
      type: "add_node",
      id: "config-1",
      nodeType: "config",
      metadata: {
        generationMode: "image",
        model: "image-model",
        prompt: "@[node:prompt-1]",
      },
    },
    { type: "connect_nodes", fromNodeId: "prompt-1", toNodeId: "config-1" },
    {
      type: "run_generation",
      nodeId: "config-1",
      mode: "image",
      prompt: "@[node:prompt-1]",
    },
  ]);
  assert.deepEqual(result.rejected, []);
  assert.deepEqual(calls, [{ nodeId: "config-1", prompt: "优化后的产品图" }]);
  assert.equal(
    getProject().items.find((x) => x.id === "config-1")?.kind,
    "image",
  );
  assert.deepEqual(result.tasks, [
    { taskId: "task-1", nodeId: "config-1", status: "queued" },
  ]);
});
test("纯更新、位置及连线操作会落地，删除节点清理悬空边", async () => {
  const { host, getProject } = harness();
  await host.applyOps([
    { type: "add_node", id: "a", nodeType: "text" },
    { type: "add_node", id: "b", nodeType: "text" },
  ]);
  await host.applyOps([
    {
      type: "update_node",
      id: "a",
      patch: { title: "已更新", position: { x: 300, y: 400 } },
    },
    { type: "connect_nodes", fromNodeId: "a", toNodeId: "b" },
  ]);
  assert.equal(getProject().items.find((x) => x.id === "a")?.title, "已更新");
  assert.deepEqual(getProject().canvas.positions.a, { x: 300, y: 400 });
  assert.ok(
    getProject().canvas.edges.some((x) => x.source === "a" && x.target === "b"),
  );
  await host.applyOps([{ type: "delete_node", id: "a" }]);
  assert.ok(!getProject().canvas.edges.some((x) => x.source === "a"));
});
test("视频节点缺少已授权模型时不调用 Provider", async () => {
  const { host, calls } = harness();
  const result = await host.applyOps([
    { type: "add_node", id: "v", nodeType: "video" },
    { type: "run_generation", nodeId: "v", mode: "video", prompt: "视频" },
  ]);
  assert.equal(calls.length, 0);
  assert.match(result.rejected[0].reason, /白名单/);
});

test("视频与音频通过真实宿主生成入口并保留任务身份", async () => {
  const { host, calls } = harness();
  const result = await host.applyOps([
    {
      type: "add_node",
      id: "v",
      nodeType: "video",
      metadata: { model: "image-model" },
    },
    { type: "run_generation", nodeId: "v", mode: "video", prompt: "视频" },
    {
      type: "add_node",
      id: "a",
      nodeType: "audio",
      metadata: { model: "image-model" },
    },
    { type: "run_generation", nodeId: "a", mode: "audio", prompt: "朗读" },
  ]);
  assert.deepEqual(
    calls.map((call) => call.nodeId),
    ["v", "a"],
  );
  assert.equal(result.rejected.length, 0);
  assert.equal(result.tasks?.length, 2);
});

test("取消在途生成后，不再落地同批后续操作", async () => {
  let project = createProject({
    kind: "image",
    model: "gpt-image-1",
    prompt: "test",
    attachments: [],
  });
  const controller = new AbortController();
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const host = createAgentHost({
    getProject: () => project,
    commit: (next) => {
      project = next;
    },
    generate: async (_node, _prompt, signal) => {
      await pending;
      return signal?.aborted ? { error: "已取消" } : { taskId: "unexpected" };
    },
    modelAllowlist: ["gpt-image-1"],
  });
  const run = host.applyOps(
    [
      {
        type: "add_node",
        id: "cancel-image",
        nodeType: "image",
        metadata: { model: "gpt-image-1" },
      },
      { type: "run_generation", nodeId: "cancel-image", prompt: "test" },
      { type: "add_node", id: "late-node", nodeType: "text" },
    ],
    { signal: controller.signal },
  );
  controller.abort();
  release();
  const result = await run;
  assert.equal(result.tasks?.length, 0);
  assert.ok(!project.items.some((item) => item.id === "late-node"));
  assert.equal(result.rejected.length, 2);
});

test("revisioned canvas batches reject stale revisions and publish once after validation", async () => {
  let project = createProject({
    kind: "text",
    prompt: "",
    model: "",
    attachments: [],
  });
  let revision = 7;
  let commits = 0;
  const host = createAgentHost({
    getProject: () => project,
    getRevision: () => revision,
    commit(next) {
      project = next;
      revision++;
      commits++;
    },
    generate: async () => assert.fail("unexpected generation"),
  });
  const context = {
    mutation: { expectedRevision: 7, idempotencyKey: "batch-1" },
    signal: new AbortController().signal,
  };
  const first = {
    type: "add_node" as const,
    id: "first",
    nodeType: "text",
    title: "First",
  };
  const duplicate = await host.applyOps(
    [first, { ...first, title: "Duplicate" }],
    context,
  );
  assert.equal(duplicate.applied.length, 0);
  assert.equal(duplicate.rejected.length, 1);
  assert.equal(commits, 0);
  const valid = await host.applyOps(
    [first, { ...first, id: "second" }],
    context,
  );
  assert.equal(valid.applied.length, 2);
  assert.equal(commits, 1);
  assert.equal(host.getSnapshot()?.revision, 8);
  await assert.rejects(
    host.applyOps([{ ...first, id: "third" }], context),
    /ERR_REV_CONFLICT/,
  );
  assert.equal(
    project.items.some((item) => item.id === "third"),
    false,
  );
});

test("streamed chat messages leave the read canvas revision valid for a write", async () => {
  let project = createProject({
    kind: "text",
    prompt: "",
    model: "",
    attachments: [],
  });
  let storageRevision = 4;
  const host = createAgentHost({
    getProject: () => project,
    getRevision: () => storageRevision,
    commit(next) {
      project = next;
      storageRevision++;
    },
    generate: async () => assert.fail("unexpected generation"),
  });
  const scope = host.getChatScope()!;
  const expectedRevision = host.getSnapshot()!.revision!;
  for (const text of ["正在", "正在准备写回"]) {
    await host.saveAgentMessages(
      [{ id: "stream", role: "assistant", text }],
      scope,
    );
  }
  assert.equal(storageRevision, 6);
  const result = await host.applyOps(
    [{ type: "add_node", nodeType: "text", id: "result" }],
    {
      mutation: { expectedRevision, idempotencyKey: "streaming-write" },
      signal: new AbortController().signal,
    },
  );
  assert.equal(result.applied.length, 1);
  assert.equal(
    project.items.some(({ id }) => id === "result"),
    true,
  );
  assert.equal(
    project.chats![scope.chatId!].messages[0].content,
    "正在准备写回",
  );
  assert.notEqual(host.getSnapshot()!.revision, expectedRevision);
});

test("a durable design receipt does not depend on a later project flush", async () => {
  const project = createProject({
    kind: "text",
    prompt: "",
    model: "",
    attachments: [],
  });
  const receipt = { assetRef: "asset-000000000000000000000000" };
  let saved = false;
  const host = createAgentHost({
    getProject: () => project,
    getRevision: () => 4,
    getView: () => ({
      getState: () => ({
        selectedNodeIds: [],
        viewport: { x: 0, y: 0, scale: 1 },
      }),
      selectNodes() {},
      setViewport() {},
      async executeOperation(_op, assertCurrent) {
        assertCurrent?.();
        saved = true;
        return { success: true, op: "compose_design", data: receipt };
      },
    }),
    flush: async () => {
      throw new Error("subsequent unrelated save failed");
    },
    commit() {},
    generate: async () => assert.fail("unexpected generation"),
  });
  const mutation = {
    expectedRevision: host.getSnapshot()!.revision!,
    idempotencyKey: "durable-design",
  };
  const result = await host.applyOps(
    [
      {
        type: "canvas_operation",
        operation: {
          op: "compose_design",
          payload: {
            cardId: "design",
            title: "Design",
            position: { x: 40, y: 50 },
            template: {},
            run: {},
          },
        },
      },
    ],
    { mutation, signal: new AbortController().signal },
  );
  assert(saved);
  assert.equal(result.applied.length, 1);
  assert.deepEqual(result.outputs, [{ operationIndex: 0, data: receipt }]);
});
