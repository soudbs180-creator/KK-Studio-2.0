import { expect, test } from "@playwright/test";
import {
  expandSidebar,
  openWorkspace,
  openTaskWorkspace,
  showCanvasNavigation,
} from "./helpers";
import { seedSidebarFixture } from "./sidebar-fixture";

test("project status and task entry do not cover each other", async ({
  page,
}, info) => {
  await openWorkspace(page);
  const status = page.locator(".project-task-status");
  const tasks = page.locator(".task-button");
  await expect(status).toBeVisible();
  await expect(tasks).toBeVisible();
  const a = (await status.boundingBox())!;
  const b = (await tasks.boundingBox())!;
  const overlap =
    Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  await page.screenshot({
    path: info.outputPath("workspace-status.png"),
    animations: "disabled",
  });
  expect(overlap, JSON.stringify({ status: a, tasks: b })).toBe(0);
});

test("background pattern scales smoothly and hides at the 50% floor", async ({
  page,
}, info) => {
  await openWorkspace(page);
  await showCanvasNavigation(page);
  const canvas = page.getByRole("region", { name: "无限画布" });
  await canvas.focus();

  const readPattern = () =>
    canvas.evaluate((el) => {
      const style = getComputedStyle(el);
      const size = style.backgroundSize.split(" ").map(parseFloat);
      return {
        pitch: Math.max(...size),
        width: size[0],
        height: size[1],
        opacity: Number(style.getPropertyValue("--canvas-pattern-opacity")),
        repeat: style.backgroundRepeat,
        image: style.backgroundImage,
      };
    });

  const setZoom = async (percent: number) => {
    await page.getByRole("button", { name: "画布缩放", exact: true }).click();
    await page.getByRole("menuitemradio", { name: `${percent}%` }).click();
    await expect(
      page.getByRole("button", { name: "画布缩放", exact: true }),
    ).toHaveText(`${percent}%`);
  };

  await setZoom(400);
  const max = await readPattern();
  await page.screenshot({
    path: info.outputPath("dots-400.png"),
    animations: "disabled",
  });

  await setZoom(50);
  const min = await readPattern();
  await page.screenshot({
    path: info.outputPath("dots-50.png"),
    animations: "disabled",
  });

  expect(max.opacity, "pattern must be fully opaque at 400%").toBe(1);
  expect(min.opacity, "pattern must read as hidden at the 50% floor").toBe(0);
  expect(max.pitch, "400% must reach the largest pitch").toBeGreaterThan(
    min.pitch,
  );

  // The tile must stay square and repeat so the lattice always covers the
  // viewport: no gaps, no overlap into a solid field.
  expect(min.width, "tile must stay square").toBe(min.height);
  expect(max.width, "tile must stay square").toBe(max.height);
  expect(min.repeat, "pattern must repeat to cover the viewport").toBe(
    "repeat",
  );
  expect(max.repeat, "pattern must repeat to cover the viewport").toBe(
    "repeat",
  );
  expect(min.pitch, "tile must never collapse to zero").toBeGreaterThan(0);
  expect(max.pitch, "tile must never collapse to zero").toBeGreaterThan(0);

  // Interpolation must be continuous: consecutive zoom steps may only move
  // the pitch slightly, never by a visible jump.
  const samples: number[] = [];
  for (const percent of [50, 100, 200, 300, 400]) {
    await setZoom(percent);
    samples.push((await readPattern()).pitch);
  }
  for (let index = 1; index < samples.length; index += 1) {
    expect(
      samples[index],
      `pitch must not jump between step ${index - 1} and ${index}`,
    ).toBeGreaterThan(samples[index - 1]);
  }
  expect(
    new Set(samples).size,
    "each zoom step must produce a distinct pitch",
  ).toBe(samples.length);

  await setZoom(50);
  await page.getByRole("button", { name: "画布背景", exact: true }).click();
  await page.getByRole("button", { name: "网格背景", exact: true }).click();
  const grid = await readPattern();
  await page.screenshot({
    path: info.outputPath("grid-50.png"),
    animations: "disabled",
  });
  expect(grid.opacity, "grid must hide at the 50% floor too").toBe(0);
  expect(grid.repeat, "grid must repeat to cover the viewport").toBe(
    "repeat, repeat",
  );
});

