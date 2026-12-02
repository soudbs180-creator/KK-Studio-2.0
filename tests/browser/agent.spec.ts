import { test, expect, type Page } from "@playwright/test";
import { createServer, type ServerResponse } from "node:http";
import {
  openOfficialApi,
  openConversationOptions,
  expandProviderAdvanced,
  openSeededProject,
  showCanvasNavigation,
  selectSettingsSection,
} from "./helpers";
import {
  CREATION_STORAGE_KEY,
  type CreationSnapshot,
} from "../../src/features/creation/model";
import { step, visualPlan } from "../support/kvisPlanFixture";
const productionOrigin = "http://127.0.0.1:1423";
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

async function readCanvasSnapshot(page: Page): Promise<CreationSnapshot> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("kk-studio-next", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const read = db
            .transaction("creation")
            .objectStore("creation")
            .get("snapshot");
          read.onsuccess = () => {
            db.close();
            resolve(read.result);
          };
          read.onerror = () => {
            db.close();
            reject(read.error);
          };
        };
      }),
  );
}

test("Agent 图变更同步已有/新增节点及 reference 连线并从 IndexedDB 重载", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  const agent = await fixture(true);
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await project(page);
    await expect
      .poll(
        async () => (await readCanvasSnapshot(page))?.projects[0]?.items.length,
      )
      .toBe(3);
    const original = (await readCanvasSnapshot(page)).projects[0];
    const oldPath = await page
      .getByTestId("connector-video1")
      .getAttribute("d");
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    await page.getByLabel("对话内容").fill("调整画布位置和引用线");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect.poll(() => agent.received.turns.length).toBe(1);
    agent.emit("tool_call", {
      requestId: "canvas-sync-fixture",
      name: "canvas_apply_ops",
      input: {
        ops: [
          {
            type: "update_node",
            id: "image",
            patch: { position: { x: 160, y: 180 } },
          },
          {
            type: "add_node",
            id: "agent-sync-node",
            nodeType: "image",
            position: { x: 320, y: 500 },
            metadata: { prompt: "新增节点内容" },
          },
          { type: "delete_connections", ids: ["connector-video2"] },
          {
            type: "connect_nodes",
            id: "agent-reference-sync",
            fromNodeId: "image",
            toNodeId: "video2",
          },
        ],
      },
    });
    await approveCanvasPlan(page);
    await expect.poll(() => agent.received.tools.length).toBe(1);
    expect(agent.received.tools[0].result).toMatchObject({
      ok: true,
      applied: 4,
      rejected: [],
    });
    const positions = async () =>
      page
        .locator(
          '[data-testid="canvas-node-image"], [data-testid="canvas-node-agent-sync-node"]',
        )
        .evaluateAll((nodes) =>
          nodes.map((node) => ({
            id: node.getAttribute("data-testid"),
            left: (node as HTMLElement).style.left,
            top: (node as HTMLElement).style.top,
          })),
        );
    const expectedPositions = [
      { id: "canvas-node-image", left: "160px", top: "180px" },
      { id: "canvas-node-agent-sync-node", left: "320px", top: "500px" },
    ];
    await expect.soft
      .poll(positions, { timeout: 3000 })
      .toEqual(expectedPositions);
    await expect
      .soft(page.getByTestId("agent-reference-sync"))
      .toBeAttached({ timeout: 3000 });
    await expect
      .soft(page.getByTestId("connector-video2"))
      .toHaveCount(0, { timeout: 3000 });
    await page.screenshot({ path: info.outputPath("agent-canvas-sync.png") });
    await info.attach("canvas-dom", {
      body: JSON.stringify({
        positions: await positions(),
        state: agent.received.state,
      }),
      contentType: "application/json",
    });
    const expectedEdges = [
      original.canvas.edges[0],
      {
        id: "agent-reference-sync",
        source: "image",
        target: "video2",
        kind: "reference",
      },
    ];
    await expect
      .poll(
        async () => (await readCanvasSnapshot(page)).projects[0].canvas.edges,
      )
      .toEqual(expectedEdges);
    await expect(page.getByTestId("connector-video1")).not.toHaveAttribute(
      "d",
      oldPath!,
    );
    expect(
      (await readCanvasSnapshot(page)).projects[0].items.slice(0, 3),
    ).toEqual(original.items);
    await page.evaluate(() => {
      localStorage.removeItem("kk-studio-next:creation:v1");
      sessionStorage.removeItem("kk-studio-next:creation:v1:pending");
      sessionStorage.removeItem("kk-studio-next:creation:v1:pending:recovery");
    });
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page
      .locator(".project-library-card")
      .filter({ hasText: "Agent 验证项目" })
      .click();
    await expect.poll(positions).toEqual(expectedPositions);
    await expect(page.getByTestId("agent-reference-sync")).toHaveAttribute(
      "d",
      /^M/,
    );
    const restored = (await readCanvasSnapshot(page)).projects[0];
    expect(restored.canvas.positions.image).toEqual({ x: 160, y: 180 });
    expect(restored.canvas.positions["agent-sync-node"]).toEqual({
      x: 320,
      y: 500,
    });
    expect(restored.canvas.edges).toEqual(expectedEdges);
    expect(restored.items.slice(0, 3)).toEqual(original.items);
    expect(restored.items[3].prompt).toBe("新增节点内容");
    expect(agent.received.images).toHaveLength(0);
  } finally {
    await agent.close();
  }
});
test("取消本地拖动保留 Agent 对其他节点的位置和新增节点", async ({ page }) => {
  const agent = await fixture(true);
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await project(page);
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    await page.getByLabel("对话内容").fill("调整其他节点");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect.poll(() => agent.received.turns.length).toBe(1);
    const image = page.getByTestId("canvas-node-image");
    const readPosition = (id: string) =>
      page.getByTestId(`canvas-node-${id}`).evaluate((node) => ({
        x: (node as HTMLElement).style.left,
        y: (node as HTMLElement).style.top,
      }));
    const original = await readPosition("image");
    const preview = (await image.locator(".image-preview").boundingBox())!;
    await page.mouse.move(preview.x + 100, preview.y + 100);
    await page.mouse.down();
    await page.mouse.move(preview.x + 180, preview.y + 140, { steps: 8 });
    await expect.poll(() => readPosition("image")).not.toEqual(original);
    agent.emit("tool_call", {
      requestId: "during-drag",
      name: "canvas_apply_ops",
      input: {
        ops: [
          {
            type: "update_node",
            id: "video1",
            patch: { position: { x: 900, y: 400 } },
          },
          {
            type: "add_node",
            id: "during-drag-node",
            nodeType: "image",
            position: { x: 320, y: 500 },
          },
        ],
      },
    });
    await expect.poll(() => agent.received.tools.length).toBe(1);
    await expect
      .poll(() => readPosition("video1"))
      .toEqual({ x: "900px", y: "400px" });
    await expect
      .poll(() => readPosition("during-drag-node"))
      .toEqual({ x: "320px", y: "500px" });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect.poll(() => readPosition("image")).toEqual(original);
    await expect
      .poll(() => readPosition("video1"))
      .toEqual({ x: "900px", y: "400px" });
    await expect
      .poll(() => readPosition("during-drag-node"))
      .toEqual({ x: "320px", y: "500px" });
  } finally {
    await page.mouse.up();
    await agent.close();
  }
});

