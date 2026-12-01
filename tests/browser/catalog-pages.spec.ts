import { selectHomeConversation, touchTest } from "./helpers";
import { expect, test } from "@playwright/test";
import { expandSidebar, openSettingsSection } from "./helpers";
import { seedSidebarFixture } from "./sidebar-fixture";
import {
  CREATION_STORAGE_KEY,
  type CreationSnapshot,
} from "../../src/features/creation/model";

test("桌面首页上新入口打开真实页面并保留创作草稿", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  const updates = page.getByRole("region", { name: "上新速递" });
  await expect(updates).toBeVisible({ timeout: 3000 });
  await expect(updates.locator("img")).toHaveCount(3);
  await expect
    .poll(() =>
      updates
        .locator("img")
        .evaluateAll((images) =>
          images.every((image) => (image as HTMLImageElement).naturalWidth > 0),
        ),
    )
    .toBe(true);
  await page.screenshot({ path: info.outputPath("desktop-home.png") });
  const prompt = page.getByRole("textbox", { name: "创作提示词" });
  await prompt.fill("保留这段草稿");
  const settings = page.getByRole("region", { name: "设置", exact: true });

  await updates.getByRole("button", { name: /查看全部更新/ }).click();
  await expect(
    settings.getByRole("region", { name: "软件更新" }),
  ).toBeVisible();
  await settings.getByRole("button", { name: "返回工作区" }).click();

  await updates.getByRole("button", { name: /工作流精选/ }).click();
  const workflows = settings.getByText(/^ComfyUI 工作流 ·/);
  await expect(workflows).toBeVisible();
  await workflows.click();
  await expect(settings.getByText("暂无已保存工作流。")).toBeVisible();
  await settings.getByRole("button", { name: "返回工作区" }).click();

  await updates.getByRole("button", { name: /视频创作/ }).click();
  await expect(prompt).toBeFocused();
  await expect(prompt).toHaveValue("保留这段草稿");
  await expect(page.getByRole("button", { name: "视频参数" })).toBeVisible();
  await updates.getByRole("button", { name: /图片创作/ }).click();
  await expect(prompt).toBeFocused();
  await expect(prompt).toHaveValue("保留这段草稿");
  await expect(page.getByRole("button", { name: "视频参数" })).toHaveCount(0);
  await page.getByRole("button", { name: /自适应 · 1K · 最小/ }).click();
  await expect(page.getByRole("dialog", { name: "图片参数" })).toBeVisible();
});

test("最近创作沿用项目内容、更新时间和真实 ID，刷新不改项目", async ({
  page,
}) => {
  const read = () =>
    page.evaluate(
      (key) =>
        JSON.parse(localStorage.getItem(key) || "{}") as CreationSnapshot,
      CREATION_STORAGE_KEY,
    );
  await seedSidebarFixture(page, true);
  // Resolve the shared fixture's image dimensions before taking the baseline.
  await page.locator(".project-link").filter({ hasText: "KK工作流" }).click();
  await expect
    .poll(async () => {
      const project = (await read()).projects.find(
        (p) => p.name === "KK工作流",
      );
      return [project?.items[0].mediaWidth, project?.items[0].mediaHeight];
    })
    .toEqual([1672, 941]);
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await page.getByRole("button", { name: "开始创作", exact: true }).click();
  const cards = page.locator(".start-recent-card");
  await expect(cards).toHaveCount(3);
  await expect.poll(async () => (await read()).projects.length).toBe(3);
  const before = await read();
  const active = before.projects
    .filter((project) => project.trashedAt === undefined)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  await expect(page.locator(".start-recent-all")).toContainText("全部项目 (3)");
  await expect(page.locator(".start-recent-thumb-image img")).toHaveAttribute(
    "src",
    "/fixtures/demo/blue-hour.png",
  );
  await expect(page.locator(".start-recent-thumb-chat .ui-icon")).toHaveCount(
    1,
  );
  await expect(page.locator(".start-recent-thumb-color")).toHaveCount(1);
  for (const [index, project] of active.entries()) {
    const card = cards.nth(index);
    await expect(card).toHaveAttribute("data-project-id", project.id);
    await expect(card.locator(".start-recent-summary")).toContainText(
      `${project.items.length} 节点`,
    );
    await expect(card.locator("time")).toHaveAttribute(
      "datetime",
      new Date(project.updatedAt).toISOString(),
    );
  }
  await expect(page.locator(".start-recent-section")).not.toContainText(
    "自动保存",
  );
  const image = active.find((project) => project.name === "KK工作流")!;
  await page
    .locator(`.start-recent-card[data-project-id="${image.id}"]`)
    .focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  await expect(page.locator(".canvas-node")).toHaveCount(image.items.length);
  await expect.poll(async () => (await read()).activeProjectId).toBe(image.id);
  await page.reload();
  await page.getByRole("button", { name: "开始创作", exact: true }).click();
  await expect(cards).toHaveCount(3);
  const after = await read();
  expect(
    after.projects.map((p) => [p.id, p.updatedAt, p.items.length]),
  ).toEqual(before.projects.map((p) => [p.id, p.updatedAt, p.items.length]));
});

