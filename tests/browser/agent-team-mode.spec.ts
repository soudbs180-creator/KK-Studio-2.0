import { expect, test } from "@playwright/test";
import { createProject } from "../../src/features/creation/index.ts";
import { BROWSER_STORAGE_KEYS } from "../../src/runtime/storage-contract.ts";
import { startAgentServer } from "../helpers/agentServer.ts";
import { openConversationOptions, openSeededProject } from "./helpers.ts";

for (const decision of ["接管团队", "批准裁决", "打回裁决"] as const) {
  test(`Agent TeamMode preserves background work and canvas action ${decision}`, async ({
    page,
  }) => {
    const agent = await startAgentServer("idle");
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      const chatProject = createProject({
        prompt: "",
        model: "team-local",
        kind: "image",
        attachments: [],
      });
      const chat = chatProject.chats![chatProject.activeChatId!]!;
      chat.modelAllowlist = ["team-local"];
      chat.mainAgent = "codex";
      chat.draft.conversationChannel = "codex";
      await page.addInitScript(
        ({ endpoint, connectionKey }) => {
          localStorage.setItem("canvas-agent-url", endpoint);
          localStorage.setItem(
            connectionKey,
            JSON.stringify([
              {
                id: "team-worker",
                provider: "fixture",
                kind: "user_byok",
                displayName: "Team worker",
                baseUrl: endpoint + "/team-v1",
                model: "team-local",
                protocol: "openai-chat",
                authMode: "none",
                state: "active",
                concurrencyLimit: 1,
                capabilities: {
                  modalities: ["text"],
                  operations: ["generate"],
                  async: false,
                },
              },
            ]),
          );
        },
        {
          endpoint: agent.url,
          connectionKey: BROWSER_STORAGE_KEYS.providerConnections,
        },
      );
      let requests = 0;
      await page.route("**/team-v1/chat/completions", async (route) => {
        if (route.request().method() === "OPTIONS") {
          await route.fulfill({
            status: 204,
            headers: {
              "access-control-allow-origin": "*",
              "access-control-allow-methods": "POST",
              "access-control-allow-headers": "*",
            },
          });
          return;
        }
        requests++;
        await held;
        if (decision === "接管团队") {
          await route.abort().catch(() => undefined);
          return;
        }
        const content = "Inspectable worker result";
        await route.fulfill({
          headers: {
            "access-control-allow-origin": "*",
            "content-type": "text/event-stream",
          },
          body: `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\ndata: [DONE]\n\n`,
        });
      });
      await openSeededProject(page, { [chat.id]: chat });
      await openConversationOptions(page);
      await page
        .getByRole("button", { name: "连接 Codex", exact: true })
        .click();
      await expect(page.locator(".chat-agent-banner")).toContainText("已连接");
      await page.getByLabel("对话内容").fill("安排两步本地团队工单");
      await page.getByRole("button", { name: "发送消息", exact: true }).click();
      await expect.poll(() => agent.turns.length).toBe(1);
      const receipt = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === "/canvas/result" &&
          request.postDataJSON()?.requestId === "team-browser-fixture",
      );
      agent.emit("tool_call", {
        requestId: "team-browser-fixture",
        name: "kk_agent_run_team",
        input: {
          mode: "pipeline",
          maxRounds: 1,
          tasks: [
            {
              id: "draft",
              role: "writer",
              capability: "text.generate",
              goal: "Draft",
            },
            {
              id: "review",
              role: "reviewer",
              capability: "text.generate",
              goal: "Review",
              dependsOn: ["draft"],
            },
          ],
        },
      });
      expect((await receipt).postDataJSON().result).toMatchObject({
        runId: expect.any(String),
        status: "started",
      });
      await expect(
        page.getByRole("group", { name: /^Agent 团队 · 等待派发审批/ }),
      ).toBeAttached();
      expect(requests).toBe(0);
      agent.emit("agent_event", {
        thread_id: "fixture-thread",
        turn_id: "fixture-turn",
        type: "turn.completed",
        status: "completed",
      });
      if (decision === "打回裁决") {
        await page
          .getByRole("button", { name: "收起对话", exact: true })
          .click();
        await page.setViewportSize({ width: 390, height: 844 });
        await expect(
          page.getByRole("group", { name: "团队操作", exact: true }),
        ).toBeInViewport();
      }
      await page.getByRole("button", { name: "批准派发", exact: true }).click();
      await expect.poll(() => requests).toBe(1);
      const canvas = page.getByRole("region", { name: "无限画布" });
      await canvas.press("Shift+Digit1");
      await expect(
        page.getByRole("group", { name: /^draft · 执行中/ }),
      ).toBeAttached();
      await expect(
        page.getByRole("group", { name: /^review · 待派发/ }),
      ).toBeAttached();
      await expect(
        page.getByRole("button", { name: /^连接 draft · 执行中 → review/ }),
      ).toBeAttached();
      const takeover = page.getByRole("button", {
        name: "接管团队",
        exact: true,
      });
      await expect(takeover).toBeVisible();
      if (decision !== "接管团队") {
        release();
        await expect.poll(() => requests).toBe(2);
        await canvas.press("Shift+1");
        await expect(
          page.getByRole("button", { name: decision, exact: true }),
        ).toBeVisible();
        await canvas.press("Shift+Digit1");
        await expect(
          page.getByRole("group", { name: /^第 1 轮 · 等待审批/ }),
        ).toBeAttached();
        const draft = page.getByRole("group", { name: /^draft · 已完成/ });
        await draft.press("Enter");
        await expect(
          page.getByRole("textbox", { name: "文案提示词", exact: true }),
        ).toHaveValue(/Inspectable worker result/);
        await expect(
          page.getByRole("button", { name: /^连接 review · 已完成 → 第 1 轮/ }),
        ).toBeAttached();
        await expect(takeover).toBeVisible();
        await expect(
          page.getByRole("button", { name: decision, exact: true }),
        ).toBeInViewport();
        await page.getByRole("button", { name: decision, exact: true }).click();
        await expect(
          page.getByRole("group", {
            name:
              decision === "批准裁决"
                ? /^Agent 团队 · 已通过/
                : /^Agent 团队 · 已打回/,
          }),
        ).toBeAttached();
        await expect(takeover).toHaveCount(0);
        expect(requests).toBe(2);
        return;
      }
      await takeover.click();
      await expect(
        page.getByRole("group", { name: /^Agent 团队 · 已接管/ }),
      ).toBeAttached();
      await expect(
        page.getByRole("group", { name: /^review · 已中断/ }),
      ).toBeAttached();
      await expect(takeover).toHaveCount(0);
      expect(requests).toBe(1);
    } finally {
      release();
      await agent.close();
    }
  });
}