test("已保存的拖动预览不被 Agent 同节点更新覆盖，松开后可重载", async ({
  page,
}) => {
  const agent = await fixture(true);
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await project(page);
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    await page.getByLabel("对话内容").fill("调整同一节点");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect.poll(() => agent.received.turns.length).toBe(1);
    const image = page.getByTestId("canvas-node-image");
    const position = () =>
      image.evaluate((node) => ({
        x: (node as HTMLElement).offsetLeft,
        y: (node as HTMLElement).offsetTop,
      }));
    const original = await position();
    const preview = (await image.locator(".image-preview").boundingBox())!;
    await page.mouse.move(preview.x + 100, preview.y + 100);
    await page.mouse.down();
    await page.mouse.move(preview.x + 180, preview.y + 140, { steps: 8 });
    await expect.poll(position).not.toEqual(original);
    const local = await position();
    await expect
      .poll(
        async () =>
          (await readCanvasSnapshot(page)).projects[0].canvas.positions.image,
      )
      .toEqual(local);
    agent.emit("tool_call", {
      requestId: "same-node-drag",
      name: "canvas_apply_ops",
      input: {
        ops: [
          {
            type: "update_node",
            id: "image",
            patch: { position: { x: 900, y: 400 } },
          },
        ],
      },
    });
    await expect.poll(() => agent.received.tools.length).toBe(1);
    await expect.poll(position).toEqual(local);
    await page.mouse.up();
    await expect
      .poll(
        async () =>
          (await readCanvasSnapshot(page)).projects[0].canvas.positions.image,
      )
      .toEqual(local);
    await page.evaluate(() => {
      localStorage.removeItem("kk-studio-next:creation:v1");
      sessionStorage.removeItem("kk-studio-next:creation:v1:pending");
      sessionStorage.removeItem("kk-studio-next:creation:v1:pending:recovery");
    });
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page
      .locator(".project-library-card")
      .filter({ hasText: "Agent 验证项目" })
      .click();
    await expect.poll(position).toEqual(local);
  } finally {
    await page.mouse.up();
    await agent.close();
  }
});

async function fixture(nativeImage = false) {
  const browserBase = test.info().project.use.baseURL;
  const fixtureOrigin = browserBase
    ? new URL(browserBase).origin
    : productionOrigin;
  let stream: ServerResponse | undefined;
  let scope: unknown;
  const conversation = {
    revision: 1,
    conversationId: "conv-fixture",
    threadId: "",
    status: "idle",
    mcpStatuses: {},
  };
  const received: {
    turns: Record<string, unknown>[];
    tools: Record<string, unknown>[];
    catalogs: { revision: number; tools: { name: string }[] }[];
    images: Record<string, unknown>[];
    state: Record<string, unknown>;
  } = { turns: [], tools: [], images: [], state: {}, catalogs: [] };
  const messages: unknown[] = [];
  const emit = (type: string, data: unknown) =>
    stream?.write(
      `event: ${type}\r\ndata: ${JSON.stringify(data && typeof data === "object" ? { scope, ...(type === "tool_call" ? { threadId: conversation.threadId, turnId: "fixture-turn" } : {}), ...data } : data)}\r\n\r\n`,
    );
  const server = createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", fixtureOrigin);
    res.setHeader(
      "Access-Control-Allow-Headers",
      "content-type,x-canvas-agent-token,authorization,idempotency-key,x-canvas-agent-client,x-canvas-agent-scope,x-kk-client-binding",
    );
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") {
      res.writeHead(204).end();
      return;
    }
    const path = new URL(req.url!, "http://localhost").pathname;
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    if (path.startsWith("/agent/codex/generated-image/")) {
      res.writeHead(200, { "Content-Type": "image/png" });
      res.end(Buffer.from(png, "base64"));
      return;
    }
    if (path.startsWith("/agent/attachments/")) {
      const id = decodeURIComponent(path.split("/").at(-1)!);
      const attachments = received.turns.at(-1)?.attachments as
        Array<{ id: string; type: string; dataUrl: string }> | undefined;
      const attachment = attachments?.find((item) => item.id === id);
      if (!attachment) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, { "Content-Type": attachment.type });
      res.end(Buffer.from(attachment.dataUrl.split(",")[1], "base64"));
      return;
    }
    if (path === "/events") {
      scope = JSON.parse(
        new URL(req.url!, "http://localhost").searchParams.get("scope") ??
          "null",
      );
      stream = res;
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
      });
      emit("hello", { codex: { busy: false }, conversation });
      return;
    }
    res.setHeader("Content-Type", "application/json");
    let payload: unknown = { ok: true };
    if (path === "/config") payload = { ok: true, protocolVersion: 7 };
    if (path === "/canvas/state") received.state = body;
    if (path === "/api/plugin-tools")
      received.catalogs.push(body as (typeof received.catalogs)[number]);
    if (path.endsWith("/models"))
      payload = {
        ok: true,
        data: [
          {
            id: "gpt-fixture",
            model: "gpt-fixture",
            displayName: "Fixture Codex",
          },
        ],
      };
    if (path.endsWith("/usage"))
      payload = {
        rateLimitsByLimitId: {
          codex: {
            primary: {
              usedPercent: 35,
              windowDurationMins: 300,
              resetsAt: 2000000000,
            },
          },
        },
      };
    if (path.endsWith("/conversation/prepare")) {
      conversation.threadId = "thread-fixture";
      conversation.status = "ready";
      payload = { ok: true, conversation };
    }
    if (path.includes("/threads/"))
      payload = { ok: true, conversation, messages };
    if (path.endsWith("/turn")) {
      received.turns.push(body);
      payload = { ok: true, state: conversation };
      if (nativeImage) {
        messages.push({
          id: "user",
          role: "user",
          text: body.messageText,
          threadId: conversation.threadId,
          turnId: "native-turn",
          ...(body.messageMetadata as object),
        });
        res.end(JSON.stringify(payload));
        return;
      }
      setTimeout(() => {
        const text = "fixture 流式回复";
        messages.push({ id: "reply", role: "assistant", text });
        emit("agent_event", {
          type: "item.updated",
          item: { id: "reply", type: "agent_message", delta: "fixture " },
        });
        emit("agent_event", {
          type: "item.completed",
          item: { id: "reply", type: "agent_message", text },
        });
        const tool = {
          requestId: "once",
          name: "canvas_apply_ops",
          input: {
            ops: [
              {
                type: "add_node",
                id: "agent-img",
                nodeType: "image",
                metadata: {
                  prompt: "优化后的蓝色产品图",
                  model: "image-fixture",
                },
              },
              { type: "run_generation", nodeId: "agent-img" },
            ],
          },
        };
        emit("tool_call", tool);
        emit("tool_call", tool);
      }, 10);
    }
    if (path === "/canvas/result") {
      received.tools.push(body);
      emit("agent_event", { type: "turn.completed", status: "completed" });
    }
    if (path === "/v1/images/generations") {
      received.images.push(body);
      payload = { data: [{ b64_json: png }] };
    }
    res.end(JSON.stringify(payload));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw Error("fixture port missing");
  return {
    url: `http://127.0.0.1:${address.port}`,
    received,
    emit,
    completeNative: () => {
      messages.push({
        id: "native-image",
        itemId: "native-image",
        role: "tool",
        text: "内置图片",
        threadId: conversation.threadId,
        turnId: "native-turn",
        detail: {
          kind: "image",
          status: "completed",
          savedPath: "fixture/output.png",
        },
      });
      emit("agent_event", { type: "turn.completed", status: "completed" });
    },
    close: async () => {
      stream?.end();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
async function selectCanvasReference(page: Page) {
  await openReferenceMenu(page);
  const control = page.getByRole("combobox", { name: "引用画布图片" });
  await control.press("ArrowDown");
  await expect(
    page.getByRole("listbox", { name: "引用画布图片" }),
  ).toBeVisible();
  await control.press("Enter");
}

async function openReferenceMenu(page: Page) {
  const menu = page.getByRole("dialog", { name: "添加参考来源" });
  if (!(await menu.isVisible()))
    await page.getByRole("button", { name: "添加对话素材" }).click();
}

async function approveCanvasPlan(page: Page) {
  const approval = page.getByRole("group", { name: "确认 Agent 权限请求" });
  await expect(approval).toContainText("执行画布计划");
  await approval.getByRole("button", { name: "允许", exact: true }).click();
}

async function project(page: Page, modelAllowlist?: string[]) {
  await openSeededProject(page);
  if (modelAllowlist === undefined) return;
  await page.evaluate(
    ({ key, allowed }) => {
      const snapshot = JSON.parse(localStorage.getItem(key)!);
      const current = snapshot.projects.find(
        (item: { id: string }) => item.id === snapshot.activeProjectId,
      );
      current.chats[current.activeChatId].modelAllowlist = allowed;
      snapshot.revision = Math.max(snapshot.revision + 1, Date.now());
      localStorage.setItem(key, JSON.stringify(snapshot));
    },
    { key: CREATION_STORAGE_KEY, allowed: modelAllowlist },
  );
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "Agent 验证项目" })
    .click();
  await expect(page.getByLabel("执行方式")).toBeAttached();
  await expect
    .poll(async () => {
      const snapshot = await readCanvasSnapshot(page);
      const current = snapshot.projects.find(
        (item) => item.id === snapshot.activeProjectId,
      )!;
      return current.chats![current.activeChatId!].modelAllowlist;
    })
    .toEqual(modelAllowlist);
}