test("新对话的三个起步操作依次追加到当前草稿", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  const draft = page.getByRole("textbox", { name: "对话内容" });
  await draft.fill("保留已有文字");
  let expected = "保留已有文字";
  for (const name of [
    "整理思路，制定创作计划",
    "根据参考素材制作一张海报",
    "继续上次任务",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    expected += "\n\n" + name;
    await expect(draft).toHaveValue(expected);
    await expect(draft).toBeFocused();
  }
  await expect(
    page.getByRole("combobox", { name: "引用画布图片" }),
  ).toHaveCount(0);
});

test("Pen首页品牌和场景跨断点保持字号、内距与选中行为", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const brand = page.locator(".start-brand");
  const pills = page
    .getByRole("group", { name: "高频创作场景预设" })
    .getByRole("button");
  await expect(brand).toHaveAttribute("data-pencil-node", "cOnNm");
  await expect(pills).toHaveCount(5);
  for (const width of [1440, 1099, 1088, 1087]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(brand).toHaveCSS("gap", "6px");
    await expect(brand.locator('[data-brand-logo="hero"]')).toHaveCSS(
      "height",
      "40px",
    );
    await expect(brand.locator("h1")).toHaveCSS("font-size", "32px");
    await expect(brand.locator("h1")).toHaveCSS("line-height", "46px");
    await expect(brand.locator("h1")).toHaveCSS("font-weight", "700");
    await expect(brand.locator("p")).toHaveCSS("font-size", "14px");
    await expect(brand.locator("p")).toHaveCSS("line-height", "20px");
    expect((await brand.boundingBox())!.height).toBe(118);
    for (const density of ["comfortable", "compact"]) {
      // Exercise the CSS density contract; the app has no density settings UI.
      await page.evaluate((value) => {
        document.documentElement.dataset.density = value;
      }, density);
      for (const pill of await pills.all()) {
        await expect(pill).toHaveCSS("height", "32px");
        await expect(pill).toHaveCSS("padding-left", "14px");
        await expect(pill).toHaveCSS("padding-right", "14px");
        await expect(pill).toHaveCSS("font-size", "12px");
        await expect(pill).toHaveCSS("line-height", "17px");
        expect(
          await pill.evaluate((element) => {
            const rect = element.getBoundingClientRect();
            const first = element.firstElementChild!.getBoundingClientRect();
            const last = element.lastElementChild!.getBoundingClientRect();
            return [first.left - rect.left, rect.right - last.right];
          }),
        ).toEqual([14, 14]);
      }
    }
  }
  await pills.nth(0).click();
  await expect(pills.nth(0)).toHaveAttribute("aria-pressed", "true");
  await expect(pills.nth(0)).toHaveCSS("font-weight", "600");
  await expect(pills.nth(1)).toHaveCSS("font-weight", "500");
  await pills.nth(1).hover();
  await expect(pills.nth(1)).toHaveCSS("box-shadow", /1px inset/);
  await page.mouse.move(0, 0);
  const unselected = await pills
    .nth(1)
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  await expect(pills.nth(0)).not.toHaveCSS("background-color", unselected);
  await expect(page.getByLabel("创作提示词", { exact: true })).toHaveValue(
    /雨夜霓虹街巷连续追逐分镜/,
  );
  await page.keyboard.press("Tab");
  await expect(pills.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(pills.nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("创作提示词", { exact: true })).toHaveValue(
    /奢华暗调香水商业主视觉/,
  );
  await expect
    .poll(() =>
      page.evaluate(
        (key) =>
          JSON.parse(localStorage.getItem(key) || "{}").homeDraft?.prompt,
        CREATION_STORAGE_KEY,
      ),
    )
    .toContain("奢华暗调香水商业主视觉");
  await page.reload();
  await expect(page.getByLabel("创作提示词", { exact: true })).toHaveValue(
    /奢华暗调香水商业主视觉/,
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(brand.locator("h1")).toHaveCSS("font-size", "24px");
  await expect(brand.locator("h1")).toHaveCSS("line-height", "36px");
  await expect(brand.locator('[data-brand-logo="hero"]')).toBeHidden();
  await expect(brand.locator(".start-brand-compact-copy")).toBeVisible();
  await expect(pills.first()).toBeHidden();
});

touchTest.describe("场景触控", () => {
  touchTest.use({ deviceScaleFactor: 1.5 });
  touchTest(
    "场景胶囊保留32视觉高度与44触控命中，换行不侵入相邻项",
    async ({ page }) => {
      for (const width of [1099, 768]) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/");
        const pills = page.locator(".start-scenario-pill");
        await expect(pills).toHaveCount(5);
        for (const pill of await pills.all()) {
          await pill.scrollIntoViewIfNeeded();
          expect((await pill.boundingBox())!.height).toBe(32);
          expect(
            await pill.evaluate((element) => {
              const rect = element.getBoundingClientRect();
              const x = rect.x + rect.width / 2;
              const y = rect.y + rect.height / 2;
              return [-21.5, -21, 0, 21, 21.5].every((offset) =>
                element.contains(document.elementFromPoint(x, y + offset)),
              );
            }),
          ).toBe(true);
        }
        await pills.nth(4).click();
        await expect(pills.nth(4)).toHaveAttribute("aria-pressed", "true");
        await expect(
          page.getByLabel("创作提示词", { exact: true }),
        ).toHaveValue(/二次元机能风女主角设定套图/);
      }
    },
  );
});

