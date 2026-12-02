import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { test, expect } from "@playwright/test";
import {
  openSettings,
  openOfficialApi,
  openConversationOptions,
  expandProviderAdvanced,
  cardHeaderDragPoint,
  expectApproxBox,
  importGalleryImages,
  openWorkspace,
  uploadCanvasMedia,
} from "./helpers";

test("资产搜索、空态恢复、列表、紧凑视图及创建主体", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openWorkspace(page);
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  const panel = page.getByTestId("asset-panel");
  await expect(panel).toBeVisible();
  await page.getByRole("button", { name: "打开完整资产管理" }).click();
  await panel.getByRole("button", { name: "全部资产", exact: true }).click();
  await importGalleryImages(panel, 9);
  await expect(panel).toHaveAttribute("data-pencil-node", "j7FfuS");
  const fitsWorkspace = () =>
    panel.evaluate((el) => {
      const frame = el.closest(".workspace-panel")!;
      const area = frame.getBoundingClientRect();
      const detail = el.getBoundingClientRect();
      return (
        detail.width > 900 &&
        detail.height > 696 &&
        detail.left >= area.left &&
        detail.right <= area.right + 1 &&
        detail.top >= area.top &&
        detail.bottom <= area.bottom + 1
      );
    });
  await expect.poll(fitsWorkspace).toBe(true);
  await panel.screenshot({
    path: test.info().outputPath("runtime/assets-desktop.png"),
  });
  await page.getByRole("textbox", { name: "搜索文件" }).fill("找不到");
  await expect(page.getByText("没有找到匹配的资产")).toBeVisible();
  await panel.screenshot({
    path: test.info().outputPath("runtime/assets-empty.png"),
  });
  await page.getByRole("button", { name: "清除筛选", exact: true }).click();
  await expect(page.locator(".asset-card")).toHaveCount(9);
  await page.getByLabel("类型筛选").selectOption("video");
  await expect(page.locator(".asset-card")).toHaveCount(0);
  await page.getByRole("button", { name: "清除筛选", exact: true }).click();
  await page.getByRole("button", { name: "列表视图" }).click();
  await expect(page.locator(".asset-content")).toHaveClass(/list/);
  await page.getByRole("button", { name: "网格视图" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await panel.getByRole("button", { name: "全部资产", exact: true }).click();
  expect(await panel.boundingBox()).toMatchObject({ width: 360 });
  const thumbnail = await page
    .locator(".asset-thumbnail")
    .first()
    .boundingBox();
  expect(Math.abs(thumbnail!.width - thumbnail!.height)).toBeLessThan(2);
  const firstCard = await page.locator(".asset-card").first().boundingBox();
  const secondRow = await page.locator(".asset-card").nth(2).boundingBox();
  expect(secondRow!.y).toBeGreaterThanOrEqual(firstCard!.y + firstCard!.height);
  await page.setViewportSize({ width: 1920, height: 480 });
  const lastAsset = panel.locator(".asset-card").last();
  const assetScroll = panel.locator(".asset-panel-body");
  await lastAsset.scrollIntoViewIfNeeded();
  await expect(lastAsset).toBeInViewport();
  await expect
    .poll(() =>
      assetScroll.evaluate((body) =>
        [body, ...body.querySelectorAll(".asset-content")].some(
          (area) => area.scrollTop > 0,
        ),
      ),
    )
    .toBe(true);
  await panel.screenshot({
    path: test.info().outputPath("runtime/assets-compact.png"),
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page
    .getByRole("button", { name: "打开完整资产管理", exact: true })
    .click();
  await page.getByRole("tab", { name: "资产", exact: true }).click();
  await page.getByRole("button", { name: "创建主体", exact: true }).click();
  await page.getByPlaceholder("例如：品牌代言人").fill("测试角色");
  await page.locator("form").getByRole("button", { name: "创建主体" }).click();
  await expect(
    page.getByRole("button", { name: "选择 测试角色" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "资源管理", exact: true }),
  ).toBeFocused();
  expect(errors).toEqual([]);
});

test("设置主题保存重载、键盘关闭及导航", async ({ page }) => {
  await page.goto("/");
  await openSettings(page);
  await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
  await page.getByRole("region", { name: "设置", exact: true }).screenshot({
    path: test.info().outputPath("runtime/settings-integrated.png"),
  });
  await page
    .getByRole("radiogroup", { name: "主题外观" })
    .getByRole("radio", { name: "浅色", exact: true })
    .check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await openSettings(page);
  await page
    .getByRole("radiogroup", { name: "主题外观" })
    .getByRole("radio", { name: "深色", exact: true })
    .check();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "打开设置", exact: true }),
  ).toBeFocused();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await expect(page.getByRole("heading", { name: "项目库" })).toBeVisible();
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "扩展", exact: true }),
  ).toBeVisible();
});