test("同一聊天切换 Agent 保留参考图和输入，发送后清理附件并同步真实视口多选", async ({
  page,
}) => {
  const agent = await fixture(true);
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await page.goto("/");
    await project(page);
    const composer = page.locator(".chat-composer");
    await expect(
      page.getByRole("button", { name: "添加对话素材" }),
    ).toBeEnabled();
    await composer.locator('input[type="file"]').setInputFiles({
      name: "reference.png",
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    });
    await expect(
      page.getByRole("button", { name: "移除素材 reference.png" }),
    ).toBeVisible();
    await openConversationOptions(page);
    await page.getByLabel("执行方式").selectOption("direct");
    await expect(
      page.getByRole("button", { name: "移除素材 reference.png" }),
    ).toBeVisible();
    await page.getByLabel("对话内容").fill("API 草稿");
    await openConversationOptions(page);
    await page.getByLabel("执行方式").selectOption("codex");
    await expect(page.getByLabel("对话内容")).toHaveValue("API 草稿");
    await page.getByLabel("对话内容").fill("请描述附图");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("连接");
    await expect(
      page.getByRole("button", { name: "移除素材 reference.png" }),
    ).toBeVisible();
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect.poll(() => agent.received.turns.length).toBe(1);
    expect(agent.received.turns[0].attachments).toEqual([
      expect.objectContaining({
        name: "reference.png",
        type: "image/png",
        width: 1,
        height: 1,
        dataUrl: "data:image/png;base64," + png,
      }),
    ]);
    await expect(page.getByLabel("对话内容")).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "移除素材 reference.png" }),
    ).toHaveCount(0);
    agent.emit("tool_call", {
      requestId: "select-fixture",
      name: "canvas_apply_ops",
      input: {
        ops: [
          { type: "select_nodes", ids: ["image", "video1"] },
          { type: "set_viewport", viewport: { x: 120, y: 90, k: 0.6 } },
        ],
      },
    });
    await expect.poll(() => agent.received.tools.length).toBe(1);
    await expect(page.getByTestId("canvas-node-image")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await expect(page.getByTestId("canvas-node-video1")).toHaveAttribute(
      "data-selected",
      "true",
    );
    await expect
      .poll(() => agent.received.state.viewport)
      .toEqual({ x: 120, y: 90, k: 0.6 });
    const actual = await page
      .getByRole("region", { name: "无限画布" })
      .evaluate((el) => ({
        x: el.style.getPropertyValue("--canvas-pan-x"),
        y: el.style.getPropertyValue("--canvas-pan-y"),
      }));
    expect(actual).toEqual({ x: "120px", y: "90px" });
    await page.screenshot({
      path: test
        .info()
        .outputPath(
          "changes/2026-09-23-agent-attachments/evidence/web-attachments.png",
        ),
    });
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.locator(".project-library-card").first().click();
    await expect
      .poll(async () =>
        page
          .getByRole("region", { name: "无限画布" })
          .evaluate((el) => el.style.getPropertyValue("--canvas-pan-x")),
      )
      .toBe("120px");
  } finally {
    await agent.close();
  }
});
test("默认 Codex 断开时保留草稿，不误发生成 API", async ({ page }) => {
  await page.goto("/");
  await project(page);
  await page.getByLabel("对话内容").fill("优化提示词");
  await page.getByRole("button", { name: "发送消息", exact: true }).click();
  await expect(page.getByLabel("对话内容")).toHaveValue("优化提示词");
  await expect(page.getByRole("alert")).toContainText(/连接/);
});

