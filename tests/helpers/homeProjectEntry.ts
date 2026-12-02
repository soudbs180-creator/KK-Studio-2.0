import { expect, type Page } from "@playwright/test";

export async function checkHomeProjectEntry(page: Page) {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const entry = page.locator('[data-pencil-node="n0yZ6"]');
  const trigger = entry.getByRole("button", { name: "选择项目", exact: true });
  const menu = entry.getByRole("group", { name: "项目与创作场景" });
  const prompt = page.getByRole("textbox", { name: "创作提示词", exact: true });
  const previous = await prompt.inputValue();
  await prompt.fill("首页项目选择验收草稿");
  const panel = await entry.boundingBox();
  const button = await trigger.boundingBox();
  expect(panel).toMatchObject({ width: 760, height: 40 });
  expect(button).toMatchObject({ x: panel!.x + 12, height: 40 });
  await trigger.click();
  await expect(menu.getByRole("button", { name: "全部项目" })).toBeVisible();
  expect(await entry.boundingBox()).toEqual(panel);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  await expect(menu).toBeVisible();
  await prompt.click();
  await expect(menu).toBeHidden();
  await expect(prompt).toHaveValue("首页项目选择验收草稿");
  await prompt.fill(previous);
}
