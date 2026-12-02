import { test } from "@playwright/test";
import { exerciseLocalSkill } from "../helpers/localSkillLifecycle";
test("本地 SKILL.md 导入、启停、编辑和导出后应用，重载保留创作草稿", async ({
  page,
}) => {
  await page.goto("/");
  await exerciseLocalSkill(page);
});