test("Agent 图片批次失败阻止发送，重新选择可恢复；切走再返回丢弃迟到画布读取", async ({
  page,
}) => {
  await page.goto("/");
  await project(page);
  await page.getByLabel("对话内容").fill("分析参考图片");
  const file = {
    name: "reference.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  };
  const input = page.locator('.chat-composer input[type="file"]');
  await input.setInputFiles(
    Array.from({ length: 7 }, (_, index) => ({
      ...file,
      name: `ref-${index}.png`,
    })),
  );
  await expect(page.getByRole("alert")).toContainText("本批图片未添加");
  await expect(
    page.locator(".chat-composer").getByRole("button", { name: /^移除素材 / }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "发送消息", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "添加对话素材", exact: true }),
  ).toBeEnabled();
  await input.setInputFiles([
    file,
    { name: "bad.txt", mimeType: "text/plain", buffer: Buffer.from("invalid") },
  ]);
  await expect(page.getByRole("alert")).toContainText("格式或大小无效");
  await expect(
    page.locator(".chat-composer").getByRole("button", { name: /^移除素材 / }),
  ).toHaveCount(0);
  await page.evaluate(() => {
    const original = FileReader.prototype.readAsDataURL;
    FileReader.prototype.readAsDataURL = function (blob) {
      if (blob instanceof File && blob.name === "read-fail.png") {
        FileReader.prototype.readAsDataURL = original;
        this.dispatchEvent(new ProgressEvent("error"));
        this.dispatchEvent(new ProgressEvent("loadend"));
        return;
      }
      original.call(this, blob);
    };
  });
  await input.setInputFiles([file, { ...file, name: "read-fail.png" }]);
  await expect(page.getByRole("alert")).toContainText("本批图片未添加");
  await expect(
    page.locator(".chat-composer").getByRole("button", { name: /^移除素材 / }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "发送消息", exact: true }),
  ).toBeDisabled();
  await input.setInputFiles(file);
  await expect(
    page.getByRole("button", { name: "移除素材 reference.png" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "发送消息", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "移除素材 reference.png" }).click();
  const source = page.getByTestId("canvas-node-image");
  await source.click();
  await source.locator('input[type="file"]').first().setInputFiles(file);
  await expect(source.locator(".uploaded-image")).toBeVisible();
  // Delay only the next original read; use actual IndexedDB bytes and the real component.
  await page.evaluate(() => {
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (query) {
      const request = get.call(this, query);
      if (this.name !== "blobs" || this.transaction.mode !== "readonly")
        return request;
      IDBObjectStore.prototype.get = get;
      Object.defineProperty(request, "onsuccess", {
        set(handler) {
          request.addEventListener("success", (event) => {
            (
              window as unknown as { releaseAgentRead: () => void }
            ).releaseAgentRead = () => handler.call(request, event);
          });
        },
      });
      return request;
    };
  });
  await selectCanvasReference(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          typeof (window as unknown as { releaseAgentRead?: unknown })
            .releaseAgentRead,
      ),
    )
    .toBe("function");
  await openConversationOptions(page);
  await page.getByLabel("执行方式").selectOption("direct");
  await openConversationOptions(page);
  await page.getByLabel("执行方式").selectOption("codex");
  await page.evaluate(() =>
    (window as unknown as { releaseAgentRead: () => void }).releaseAgentRead(),
  );
  // Wait for the real read/digest continuation to settle via the next successful read.
  await selectCanvasReference(page);
  await expect(
    page.locator(".chat-composer").getByRole("button", { name: /^移除素材 / }),
  ).toHaveCount(1);
  await expect(page.getByLabel("对话内容")).toHaveValue("分析参考图片");
  await page.getByRole("button", { name: /移除素材 reference/ }).click();
  await expect(
    page.locator(".chat-composer").getByRole("button", { name: /^移除素材 / }),
  ).toHaveCount(0);
  await input.setInputFiles(
    Array.from({ length: 6 }, (_, index) => ({
      ...file,
      name: `valid-${index}.png`,
      buffer: Buffer.concat([file.buffer, Buffer.from([index])]),
    })),
  );
  await expect(
    page.locator(".chat-composer").getByRole("button", { name: /^移除素材 / }),
  ).toHaveCount(6);
  await selectCanvasReference(page);
  await expect(page.getByRole("alert")).toContainText("本次画布图片未添加");
  await expect(
    page.getByRole("button", { name: "发送消息", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "忽略未添加的图片" }).click();
  await expect(
    page.getByRole("button", { name: "发送消息", exact: true }),
  ).toBeEnabled();
});

