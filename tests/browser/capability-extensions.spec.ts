import { expect, test } from "@playwright/test";
import { openWorkspace } from "./helpers";
import { createDefaultChat } from "../../src/features/creation/model";

function channelChats() {
  const names = {
    codex: "Codex 原聊天",
    direct: "API 原聊天",
    google: "Google 原聊天",
  };
  return Object.fromEntries(
    (["codex", "direct", "google"] as const).map((channel) => {
      const chat = createDefaultChat(channel, names[channel]);
      chat.mainAgent = channel;
      chat.draft.conversationChannel = channel;
      return [channel, chat];
    }),
  );
}

test("扩展页只展示技能和插件，插件与 MCP 分别直达设置中心", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const catalog = page.getByRole("region", { name: "扩展", exact: true });
  await expect(
    catalog.getByRole("heading", { name: "扩展", exact: true }),
  ).toBeVisible();
  const tabs = catalog.getByRole("tablist", { name: "扩展分类", exact: true });
  await expect(tabs.getByRole("tab")).toHaveText(["技能", "插件"]);
  await expect(
    tabs.getByRole("tab", { name: "协作伙伴", exact: true }),
  ).toHaveCount(0);
  await catalog.getByRole("button", { name: "技能广场", exact: true }).click();
  await expect(
    catalog.getByRole("heading", { name: "精选技能", exact: true }),
  ).toBeVisible();
  await catalog.getByRole("button", { name: "我的技能", exact: true }).click();

  const skills = tabs.getByRole("tab", { name: "技能", exact: true });
  await skills.focus();
  await skills.press("ArrowRight");
  const plugins = tabs.getByRole("tab", { name: "插件", exact: true });
  await expect(plugins).toBeFocused();
  await expect(
    catalog.getByRole("heading", { name: "浏览插件", exact: true }),
  ).toBeVisible();
  await catalog.getByRole("button", { name: "我的插件", exact: true }).click();
  await expect(
    catalog.getByRole("heading", { name: "我的插件", exact: true }),
  ).toBeVisible();
  await expect(catalog.getByRole("textbox", { name: "插件地址" })).toHaveCount(
    0,
  );
  await catalog
    .getByRole("button", { name: "自定义插件", exact: true })
    .click();
  const settings = page.getByRole("region", { name: "设置", exact: true });
  await expect(settings).toBeVisible();
  await expect(
    settings
      .getByRole("navigation", { name: "设置分类" })
      .getByRole("button", { name: "扩展与工具", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    settings.getByRole("textbox", { name: "插件地址" }),
  ).toBeVisible();
  await expect(
    settings.getByRole("heading", { name: "MCP 服务", exact: true }),
  ).toHaveCount(0);
  await settings
    .getByRole("button", { name: "返回工作区", exact: true })
    .click();

  await catalog.getByRole("button", { name: "插件广场", exact: true }).click();
  await catalog
    .getByRole("button", { name: "查看插件连接", exact: true })
    .click();
  await expect(
    catalog.getByRole("heading", { name: "插件连接与权限", exact: true }),
  ).toBeVisible();
  await catalog.getByRole("button", { name: "连接设置", exact: true }).click();
  await expect(
    settings.getByRole("heading", { name: "MCP 服务", exact: true }),
  ).toBeVisible();
  await expect(settings.getByRole("textbox", { name: "插件地址" })).toHaveCount(
    0,
  );
  await settings.getByRole("button", { name: "返回扩展管理" }).click();
  await expect(
    settings.getByRole("button", { name: "管理技能" }),
  ).toBeVisible();
  await expect(settings.getByRole("tab", { name: "协作伙伴" })).toHaveCount(0);
});

test("从项目应用本地技能会写入当前聊天草稿，保留首页与其他通道独立草稿", async ({
  page,
}) => {
  await openWorkspace(page, channelChats());
  await page.getByRole("tab", { name: "API 原聊天", exact: true }).click();
  await page
    .getByRole("textbox", { name: "对话内容", exact: true })
    .fill("项目 API 独立草稿");
  await page.getByRole("tab", { name: "Codex 原聊天", exact: true }).click();
  await page
    .getByRole("textbox", { name: "对话内容", exact: true })
    .fill("项目原有想法");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "开始创作", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "创作提示词", exact: true })
    .fill("独立的首页草稿");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "Agent 验证项目" })
    .click();
  await expect(
    page.getByRole("textbox", { name: "对话内容", exact: true }),
  ).toHaveValue("项目原有想法");
  await page
    .locator(".conversation-panel")
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const menu = page.getByRole("menu", { name: "扩展", exact: true });
  await expect(menu.getByRole("tab")).toHaveText(["Skill", "MCP"]);
  await menu
    .getByRole("menuitem", { name: "镜头规划助手", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "无限画布", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "对话内容", exact: true }),
  ).toHaveValue(/项目原有想法[\s\S]*先提取主体/);
  await page.getByRole("tab", { name: "API 原聊天", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "对话内容", exact: true }),
  ).toHaveValue("项目 API 独立草稿");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "开始创作", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "创作提示词", exact: true }),
  ).toHaveValue("独立的首页草稿");
});

