import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const name = "本地构图验收技能";
export const editedSkillText = "保留轮廓，先确认构图和画面比例。";
const source = [
  "---",
  "id: local-layout-acceptance",
  "name: " + name,
  "version: 1.0.0",
  "description: 本地回归样例",
  "author: 运行验收",
  "category: 设计",
  "---",
  "先确认构图。",
].join("\n");
export async function exerciseLocalSkill(page: Page) {
  const prompt = page.getByRole("textbox", { name: "创作提示词", exact: true });
  await prompt.fill("既有草稿");
  const nav = page.getByRole("navigation", { name: "主导航" });
  await nav.getByRole("button", { name: "扩展", exact: true }).click();
  const catalog = page.getByRole("region", { name: "扩展", exact: true });
  await catalog.locator("input[type=file]").setInputFiles({
    name: "SKILL.md",
    mimeType: "text/markdown",
    buffer: Buffer.from(source),
  });
  const card = catalog.locator(".skill-record-row").filter({ hasText: name });
  const more = card.locator("summary");
  const apply = card.getByRole("button", { name: "应用到草稿" });
  await expect(apply).toBeEnabled();
  await more.click();
  await card.getByRole("button", { name: "停用", exact: true }).click();
  await expect(apply).toBeDisabled();
  await more.click();
  await card.getByRole("button", { name: "启用", exact: true }).click();
  await more.click();
  await card.getByRole("button", { name: "编辑技能" }).click();
  const editor = page.getByRole("dialog", { name: "编辑本地 Skill" });
  await editor.getByLabel("指令文本").fill(editedSkillText);
  await editor.getByRole("button", { name: "保存 Skill" }).click();
  await more.click();
  const download = page.waitForEvent("download");
  await card.getByRole("button", { name: "导出", exact: true }).click();
  const exported = await download;
  const saved = await readFile((await exported.path())!, "utf8");
  expect(exported.suggestedFilename()).toBe("local-layout-acceptance.SKILL.md");
  expect(saved).toContain("id: local-layout-acceptance");
  expect(saved).toContain(editedSkillText);
  await apply.click();
  await expect(
    catalog.getByText("Skill 已应用到首页草稿。", { exact: true }),
  ).toBeVisible();
  await nav.getByRole("button", { name: "开始创作", exact: true }).click();
  await expect(prompt).toHaveValue(/^既有草稿/);
  await expect(prompt).toHaveValue(new RegExp(editedSkillText));
  await page.reload();
  await expect(prompt).toHaveValue(new RegExp(editedSkillText));
}
