import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { openSettingsSection, touchTest } from "./helpers";

async function makeFileCard(page: Page, light = false): Promise<Locator> {
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  if (light) {
    await openSettingsSection(page, "通用设置");
    await page.getByRole("radio", { name: "浅色", exact: true }).check();
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  }
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await page.getByRole("menuitem", { name: "上传文件", exact: true }).click();
  return page.locator('[data-canvas-node][data-kind="file"]');
}

test("文件原件能重试、下载、加入当前草稿、删除撤销并重开项目", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const node = await makeFileCard(page);
  const picker = node.getByLabel("文件原件");
  const original = "待核对清单\r\n<em>保留原文</em>\r\n";
  const filename = "验收清单.md";
  await expect(node).toHaveCSS("width", "280px");
  await expect(node.locator(".canvas-file-body")).toHaveCSS("height", "160px");
  await picker.setInputFiles({
    name: "假文件.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("invalid"),
  });
  await expect(node.getByRole("status")).toContainText("无法读取文件");
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    node.getByRole("button", { name: "重新选择文件", exact: true }).click(),
  ]);
  await chooser.setFiles({
    name: filename,
    mimeType: "text/markdown",
    buffer: Buffer.from(original),
  });
  await expect(node).toContainText(filename);
  const toolbar = page.getByRole("toolbar", { name: `文件操作：${filename}` });
  await expect(toolbar).toHaveCSS("height", "52px");
  const download = page.waitForEvent("download");
  await toolbar.getByRole("button", { name: "下载", exact: true }).click();
  const downloaded = await download;
  expect(downloaded.suggestedFilename()).toBe(filename);
  expect(await readFile((await downloaded.path())!)).toEqual(
    Buffer.from(original),
  );
  await toolbar.getByRole("button", { name: "存为资产", exact: true }).click();
  await expect(node.getByRole("status")).toHaveText("已存入项目库 · 文件");
  await page.screenshot({ path: testInfo.outputPath("file-card-desktop.png") });
  const composer = page.getByRole("textbox", { name: "对话内容" });
  await composer.fill("前文");
  await node.locator(".canvas-file-body").click({ position: { x: 8, y: 8 } });
  await toolbar.getByRole("button", { name: "添加到Agent对话" }).click();
  await expect(composer).toHaveValue(/前文\s+待核对清单\s+<em>保留原文<\/em>/);

  await node.press("Shift+F10");
  await page
    .getByRole("menuitem", { name: `删除${filename}`, exact: true })
    .click();
  await expect(node).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(node).toContainText(filename);
  const saveState = page.locator(".project-save-state");
  await expect(saveState).toHaveText("已保存");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await expect(
    page.getByRole("button", { name: `下载 ${filename}`, exact: true }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.locator(".project-library-card").first().click();
  await expect(saveState).toHaveText("已保存");
  await node.getByRole("button", { name: "打开文件", exact: true }).click();
  const preview = page.getByRole("dialog", { name: filename, exact: true });
  await expect(preview.locator("pre")).toContainText("<em>保留原文</em>");
  await expect(preview.locator("em")).toHaveCount(0);
  await preview.getByRole("button", { name: "关闭", exact: true }).click();
  await expect(preview).toHaveCount(0);
});

touchTest(
  "390 宽文件卡可选择 PDF，原件下载不改字节",
  async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ colorScheme: "light" });
    const node = await makeFileCard(page, true);
    const original = Buffer.from(
      "%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[]/Count 0>>\nendobj\ntrailer\n<</Root 1 0 R>>\n%%EOF\n",
    );
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      node.getByRole("button", { name: "选择文件", exact: true }).click(),
    ]);
    await chooser.setFiles({
      name: "说明.pdf",
      mimeType: "application/pdf",
      buffer: original,
    });
    await expect(node).toContainText("说明.pdf");
    const toolbar = page.getByRole("toolbar", { name: "文件操作：说明.pdf" });
    await expect(
      toolbar.getByRole("button", { name: "添加到Agent对话" }),
    ).toBeDisabled();
    await page.screenshot({
      path: testInfo.outputPath("file-card-mobile.png"),
    });
    await page.getByRole("button", { name: "画布缩放", exact: true }).tap();
    await page.getByRole("menuitemradio", { name: "50%", exact: true }).tap();
    const openButton = node.getByRole("button", {
      name: "打开文件",
      exact: true,
    });
    await expect
      .poll(() =>
        openButton.evaluate((element) => {
          const { x, y, width, height } = element.getBoundingClientRect();
          return element.contains(
            document.elementFromPoint(x + width / 2, y + height / 2 + 20),
          );
        }),
      )
      .toBe(true);
    await openButton.tap();
    const preview = page.getByRole("dialog", { name: "说明.pdf", exact: true });
    const open = preview.getByRole("link", { name: "查看 PDF" });
    await expect(open).toHaveAttribute("href", /^blob:/);
    const download = page.waitForEvent("download");
    await preview
      .getByRole("button", { name: "下载原件", exact: true })
      .click();
    expect(await readFile((await (await download).path())!)).toEqual(original);
  },
);