test("Agent 画布引用接受恰好 8 MiB 的合法原件", async ({ page }) => {
  await page.goto("/");
  await project(page);
  const image = Buffer.from(png, "base64");
  const source = page.getByTestId("canvas-node-image");
  await source.click();
  await source
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: "boundary.png",
      mimeType: "image/png",
      buffer: Buffer.concat([
        image,
        Buffer.alloc(8 * 1024 * 1024 - image.length),
      ]),
    });
  await expect(source.locator(".uploaded-image")).toBeVisible();
  await openReferenceMenu(page);
  const referencePicker = page.getByRole("combobox", { name: "引用画布图片" });
  await referencePicker.press("ArrowUp");
  await expect(
    page.getByRole("listbox", { name: "引用画布图片" }),
  ).toBeVisible();
  await referencePicker.press("Escape");
  await expect(page.getByRole("listbox", { name: "引用画布图片" })).toHaveCount(
    0,
  );
  await expect(referencePicker).toBeFocused();
  await expect(
    page.locator(".chat-composer").getByRole("button", { name: /^移除素材 / }),
  ).toHaveCount(0);
  await selectCanvasReference(page);
  await expect(
    page.getByRole("button", { name: "移除素材 boundary.png" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("画布引用发送真实原件；原件丢失和损坏图片均保留草稿且不发纯文本", async ({
  page,
}) => {
  const agent = await fixture(true);
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await page.goto("/");
    await project(page);
    const source = page.getByTestId("canvas-node-image");
    await source.click();
    await source
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: "canvas.png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
    await expect(source.locator(".uploaded-image")).toBeVisible();
    await selectCanvasReference(page);
    await expect(
      page
        .locator(".chat-composer")
        .getByRole("button", { name: /^移除素材 / }),
    ).toHaveCount(1);
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    await page.getByLabel("对话内容").fill("读取画布原件");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect.poll(() => agent.received.turns.length).toBe(1);
    expect(agent.received.turns[0].attachments).toEqual([
      expect.objectContaining({ dataUrl: "data:image/png;base64," + png }),
    ]);
    expect(agent.received.turns[0].messageMetadata).toMatchObject({
      canvasReferences: [{ nodeId: "image", kind: "image" }],
    });
    agent.emit("agent_event", { type: "turn.completed", status: "completed" });
    await openReferenceMenu(page);
    await expect(page.getByLabel("引用画布图片")).toBeEnabled();
    await selectCanvasReference(page);
    await expect(
      page
        .locator(".chat-composer")
        .getByRole("button", { name: /^移除素材 / }),
    ).toHaveCount(1);
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const request = indexedDB.open("kk-studio-assets", 1);
          request.onsuccess = () => {
            const db = request.result;
            const transaction = db.transaction("blobs", "readwrite");
            transaction.objectStore("blobs").clear();
            transaction.oncomplete = () => {
              db.close();
              resolve();
            };
            transaction.onerror = () => reject(transaction.error);
          };
        }),
    );
    await page.getByLabel("对话内容").fill("保留失败草稿");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("原件缺失");
    await expect(
      page
        .locator(".chat-composer")
        .getByRole("button", { name: /^移除素材 / }),
    ).toHaveCount(1);
    expect(agent.received.turns.length).toBe(1);
    await page.locator(".chat-composer .start-attachment-row button").click();
    await page.locator('.chat-composer input[type="file"]').setInputFiles({
      name: "corrupt.png",
      mimeType: "image/png",
      buffer: Buffer.from("not-an-image"),
    });
    await expect(
      page.getByRole("button", { name: "移除素材 corrupt.png" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText("无法解码");
    await expect(page.getByLabel("对话内容")).toHaveValue("保留失败草稿");
    expect(agent.received.turns.length).toBe(1);
  } finally {
    await agent.close();
  }
});

for (const scenario of ["image", "missing-original", "text"] as const) {
  const missingOriginal = scenario === "missing-original";
  const textCard = scenario === "text";
  test(`Codex 卡片参考图：${textCard ? "文本卡片拒绝参考图并保留草稿" : missingOriginal ? "原件缺失保留草稿且不提交" : "发送归档原件并恢复唯一结果连线"}`, async ({
    page,
  }) => {
    const agent = await fixture(true);
    const original = Buffer.concat([
      Buffer.from(png, "base64"),
      Buffer.from("product-reference-original"),
    ]);
    const prompt = "保留参考产品外形，将背景改成浅蓝色";
    let externalRequests = 0;
    await page.route("**/images/{generations,edits}", (route) => {
      externalRequests++;
      return route.abort();
    });
    try {
      await page.addInitScript(
        (url) => localStorage.setItem("canvas-agent-url", url),
        agent.url,
      );
      await project(page);
      const reference = page.getByTestId("canvas-node-image");
      await reference.locator('input[type="file"]').first().setInputFiles({
        name: "product-reference.png",
        mimeType: "image/png",
        buffer: original,
      });
      await expect(reference.locator(".uploaded-image")).toBeVisible();
      await reference.locator(".node-add-follow").press("Enter");
      await page
        .getByRole("menu", { name: "新增下游卡片" })
        .getByRole("menuitem", {
          name: textCard ? "文本" : "图片",
          exact: true,
        })
        .click();
      const generator = page
        .getByTestId(
          textCard ? /^canvas-node-added-text-/ : /^canvas-node-added-image-/,
        )
        .first();
      const generatorId = (await generator.getAttribute(
        "data-testid",
      ))!.replace("canvas-node-", "");
      const generatorActions = page.getByTestId(
        textCard ? "text-composer" : "image-composer",
      );
      await openConversationOptions(page);
      await page
        .getByRole("button", { name: "连接 Codex", exact: true })
        .click();
      await expect(page.locator(".chat-agent-banner")).toContainText("已连接");
      await generatorActions
        .getByRole("button", { name: "画布模型", exact: true })
        .click();
      const menu = generatorActions.getByRole("menu", { name: "选择模型" });
      await expect(
        menu.getByText(textCard ? "文本" : "图片", { exact: true }),
      ).toBeVisible();
      await menu
        .getByRole("searchbox")
        .fill(textCard ? "Fixture Codex" : "Codex 内置生图");
      await menu
        .getByRole("menuitemradio", {
          name: textCard ? /^Fixture Codex/ : /^Codex 内置生图/,
        })
        .click();
      const promptField = generatorActions.getByLabel(
        textCard ? "文案提示词" : "图片提示词",
      );
      await promptField.fill(prompt);
      if (!textCard) {
        await generatorActions
          .getByRole("button", { name: "生成数量", exact: true })
          .click();
        await generatorActions
          .getByRole("button", { name: "生成 1 个", exact: true })
          .click();
      }
      await expect
        .poll(
          async () =>
            (await readCanvasSnapshot(page)).projects[0].items.find(
              (item) => item.id === "image",
            )?.assetId,
        )
        .toBeTruthy();
      const before = (await readCanvasSnapshot(page)).projects[0];
      expect(before.canvas.edges).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ source: "image", target: generatorId }),
        ]),
      );
      if (missingOriginal) {
        const assetId = before.items.find(
          (item) => item.id === "image",
        )!.assetId!;
        await page.evaluate(
          (id) =>
            new Promise<void>((resolve, reject) => {
              const request = indexedDB.open("kk-studio-assets", 1);
              request.onsuccess = () => {
                const db = request.result;
                const transaction = db.transaction("blobs", "readwrite");
                transaction.objectStore("blobs").delete(id);
                transaction.oncomplete = () => {
                  db.close();
                  resolve();
                };
                transaction.onerror = () => reject(transaction.error);
              };
              request.onerror = () => reject(request.error);
            }),
          assetId,
        );
      }
      await generatorActions
        .getByRole("button", {
          name: textCard ? "生成文案" : "生成图片",
          exact: true,
        })
        .click();
      if (textCard) {
        await expect(generatorActions.locator("[role=status]")).toContainText(
          "文本卡片暂不接收参考图片",
        );
        await expect(promptField).toHaveValue(prompt);
        expect(agent.received.turns).toHaveLength(0);
      } else if (missingOriginal) {
        await expect(generatorActions.locator("[role=status]")).toContainText(
          /原件缺失/,
        );
        await expect(promptField).toHaveValue(prompt);
        expect(agent.received.turns).toHaveLength(0);
      } else {
        await expect.poll(() => agent.received.turns.length).toBe(1);
        expect(agent.received.turns[0].attachments).toEqual([
          expect.objectContaining({
            name: "product-reference.png",
            dataUrl: "data:image/png;base64," + original.toString("base64"),
          }),
        ]);
        expect(agent.received.turns[0].messageMetadata).toMatchObject({
          canvasReferences: [
            {
              nodeId: generatorId,
              kind: "image",
              label: "KK 生成来源",
              text: before.id,
            },
            {
              nodeId: "image",
              kind: "image",
              label: "参考图片",
              title: "product-reference.png",
            },
          ],
        });
        agent.completeNative();
        const resultId = "codex-thread-fixture-native-image";
        await expect
          .poll(async () => (await readCanvasSnapshot(page)).projects[0].items)
          .toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                id: resultId,
                assetId: expect.any(String),
                generationStatus: "ready",
              }),
            ]),
          );
        agent.emit("agent_event", {
          type: "turn.completed",
          status: "completed",
        });
        await page.reload();
        await page.getByRole("button", { name: "项目库", exact: true }).click();
        await page.locator(".project-library-card").first().click();
        await openConversationOptions(page);
        await page
          .getByRole("button", { name: "连接 Codex", exact: true })
          .click();
        await showCanvasNavigation(page);
        await page
          .getByRole("button", { name: "画布缩放", exact: true })
          .click();
        await page.getByRole("menuitem", { name: /^适应视图/ }).click();
        const resultNode = page.getByTestId(`canvas-node-${resultId}`);
        await expect(resultNode).toHaveCount(1);
        await expect(resultNode.getByRole("img")).toBeVisible();
        const restored = (await readCanvasSnapshot(page)).projects[0];
        expect(
          restored.items.filter((item) => item.id === resultId),
        ).toHaveLength(1);
        expect(
          restored.canvas.edges.filter((edge) => edge.target === resultId),
        ).toEqual([
          expect.objectContaining({ source: generatorId, kind: "result" }),
        ]);
        expect(restored.canvas.edges).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ source: "image", target: generatorId }),
          ]),
        );
        expect(agent.received.turns).toHaveLength(1);
      }
      expect(agent.received.images).toHaveLength(0);
      expect(externalRequests).toBe(0);
    } finally {
      await agent.close();
    }
  });
}

