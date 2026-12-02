import { expect, test } from "@playwright/test";
import {
  configureMediaNode,
  fixtureVideo,
  approveMediaTask,
} from "./mediaHelpers";
import {
  openWorkspace,
  showCanvasNavigation,
  uploadCanvasMedia,
} from "./helpers";

test("独立喜欢面板可编辑、查找和移除，标签分类保持分开", async ({ page }) => {
  await openWorkspace(page);
  await uploadCanvasMedia(page.getByTestId("canvas-node-image"), "image");
  await page.locator(".image-preview").click();
  await page.getByLabel("图片提示词").fill("清晨森林中的小屋");
  await page
    .getByRole("toolbar", { name: "图片操作：blue-hour.png", exact: true })
    .getByRole("button", { name: "图片更多操作", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "喜欢", exact: true }).click();
  const library = page.getByRole("button", { name: "喜欢与标签", exact: true });
  await library.click();
  await page.getByRole("menuitem", { name: "我喜欢的", exact: true }).click();
  const likes = page.getByTestId("canvas-likes-panel");
  await expect(likes).toBeVisible();
  await expect(
    likes.getByRole("heading", { name: "喜欢", exact: true }),
  ).toBeVisible();
  await expect(likes.locator(".saved-like-card")).toHaveCount(1);
  await library.click();
  await page.getByRole("menuitem", { name: "画布标签", exact: true }).click();
  const tags = page.getByTestId("canvas-tags-panel");
  await expect(tags).toBeVisible();
  await tags.getByLabel("标签分类", { exact: true }).selectOption("收藏");
  await expect(tags.locator(".catalog-tag-card")).toHaveCount(0);
  await expect(likes).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath("evidence/catalog-saved-desktop.png"),
    animations: "disabled",
  });
  await likes
    .locator(".saved-like-card")
    .getByRole("button", { name: "编辑", exact: true })
    .click();
  await likes.getByLabel("喜欢名称").fill("森林场景");
  await likes.getByRole("button", { name: "保存名称", exact: true }).click();
  await likes.getByLabel("搜索喜欢", { exact: true }).fill("森林场景");
  await expect(likes.locator(".saved-like-card")).toContainText("森林场景");
  await likes.getByLabel("搜索喜欢", { exact: true }).fill("找不到");
  await expect(likes.locator(".saved-like-card")).toHaveCount(0);
  await expect(
    likes.getByText("没有找到匹配的内容", { exact: true }),
  ).toBeVisible();
  await likes.getByLabel("搜索喜欢", { exact: true }).fill("清晨森林中的小屋");
  await expect(likes.locator(".saved-like-card")).toHaveCount(1);
  await likes.getByLabel("搜索喜欢", { exact: true }).fill("");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  const search = page.getByTestId("catalog-panel");
  await search.getByRole("tab", { name: "画布", exact: true }).click();
  await search.getByLabel("搜索内容", { exact: true }).fill("森林场景");
  await expect(search.locator(".catalog-result")).toHaveCount(1);
  await expect(search.locator(".catalog-result")).toContainText("森林场景");
  await search.locator(".catalog-result").click();
  await expect(search).toHaveCount(0);
  await expect(page.getByTestId("canvas-node-image")).toHaveClass(
    /is-selected/,
  );
  await likes
    .locator(".saved-like-card")
    .getByRole("button", { name: "移除喜欢", exact: true })
    .click();
  await expect(likes.locator(".saved-like-card")).toHaveCount(0);
  await expect(
    likes.getByText("还没有喜欢的内容", { exact: true }),
  ).toBeVisible();
  await expect(tags.locator(".catalog-tag-card")).toHaveCount(0);
  await likes
    .getByRole("button", { name: "移动喜欢面板", exact: true })
    .focus();
  await page.keyboard.press("Escape");
  await expect(likes).toHaveCount(0);
  await expect(tags).toBeVisible();
  await expect(library).toBeFocused();
  await tags.getByRole("button", { name: "移动标签面板", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(tags).toHaveCount(0);
  await expect(library).toBeFocused();
});