test("未接入的通用设置明确禁用原因", async ({ page }) => {
  await page.goto("/");
  await openSettings(page);
  const dialog = page.getByRole("region", { name: "设置" });
  const watermark = dialog.getByRole("switch", {
    name: "生成内容水印",
    exact: true,
  });
  await expect(watermark).toBeDisabled();
  await expect(
    dialog.getByText("服务商协议暂未开放水印开关", {
      exact: true,
    }),
  ).toHaveCount(1);
  const icon = dialog.locator(".settings-nav-search svg").first();
  await expect(icon).toHaveAttribute("width", "16");
  await expect(icon).toHaveAttribute("height", "16");
  await expect(icon).toHaveCSS("width", "16px");
  await expect(icon).toHaveCSS("height", "16px");
});

test("模型接入使用 API 地址，连接状态真实且密钥不落盘", async ({ page }) => {
  await page.route("https://models.example.test/v1/models", async (route) => {
    expect(route.request().headers().authorization).toBe("Bearer session-key");
    await route.fulfill({ status: 200, json: { data: [] } });
  });
  await page.goto("/");
  await openSettings(page);
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByRole("textbox", { name: "提供商" }).fill("测试供应商");
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("session-key");
  await page.getByLabel("模型名称").fill("image-model-v2");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  const saved = await page.evaluate(() =>
    localStorage.getItem("kk-studio-next:model-provider:v1"),
  );
  expect(saved).toContain("models.example.test");
  expect(saved).not.toContain("session-key");
  await page.getByRole("button", { name: "测试连接并刷新模型" }).click();
  await expect(
    page
      .getByRole("region", { name: "官方 API Key 配置", exact: true })
      .getByText("已获取 0 个模型；生成能力仍需实际验证。", { exact: true }),
  ).toBeVisible();
  await page.getByRole("region", { name: "设置" }).screenshot({
    path: test.info().outputPath("runtime/settings-model-provider.png"),
  });
  await page.reload();
  await openSettings(page);
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await expect(page.getByLabel("接口地址")).toHaveValue(
    "https://models.example.test/v1",
  );
  await expect(page.getByLabel("API Key", { exact: true })).toHaveValue("");
});

test("豆包预置一次性填入名称和方舟地址", async ({ page }) => {
  await page.goto("/");
  await openSettings(page);
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await openOfficialApi(page);
  const presets = page.locator("details.provider-presets");
  await presets.getByText("服务商预设与快速填入", { exact: true }).click();
  const detail = presets
    .locator(".provider-preset-item")
    .filter({ has: page.getByText("豆包（火山方舟）", { exact: true }) });
  await expect(
    detail.getByRole("link", { name: "官网", exact: true }),
  ).toHaveAttribute("href", "https://www.volcengine.com/product/ark");
  await expect(
    detail.getByRole("link", { name: "密钥", exact: true }),
  ).toHaveAttribute(
    "href",
    "https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey",
  );
  await expect(
    detail.getByRole("link", { name: "文档", exact: true }),
  ).toHaveAttribute("href", "https://www.volcengine.com/docs/82379");
  await detail.getByRole("button", { name: "一键填入", exact: true }).click();
  await expandProviderAdvanced(page);
  await expect(page.getByRole("textbox", { name: "提供商" })).toHaveValue(
    "豆包（火山方舟）",
  );
  await expect(page.getByLabel("接口地址")).toHaveValue(
    "https://ark.cn-beijing.volces.com/api/v3",
  );
});

test("模型接入可以登记多个非敏感连接并切换当前配置", async ({ page }) => {
  await page.goto("/");
  await openSettings(page);
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  const save = async (name: string, baseUrl: string, model: string) => {
    await page.getByRole("textbox", { name: "提供商" }).fill(name);
    await page.getByLabel("接口地址").fill(baseUrl);
    await page.getByLabel("模型名称").fill(model);
    await page.getByRole("button", { name: "保存连接", exact: true }).click();
  };
  await save("连接一", "https://one.example.test/v1", "image-one");
  await save("连接二", "https://two.example.test/v1", "image-two");
  const list = page.getByRole("region", { name: "已登记连接" });
  await expect(list).toContainText("2 个");
  await list.getByRole("listitem").first().click();
  await expect(page.getByLabel("接口地址")).toHaveValue(
    "https://one.example.test/v1",
  );
  await expect(page.getByLabel("模型名称")).toHaveValue("image-one");
  const metadata = await page.evaluate(() =>
    localStorage.getItem("kk-studio-next:provider-connections:v1"),
  );
  expect(metadata).toContain("one.example.test");
  expect(metadata).toContain("two.example.test");
  expect(metadata).not.toContain("session-key");
});

