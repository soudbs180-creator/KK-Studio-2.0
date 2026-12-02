import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("MCP 设置保存 endpoint，完成真实握手并展示 tools/list 返回的 inputSchema", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  let listCalls = 0;
  await page.route("https://mcp.example.test/mcp", async (route) => {
    const request = route.request();
    const body = request.postDataJSON() as {
      id?: number;
      method?: string;
    };
    if (body.method === "initialize") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "MCP-Session-Id": "browser-fixture-session" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            protocolVersion: "2025-11-25",
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: "Browser fixture", version: "1.0.0" },
          },
        }),
      });
      return;
    }
    if (body.method === "notifications/initialized") {
      await route.fulfill({ status: 202, body: "" });
      return;
    }
    if (body.method === "tools/list") {
      listCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            tools: [
              {
                name: "read_canvas",
                title: "读取画布",
                description: "只读画布信息",
                inputSchema: {
                  type: "object",
                  properties: { projectId: { type: "string" } },
                  required: ["projectId"],
                },
              },
            ],
          },
        }),
      });
      return;
    }
    if (body.method === "tools/call") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            content: [{ type: "text", text: "canvas-ready" }],
          },
        }),
      });
      return;
    }
    await route.fulfill({ status: 404, body: "" });
  });

  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const dialog = page.getByRole("region", { name: "设置" });
  await dialog.getByRole("button", { name: "扩展与工具", exact: true }).click();
  await dialog
    .getByRole("button", { name: "配置 MCP 连接", exact: true })
    .click();
  await dialog.getByLabel("MCP服务器名称").fill("Browser fixture");
  await dialog.getByLabel("MCP地址").fill("https://mcp.example.test/mcp");
  await dialog.getByRole("button", { name: "保存服务器" }).click();
  await expect(
    dialog.getByText("Browser fixture", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "连接", exact: true }).click();
  await expect(
    dialog.getByText("已连接 · 1 个工具", { exact: true }),
  ).toBeVisible();
  expect(listCalls).toBe(1);
  await dialog
    .getByRole("button", { name: "查看工具详情", exact: true })
    .click();
  await expect(
    dialog.getByRole("list", { name: "Browser fixture工具" }),
  ).toContainText("projectId");
  await expect(
    dialog.getByText("stdio、OAuth 和 Agent 自动调用仍为 Prototype。", {
      exact: false,
    }),
  ).toBeVisible();
  page.once("dialog", (browserDialog) => {
    expect(browserDialog.message()).toContain("read_canvas");
    void browserDialog.accept();
  });
  await dialog
    .getByRole("button", { name: "调用工具（需确认）", exact: true })
    .click();
  await expect(dialog.locator(".settings-mcp-tool-result")).toContainText(
    "canvas-ready",
  );
  page.once("dialog", (browserDialog) => {
    expect(browserDialog.message()).toContain("Browser fixture");
    void browserDialog.dismiss();
  });
  await dialog.getByRole("button", { name: "移除", exact: true }).click();
  await expect(
    dialog.getByText("Browser fixture", { exact: true }),
  ).toBeVisible();
  page.once("dialog", (browserDialog) => void browserDialog.accept());
  await dialog.getByRole("button", { name: "移除", exact: true }).click();
  await expect(
    dialog.getByText("Browser fixture", { exact: true }),
  ).toHaveCount(0);
});

test("MCP 设置显示并显式恢复旧版超限配置", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "kk-studio-next:mcp-servers:v1",
      JSON.stringify(
        Array.from({ length: 51 }, (_, index) => ({
          id: `legacy-${index}`,
          name: `Legacy ${index}`,
          transport: "streamable_http",
          endpoint: `https://mcp-${index}.example.test/mcp`,
          enabled: true,
        })),
      ),
    );
  });
  await page.reload();
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const dialog = page.getByRole("region", { name: "设置" });
  await dialog.getByRole("button", { name: "扩展与工具", exact: true }).click();
  await dialog
    .getByRole("button", { name: "配置 MCP 连接", exact: true })
    .click();
  await expect(dialog.locator(".settings-mcp-error")).toContainText(
    "超过当前 50 项上限",
  );
  await expect(
    dialog.getByRole("button", { name: "导出原始 MCP 配置", exact: true }),
  ).toBeVisible();
  page.once("dialog", (browserDialog) => void browserDialog.accept());
  await dialog
    .getByRole("button", { name: "保留前 50 项并恢复", exact: true })
    .click();
  await expect(dialog.getByText("Legacy 0", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Legacy 50", { exact: true })).toHaveCount(0);
  expect(
    await page.evaluate(() => {
      const raw = localStorage.getItem("kk-studio-next:mcp-servers:v1");
      return raw ? (JSON.parse(raw) as unknown[]).length : -1;
    }),
  ).toBe(50);
});