test("视频编辑器只在选中时出现，参数与提示词在切换后保留", async ({ page }) => {
  await openWorkspace(page);
  await expect(page.getByTestId("video-composer")).toHaveCount(0);
  await page.getByTestId("canvas-node-video2").focus();
  await page.getByTestId("canvas-node-video2").press("Enter");
  const editor = page.getByTestId("video-composer");
  await expect(editor).toBeVisible();
  await page.getByLabel("视频提示词").fill("猎豹在草原上奔跑");
  await page.screenshot({
    path: test.info().outputPath("evidence/video-composer-desktop.png"),
    animations: "disabled",
  });
  await page.getByRole("button", { name: "视频参数", exact: true }).click();
  await page.getByLabel("视频时长").selectOption("6");
  await page.keyboard.press("Escape");
  await expect(editor).toBeVisible();
  await page
    .getByRole("button", { name: "视频参数", exact: true })
    .press("Escape");
  await expect(editor).toHaveCount(0);
  await page.getByTestId("canvas-node-video2").focus();
  await page.getByTestId("canvas-node-video2").press("Enter");
  await expect(page.getByLabel("视频提示词")).toHaveValue("猎豹在草原上奔跑");
  await expect(
    page.getByRole("button", { name: "视频参数", exact: true }),
  ).toContainText("6S");
  await page.getByRole("button", { name: "生成数量", exact: true }).click();
  await page.keyboard.press("Home");
  await page.keyboard.press("Escape");
  await expect
    .poll(() =>
      editor
        .getByRole("button", { name: "生成视频", exact: true })
        .evaluate((element) => {
          const box = element.getBoundingClientRect();
          return element.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            ),
          );
        }),
    )
    .toBe(true);
  await uploadCanvasMedia(page.getByTestId("canvas-node-image"), "image");
  const source = page.locator('.canvas-node[data-kind="video"]').last();
  await configureMediaNode(page, source, "video");
  await fixtureVideo(page);
  await page
    .getByTestId("video-composer")
    .getByRole("button", { name: "生成视频", exact: true })
    .click();
  await approveMediaTask(page);
  await expect(
    page.locator(
      'article.canvas-media-card[data-kind="video"][data-source="provider"]',
    ),
  ).toHaveCount(1);
  await expect(
    page.locator('article.canvas-media-card[data-source="demo"]'),
  ).toHaveCount(0);
});

test("任务面板按 Runtime / Tasks 展示卡片，滚轮和 Escape 不影响画布", async ({
  page,
}) => {
  await openWorkspace(page);
  await uploadCanvasMedia(page.getByTestId("canvas-node-image"), "image");
  const source = page.getByTestId("canvas-node-video1");
  await source.focus();
  await page.keyboard.press("Enter");
  await configureMediaNode(page, source, "video");
  await fixtureVideo(page);
  await page
    .getByTestId("video-composer")
    .getByLabel("视频提示词")
    .fill("任务面板真实任务");
  await page
    .getByTestId("video-composer")
    .getByRole("button", { name: "生成视频", exact: true })
    .click();
  await approveMediaTask(page);
  await expect(
    page.locator('article.canvas-media-card[data-source="provider"]'),
  ).toHaveCount(1);
  const trigger = page.getByRole("button", { name: "打开任务列表" });
  await trigger.click();
  const panel = page.getByRole("region", { name: "任务列表" });
  const anchor = (await trigger.boundingBox())!;
  await expect(panel).toHaveAttribute("data-pencil-node", "YOARo");
  await expect(
    panel.locator(".task-card").getByText("已完成", { exact: true }),
  ).toBeVisible();
  await expect
    .poll(() => panel.boundingBox())
    .toMatchObject({
      x: anchor.x,
      y: anchor.y + anchor.height + 8,
      width: 412,
    });
  await expect(
    panel.getByRole("button", { name: "全部", exact: true }),
  ).toHaveCSS("min-height", "32px");
  const panelBox = (await panel.boundingBox())!;
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(
    page.viewportSize()!.height,
  );
  await expect(panel.locator(".task-card")).toBeInViewport();
  await panel.screenshot({
    path: test
      .info()
      .outputPath("evidence/runtime-tasks-2026-09-11/task-panel.png"),
    animations: "disabled",
  });
  await expect(panel.locator(".task-card")).toHaveCount(1);
  await panel.getByRole("button", { name: /^查看任务 / }).click();
  await expect(panel.getByRole("dialog", { name: "任务详情" })).toBeVisible();
  await trigger.click();
  await expect(panel).toHaveCount(0);
  await trigger.click();
  await expect(panel).toBeVisible();
  await expect(panel.getByRole("dialog", { name: "任务详情" })).toHaveCount(0);
  const before = await page.getByTestId("canvas-stage").getAttribute("style");
  await panel.hover();
  await page.mouse.wheel(0, 180);
  await expect(page.getByTestId("canvas-stage")).toHaveAttribute(
    "style",
    before!,
  );
  await panel.getByRole("button", { name: "执行中", exact: true }).click();
  await expect(panel.locator(".task-card")).toHaveCount(0);
  await expect(panel.getByText("暂无执行中任务")).toBeVisible();
  await panel.getByRole("button", { name: "异常", exact: true }).click();
  await expect(panel.getByText("暂无异常任务")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("整理画布与小地图可实际定位节点，导航控件不跟随画布平移", async ({
  page,
}) => {
  await openWorkspace(page);
  await showCanvasNavigation(page);
  const trigger = page.getByRole("button", { name: "打开任务列表" });
  const triggerBefore = await trigger.boundingBox();
  const canvas = await page.getByTestId("infinite-canvas").boundingBox();
  await page.mouse.move(canvas!.x + 25, canvas!.y + 500);
  await page.mouse.down();
  await page.mouse.move(canvas!.x + 125, canvas!.y + 580);
  await page.mouse.up();
  expect(await trigger.boundingBox()).toEqual(triggerBefore);
  await page.getByRole("button", { name: "整理画布", exact: true }).click();
  await page.getByRole("button", { name: "小地图", exact: true }).click();
  const map = page.getByRole("region", { name: "画布小地图" });
  await expect(map).toBeVisible();
  await map.screenshot({
    path: test.info().outputPath("evidence/canvas-minimap.png"),
    animations: "disabled",
  });
  await map.getByRole("button", { name: "定位 图片创建卡片" }).click();
  await expect(page.getByTestId("image-composer")).toBeVisible();
});

test("减少动态效果模式关闭进场动画，弹窗关闭恢复焦点", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openWorkspace(page);
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  const dialog = page.getByRole("region", { name: "设置" });
  expect(await dialog.evaluate((e) => getComputedStyle(e).animationName)).toBe(
    "none",
  );
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "打开设置", exact: true }),
  ).toBeFocused();
});

