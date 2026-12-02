import { expect, test } from "@playwright/test";
import { openWorkspace, openSeededProject } from "./helpers";
import { createProject, createTask } from "../../src/domain/creationModel";

test("长任务列表逐页查看，搜索和状态筛选重置页码", async ({ page }) => {
  const project = createProject({
    prompt: "历史任务",
    model: "local",
    kind: "audio",
    attachments: [],
  });
  const tasks = Array.from({ length: 26 }, (_, i) => ({
    ...createTask(project),
    id: "history-" + String(i).padStart(2, "0"),
    status: i % 2 ? ("failed" as const) : ("succeeded" as const),
  }));
  await openSeededProject(page, undefined, tasks);
  await page.getByRole("button", { name: "打开任务列表" }).click();
  const panel = page.getByRole("region", { name: "任务列表", exact: true });
  await expect(panel.locator(".task-card")).toHaveCount(4);
  await panel.getByRole("button", { name: "展开批次列表" }).click();
  const nav = panel.getByRole("navigation", { name: "任务历史分页" });
  await expect(panel.locator(".task-card")).toHaveCount(12);
  await expect(nav.getByText("第 1 / 3 页")).toBeVisible();
  const ids = new Set(
    await panel
      .locator(".task-card")
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label"))),
  );
  for (const size of [12, 2]) {
    await nav.getByRole("button", { name: "下一页" }).click();
    await expect(panel.locator(".task-card")).toHaveCount(size);
    for (const label of await panel
      .locator(".task-card")
      .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")))) {
      expect(ids.has(label)).toBe(false);
      ids.add(label);
    }
  }
  expect(ids.size).toBe(26);
  await expect(nav.getByRole("button", { name: "下一页" })).toBeDisabled();
  await nav.getByRole("button", { name: "上一页" }).click();
  await panel.getByRole("button", { name: "异常", exact: true }).click();
  await expect(nav.getByText("第 1 / 2 页")).toBeVisible();
  await nav.getByRole("button", { name: "下一页" }).click();
  await panel.getByRole("searchbox").fill("history-01");
  await expect(nav).toHaveCount(0);
  await panel
    .getByRole("button", { name: "查看任务 history-01", exact: true })
    .click();
  await expect(
    panel.getByRole("button", { name: "关闭任务详情" }),
  ).toBeVisible();
});

for (const width of [390, 1920]) {
  test(`任务列表关闭热区不遮挡搜索和工作台入口 ${width}`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: 1080 });
    await openWorkspace(page);
    const trigger = page.getByRole("button", {
      name: "打开任务列表",
      exact: true,
    });
    await trigger.click();
    const panel = page.getByRole("region", { name: "任务列表", exact: true });
    await panel
      .getByRole("searchbox", { name: "搜索任务", exact: true })
      .click();
    await expect(panel.getByRole("searchbox")).toBeFocused();
    const footer = panel.getByRole("button", {
      name: "打开任务工作台",
      exact: true,
    });
    await expect
      .poll(() =>
        footer.evaluate((element) => {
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
    await page.screenshot({ path: info.outputPath(`task-panel-${width}.png`) });
    await footer.click();
    await expect(
      page.getByRole("heading", { name: "任务工作台", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "关闭任务工作台", exact: true })
      .click();
    await trigger.click();
    await panel
      .getByRole("button", { name: "关闭任务列表", exact: true })
      .click();
    await expect(panel).toHaveCount(0);
    await expect(trigger).toBeFocused();
  });
}
