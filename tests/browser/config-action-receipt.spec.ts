import { expect, test } from "@playwright/test";
import { startAgentServer } from "../helpers/agentServer";
import {
  openConversationOptions,
  openSettingsSection,
  openWorkspace,
} from "./helpers";
import { DEFAULT_LOCAL_CONNECTION } from "../../src/domain/providerConnections";

test("配置变更的真实回读由 MCP 和设置显示同一个结果", async ({ page }) => {
  const agent = await startAgentServer("idle");
  try {
    await page.addInitScript(
      (endpoint) => localStorage.setItem("canvas-agent-url", endpoint),
      agent.url,
    );
    await openWorkspace(page);
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await expect(page.locator(".chat-agent-banner")).toContainText("已连接");
    await page.getByLabel("对话内容").fill("读取并核对本地配置回执");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect.poll(() => agent.turns.length).toBe(1);

    async function tool(
      requestId: string,
      name: string,
      input: Record<string, unknown>,
    ) {
      const reply = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === "/canvas/result" &&
          request.postDataJSON()?.requestId === requestId,
      );
      agent.emit("tool_call", { requestId, name, input });
      const body = (await reply).postDataJSON();
      expect(body.error).toBeUndefined();
      return body.result;
    }

    const initial = await tool("read-before", "kk_config_get", {});
    const row = initial.connections.find(
      (item: { id: string }) => item.id === DEFAULT_LOCAL_CONNECTION.id,
    );
    const draft = {
      version: 1,
      exportedAt: "2026-11-28T00:00:00.000Z",
      connections: [
        {
          ...(row ?? DEFAULT_LOCAL_CONNECTION),
          model: "browser-receipt-check",
        },
      ],
    };
    const answer = await tool("apply-receipt", "kk_config_apply", {
      requestId: "browser-config-action",
      draft,
      expectedVersion: initial.version,
    });
    expect(answer.receipt).toMatchObject({
      outcome: "committed",
      requestId: "browser-config-action",
      expectedVersion: initial.version,
      version: answer.version,
    });
    await openSettingsSection(page, "通用设置");
    await expect(page.locator(".settings-feedback")).toHaveText(
      /配置已保存，可撤销/,
    );
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
    const saved = await tool("read-after", "kk_config_get", {});
    expect(saved.version).toEqual(answer.receipt.version);
    expect(
      saved.connections.find(
        (item: { id: string }) => item.id === DEFAULT_LOCAL_CONNECTION.id,
      )?.model,
    ).toBe("browser-receipt-check");
    const restored = await tool("rollback-receipt", "kk_config_rollback", {
      requestId: "browser-config-rollback",
      snapshotId: answer.snapshotId,
      expectedVersion: saved.version,
    });
    expect(restored.receipt).toMatchObject({
      outcome: "committed",
      requestId: "browser-config-rollback",
      version: initial.version,
    });
    await openSettingsSection(page, "通用设置");
    await expect(page.locator(".settings-feedback")).toHaveText(
      /配置回滚已保存/,
    );
  } finally {
    await agent.close();
  }
});