test("本地导入成功与错误恢复，不伪造生成和回复", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await page
    .getByRole("button", { name: "打开完整资产管理", exact: true })
    .click();
  await page.getByRole("tab", { name: "资产", exact: true }).click();
  await page
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":99}'),
    });
  await expect(page.locator(".asset-feedback")).toBeVisible();
  await page
    .locator("input[type=file]")
    .last()
    .setInputFiles({
      name: "pack.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          version: 1,
          assets: [
            {
              id: "x",
              name: "导入测试",
              type: "subject",
              tag: "产品",
              createdAt: new Date().toISOString(),
            },
          ],
        }),
      ),
    });
  await expect(page.getByText("已导入 1 项 · 本次会话可用")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByTestId("canvas-node-image").focus();
  await page.getByTestId("canvas-node-image").press("Enter");
  await page.getByLabel("图片提示词").fill("一个白色风扇");
  await page.getByRole("button", { name: "生成数量", exact: true }).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "生成图片", exact: true }),
  ).toBeDisabled();
  await page
    .getByTestId("image-composer")
    .getByRole("button", { name: "前往模型设置", exact: true })
    .click();
  await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "模型接入", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("图片提示词")).toHaveValue("一个白色风扇");
  await expect(
    page.locator(
      "article.canvas-media-card[data-source=demo][data-kind=image]",
    ),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await openConversationOptions(page);
  await page.getByLabel("执行方式").selectOption("direct");
  await page.getByLabel("对话内容").fill("你好");
  await expect(page.getByRole("button", { name: "发送消息" })).toBeDisabled();
  await page
    .locator(".conversation-panel")
    .getByRole("button", { name: "前往模型设置", exact: true })
    .click();
  await openOfficialApi(page);
  await expect(page.getByLabel("API Key", { exact: true })).toBeVisible();
  await expect(page.getByLabel("对话内容")).toHaveValue("你好");
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
});