test("卡片 Codex 生图在刷新后归档并恢复来源；切 API 清除旧路由", async ({
  page,
}) => {
  const agent = await fixture(true);
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await page.goto("/");
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    await page.getByRole("button", { name: "模型接入", exact: true }).click();
    await openOfficialApi(page);
    await expandProviderAdvanced(page);
    await page.getByLabel("接口地址").fill(agent.url + "/v1");
    await page.getByLabel("API Key", { exact: true }).fill("fixture-key");
    await page.getByLabel("模型名称").fill("image-fixture");
    await page.getByRole("button", { name: "保存连接", exact: true }).click();
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
    await project(page);
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    const source = page.getByTestId("canvas-node-image");
    await source.focus();
    await source.press("Enter");
    const imageEditor = page.getByTestId("image-composer");
    await imageEditor
      .getByRole("button", { name: "画布模型", exact: true })
      .click();
    const menu = imageEditor.getByRole("menu", { name: "选择模型" });
    await expect(menu.getByText("图片", { exact: true })).toBeVisible();
    await menu.getByRole("menuitemradio", { name: /Codex 内置生图/ }).click();
    await expect(
      imageEditor.getByText("图片模型未报告", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("图片提示词").fill("用内置工具生成蓝色球");
    await imageEditor
      .getByRole("button", { name: "生成图片", exact: true })
      .click();
    await expect.poll(() => agent.received.turns.length).toBe(1);
    expect(agent.received.turns[0].messageMetadata).toMatchObject({
      canvasReferences: [{ nodeId: "image", kind: "image" }],
    });
    await page.reload();
    agent.completeNative();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.locator(".project-library-card").first().click();
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await expect(
      page.locator('article.canvas-media-card[data-source="provider"]'),
    ).toHaveCount(1);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const projects = JSON.parse(
            localStorage.getItem("kk-studio-next:creation:v1") || "{}",
          ).projects;
          return projects?.[0]?.canvas.edges;
        }),
      )
      .toContainEqual(
        expect.objectContaining({
          source: "image",
          target: "codex-thread-fixture-native-image",
        }),
      );
    expect(agent.received.images).toHaveLength(0);
    await source.focus();
    await source.press("Enter");
    await imageEditor
      .getByRole("button", { name: "画布模型", exact: true })
      .click();
    const cardMenu = imageEditor.getByRole("menu", { name: "选择模型" });
    await expect(cardMenu.getByText("图片", { exact: true })).toBeVisible();
    await cardMenu.getByRole("searchbox").fill("image-fixture");
    await cardMenu
      .getByRole("menuitemradio", { name: /image-fixture/ })
      .click();
    await expect(page.getByLabel("执行方式")).toHaveValue("codex");
    await expect
      .poll(() =>
        page.evaluate(() => {
          const node = JSON.parse(
            localStorage.getItem("kk-studio-next:creation:v1") || "{}",
          ).projects?.[0]?.items.find(
            (item: { id: string }) => item.id === "image",
          );
          return { model: node?.model, source: node?.generationSource ?? null };
        }),
      )
      .toEqual({ model: "image-fixture", source: null });
  } finally {
    await agent.close();
  }
});
for (const authorized of [true, false])
  test(
    authorized
      ? "KK 输入框 → 命名 SSE → MCP → 已授权图片 API，重复工具只提交一次"
      : "Agent 空模型授权拒绝 SSE 外部生成且不提交图片 API",
    async ({ page }) => {
      const agent = await fixture();
      try {
        await page.addInitScript(
          (url) => localStorage.setItem("canvas-agent-url", url),
          agent.url,
        );
        await project(page, authorized ? ["image-fixture"] : []);
        await page.getByRole("button", { name: "模型", exact: true }).click();
        await page
          .getByRole("menu")
          .getByRole("button", { name: "模型接入…", exact: true })
          .click();
        await openOfficialApi(page);
        await expandProviderAdvanced(page);
        await page.getByLabel("接口地址").fill(agent.url + "/v1");
        await page.getByLabel("API Key", { exact: true }).fill("fixture-key");
        await page.getByLabel("模型名称").fill("image-fixture");
        await page
          .getByRole("button", { name: "保存连接", exact: true })
          .click();
        await page
          .getByRole("button", { name: "返回工作区", exact: true })
          .click();
        await openConversationOptions(page);
        await page
          .getByRole("button", { name: "连接 Codex", exact: true })
          .click();
        await openConversationOptions(page);
        await expect(
          page.getByText("Codex 主 Agent · 已连接", { exact: true }),
        ).toBeVisible();
        await page.getByLabel("会话更多", { exact: true }).click();
        await page.getByLabel("对话内容").fill("优化后生成一张图片");
        await page
          .getByRole("button", { name: "发送消息", exact: true })
          .click();
        await approveCanvasPlan(page);
        if (!authorized) {
          await expect.poll(() => agent.received.tools.length).toBe(1);
          expect(JSON.stringify(agent.received.tools[0])).toContain("白名单");
          expect(agent.received.images).toHaveLength(0);
          await expect(
            page.locator('article.canvas-media-card[data-source="provider"]'),
          ).toHaveCount(0);
          return;
        }
        await expect(
          page.locator('article.canvas-media-card[data-source="provider"]'),
        ).toHaveCount(1);
        await expect(page.locator(".chat-agent-item.is-assistant")).toHaveText(
          "fixture 流式回复",
        );
        await expect.poll(() => agent.received.tools.length).toBe(1);
        expect(agent.received.images).toHaveLength(1);
        expect(agent.received.images[0].prompt).toContain("优化后的蓝色产品图");
        expect(JSON.stringify(agent.received.tools)).toContain("taskId");
        expect(JSON.stringify(agent.received.state)).not.toContain(
          "fixture-key",
        );
        await openConversationOptions(page);
        await page.locator(".chat-agent-usage summary").click();
        await expect(page.locator(".chat-agent-usage")).toContainText("65%");
        await page.reload();
        await page.getByRole("button", { name: "项目库", exact: true }).click();
        await page.locator(".project-library-card").first().click();
        await openConversationOptions(page);
        await page
          .getByRole("button", { name: "连接 Codex", exact: true })
          .click();
        await expect(
          page.locator(".chat-agent-item.is-assistant"),
        ).toContainText("fixture 流式回复");
        expect(agent.received.images).toHaveLength(1);
      } finally {
        await agent.close();
      }
    },
  );

