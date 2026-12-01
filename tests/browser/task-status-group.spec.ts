import { expect, test } from "@playwright/test";
import { openWorkspace } from "./helpers";

const NINE_STATUSES = [
  "排队中",
  "生成中",
  "待核对",
  "部分完成",
  "已完成",
  "失败",
  "已取消",
  "离线",
  "已中断",
] as const;

test("任务工作台暴露 Pen 九态徽章组锚点", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "打开任务列表", exact: true }).click();
  await page
    .getByRole("button", { name: "打开任务工作台", exact: true })
    .click();

  const workbench = page.getByTestId("task-workbench");
  await expect(workbench).toBeVisible();
  await expect(workbench).toHaveAttribute("data-pencil-node", "j1zGwg");
  await expect(workbench.locator('[data-pencil-node="YOARo"]')).toBeVisible();
  await expect(workbench.locator('[data-pencil-node="Zbjui"]')).toBeVisible();

  const group = workbench.getByRole("group", { name: "统一任务九态徽章" });
  await expect(group).toHaveAttribute("data-pencil-node", "ts_grp_e");
  const badges = group.locator('[data-pencil-node="comp_tstat_1"]');
  await expect(badges).toBeVisible();
  for (const label of NINE_STATUSES) {
    await expect(badges).toContainText(label);
  }
  await expect(badges.getByRole("listitem")).toHaveCount(9);
});