test("窄桌面展开编辑器后，参数与生成按钮不被工具栏遮挡", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openWorkspace(page);
  await page.getByTestId("canvas-node-image").focus();
  await page.getByTestId("canvas-node-image").press("Enter");
  const editor = page.getByTestId("image-composer");
  const compactHeight = (await editor.boundingBox())!.height;
  await editor.getByRole("button", { name: "展开提示词", exact: true }).click();
  await expect
    .poll(() =>
      editor.evaluate((element) => (element as HTMLElement).offsetHeight),
    )
    .toBeGreaterThan(compactHeight);
  await expect
    .poll(async () =>
      editor.locator(".generate-button").evaluate((element) => {
        const box = element.getBoundingClientRect();
        return element.contains(
          document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          ),
        );
      }),
    )
    .toBe(true);
  const controls = await editor.locator(".creation-controls").boundingBox();
  const toolbar = await page
    .getByRole("toolbar", { name: "画布工具" })
    .boundingBox();
  expect(controls!.y + controls!.height).toBeLessThan(toolbar!.y);
});

test("键盘关闭任务弹层不取消卡片选择，上传只由可见按钮触发", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "打开任务列表" }).click();
  await page.getByTestId("canvas-node-image").focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "任务列表" })).toHaveCount(0);
  await expect(page.getByTestId("image-composer")).toBeVisible();
  const fileInputs = page.locator(".canvas-node input[type=file]");
  expect(
    await fileInputs.evaluateAll((elements) =>
      elements.every((element) => element.hasAttribute("hidden")),
    ),
  ).toBe(true);
});

for (const [width, height] of [
  [1920, 1080],
  [1440, 900],
  [768, 1024],
  [390, 844],
]) {
  test(`分类搜索弹窗 ${width} 可操作且无横向溢出`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    if (width <= 800)
      await page.getByRole("button", { name: "搜索", exact: true }).click();
    else {
      await page.getByRole("button", { name: "搜索", exact: true }).focus();
      await page.keyboard.press("Control+k");
    }
    const panel = page.getByTestId("catalog-panel");
    await expect(page.getByLabel("搜索内容")).toBeFocused();
    for (const name of ["全部", "资产", "项目", "画布", "提示词", "标签"]) {
      const tab = panel.getByRole("tab", { name, exact: true });
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      await expect(
        panel.getByRole("tabpanel", { name, exact: true }),
      ).toBeVisible();
      expect(
        await panel.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
    }
    await panel.screenshot({
      path: test.info().outputPath(`evidence/catalog-${width}.png`),
      animations: "disabled",
    });
    const box = await panel.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(
      await panel.evaluate(
        (element) => element.scrollWidth <= element.clientWidth,
      ),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
}