test("开始创作首页、目录页和项目行操作保持真实状态", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("region", { name: "开始创作" })).toBeVisible();
  await expect(page.locator(".start-recent-section")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "无限画布" })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "开始创作", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "项目库", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".project-library-card")).toHaveCount(0);
  await expect(
    page.getByText("还没有本地项目", { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "新建项目", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "查看教程", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "项目库使用教程" }),
  ).toBeVisible();
  await expect(
    page.getByText("上传的文件保存在本机，点击文件名可下载原件。"),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "项目库使用教程" }),
  ).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "本地项目" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "扩展", exact: true }),
  ).toBeVisible();
  await openSettingsSection(page, "模型接入");
  await page.getByRole("tab", { name: "本地模型", exact: true }).click();
  await expect(
    page.getByText("ComfyUI 工作流 · 0 个", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();

  await expandSidebar(page);
  await page.getByRole("button", { name: "创建项目文件夹" }).click();
  const group = page.locator(".project-folder-group").first();
  const toggle = group.locator(".folder-heading-toggle");
  await toggle.click({ button: "right" });
  await group.getByRole("menuitem", { name: "置顶文件夹" }).click();
  await expect(group).toHaveClass(/is-pinned/);
  await toggle.click({ button: "right" });
  await expect(
    group.getByRole("menuitem", { name: "取消置顶文件夹" }),
  ).toBeVisible();
  await expect(group.getByRole("menu", { name: "项目组设置" })).toBeVisible();
  await group.getByRole("menuitem", { name: "改名字" }).click();
  await expect(
    group.getByRole("textbox", { name: "项目文件夹名称" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  await expect(page.locator(".canvas-node")).toHaveCount(0);
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await expect(page.locator(".project-library-card")).toHaveCount(1);
  await expect(page.locator(".project-library-card")).toContainText("0 节点");
});

test("Pen 项目库跨五个断点，搜索定位到同一持久化项目", async ({
  page,
}, info) => {
  const projectLibrary = () =>
    page.getByRole("button", { name: "项目库", exact: true });
  await page.goto("/");
  await projectLibrary().click();
  const create = page.getByRole("button", { name: "新建项目", exact: true });
  const cards = page.locator(".project-library-card");
  for (let i = 0; i < 4; i++) {
    await create.click();
    await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
    await projectLibrary().click();
    await expect(cards).toHaveCount(i + 1);
  }
  const ids = await cards.evaluateAll((items) =>
    items.map((item) => item.getAttribute("data-project-id")),
  );
  expect(new Set(ids).size).toBe(4);
  for (const [width, columns] of [
    [1920, 4],
    [1440, 4],
    [1099, 3],
    [768, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await expect(cards).toHaveCount(4);
    expect(
      await cards.evaluateAll((items) => {
        const top = items[0].getBoundingClientRect().top;
        return items.filter(
          (item) => Math.abs(item.getBoundingClientRect().top - top) < 2,
        ).length;
      }),
    ).toBe(columns);
    expect(
      await cards.evaluateAll((items) =>
        items.map((item) => item.getAttribute("data-project-id")),
      ),
    ).toEqual(ids);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (width === 1440 || width === 390)
      await page.screenshot({
        path: info.outputPath(`04-projects-${width}.png`),
        animations: "disabled",
      });
  }
  await cards
    .first()
    .getByRole("button", { name: /^打开编辑/ })
    .click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  const catalog = page.getByTestId("catalog-panel");
  const search = catalog.getByRole("textbox", { name: "搜索内容" });
  await search.fill("不存在的项目");
  await expect(
    catalog.getByText("没有找到结果", { exact: true }),
  ).toBeVisible();
  await search.fill("未命名项目");
  await catalog.getByRole("tab", { name: "项目", exact: true }).click();
  await expect(catalog.locator(".catalog-result")).toHaveCount(4);
  await expect(search).toHaveValue("未命名项目");
  await page.screenshot({
    path: info.outputPath("04-global-search.png"),
    animations: "disabled",
  });
  await search.press("ArrowDown");
  await expect(catalog.locator(".catalog-result").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(catalog).toHaveCount(0);
  await page.reload();
  await projectLibrary().click();
  await expect(cards).toHaveCount(4);
});

test("开始创作的 Skill 选项卡与 Skill 目录页保持职责分离", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "精选技能", exact: true }).click();
  await expect(page.getByRole("region", { name: "开始创作" })).toBeVisible();
  await expect(page.getByText("从精选技能开始", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "扩展", exact: true }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "浏览技能", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "扩展", exact: true }),
  ).toBeVisible();
});

test("开始创作首次打开即可选择内置 Skill", async ({ page }) => {
  await page.goto("/");
  await selectHomeConversation(page);
  await page
    .getByRole("region", { name: "开始创作" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const menu = page.getByRole("menu", { name: "扩展" });
  await menu.getByRole("tab", { name: "Skill", exact: true }).click();
  await expect(
    menu.getByRole("menuitem", { name: "镜头规划助手", exact: true }),
  ).toBeVisible();
});

test("首页扩展菜单的选中态和动作项遵守层级圆角", async ({ page }) => {
  await page.goto("/");
  await selectHomeConversation(page);
  await page
    .getByRole("region", { name: "开始创作" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const menu = page.getByRole("menu", { name: "扩展" });
  const skillTab = menu.getByRole("tab", { name: "Skill", exact: true });
  await expect(skillTab).toHaveAttribute("aria-selected", "true");
  expect(
    await skillTab.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).not.toBe("rgba(0, 0, 0, 0)");
  await expect(
    menu.getByRole("menuitem", { name: "浏览 Skill 目录", exact: true }),
  ).toHaveCSS("border-radius", "8px");
});

test("首页默认账号生图可提交，不显示无关的 API 缺配置原因", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("创作提示词", { exact: true }).fill("测试首页状态");
  await expect(
    page.getByRole("button", { name: "模型", exact: true }),
  ).toContainText("Codex 内置生图");
  await expect(
    page.getByRole("button", { name: "开始创建项目", exact: true }),
  ).toBeEnabled();
  await expect(page.locator(".start-composer-feedback")).toHaveCount(0);
  await expect(page.locator(".start-status")).toHaveCount(0);
});

test("首页默认账号模型入口文案不会被截断", async ({ page }) => {
  await page.goto("/");
  const button = page.locator(".start-model-picker .start-tool-button");
  const label = button.locator("span:not(.ui-icon)");
  await expect(label).toHaveText("Codex 内置生图");
  expect(
    await label.evaluate(
      (element) => element.scrollWidth <= element.clientWidth,
    ),
  ).toBe(true);
});

test("窄屏首页模型入口保留可读的紧凑标签", async ({ page }) => {
  for (const width of [390, 834]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/");
    const label = page.locator(
      ".start-model-picker .start-tool-button > span:not(.ui-icon)",
    );
    await expect(label).toHaveCSS("font-size", "12px");
    await expect(label).toHaveCSS("text-overflow", "ellipsis");
    await expect(label.locator("..")).toHaveAttribute(
      "title",
      "Codex 内置生图",
    );
    expect(
      await label.evaluate((element) => element.clientWidth),
    ).toBeGreaterThanOrEqual(24);
  }
});

test("首页扩展菜单邻近触发器并避开发现区标签", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await selectHomeConversation(page);
  await page
    .getByRole("region", { name: "开始创作", exact: true })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const menu = page.getByRole("menu", { name: "扩展" });
  const menuBox = await menu.boundingBox();
  const triggerBox = await page
    .getByRole("region", { name: "开始创作", exact: true })
    .getByRole("button", { name: "扩展", exact: true })
    .boundingBox();
  const tabsBox = await page.locator(".start-tabs").boundingBox();
  expect(menuBox).not.toBeNull();
  expect(triggerBox).not.toBeNull();
  expect(tabsBox).not.toBeNull();
  const gap = Math.min(
    Math.abs(menuBox!.y - triggerBox!.y - triggerBox!.height),
    Math.abs(triggerBox!.y - menuBox!.y - menuBox!.height),
  );
  expect(gap).toBeGreaterThanOrEqual(4);
  expect(gap).toBeLessThanOrEqual(12);
  expect(menuBox!.y + menuBox!.height).toBeLessThanOrEqual(tabsBox!.y);
});

test("首页滚动后菜单仍保持可见和可操作", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  await selectHomeConversation(page);
  const home = page.locator(".start-page");
  await home.evaluate((element) => {
    element.scrollTop = 280;
  });
  await expect
    .poll(() => home.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);

  const composer = page.locator(".start-composer");
  for (const triggerName of ["模型", "扩展", "当前模式：自动"]) {
    await composer
      .getByRole("button", { name: triggerName, exact: true })
      .click();
    const menu = composer.locator('[role="menu"], [role="dialog"]').last();
    await expect(menu).toBeVisible();
    const box = await menu.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(24);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(720);
    await page.keyboard.press("Escape");
  }
});

test("窄屏首页扩展菜单从停靠区打开，底栏保持可用", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto("/");
  await selectHomeConversation(page);
  await page
    .getByRole("region", { name: "开始创作", exact: true })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const menu = page.getByRole("menu", { name: "扩展" });
  await expect(menu).toBeInViewport({ ratio: 1 });
  const menuBox = (await menu.boundingBox())!;
  const navBox = (await page.locator(".compact-navigation").boundingBox())!;
  expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(navBox.y);
  await menu.getByRole("tab", { name: "MCP", exact: true }).click();
  await expect(
    menu.getByRole("menuitem", { name: "管理 MCP 工具" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

test("首页筛选无匹配项时显示真实空态并可返回精选", async ({ page }) => {
  await page.goto("/");
  const discovery = page.locator(".start-discovery");
  await expect(discovery.locator(".start-chip-row button")).toHaveText([
    "精选",
    "品牌广告",
    "产品视觉",
    "影视分镜",
    "二次元 PV",
  ]);
  const cards = discovery.locator(".start-inspiration-card");
  await discovery
    .getByRole("button", { name: "产品视觉", exact: true })
    .click();
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("产品视觉 · 16:9 · 2K");
  await expect(cards.first()).toContainText("同款创作");
  await discovery
    .getByRole("button", { name: "二次元 PV", exact: true })
    .click();
  await expect(cards).toHaveCount(0);
  await expect(
    discovery.getByRole("status").filter({ hasText: "暂时没有精选灵感" }),
  ).toBeVisible();
  await discovery
    .getByRole("button", { name: "返回精选", exact: true })
    .click();
  await expect(cards).toHaveCount(4);
});

test("Pen 窄屏首页聚焦输入和单列灵感卡，页面无横向溢出", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  const chipRow = page.locator(".start-chip-row");
  await expect(chipRow).toBeHidden();
  await expect(page.getByLabel("创作提示词", { exact: true })).toBeVisible();
  const cards = page.locator(".start-inspiration-card");
  await expect(cards).toHaveCount(4);
  const boxes = await cards.evaluateAll((items) =>
    items.map((item) => {
      const box = item.getBoundingClientRect();
      return { x: box.x, y: box.y, right: box.right };
    }),
  );
  expect(new Set(boxes.map((box) => box.x)).size).toBe(1);
  expect(new Set(boxes.map((box) => box.y)).size).toBe(4);
  expect(Math.max(...boxes.map((box) => box.right))).toBeLessThanOrEqual(320);
});

test("窄屏首页发现区滚动后能到达最后一张灵感卡片", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.goto("/");
  const home = page.locator(".start-page");
  const before = await home.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
  }));
  expect(before.scrollHeight).toBeGreaterThan(before.clientHeight);
  await home.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect
    .poll(() => home.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0);
  const lastCard = page.locator(".start-inspiration-card").last();
  const lastCardBox = await lastCard.boundingBox();
  const homeBox = await home.boundingBox();
  expect(lastCardBox).not.toBeNull();
  expect(homeBox).not.toBeNull();
  expect(lastCardBox!.y + lastCardBox!.height).toBeLessThanOrEqual(
    homeBox!.y + homeBox!.height,
  );
});

test("Pen 首页灵感卡片保留 176 高的媒体裁切区", async ({ page }) => {
  for (const width of [390, 768, 1280]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/");
    const covers = page.locator(".start-inspiration-card img");
    await expect(covers).toHaveCount(4);
    for (const cover of await covers.all()) {
      await expect(cover).toHaveCSS("height", "176px");
      await expect(cover).toHaveCSS("object-fit", "cover");
    }
  }
});

test("首页发现 tabs 与 panel 语义关联并支持方向键切换", async ({ page }) => {
  await page.goto("/");
  const tabs = page.getByRole("tablist", { name: "开始创作内容" });
  const inspiration = tabs.getByRole("tab", { name: "创作灵感", exact: true });
  const skill = tabs.getByRole("tab", { name: "精选技能", exact: true });
  await expect(inspiration).toHaveAttribute(
    "aria-controls",
    "start-panel-inspiration",
  );
  await expect(skill).toHaveAttribute("aria-controls", "start-panel-skill");
  await inspiration.focus();
  await inspiration.press("ArrowRight");
  await expect(skill).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#start-panel-skill")).toBeVisible();
  await skill.press("ArrowLeft");
  await expect(inspiration).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#start-panel-inspiration")).toBeVisible();
  await inspiration.press("ArrowLeft");
  await expect(skill).toHaveAttribute("aria-selected", "true");
  await expect(skill).toBeFocused();
  await skill.press("ArrowRight");
  await expect(inspiration).toHaveAttribute("aria-selected", "true");
  await expect(inspiration).toBeFocused();
  await inspiration.press("End");
  await expect(skill).toHaveAttribute("aria-selected", "true");
  await expect(skill).toBeFocused();
  await skill.press("Home");
  await expect(inspiration).toHaveAttribute("aria-selected", "true");
  await expect(inspiration).toBeFocused();
});

test("首页灵感卡片悬停和焦点状态保持可见层级", async ({ page }) => {
  await page.goto("/");
  const card = page.locator(".start-inspiration-card").first();
  await card.hover();
  await expect(card).not.toHaveCSS("box-shadow", "none");
  await card.focus();
  await expect(card).not.toHaveCSS("box-shadow", "none");
});

test("首页卡片写入提示词时不重复显示模板状态", async ({ page }) => {
  await page.goto("/");
  await page.locator(".start-inspiration-card").first().click();
  await expect(page.getByLabel("创作提示词", { exact: true })).not.toHaveValue(
    "",
  );
  await expect(page.locator(".start-status")).toHaveCount(0);
  await expect(page.locator(".start-composer-feedback")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "模型", exact: true }),
  ).toContainText("Codex 内置生图");
  await expect(
    page.getByRole("button", { name: "开始创建项目", exact: true }),
  ).toBeEnabled();
});