test("无限画布隐藏滚动条，卡片拖动时连接线跟随", async ({ page }) => {
  await openWorkspace(page);
  const canvas = page.getByTestId("infinite-canvas");
  await expect(canvas).toBeVisible();
  expectApproxBox(await canvas.boundingBox(), {
    x: 292,
    y: 12,
    width: 1629,
    height: 1056,
  });
  expectApproxBox(await page.locator(".image-preview").boundingBox(), {
    // Pen l6JR4 shares the 320 × 180 upload body with the video fixture.
    x: 375,
    y: 148,
    width: 320,
    height: 180,
  });
  expectApproxBox(await page.locator(".task-button").boundingBox(), {
    x: 444,
    y: 46,
    width: 96,
    height: 32,
  });
  expectApproxBox(await page.locator(".conversation-panel").boundingBox(), {
    x: 1432,
    y: 28,
    width: 472,
    height: 1024,
  });
  expectApproxBox(await page.getByTestId("canvas-node-video1").boundingBox(), {
    x: 1002,
    y: 117,
    width: 320,
    height: 208,
  });
  expectApproxBox(await page.getByTestId("canvas-node-video2").boundingBox(), {
    x: 1002,
    y: 410,
    width: 320,
    height: 208,
  });
  const videoPreviews = page.locator(".video-placeholder");
  expectApproxBox(await videoPreviews.nth(0).boundingBox(), {
    x: 1002,
    y: 145,
    width: 320,
    height: 180,
  });
  expectApproxBox(await videoPreviews.nth(1).boundingBox(), {
    x: 1002,
    y: 438,
    width: 320,
    height: 180,
  });
  expectApproxBox(await page.locator(".canvas-toolbar").boundingBox(), {
    x: 718,
    y: 1004,
    width: 288,
    height: 52,
  });
  await expect(page.locator(".canvas-top-right")).toBeVisible();
  expectApproxBox(await page.locator(".canvas-top-right").boundingBox(), {
    x: 1123,
    y: 44,
    width: 281,
    height: 36,
  });
  const navigationPanelGap = await page.evaluate(() => {
    const navigation = document
      .querySelector(".canvas-top-right")!
      .getBoundingClientRect();
    const panel = document
      .querySelector(".conversation-panel")!
      .getBoundingClientRect();
    return panel.left - navigation.right;
  });
  expect(navigationPanelGap).toBeCloseTo(28, 1);
  await expect(page.getByTestId("image-composer")).toHaveCount(0);
  await page.getByTestId("canvas-node-image").focus();
  await page.getByTestId("canvas-node-image").press("Enter");
  await expect(page.getByTestId("image-composer")).toBeVisible();
  await expect
    .poll(async () => {
      const box = await page.getByTestId("image-composer").boundingBox();
      return (
        box &&
        Object.fromEntries(
          Object.entries(box).map(([key, value]) => [key, Math.round(value)]),
        )
      );
    })
    .toEqual({
      x: 300,
      y: 340,
      width: 652,
      height: 156,
    });
  await page.getByTestId("image-composer").screenshot({
    path: test.info().outputPath("runtime/image-composer-selected.png"),
  });
  await page.getByTestId("canvas-node-video1").focus();
  await page.getByTestId("canvas-node-video1").press("Enter");
  await expect(page.getByTestId("image-composer")).toHaveCount(0);
  const imageNode = page.getByTestId("canvas-node-image");
  await imageNode.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("image-composer")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("image-composer")).toHaveCount(0);
  const favoriteButton = page.getByRole("button", {
    name: "喜欢与标签",
    exact: true,
  });
  await expect(favoriteButton).toBeEnabled();
  await favoriteButton.click();
  await page.getByRole("menuitem", { name: "画布标签", exact: true }).click();
  await expect(page.getByTestId("canvas-tags-panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "展开画布工具", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "选择工具", exact: true })
    .click();
  await expect(page.locator(".canvas-toolbar")).toHaveCSS("width", "288px");
  await page.getByTestId("canvas-node-video1").focus();
  await page.getByTestId("canvas-node-video1").press("Enter");
  await expect(page.getByTestId("image-composer")).toHaveCount(0);
  expect(
    await page
      .locator(".task-button")
      .evaluate((element) => element.scrollWidth <= element.clientWidth),
  ).toBe(true);
  expect(
    await canvas.evaluate((element) => {
      const style = getComputedStyle(element);
      element.scrollTo({ left: 200, top: 200 });
      return {
        scrollLeft: element.scrollLeft,
        scrollTop: element.scrollTop,
        scrollbarWidth: style.scrollbarWidth,
      };
    }),
  ).toEqual({
    scrollLeft: 0,
    scrollTop: 0,
    scrollbarWidth: "none",
  });

  const connector = page.getByTestId("connector-video1");
  const before = await imageNode.boundingBox();
  const connectorBefore = await connector.getAttribute("d");
  const dragStart = await cardHeaderDragPoint(imageNode);
  await page.mouse.move(dragStart.x, dragStart.y);
  await page.mouse.down();
  await page.mouse.move(dragStart.x + 120, dragStart.y + 60);
  await page.mouse.up();
  const afterDrag = await imageNode.boundingBox();
  expect(afterDrag!.x - before!.x).toBeGreaterThan(110);
  expect(afterDrag!.y - before!.y).toBeGreaterThan(50);
  expect(await connector.getAttribute("d")).not.toBe(connectorBefore);
  await expect(page.getByTestId("image-composer")).toHaveCount(0);

  await imageNode.focus();
  await page.keyboard.press("ArrowRight");
  const afterKeyboard = await imageNode.boundingBox();
  expect(afterKeyboard!.x).toBeGreaterThan(afterDrag!.x);

  await page.getByTestId("canvas-node-image").focus();
  await page.getByTestId("canvas-node-image").press("Enter");
  await expect(page.getByTestId("image-composer")).toBeVisible();
  const beforeInputDrag = await imageNode.boundingBox();
  const prompt = page.getByLabel("图片提示词");
  const promptBounds = await prompt.boundingBox();
  await page.mouse.move(
    promptBounds!.x + promptBounds!.width / 2,
    promptBounds!.y + 12,
  );
  await page.mouse.down();
  await page.mouse.move(
    promptBounds!.x + promptBounds!.width / 2 + 60,
    promptBounds!.y + 12,
  );
  await page.mouse.up();
  const afterInputDrag = await imageNode.boundingBox();
  expect(Math.abs(afterInputDrag!.x - beforeInputDrag!.x)).toBeLessThan(1);
  expect(Math.abs(afterInputDrag!.y - beforeInputDrag!.y)).toBeLessThan(1);

  const stage = page.getByTestId("canvas-stage");
  const stageBefore = await stage.getAttribute("style");
  const canvasBounds = await canvas.boundingBox();
  await page.mouse.move(canvasBounds!.x + 18, canvasBounds!.y + 500);
  await page.mouse.down({ button: "middle" });
  await page.mouse.move(canvasBounds!.x + 78, canvasBounds!.y + 540);
  await page.mouse.up({ button: "middle" });
  await expect(stage).not.toHaveAttribute("style", stageBefore!);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => window.innerWidth),
  );
});