test("在首页应用本地技能会保留并持久化原草稿", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("textbox", { name: "创作提示词" })
    .fill("保留原有创作想法");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const catalog = page.getByRole("region", { name: "扩展", exact: true });
  await catalog
    .getByRole("button", { name: "应用到草稿", exact: true })
    .first()
    .click();
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "开始创作", exact: true })
    .click();
  const prompt = page.getByRole("textbox", { name: "创作提示词" });
  await expect(prompt).toHaveValue(/保留原有创作想法[\s\S]*先提取主体/);
  await page.reload();
  await expect(prompt).toHaveValue(/保留原有创作想法[\s\S]*先提取主体/);
});

test("已归档的协作伙伴不在技能或 MCP 详情内复现", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const dialog = page.getByRole("region", { name: "设置", exact: true });
  await dialog
    .getByRole("navigation", { name: "设置分类" })
    .getByRole("button", { name: "扩展与工具", exact: true })
    .click();
  await dialog.getByRole("button", { name: "管理技能", exact: true }).click();
  await expect(dialog.getByRole("tab", { name: "协作伙伴" })).toHaveCount(0);
  await dialog.getByRole("button", { name: "返回扩展管理" }).click();
  const rows = dialog
    .locator('[data-pencil-node="I9rjj"] .pen-settings-group')
    .first();
  await expect(rows.getByRole("button")).toHaveText(["管理技能", "管理插件"]);
  await expect(
    dialog.getByRole("switch", { name: "运行前询问" }),
  ).toHaveAttribute("aria-checked", "true");
  await dialog.getByRole("button", { name: "管理插件" }).click();
  await dialog.getByRole("button", { name: "连接设置", exact: true }).click();
  await expect(
    dialog.getByRole("heading", { name: "MCP 服务", exact: true }),
  ).toBeVisible();
  await expect(dialog.getByRole("tab", { name: "协作伙伴" })).toHaveCount(0);
});

test("扩展连接目录搜索空态保持可恢复", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const catalog = page.getByRole("region", { name: "扩展", exact: true });
  await catalog.getByRole("tab", { name: "插件", exact: true }).click();
  await catalog
    .getByRole("button", { name: "查看插件连接", exact: true })
    .click();
  const search = catalog.getByRole("textbox", {
    name: "搜索插件连接",
    exact: true,
  });
  await search.fill("没有这个连接器");
  await expect(
    catalog.getByText("没有匹配的连接器", { exact: true }),
  ).toBeVisible();
  await expect(
    catalog.getByRole("button", { name: "前往设置连接", exact: true }),
  ).toHaveCount(0);
  await search.fill("Blender");
  await expect(
    catalog.getByRole("article").filter({ hasText: "Blender" }),
  ).toBeVisible();
  expect(
    await catalog.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
});
