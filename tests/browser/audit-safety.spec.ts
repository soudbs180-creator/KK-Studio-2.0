import { expect, test } from "@playwright/test";
import {
  createProject,
  emptySnapshot,
  CREATION_STORAGE_KEY,
} from "../../src/features/creation/model";
import { expandSidebar, openWorkspace } from "./helpers";

for (const width of [1920, 390]) {
  test(`尚未开放的聊天入口说明原因 ${width}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    await page
      .getByRole("button", {
        name: width === 390 ? "应用功能菜单" : "文件",
        exact: true,
      })
      .click();
    for (const name of ["新建窗口", "新建聊天", "新建临时聊天"]) {
      const item = page.getByRole(width === 390 ? "menuitem" : "button", {
        name,
        exact: true,
      });
      await expect(item).toBeDisabled();
      await expect(item).toHaveAttribute(
        "title",
        name === "新建窗口" ? "此桌面只使用一个工作台。" : /尚未完成/,
      );
    }
    await page.screenshot({
      path: testInfo.outputPath("disabled-chat-entries.png"),
    });
  });
}

test("受保护历史聊天可切换查看，重开仍保留原始快照", async ({
  page,
}, testInfo) => {
  const project = createProject({
    prompt: "",
    model: "image-test",
    kind: "image",
    attachments: [],
  });
  project.name = "只读恢复验证";
  const first = Object.values(project.chats!)[0];
  first.draft.prompt = "草稿 A";
  first.messages = [{ id: "a", role: "assistant", content: "历史消息 A" }];
  project.chats!.second = {
    ...first,
    id: "second",
    name: "对话 B",
    isTemporary: true,
    draft: { text: "草稿 B" },
    messages: [{ id: "b", role: "assistant", content: "历史消息 B" }],
  };
  const raw = JSON.stringify({
    ...emptySnapshot(),
    version: 3,
    schemaVersion: 3,
    revision: Date.now(),
    projects: [project],
    activeProjectId: project.id,
  });
  await page.addInitScript(
    ({ key, raw }) => {
      if (!sessionStorage.getItem("audit-safety-seeded")) {
        localStorage.setItem(key, raw);
        sessionStorage.setItem("audit-safety-seeded", "yes");
      }
    },
    { key: CREATION_STORAGE_KEY, raw },
  );
  await page.goto("/");
  await expect(page.locator(".creation-storage-notice")).toContainText(
    "读取保护",
  );
  for (const [width, height] of [
    [1920, 1080],
    [390, 480],
  ]) {
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: /，本地登录$/ }).click();
    await page
      .locator(".account-popup")
      .getByRole("button", { name: "查看", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "软件更新", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator(".creation-storage-notice")).toContainText(
      "读取保护",
    );
  }
  await page.setViewportSize({ width: 1920, height: 1080 });
  await expandSidebar(page);
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: project.name })
    .click();
  await expect(
    page.getByRole("textbox", { name: "对话内容", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".conversation-messages")).toContainText(
    "历史消息 A",
  );
  await page.getByRole("tab", { name: "对话 B", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "对话内容", exact: true }),
  ).toHaveValue("草稿 B");
  await expect(page.locator(".conversation-messages")).toContainText(
    "历史消息 B",
  );
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      CREATION_STORAGE_KEY,
    ),
  ).toBe(raw);
  await page.screenshot({ path: testInfo.outputPath("protected-history.png") });
  await page.reload();
  expect(
    await page.evaluate(
      (key) => localStorage.getItem(key),
      CREATION_STORAGE_KEY,
    ),
  ).toBe(raw);
  await expect(page.locator(".creation-storage-notice")).toContainText(
    "读取保护",
  );
});

test("素材垃圾箱可移入与还原，永久删除在引用检查完成前禁用", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await openWorkspace(page);
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  const panel = page.getByTestId("asset-panel");
  await panel.getByRole("button", { name: "打开完整资产管理" }).click();
  const chooser = page.waitForEvent("filechooser");
  await panel.getByRole("button", { name: "导入", exact: true }).click();
  await (await chooser).setFiles("public/fixtures/demo/blue-hour.png");
  const card = panel.locator(".asset-card-wrapper").first();
  await card.getByRole("button", { name: /^选择 / }).click();
  const action = panel.getByRole("button", { name: /移入垃圾箱/ });
  await expect(action).toBeEnabled();
  await action.click();
  const dialog = panel.getByRole("dialog", { name: /将.*移入回收站/ });
  const cancel = dialog.getByRole("button", { name: "取消", exact: true });
  const confirm = dialog.getByRole("button", { name: "确认移入回收站" });
  await page.mouse.move(0, 0);
  for (const [mode, surface, raised, error, muted] of [
    [
      "dark",
      "rgb(20, 20, 22)",
      "rgb(37, 37, 41)",
      "rgb(255, 133, 133)",
      "rgb(160, 160, 160)",
    ],
    [
      "light",
      "rgb(244, 245, 247)",
      "rgb(255, 255, 255)",
      "rgb(170, 38, 59)",
      "rgb(98, 98, 98)",
    ],
  ]) {
    await page.evaluate(
      (theme) => (document.documentElement.dataset.theme = theme),
      mode,
    );
    await expect(dialog).toHaveCSS("background-color", surface);
    await expect(cancel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(cancel).toHaveCSS("color", muted);
    await expect(confirm).toHaveCSS("background-color", raised);
    await expect(confirm).toHaveCSS("color", error);
    await page.screenshot({
      path: testInfo.outputPath(`asset-confirm-${mode}.png`),
    });
  }
  await expect(dialog).toHaveCSS("width", "440px");
  await expect(dialog).toHaveCSS("height", "255px");
  await expect(cancel).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(confirm).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(action).toBeFocused();
  await action.click();
  await page.setViewportSize({ width: 390, height: 820 });
  await expect(confirm).toBeInViewport();
  await expect(dialog).toHaveCSS("width", "374px");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await confirm.click();
  await expect(panel).toContainText("素材已移入垃圾箱");
  await panel.getByRole("tab", { name: /垃圾箱/ }).click();
  const trashCard = panel.locator(".asset-card-wrapper").first();
  await trashCard.getByRole("button", { name: /^选择 / }).click();
  const purge = panel.getByRole("button", { name: "永久删除" });
  await expect(purge).toBeDisabled();
  await expect(purge).toHaveAttribute("title", /引用检查/);
  await panel.getByRole("button", { name: "还原所选" }).click();
  await expect(panel).toContainText("素材已还原");
  await page.screenshot({
    path: testInfo.outputPath("asset-trash-soft-delete.png"),
  });
});