test("画布新增卡片可拖动删除，喜欢内容同步到独立面板", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "添加资源" }).click();
  await addNodeChoice(page, "图片");
  const added = page.locator("[data-testid^='canvas-node-added-image-']");
  await expect(added).toHaveCount(1);
  await expect(page.getByTestId("image-composer")).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("runtime/canvas-added-card.png"),
  });
  await expect(page.getByRole("toolbar", { name: /^图片操作：/ })).toHaveCount(
    0,
  );
  await uploadCanvasMedia(added, "image");
  await page
    .getByRole("toolbar", { name: "图片操作：blue-hour.png", exact: true })
    .getByRole("button", { name: "图片更多操作", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "喜欢", exact: true }).click();
  const library = page.getByRole("button", { name: "喜欢与标签", exact: true });
  await library.click();
  await page.getByRole("menuitem", { name: "我喜欢的", exact: true }).click();
  const likes = page.getByTestId("canvas-likes-panel");
  await expect(
    likes.locator(".saved-like-card").getByText("blue-hour.png"),
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("runtime/collection-from-canvas.png"),
  });
  await likes.locator(".saved-like-card .saved-text").click();
  await expect(added).toBeVisible();
  await expect(added).toHaveClass(/is-selected/);
  await likes
    .getByRole("button", { name: "关闭喜欢面板", exact: true })
    .click();
  const before = await added.boundingBox();
  const dragPreview = (await added.locator(".image-preview").boundingBox())!;
  await page.mouse.move(dragPreview.x + 100, dragPreview.y + 100);
  await page.mouse.down();
  await page.mouse.move(dragPreview.x + 180, dragPreview.y + 140, { steps: 8 });
  await page.mouse.up();
  const moved = await added.boundingBox();
  expect(moved!.x).toBeGreaterThan(before!.x + 70);
  await added.focus();
  await page.keyboard.press("Delete");
  await expect(added).toHaveCount(0);
  await library.click();
  await page.getByRole("menuitem", { name: "我喜欢的", exact: true }).click();
  await expect(likes.locator(".saved-like-card")).toHaveCount(0);
  await expect(
    likes.getByText("还没有喜欢的内容", { exact: true }),
  ).toBeVisible();
});

test("全局搜索按六类导航、筛选并恢复焦点", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  const dialog = page.getByTestId("catalog-panel");
  const search = dialog.getByLabel("搜索内容", { exact: true });
  await expect(search).toBeFocused();
  for (const name of ["全部", "资产", "项目", "画布", "提示词", "标签"]) {
    const tab = dialog.getByRole("tab", { name, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(
      dialog.getByRole("tabpanel", { name, exact: true }),
    ).toBeVisible();
  }
  await dialog.getByRole("tab", { name: "画布", exact: true }).click();
  await search.fill("找不到");
  await expect(
    dialog.getByText("没有找到结果", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(dialog.locator(".catalog-result")).toHaveCount(0);
  await search.fill("");
  await dialog.locator(".catalog-search-options summary").click();
  await dialog.getByLabel("搜索类型", { exact: true }).selectOption("video");
  await expect(dialog.locator(".catalog-result")).toHaveCount(2);
  await search.fill("视频卡片 1");
  await expect(dialog.locator(".catalog-result")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "搜索", exact: true }),
  ).toBeFocused();
});

test("项目搜索按项目类型筛选，卡片标签不会清空项目结果", async ({ page }) => {
  await openWorkspace(page);
  const snapshot = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("kk-studio-next:creation:v1")!),
  );
  const text = snapshot.projects[0];
  text.kind = "text";
  text.name = "文案筛选项目";
  text.items[0].tags = ["场景"];
  snapshot.projects.push({
    ...structuredClone(text),
    id: "project-video",
    kind: "video",
    name: "视频筛选项目",
  });
  snapshot.revision = Date.now() + 1;
  await page.evaluate(
    (value) => localStorage.setItem("kk-studio-next:creation:v1", value),
    JSON.stringify(snapshot),
  );
  await page.reload();
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  const dialog = page.getByTestId("catalog-panel");
  await dialog.locator(".catalog-search-options summary").click();
  const kind = dialog.getByLabel("搜索类型", { exact: true });
  const tag = dialog.getByLabel("搜索标签", { exact: true });
  await dialog.getByRole("tab", { name: "画布", exact: true }).click();
  await tag.selectOption("场景");
  await dialog.getByRole("tab", { name: "项目", exact: true }).click();
  await kind.selectOption("text");
  await expect(dialog.locator(".catalog-result")).toHaveCount(1);
  await expect(dialog.locator(".catalog-result")).toContainText("文案筛选项目");
  await expect(tag).toBeDisabled();
  await expect(tag).toHaveValue("all");
  await expect(dialog.locator(".catalog-search-options")).toBeVisible();
  await kind.selectOption("video");
  await expect(dialog.locator(".catalog-result")).toHaveCount(1);
  await expect(dialog.locator(".catalog-result")).toContainText("视频筛选项目");
  await dialog.getByRole("tab", { name: "画布", exact: true }).click();
  await expect(tag).toBeEnabled();
  await expect(tag).toHaveValue("场景");
});