test("供应商行展示当前 Codex 账号的真实额度窗口", async ({ page }) => {
  const agent = await fixture(true);
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await project(page);
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    await selectSettingsSection(page, "模型接入");
    const supplier = page
      .locator("section")
      .filter({
        has: page.getByRole("heading", { name: "Codex 登录身份", exact: true }),
      })
      .locator(".provider-readings");
    await expect(
      supplier.getByRole("progressbar", { name: "5 小时已用额度" }),
    ).toHaveAttribute("value", "35");
    await expect(supplier).toContainText("剩余 65%");
    await expect(supplier).toContainText("重置");
    await expect(
      supplier.getByRole("progressbar", { name: "7 天已用额度" }),
    ).toHaveCount(0);
    await supplier.getByRole("button", { name: "刷新额度" }).click();
    await expect(supplier).toContainText("已用 35%");
  } finally {
    await agent.close();
  }
});

test("真实 Agent 表单允许立即发送下一条，执行中重复提交只受理一次", async ({
  page,
}) => {
  const agent = await fixture(true);
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await project(page);
    await page.clock.setFixedTime(new Date("2026-10-17T00:00:00Z"));
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    const input = page.getByLabel("对话内容", { exact: true });
    const send = page.getByRole("button", { name: "发送消息", exact: true });
    await input.fill("第一条快速消息");
    await send.click();
    await expect.poll(() => agent.received.turns.length).toBe(1);
    await expect(send).toBeDisabled();
    await input.fill("任务执行中保留的新草稿");
    await page.locator(".chat-composer").evaluate((form) => {
      if (!(form instanceof HTMLFormElement))
        throw new Error("Composer is not a form");
      form.requestSubmit();
      form.requestSubmit();
    });
    expect(agent.received.turns).toHaveLength(1);
    await expect(input).toHaveValue("任务执行中保留的新草稿");
    agent.emit("agent_event", { type: "turn.completed", status: "completed" });
    await input.fill("第二条快速消息");
    await expect(send).toBeEnabled();
    await send.click();
    await expect.poll(() => agent.received.turns.length).toBe(2);
    expect(agent.received.turns.map((turn) => turn.messageText)).toEqual([
      "第一条快速消息",
      "第二条快速消息",
    ]);
  } finally {
    await agent.close();
  }
});

test("KVIS 构图示意按方案修订归档，重开保留同一张本地参考卡", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const agent = await fixture(true);
  const providerRequests: string[] = [];
  page.on("request", (request) => {
    if (/\/v1\/(images|chat\/completions)/.test(request.url()))
      providerRequests.push(request.url());
  });
  try {
    await page.addInitScript(
      (url) => localStorage.setItem("canvas-agent-url", url),
      agent.url,
    );
    await project(page);
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    const tools = () =>
      agent.received.catalogs.at(-1)?.tools.map(({ name }) => name);
    await expect.poll(tools).toContain("kk_visual_archive_guide");

    async function call(name: string, input: Record<string, unknown>) {
      const requestId = crypto.randomUUID();
      const count = agent.received.turns.length;
      await page.getByLabel("对话内容").fill("验证 " + name);
      await page.getByRole("button", { name: "发送消息", exact: true }).click();
      await expect.poll(() => agent.received.turns.length).toBe(count + 1);
      agent.emit("tool_call", { requestId, name, input });
      const receipt = () =>
        agent.received.tools.find((reply) => reply.requestId === requestId);
      await expect.poll(receipt).toBeTruthy();
      return receipt()!;
    }

    const context = await call("kk_get_runtime_context", {});
    expect(context.error).toBeUndefined();
    const proposal = visualPlan([
      step("generate", "generate", "visual_designer"),
    ]);
    proposal.projectId = (context.result as { projectId: string }).projectId;
    proposal.toolAndModelRouting.selectedSkillIds.push(
      "visual.svg-composition-control",
    );
    proposal.outputSpec = {
      ...proposal.outputSpec,
      width: 4096,
      height: 2048,
      ratio: "2:1",
    };
    const submitted = await call("plan_patch_stage", {
      visualPlan: proposal,
      expectedRevision: null,
      idempotencyKey: "visual-guide-test",
    });
    expect(submitted.error).toBeUndefined();
    expect(submitted.result).toMatchObject({ ok: true });
    const revision = (await readCanvasSnapshot(page)).projects
      .find(({ id }) => id === proposal.projectId)!
      .stagePlans!.find(({ id }) => id === proposal.planId)!.revision;
    const request = { planId: proposal.planId, expectedRevision: revision };
    const stale = await call("kk_visual_archive_guide", {
      ...request,
      expectedRevision: revision + 1,
    });
    expect(stale.error).toBe("MCP_ACTION_FAILED");
    expect(
      (await readCanvasSnapshot(page)).projects
        .find(({ id }) => id === proposal.projectId)!
        .items.some(({ id }) => id.startsWith("kvis-guide-")),
    ).toBe(false);
    const saved = await call("kk_visual_archive_guide", request);
    expect(saved.error).toBeUndefined();
    expect(saved.result).toMatchObject({
      nodeId: expect.stringMatching(/^kvis-guide-/),
      assetId: expect.stringMatching(/^asset-/),
      width: 2048,
      height: 1024,
    });
    const repeated = await call("kk_visual_archive_guide", request);
    expect(repeated.error).toBeUndefined();
    expect(repeated.result).toEqual(saved.result);

    const result = saved.result as { nodeId: string; assetId: string };
    const items = async () =>
      (await readCanvasSnapshot(page)).projects
        .find(({ id }) => id === proposal.projectId)!
        .items.filter(({ id }) => id === result.nodeId);
    await expect
      .poll(items)
      .toMatchObject([
        { title: "构图示意", assetId: result.assetId, referenceOnly: true },
      ]);
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page
      .locator(".project-library-card")
      .filter({ hasText: "Agent 验证项目" })
      .click();
    const card = page.getByTestId(`canvas-node-${result.nodeId}`);
    await expect(card.getByText("构图示意", { exact: true })).toBeVisible();
    await expect
      .poll(() =>
        card
          .getByRole("img", { name: "参考图片" })
          .evaluate((image: HTMLImageElement) => [
            image.naturalWidth,
            image.naturalHeight,
          ]),
      )
      .toEqual([2048, 1024]);
    await expect.poll(items).toHaveLength(1);
    expect(providerRequests).toEqual([]);
  } finally {
    await agent.close();
  }
});

