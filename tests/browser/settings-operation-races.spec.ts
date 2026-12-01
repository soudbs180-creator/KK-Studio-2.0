import { expect, test, type Page } from "@playwright/test";
import { openSettingsSection } from "./helpers";

test.use({ hasTouch: true });

async function prepareMcp(page: Page) {
  await openSettingsSection(page, "扩展与工具");
  const dialog = page.getByRole("region", { name: "设置", exact: true });
  await dialog
    .getByRole("button", { name: "配置 MCP 连接", exact: true })
    .click();
  await dialog.getByLabel("MCP服务器名称").fill("Busy fixture");
  await dialog.getByLabel("MCP地址").fill("https://busy-mcp.example.test/mcp");
  await dialog.getByRole("button", { name: "保存服务器", exact: true }).click();
  return dialog;
}

for (const width of [1920, 390, 320]) {
  test(
    "MCP handshake locks navigation and cancellation restores controls " +
      width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 480 });
      let release!: () => void;
      let handshakes = 0;
      await page.route("https://busy-mcp.example.test/mcp", async (route) => {
        const body = route.request().postDataJSON() as {
          id: number;
          method: string;
        };
        if (body.method === "server/discover") {
          handshakes += 1;
          if (handshakes === 1)
            await new Promise<void>((resolve) => {
              release = resolve;
            });
          await route
            .fulfill({
              contentType: "application/json",
              body: JSON.stringify({
                jsonrpc: "2.0",
                id: body.id,
                result: { protocolVersions: ["2026-07-28"] },
              }),
            })
            .catch(() => undefined);
        } else if (body.method === "tools/list")
          await route.fulfill({
            contentType: "application/json",
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: body.id,
              result: { tools: [] },
            }),
          });
        else await route.fulfill({ status: 404, body: "" });
      });
      await page.goto("/");
      const dialog = await prepareMcp(page);
      await dialog.getByRole("button", { name: "连接", exact: true }).click();
      await expect.poll(() => handshakes).toBe(1);
      await expect(
        dialog.getByRole("button", { name: "返回工作区", exact: true }),
      ).toBeDisabled();
      if (width < 768)
        await expect(
          dialog.getByRole("button", { name: "返回设置分类", exact: true }),
        ).toBeDisabled();
      for (const tab of await dialog.getByRole("tab").all())
        await expect(tab).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(dialog).toBeVisible();
      await page.mouse.click(2, 2);
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "取消", exact: true }).click();
      await expect(
        dialog.getByRole("button", { name: "返回工作区", exact: true }),
      ).toBeEnabled();
      await expect(dialog.getByText("未连接", { exact: true })).toBeVisible();
      release();
      await dialog.getByRole("button", { name: "连接", exact: true }).click();
      await expect(
        dialog.getByText("已连接 · 0 个工具", { exact: true }),
      ).toBeVisible();
      expect(handshakes).toBe(2);
    },
  );
}

test("pending MCP tool call prevents leaving for plugin settings until stopped", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "canvas-plugins",
      JSON.stringify([
        {
          id: "busy-fixture",
          name: "Busy fixture plugin",
          version: "1",
          url: "https://plugin.example.test/fixture.js",
          enabled: true,
          source:
            "export default {id:'busy-fixture',name:'Busy fixture plugin',version:'1',nodes:[{type:'busy-fixture:card',title:'Fixture',icon:'',defaultSize:{width:100,height:100},Content:()=>null}]}",
        },
      ]),
    );
  });
  let release!: () => void;
  let calls = 0;
  await page.route("https://busy-mcp.example.test/mcp", async (route) => {
    const body = route.request().postDataJSON() as {
      id: number;
      method: string;
    };
    let result: unknown;
    if (body.method === "server/discover")
      result = { protocolVersions: ["2026-07-28"] };
    else if (body.method === "tools/list")
      result = {
        tools: [{ name: "pending_fixture", inputSchema: { type: "object" } }],
      };
    else if (body.method === "tools/call") {
      calls += 1;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      result = { content: [{ type: "text", text: "late fixture reply" }] };
    } else {
      await route.fulfill({ status: 404, body: "" });
      return;
    }
    await route
      .fulfill({
        contentType: "application/json",
        body: JSON.stringify({ jsonrpc: "2.0", id: body.id, result }),
      })
      .catch(() => undefined);
  });
  await page.goto("/");
  const dialog = await prepareMcp(page);
  const plugin = dialog.getByRole("switch", {
    name: "停用 Busy fixture plugin",
    exact: true,
  });
  await expect(plugin).toHaveCount(0);
  const back = dialog.getByRole("button", {
    name: "返回扩展管理",
    exact: true,
  });
  const before = await page.evaluate(() =>
    localStorage.getItem("canvas-plugins"),
  );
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
  await expect.poll(() => calls).toBe(1);
  await expect(back).toBeDisabled();
  await expect(plugin).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("canvas-plugins")),
  ).toBe(before);
  await expect(
    dialog.getByRole("button", { name: "返回工作区", exact: true }),
  ).toBeDisabled();
  await dialog
    .getByRole("button", { name: "停止等待工具结果", exact: true })
    .click();
  await expect(dialog.locator(".settings-mcp-tool-result")).toContainText(
    "可能已在远端执行",
  );
  await expect(back).toBeEnabled();
  await expect(
    dialog.getByRole("button", { name: "返回工作区", exact: true }),
  ).toBeEnabled();
  release();
  expect(calls).toBe(1);
  await back.click();
  await dialog.getByRole("button", { name: "管理插件", exact: true }).click();
  await expect(
    dialog.getByRole("button", { name: "返回工作区", exact: true }),
  ).toBeEnabled();
  await expect(plugin).toBeEnabled();
});
