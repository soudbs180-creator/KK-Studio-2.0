import { expect, test, type Locator } from "@playwright/test";
import { createProject, createTask } from "../../src/domain/creationModel";
import { openSeededProject, openSettingsSection } from "./helpers";

async function assertColumns(grid: Locator, columns: number) {
  await expect
    .poll(() =>
      grid.evaluate(
        (node) =>
          getComputedStyle(node).gridTemplateColumns.trim().split(/\s+/).length,
      ),
    )
    .toBe(columns);
  expect(
    await grid.evaluate(
      (node) =>
        node.getBoundingClientRect().right <= innerWidth &&
        node.scrollWidth <= node.clientWidth + 1,
    ),
  ).toBe(true);
}

test("扩展按 Pen 的断点重排同一批卡片，项目库统一导入入口", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await openSeededProject(page);
  await page
    .getByRole("navigation", { name: "主导航" })
    .getByRole("button", { name: "扩展", exact: true })
    .click();
  const skills = page.locator(".skill-record-list").first();
  await expect(skills.locator(".skill-record-row").first()).toBeVisible();
  const names = await skills
    .locator(".skill-card-title-group strong")
    .allTextContents();
  expect(names.length).toBeGreaterThan(0);
  for (const [width, columns] of [
    [1920, 3],
    [1099, 3],
    [768, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await assertColumns(skills, columns);
    expect(
      await skills.locator(".skill-card-title-group strong").allTextContents(),
    ).toEqual(names);
    await page.screenshot({ path: info.outputPath(`skills-${width}.png`) });
  }
  await page.getByRole("button", { name: "浏览模板", exact: true }).click();
  const templates = page.locator(".skill-template-grid");
  const labels = await templates
    .getByRole("button")
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute("aria-label")),
    );
  expect(labels.length).toBeGreaterThanOrEqual(3);
  for (const [width, columns] of [
    [1920, 2],
    [1440, 2],
    [1099, 3],
    [768, 2],
    [390, 1],
    [1920, 2],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await assertColumns(templates, columns);
    expect(
      await templates
        .getByRole("button")
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute("aria-label")),
        ),
    ).toEqual(labels);
    await page.screenshot({ path: info.outputPath(`templates-${width}.png`) });
  }
  await templates.getByRole("button").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  const library = page.locator(".catalog-page-projects");
  for (let index = 0; index < 3; index += 1) {
    await library
      .getByRole("button", { name: "新建项目", exact: true })
      .click();
    await expect(page.getByTestId("infinite-canvas")).toBeVisible();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
  }
  const grid = library.locator(".project-grid").first();
  await expect(grid.locator("[data-project-id]")).toHaveCount(4);
  const projectIds = await grid
    .locator("[data-project-id]")
    .evaluateAll((cards) =>
      cards.map((card) => card.getAttribute("data-project-id")),
    );
  for (const [width, columns] of [
    [1920, 4],
    [1099, 3],
    [768, 2],
    [390, 1],
  ]) {
    await page.setViewportSize({ width, height: 900 });
    await assertColumns(grid, columns);
    expect(
      await grid
        .locator("[data-project-id]")
        .evaluateAll((cards) =>
          cards.map((card) => card.getAttribute("data-project-id")),
        ),
    ).toEqual(projectIds);
    const trigger = library.getByRole("button", {
      name: "导入项目…",
      exact: true,
    });
    await expect(trigger).toHaveCount(1);
    await expect(
      library.getByRole("button", { name: "新建项目", exact: true }),
    ).toHaveCount(1);
    await expect(
      library.getByRole("button", { name: "新建文件夹", exact: true }),
    ).toHaveCount(1);
    await trigger.click();
    const options = library.getByRole("group", { name: "导入方式" });
    await expect(
      options.getByRole("button", { name: "上传文件", exact: true }),
    ).toBeVisible();
    await expect(
      options.getByRole("button", { name: "打开本地项目", exact: true }),
    ).toBeDisabled();
    await expect(
      options.getByRole("button", { name: "导入 MiniMax 导出包" }),
    ).toBeDisabled();
    await page.screenshot({ path: info.outputPath(`projects-${width}.png`) });
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  }
});