test("M1 生产宿主归档当前会话附件，验证探针、宫格归档与 Comfy 拆层回写", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const agent = await fixture(true);
  let upload = "";
  let promptClient = "";
  const frame = { x: 0, y: 0, width: 1, height: 1 };
  const layer = { frame, locked: false, visible: true, opacity: 1 };
  try {
    await page.addInitScript((url) => {
      localStorage.setItem("canvas-agent-url", url);
      localStorage.setItem(
        "kk-studio.comfyui.workflows.v1",
        JSON.stringify([
          {
            id: "m1-comfy",
            name: "kk-decomposition",
            description: "",
            source: "imported",
            tags: ["本地"],
            createdAt: 1,
            updatedAt: 1,
            workflow: {
              source: { class_type: "LoadImage", inputs: { image: "old.png" } },
            },
          },
        ]),
      );
    }, agent.url);
    await project(page);
    const [original, background, foreground] = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 64;
      const context = canvas.getContext("2d")!;
      return ["#ebbc14", "#142789", "#03de37"].map((color) => {
        context.fillStyle = color;
        context.fillRect(0, 0, 96, 64);
        return canvas.toDataURL().split(",")[1];
      });
    });
    await page.route("http://127.0.0.1:8188/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      const headers = { "access-control-allow-origin": "*" };
      if (route.request().method() === "OPTIONS")
        return route.fulfill({
          status: 204,
          headers: {
            ...headers,
            "access-control-allow-headers": "content-type",
            "access-control-allow-methods": "GET,POST",
          },
        });
      if (path === "/upload/image") {
        upload =
          /filename="([^"]+\.png)"/.exec(
            route.request().postData() ?? "",
          )?.[1] ?? "";
        return route.fulfill({
          headers,
          json: { name: upload, type: "input" },
        });
      }
      if (path === "/prompt") {
        const submission = route.request().postDataJSON();
        expect(submission.prompt.source.inputs.image).toBe(upload);
        promptClient = submission.client_id;
        return route.fulfill({
          headers,
          json: { prompt_id: "m1-fixture-prompt" },
        });
      }
      if (path === "/history/m1-fixture-prompt")
        return route.fulfill({
          headers,
          json: {
            "m1-fixture-prompt": {
              prompt: [0, "m1-fixture-prompt", {}, { client_id: promptClient }],
              outputs: {
                scene: {
                  layered_scene: JSON.stringify({
                    sourceImage: { assetRef: upload, width: 96, height: 64 },
                    background: {
                      ...layer,
                      id: "bg-layer",
                      kind: "Background",
                      assetRef: "bg",
                    },
                    subjectForeground: {
                      ...layer,
                      id: "fg-layer",
                      kind: "SubjectForeground",
                      assetRef: "fg",
                    },
                    editableText: [],
                  }),
                },
                bg: { images: [{ filename: "bg.png", type: "output" }] },
                fg: { images: [{ filename: "fg.png", type: "output" }] },
              },
            },
          },
        });
      if (path === "/view")
        return route.fulfill({
          headers,
          contentType: "image/png",
          body: Buffer.from(
            new URL(route.request().url()).searchParams.get("filename") ===
              "bg.png"
              ? background
              : foreground,
            "base64",
          ),
        });
      return route.abort();
    });
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await openConversationOptions(page);
    await expect(
      page.getByText("Codex 主 Agent · 已连接", { exact: true }),
    ).toBeVisible();
    await page.getByLabel("会话更多", { exact: true }).click();
    const names = () =>
      agent.received.catalogs.at(-1)?.tools.map(({ name }) => name) ?? [];
    await expect
      .poll(names)
      .toEqual(
        expect.arrayContaining([
          "kk_get_capabilities",
          "plan_get_stage_status",
          "kk_canvas_decompose_image",
        ]),
      );
    await page.getByRole("button", { name: "打开设置", exact: true }).click();
    await expect.poll(names).not.toContain("kk_canvas_decompose_image");
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
    await expect.poll(names).toContain("kk_canvas_decompose_image");
    await page.locator('.chat-composer input[type="file"]').setInputFiles({
      name: "m1-source.png",
      mimeType: "image/png",
      buffer: Buffer.from(original, "base64"),
    });
    await expect(
      page.getByRole("button", { name: "移除素材 m1-source.png" }),
    ).toBeVisible();
    async function call(
      name: string,
      input: Record<string, unknown> | (() => Record<string, unknown>),
    ) {
      const count = agent.received.turns.length;
      await page.getByLabel("对话内容").fill("验证 " + name);
      await page.getByRole("button", { name: "发送消息", exact: true }).click();
      await expect.poll(() => agent.received.turns.length).toBe(count + 1);
      agent.emit("tool_call", {
        requestId: name,
        name,
        input: typeof input === "function" ? input() : input,
      });
      await expect
        .poll(() =>
          agent.received.tools.find(({ requestId }) => requestId === name),
        )
        .toBeTruthy();
      const receipt = agent.received.tools.find(
        ({ requestId }) => requestId === name,
      )!;
      expect(receipt.error).toBeUndefined();
      return receipt.result;
    }
    const nodeId = "image-12345678-1234-1234-1234-123456789012";
    const attachment = await call("canvas_create_attachment_nodes", () => {
      const attachmentId = (
        agent.received.turns.at(-1)?.attachments as Array<{ id: string }>
      )[0].id;
      return {
        nodes: [
          {
            id: nodeId,
            attachmentId,
            title: "M1 原图",
            position: { x: 120, y: 110 },
            width: 96,
            height: 64,
          },
        ],
      };
    });
    expect(attachment).toMatchObject({
      nodes: [{ id: nodeId, assetId: expect.any(String) }],
    });
    const assetId = (attachment as { nodes: Array<{ assetId: string }> })
      .nodes[0].assetId;
    const context = await call("kk_get_runtime_context", {});
    expect(context).toMatchObject({
      screen: "workspace",
      projectId: expect.any(String),
      canvas: expect.any(Object),
    });
    expect(await call("kk_get_capabilities", {})).toMatchObject({
      plugins: expect.arrayContaining(
        [
          "kk.image-edit",
          "kk.visual-intelligence",
          "kk.creation",
          "kk.agent",
          "kk.canvas",
          "kk.projects",
          "kk.settings",
        ].map((id) => expect.objectContaining({ id, state: "ACTIVE" })),
      ),
    });
    const flow = await call("canvas_create_reverse_prompt_flow", {
      imageNodeId: nodeId,
      prompt: "黄色背景，正视图",
    });
    expect(flow).toMatchObject({
      imageNodeId: nodeId,
      prompt: "黄色背景，正视图",
    });
    expect(await call("plan_get_stage_status", {})).toMatchObject({
      ok: false,
    });
    expect(await call("generation_get_status", { scope: "all" })).toEqual({
      total: 0,
      tasks: [],
    });
    const grid = await call("kk_archive_grid_split", { assetId, rows: 2 });
    expect(grid).toHaveLength(6);
    expect(grid).toMatchObject(
      Array.from({ length: 6 }, () => ({
        assetId: expect.any(String),
        lineage: { derivedFromAssetId: assetId },
      })),
    );
    await call("kk_canvas_decompose_image", {
      image: { assetRef: assetId, width: 96, height: 64 },
      sourceKind: "finished",
      parameters: { maxTextLayers: 0 },
    });
    expect(upload).toMatch(/\.png$/);
    expect(promptClient).toMatch(/-decomp$/);
    const storedLayers = async () =>
      (await readCanvasSnapshot(page)).projects[0].items.find(
        ({ id }) => id === nodeId,
      )?.layeredImage;
    await expect.poll(storedLayers).toMatchObject({
      sourceAssetId: assetId,
      artboard: {
        layers: [
          {
            kind: "Background",
            assetRef: expect.not.stringMatching(new RegExp(assetId)),
          },
          { kind: "SubjectForeground", assetRef: expect.any(String) },
        ],
      },
    });
  } finally {
    await agent.close();
  }
});