test("首页工具栏的操作项保持在各自分组边界内", async ({ page }) => {
  await page.goto("/");
  const bounds = await page.evaluate(() => {
    const rect = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector);
      if (!element) throw new Error(`Missing ${selector}`);
      const box = element.getBoundingClientRect();
      return { left: box.left, right: box.right };
    };
    return {
      leftGroup: rect(".start-footer-left"),
      leftContent: rect(".start-skill-divider"),
      rightGroup: rect(".start-footer-right"),
      rightContent: rect(".start-submit-button"),
    };
  });
  expect(bounds.leftContent.right).toBeLessThanOrEqual(bounds.leftGroup.right);
  expect(bounds.rightContent.right).toBeLessThanOrEqual(
    bounds.rightGroup.right,
  );
});

test("桌面首页输入框默认宽高对齐当前 Pen，保留自然增长", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const composer = page.locator('.start-composer[data-pencil-node="na0X3"]');
  await expect(composer).toBeVisible();
  expect(await composer.boundingBox()).toMatchObject({
    width: 760,
    height: 140,
  });
  await expect(composer.getByRole("textbox", { name: "创作提示词" })).toHaveCSS(
    "height",
    "64px",
  );
});

test("首页窄屏工具栏保持在 composer 卡片内", async ({ page }) => {
  for (const width of [360, 390, 768]) {
    await page.setViewportSize({ width, height: 720 });
    await page.goto("/");
    const bounds = await page.locator(".start-composer").evaluate((form) => {
      const card = form.getBoundingClientRect();
      const footer = form.querySelector<HTMLElement>(".start-composer-footer")!;
      const actions = Array.from(
        form.querySelectorAll<HTMLElement>(".start-composer-footer button"),
      )
        .filter((button) => button.getClientRects().length > 0)
        .map((button) => {
          const box = button.getBoundingClientRect();
          return { left: box.left, right: box.right };
        });
      const footerBox = footer.getBoundingClientRect();
      return {
        card: { left: card.left, right: card.right },
        footer: { left: footerBox.left, right: footerBox.right },
        actions,
      };
    });
    expect(bounds.footer.left).toBeGreaterThanOrEqual(bounds.card.left);
    expect(bounds.footer.right).toBeLessThanOrEqual(bounds.card.right);
    for (const action of bounds.actions) {
      expect(action.left).toBeGreaterThanOrEqual(bounds.card.left);
      expect(action.right).toBeLessThanOrEqual(bounds.card.right);
    }
  }
});