for (const width of [1440, 390]) {
  test(`新建记忆保存到所选范围并在刷新后读取，${width}px`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await openSeededProject(page);
    await openSettingsSection(page, "记忆管理");
    await page.getByRole("switch", { name: "记忆服务开关" }).click();
    await page.getByRole("button", { name: "新建记忆", exact: true }).click();
    const modal = page.getByRole("dialog", { name: "新建记忆" });
    const save = modal.getByRole("button", { name: "新建", exact: true });
    await expect(save).toBeDisabled();
    await modal.getByRole("combobox", { name: "作用域" }).click();
    await modal.getByRole("option", { name: "当前项目", exact: true }).click();
    await modal.getByRole("combobox", { name: "类型" }).click();
    await modal.getByRole("option", { name: "习惯", exact: true }).click();
    const value = "优先把画布输出按场景整理";
    await modal.getByLabel("记忆内容").fill(value);
    await expect(modal.getByText(`${value.length} / 200`)).toBeVisible();
    await expect(save).toBeEnabled();
    await page.screenshot({
      path: info.outputPath(`memory-create-${width}.png`),
    });
    await save.click();
    await expect(modal).toHaveCount(0);
    await expect(page.getByText(value, { exact: true })).toBeVisible();
    await expect(page.getByText(/使用习惯 · 手动添加/)).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.locator(".project-library-card").first().click();
    await openSettingsSection(page, "记忆管理");
    await page.getByRole("combobox", { name: "记忆范围", exact: true }).click();
    await page.getByRole("option", { name: "当前项目", exact: true }).click();
    await page.getByText("管理记忆", { exact: true }).click();
    await expect(page.getByText(value, { exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`memory-saved-${width}.png`),
    });
    await page.getByRole("button", { name: "新建记忆", exact: true }).click();
    await modal.getByLabel("记忆内容").fill(value);
    await save.click();
    await expect(modal.getByRole("alert")).toContainText("已有相同的记忆");
    await modal.getByRole("button", { name: "取消", exact: true }).click();
    await expect(page.getByText(value, { exact: true })).toHaveCount(1);
  });
}

test("画布批次和工作台共享筛选任务，未知输出不提供重试", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const task = createTask(
    createProject({
      prompt: "等原请求回执",
      model: "核对样例",
      kind: "image",
      attachments: [],
    }),
  );
  await openSeededProject(page, undefined, [
    {
      ...task,
      id: "needs-receipt",
      status: "unknown",
      outputs: task.outputs?.map((output) => ({
        ...output,
        status: "unknown",
      })),
    },
    { ...task, id: "confirmed", status: "succeeded" },
  ]);
  await page.getByRole("button", { name: "打开任务列表" }).click();
  const panel = page.getByRole("region", { name: "任务列表", exact: true });
  await page.screenshot({ path: info.outputPath("task-popover-1440.png") });
  await panel.getByRole("button", { name: "展开批次列表" }).click();
  await panel.getByRole("button", { name: "异常", exact: true }).click();
  await panel.getByRole("searchbox").fill("needs-receipt");
  await expect(panel.locator(".task-card")).toHaveCount(1);
  await page.screenshot({ path: info.outputPath("task-batch-1440.png") });
  await panel.getByRole("button", { name: "查看任务 needs-receipt" }).click();
  await expect(panel.getByRole("dialog", { name: "任务详情" })).toBeVisible();
  await panel.getByRole("button", { name: "关闭任务详情" }).click();
  await panel.getByRole("button", { name: "打开任务工作台" }).click();
  const workbench = page.getByTestId("task-workbench");
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expect(workbench).toHaveCSS("height", "792px");
  await expect(workbench.locator(".task-workbench-header")).toHaveCSS(
    "height",
    "52px",
  );
  await expect(workbench.getByRole("searchbox")).toHaveValue("needs-receipt");
  await expect(
    workbench.getByRole("combobox", { name: "任务状态" }),
  ).toHaveValue("异常");
  await expect(
    workbench.locator(".task-queue-item[aria-pressed='true']"),
  ).toContainText("状态不明");
  await expect(
    workbench.getByRole("region", { name: "所选输出 · 执行详情" }),
  ).toBeVisible();
  await expect(workbench.locator(".batch-cell.is-unknown")).toContainText(
    "受理状态不明",
  );
  await expect(workbench.getByRole("button", { name: /重试/ })).toHaveCount(0);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await workbench.getByRole("button", { name: "输出 01" }).click();
    await expect(
      workbench.getByRole("heading", { name: "输出 01 · 执行详情" }),
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(`task-workbench-${width}.png`),
    });
  }
  await workbench.getByRole("button", { name: "关闭任务工作台" }).click();
  await page.getByRole("button", { name: "打开任务列表" }).click();
  await expect(panel.getByRole("searchbox")).toHaveValue("needs-receipt");
});