for (const [width, height] of [
  [1920, 1080],
  [1440, 900],
  [768, 1024],
  [390, 844],
]) {
  test(`布局 ${width}×${height} 无页面溢出，资产与设置可用`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await openWorkspace(page);
    await page.screenshot({
      path: test.info().outputPath(`runtime/workspace-${width}.png`),
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.getByRole("button", { name: "资源管理", exact: true }).click();
    const box = await page.getByTestId("asset-panel").boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    await importGalleryImages(page.getByTestId("asset-panel"));
    await page.getByRole("textbox", { name: "搜索文件" }).fill("冷风");
    await expect(page.locator(".asset-card").first()).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath(`runtime/assets-${width}.png`),
    });
    await page.keyboard.press("Escape");
    await openSettings(page);
    const dialog = page.getByRole("region", { name: "设置", exact: true });
    const bounds = await dialog.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: test.info().outputPath(`runtime/settings-${width}.png`),
    });
  });
}

test("未配置连接时工作台草稿在收起对话及页面切换后保留", async ({ page }) => {
  await openWorkspace(page);
  await page.getByTestId("canvas-node-image").focus();
  await page.getByTestId("canvas-node-image").press("Enter");
  await page.getByLabel("图片提示词").fill("保留我的草稿");
  await openConversationOptions(page);
  await page.getByLabel("执行方式").selectOption("direct");
  await page.getByLabel("对话内容").fill("保留我的消息");
  await expect(page.getByRole("button", { name: "发送消息" })).toBeDisabled();
  await page
    .locator(".conversation-panel")
    .getByRole("button", { name: "前往模型设置", exact: true })
    .click();
  await openOfficialApi(page);
  await expect(page.getByLabel("API Key", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page.getByRole("button", { name: "收起对话", exact: true }).click();
  await page.getByRole("button", { name: "打开对话", exact: true }).click();
  await expect(page.getByLabel("对话内容")).toHaveValue("保留我的消息");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.locator(".project-link").first().click();
  await expect(page.getByLabel("图片提示词")).toHaveValue("保留我的草稿");
  await expect(page.getByLabel("对话内容")).toHaveValue("保留我的消息");
});

test("窗口缩小后对话可重新展开", async ({ page }) => {
  await openWorkspace(page);
  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.getByRole("button", { name: "打开对话", exact: true }).click();
    await expect(page.getByLabel("对话内容")).toBeVisible();
    await page.getByRole("button", { name: "收起对话", exact: true }).click();
  }
});

test("创建主体的 Escape 与焦点仅作用于当前弹窗", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await page
    .getByRole("button", { name: "打开完整资产管理", exact: true })
    .click();
  await page.getByRole("tab", { name: "资产", exact: true }).click();
  const createButton = page.getByRole("button", {
    name: "创建主体",
    exact: true,
  });
  await createButton.click();
  await expect(page.getByRole("dialog", { name: "创建主体" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "创建主体" })).toHaveCount(0);
  await expect(page.getByTestId("asset-panel")).toBeVisible();
  await expect(createButton).toBeFocused();
});