test("开始创作页的扩展入口打开插件设置分类而不是 Skill 页面", async ({
  page,
}) => {
  await page.goto("/");
  await selectHomeConversation(page);
  await page
    .getByRole("region", { name: "开始创作" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const menu = page.getByRole("menu", { name: "扩展" });
  await menu.getByRole("tab", { name: "MCP", exact: true }).click();
  await menu.getByRole("menuitem", { name: "管理画布插件" }).click();
  await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "设置分类" }).getByRole("button", {
      name: "扩展与工具",
      exact: true,
    }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page
      .getByRole("navigation", { name: "设置分类" })
      .locator('[aria-current="page"]'),
  ).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "已安装插件", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "MCP 服务", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "扩展", exact: true }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page
    .getByRole("button", { name: "项目库", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  await page
    .locator(".conversation-panel")
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  await page
    .getByRole("menu", { name: "扩展" })
    .getByRole("tab", { name: "MCP", exact: true })
    .click();
  await page
    .getByRole("menu", { name: "扩展" })
    .getByRole("menuitem", {
      name: "管理画布插件",
    })
    .click();
  await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "设置分类" }).getByRole("button", {
      name: "扩展与工具",
      exact: true,
    }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    page
      .getByRole("navigation", { name: "设置分类" })
      .locator('[aria-current="page"]'),
  ).toHaveCount(1);
  await expect(
    page.getByRole("heading", { name: "已安装插件", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "MCP 服务", exact: true }),
  ).toHaveCount(0);
});