test("collapsing a project group preserves edited folder name", async ({
  page,
}) => {
  await page.goto("/");
  await expandSidebar(page);
  const sidebar = page.getByRole("complementary", { name: "工作台侧栏" });
  await sidebar.getByRole("button", { name: "创建项目文件夹" }).click();
  const group = sidebar.locator(".project-folder-group").first();
  const toggle = group.locator(".folder-heading-toggle");
  await toggle.click({ button: "right" });
  await group.getByRole("menuitem", { name: "改名字", exact: true }).click();
  await group
    .getByLabel("项目文件夹名称", { exact: true })
    .fill("折叠后仍保留的名称");
  await page.keyboard.press("Enter");
  const title = sidebar.locator(".project-groups-title");
  await title.click();
  await expect(title).toHaveAttribute("aria-expanded", "false");
  await expect(
    sidebar.getByRole("button", { name: "折叠后仍保留的名称", exact: true }),
  ).toBeHidden();
  await title.click();
  await expect(
    sidebar.getByRole("button", { name: "折叠后仍保留的名称", exact: true }),
  ).toBeVisible();
});

test("new project folder heading actually toggles its contents", async ({
  page,
}) => {
  await page.goto("/");
  await expandSidebar(page);
  await page
    .getByRole("button", { name: "创建项目文件夹", exact: true })
    .click();
  const toggle = page.getByRole("button", { name: "新建文件夹", exact: true });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".project-folder-empty")).toBeHidden();
  await toggle.click();
  await expect(page.locator(".project-folder-empty")).toBeVisible();
});

test("pressing the canvas add trigger again closes its menu", async ({
  page,
}) => {
  await openWorkspace(page);
  await showCanvasNavigation(page);
  const trigger = page.getByRole("button", { name: "添加资源", exact: true });
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".add-node-menu")).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("dragging from inside a modal to its backdrop does not dismiss it", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  await page
    .getByRole("button", { name: "打开完整资产管理", exact: true })
    .click();
  await page.getByRole("tab", { name: "资产", exact: true }).click();
  const trigger = page
    .getByTestId("asset-panel")
    .getByRole("button", { name: "创建主体", exact: true });
  await trigger.click();
  const modal = page.getByRole("dialog", { name: "创建主体", exact: true });
  const box = (await modal.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 25);
  await page.mouse.down();
  await page.mouse.move(3, 3, { steps: 10 });
  await page.mouse.up();
  await expect(modal).toBeVisible();
  await page.mouse.click(3, 3);
  await expect(modal).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("task details close before their parent and restore the task card focus", async ({
  page,
}) => {
  await openTaskWorkspace(page);
  await page.getByRole("button", { name: "打开任务列表", exact: true }).click();
  const card = page.getByRole("button", {
    name: "查看任务 task-panel-paused",
    exact: true,
  });
  await card.click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("dialog", { name: "任务详情", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "任务列表", exact: true }),
  ).toBeVisible();
  await expect(card).toBeFocused();
  await card.click();
  await page.getByRole("button", { name: "关闭任务详情", exact: true }).click();
  await expect(card).toBeFocused();
  await expect(
    page.getByRole("dialog", { name: "任务详情", exact: true }),
  ).toHaveCount(0);
});

test("a canvas-positioned add menu closes on another blank canvas click", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.mouse.dblclick(580, 850);
  await expect(page.locator(".add-node-menu")).toBeVisible();
  await page.mouse.click(1000, 850);
  await expect(page.locator(".add-node-menu")).toHaveCount(0);
});

test("responsive sidebar collapse clears hidden project menus without losing row state", async ({
  page,
}) => {
  await seedSidebarFixture(page);
  await page
    .getByRole("button", { name: "更多项目设置", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("menu", { name: "项目设置", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  // Wait for the narrow state to render before simulating the return to desktop.
  await expect(page.locator(".sidebar")).toHaveClass(/is-collapsed/);
  await expect(
    page.getByRole("menu", { name: "项目设置", exact: true }),
  ).toHaveCount(0);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(
    page.getByRole("menu", { name: "项目设置", exact: true }),
  ).toHaveCount(0);
});

test("canvas prompt expansion and conversation folding retain the draft and selected node", async ({
  page,
}) => {
  await openWorkspace(page);
  const node = page.getByTestId("canvas-node-image");
  await node.focus();
  await page.keyboard.press("Enter");
  const prompt = page.getByLabel("图片提示词", { exact: true });
  await prompt.fill("展开收起后仍保留的画布草稿");
  const position = await node.getAttribute("style");
  await page.getByRole("button", { name: "展开提示词", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "收起提示词", exact: true }),
  ).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("button", { name: "收起提示词", exact: true }).click();
  await page.getByRole("button", { name: "收起对话", exact: true }).click();
  await page.getByRole("button", { name: "打开对话", exact: true }).click();
  await expect(prompt).toHaveValue("展开收起后仍保留的画布草稿");
  await expect(node).toHaveAttribute("style", position!);
});