test("MCP 设置为损坏配置提供原始导出入口", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("kk-studio-next:mcp-servers:v1", "not-json");
  });
  await page.reload();
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const dialog = page.getByRole("region", { name: "设置" });
  await dialog.getByRole("button", { name: "扩展与工具", exact: true }).click();
  await dialog
    .getByRole("button", { name: "配置 MCP 连接", exact: true })
    .click();
  await expect(
    dialog.getByRole("alert").filter({ hasText: "无法读取" }).first(),
  ).toContainText("无法读取");
  await expect(
    dialog.getByRole("button", { name: "导出原始 MCP 配置", exact: true }),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await dialog
    .getByRole("button", { name: "导出原始 MCP 配置", exact: true })
    .click();
  const download = await downloadPromise;
  const downloadPath = await download.path();
  expect(downloadPath).toBeTruthy();
  expect(await readFile(downloadPath!, "utf8")).toBe("not-json");
  await expect(
    dialog.getByRole("button", { name: "保留前 50 项并恢复", exact: true }),
  ).toHaveCount(0);
});

test("MCP 设置拒绝不安全的远程 HTTP endpoint", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const dialog = page.getByRole("region", { name: "设置" });
  await dialog.getByRole("button", { name: "扩展与工具", exact: true }).click();
  await dialog
    .getByRole("button", { name: "配置 MCP 连接", exact: true })
    .click();
  await dialog.getByLabel("MCP服务器名称").fill("Unsafe");
  await dialog.getByLabel("MCP地址").fill("http://remote.example.test/mcp");
  await dialog.getByRole("button", { name: "保存服务器" }).click();
  await expect(dialog.getByRole("alert")).toContainText(
    "远程 MCP 必须使用 HTTPS",
  );
});

test("MCP pending tool calls retain their result, lock navigation, and stop waiting without claiming remote cancellation", async ({
  page,
}) => {
  await page.goto("/");
  let calls = 0;
  let releaseCall!: () => void;
  await page.route("https://pending-mcp.example.test/mcp", async (route) => {
    const body = route.request().postDataJSON() as {
      id: number;
      method: string;
    };
    if (body.method === "server/discover") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: { protocolVersions: ["2026-07-28"] },
        }),
      });
    } else if (body.method === "tools/list") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: body.id,
          result: {
            tools: [
              { name: "pending_fixture", inputSchema: { type: "object" } },
            ],
          },
        }),
      });
    } else if (body.method === "tools/call") {
      calls += 1;
      if (calls === 2)
        await new Promise<void>((resolve) => {
          releaseCall = resolve;
        });
      await route
        .fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: body.id,
            result: { content: [{ type: "text", text: "fixture receipt" }] },
          }),
        })
        .catch(() => undefined);
    } else await route.fulfill({ status: 404, body: "" });
  });
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const dialog = page.getByRole("region", { name: "设置", exact: true });
  await dialog.getByRole("button", { name: "扩展与工具", exact: true }).click();
  await dialog
    .getByRole("button", { name: "配置 MCP 连接", exact: true })
    .click();
  await dialog.getByLabel("MCP服务器名称").fill("Pending fixture");
  await dialog
    .getByLabel("MCP地址")
    .fill("https://pending-mcp.example.test/mcp");
  await dialog.getByRole("button", { name: "保存服务器", exact: true }).click();
  await dialog.getByRole("button", { name: "连接", exact: true }).click();
  await expect(
    dialog.getByText("已连接 · 1 个工具", { exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "查看工具详情", exact: true })
    .click();
  page.once("dialog", (confirmation) => void confirmation.accept());
  await dialog
    .getByRole("button", { name: "调用工具（需确认）", exact: true })
    .click();
  await expect(dialog.locator(".settings-mcp-tool-result")).toContainText(
    "fixture receipt",
  );
  await dialog
    .getByRole("button", { name: "收起工具详情", exact: true })
    .click();
  await expect(dialog.locator(".settings-mcp-tools")).toBeHidden();
  await dialog
    .getByRole("button", { name: "查看工具详情", exact: true })
    .click();
  await expect(dialog.locator(".settings-mcp-tool-result")).toContainText(
    "fixture receipt",
  );
  page.once("dialog", (confirmation) => void confirmation.accept());
  await dialog
    .getByRole("button", { name: "调用工具（需确认）", exact: true })
    .click();
  await expect.poll(() => calls).toBe(2);
  await expect(
    dialog.getByRole("button", { name: "收起工具详情", exact: true }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "断开", exact: true }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "移除", exact: true }),
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "返回工作区", exact: true }),
  ).toBeDisabled();
  for (const tab of await dialog.getByRole("tab").all())
    await expect(tab).toBeDisabled();
  await dialog
    .getByRole("button", { name: "停止等待工具结果", exact: true })
    .click();
  await expect(dialog.locator(".settings-mcp-tool-result")).toContainText(
    "可能已在远端执行",
  );
  await expect(
    dialog.getByRole("button", { name: "返回工作区", exact: true }),
  ).toBeEnabled();
  expect(calls).toBe(2);
  releaseCall();
});