test("开始创作与工作台的模型入口都定位到模型接入设置", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu")
    .getByRole("button", { name: /模型接入/ })
    .click();
  await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "设置分类" })
      .getByRole("button", { name: "模型接入", exact: true }),
  ).toHaveAttribute("aria-current", "page");

  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page
    .getByRole("button", { name: "项目库", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  await page.getByRole("button", { name: "模型", exact: true }).click();
  await page
    .getByRole("menu")
    .getByRole("tab", { name: "对话 / 推理", exact: true })
    .click();
  await expect(page.getByRole("menu")).toContainText("Codex");
  await page
    .getByRole("menu")
    .getByRole("button", { name: /模型接入/ })
    .click();
  await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "设置分类" })
      .getByRole("button", { name: "模型接入", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("扩展页面状态说明不覆盖副标题", async ({ page }) => {
  await page.goto("/");
  for (const name of ["扩展"]) {
    await page
      .getByRole("navigation", { name: "主导航" })
      .getByRole("button", { name, exact: true })
      .click();
    if (name === "扩展") {
      const row = page.locator(".skill-record-row").first();
      await row.locator("summary").click();
      await row.getByRole("button", { name: "停用", exact: true }).click();
    }
    const header = page.locator(".catalog-page-header");
    const subtitle = header.locator("p");
    const status = page.locator(".catalog-page-status").first();
    const subtitleBox = await subtitle.boundingBox();
    const statusBox = await status.boundingBox();
    expect(subtitleBox).not.toBeNull();
    expect(statusBox).not.toBeNull();
    expect(statusBox!.y).toBeGreaterThanOrEqual(
      subtitleBox!.y + subtitleBox!.height,
    );
  }
});

test("Skill 与工作流卡片保持当前页面并反馈本地预览状态", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "扩展", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("镜头规划助手", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "应用到草稿", exact: true })
    .first()
    .click();
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "开始创作", exact: true })
    .click();
  await expect(page.getByLabel("创作提示词")).toHaveValue(
    /\[Skill: 镜头规划助手\]/,
  );
  await expect(
    page.getByRole("heading", { name: "KK Design", exact: true }),
  ).toBeVisible();

  await openSettingsSection(page, "模型接入");
  await page.getByRole("tab", { name: "本地模型", exact: true }).click();
  await page.getByText("ComfyUI 工作流 · 0 个", { exact: true }).click();
  await page.locator('.settings-disclosure input[type="file"]').setInputFiles({
    name: "我的 ComfyUI 工作流.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ "1": { class_type: "SaveImage", inputs: {} } }),
    ),
  });
  await expect(
    page.getByText("我的 ComfyUI 工作流", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "画布运行指引", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "添加资源 → ComfyUI 工作流" }),
  ).toBeVisible();
});

test("项目区支持筛选、排序和创建文件夹入口", async ({ page }, info) => {
  await page.goto("/");
  await expandSidebar(page);
  const sidebar = page.locator(".sidebar");
  await sidebar.getByRole("button", { name: "创建未分组项目" }).click();
  await sidebar.getByRole("textbox", { name: "项目名称" }).fill("过滤项目");
  await sidebar.getByRole("textbox", { name: "项目名称" }).press("Enter");
  await sidebar.getByRole("button", { name: "项目显示与排序" }).click();
  const menu = sidebar.getByRole("menu", { name: "项目显示与排序" });
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitemradio", { name: "仅显示未分组" }).click();
  await expect(menu).toHaveCount(0);
  await expect(sidebar.locator(".project-entry:visible")).toHaveCount(1);
  await sidebar.getByRole("button", { name: "项目显示与排序" }).click();
  await sidebar
    .getByRole("menu", { name: "项目显示与排序" })
    .getByRole("menuitemradio", { name: "任务状态优先" })
    .click();
  await sidebar.getByRole("button", { name: "项目显示与排序" }).click();
  await expect(
    sidebar
      .getByRole("menu", { name: "项目显示与排序" })
      .getByRole("menuitemradio", { name: "任务状态优先" }),
  ).toHaveAttribute("aria-checked", "true");
  await sidebar.getByRole("button", { name: "项目显示与排序" }).click();
  await sidebar.getByRole("button", { name: "创建项目文件夹" }).click();
  await expect(sidebar.getByText("新建文件夹", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await expect(page.locator(".project-library-action").first()).toBeVisible();
  await page.getByRole("button", { name: "导入项目…", exact: true }).click();
  const importOptions = page.getByRole("group", { name: "导入方式" });
  await page.mouse.move(0, 0);
  for (const [mode, surface] of [
    ["dark", "rgb(20, 20, 22)"],
    ["light", "rgb(244, 245, 247)"],
  ]) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      mode,
    );
    await expect(importOptions).toHaveCSS("background-color", surface);
    await expect(
      importOptions.getByRole("button", { name: "上传文件" }),
    ).toHaveCSS("background-color", surface);
    await page.screenshot({
      path: info.outputPath(`project-import-${mode}.png`),
    });
  }
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "上传文件", exact: true }).click();
  const original = Buffer.from([0, 255, 13, 10, 42]);
  await (
    await chooser
  ).setFiles({
    name: "分镜原件.bin",
    mimeType: "application/octet-stream",
    buffer: original,
  });
  const file = page.getByRole("button", { name: "下载 分镜原件.bin" });
  await expect(file).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  const result = page.waitForEvent("download");
  await file.click();
  const stream = await (await result).createReadStream();
  const bytes = [];
  for await (const chunk of stream!) bytes.push(chunk);
  expect(Buffer.concat(bytes)).toEqual(original);
});
