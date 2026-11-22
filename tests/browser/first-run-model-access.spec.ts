import { expect, test } from "@playwright/test";
import { ONBOARDING_STORAGE_KEY } from "../../src/runtime/onboardingStore";
import {
  openModelChannel,
  expandProviderAdvanced,
  openSettingsSection,
} from "./helpers";

const channels = [
  ["API 服务", "API 服务"],
  ["CLI 工具", "CLI 直连"],
  ["本地服务", "本地模型"],
  ["账号授权", "账号授权"],
] as const;

for (const width of [320, 390]) {
  test(`首启和设置在 ${width}px 的四个渠道一致`, async ({ page }, info) => {
    test.setTimeout(45_000);
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/");
    const home = page.getByRole("region", { name: "开始创作", exact: true });
    const guide = page.getByRole("dialog", {
      name: "连接你的 AI",
      exact: true,
    });
    const settings = page.getByRole("region", { name: "设置", exact: true });
    const openGuide = home.getByRole("button", {
      name: /^(连接你的 AI|继续接入引导)$/,
    });
    const state = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "null")?.state,
        ONBOARDING_STORAGE_KEY,
      );

    for (const [label, setting] of channels) {
      await openGuide.click();
      await expect(guide.locator(".model-guide-options button")).toHaveCount(4);
      const geometry = await guide
        .locator(".kk-modal__shell, .kk-modal-shell")
        .evaluate((node) => ({
          width: node.getBoundingClientRect().width,
          overflow: node.scrollWidth - node.clientWidth,
        }));
      expect(geometry.width).toBeLessThanOrEqual(width);
      expect(geometry.overflow).toBe(0);
      if (label === "API 服务")
        await guide.screenshot({ path: info.outputPath("guide.png") });
      await guide.getByRole("button", { name: label, exact: true }).click();
      if (label === "API 服务") {
        const detail = page.getByRole("dialog", {
          name: "连接 API 服务",
          exact: true,
        });
        const address = detail.getByRole("textbox", { name: "服务地址" });
        await expect(address).toBeVisible();
        await expect(detail.getByLabel("API Key")).toHaveAttribute(
          "type",
          "password",
        );
        await expect(
          detail.getByRole("button", { name: "测试连接并刷新模型" }),
        ).toBeInViewport();
        await address.fill("https://example.invalid/v1");
        await detail.getByRole("button", { name: "返回接入方式" }).click();
        await expect(guide).toBeVisible();
        await expect(settings).toHaveCount(0);
        await guide.getByRole("button", { name: label, exact: true }).click();
        await expect(address).toHaveValue("https://example.invalid/v1");
        await page.keyboard.press("Escape");
        await expect(guide).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(guide).toHaveCount(0);
        continue;
      }
      const channelTabs = settings.getByRole("tablist", {
        name: "4 大模型接入渠道",
      });
      if (label === "CLI 工具") {
        await expect(channelTabs).toBeHidden();
        await expect(
          settings.getByRole("combobox", { name: "CLI 工具" }),
        ).toHaveText("Codex CLI");
      } else {
        await expect(channelTabs.getByRole("tab")).toHaveCount(4);
        await expect
          .poll(() =>
            channelTabs.evaluate((rail) => {
              const bounds = rail.getBoundingClientRect();
              return [...rail.querySelectorAll("button")].every((tab) => {
                const rect = tab.getBoundingClientRect();
                return rect.left >= bounds.left && rect.right <= bounds.right;
              });
            }),
          )
          .toBe(true);
        await expect(
          channelTabs.getByRole("tab", { name: setting, exact: true }),
        ).toHaveAttribute("aria-selected", "true");
      }
      switch (label) {
        case "CLI 工具":
          await expect(
            settings.getByRole("button", { name: "检查安装" }),
          ).toBeVisible();
          break;
        case "本地服务":
          await expect(
            settings.getByRole("region", { name: "本地模型服务", exact: true }),
          ).toBeVisible();
          break;
        case "账号授权":
          await expect(
            settings.getByRole("button", { name: "开始授权", exact: true }),
          ).toBeDisabled();
          await settings.screenshot({ path: info.outputPath("channels.png") });
          break;
      }
      await settings
        .getByRole("button", { name: "返回工作区", exact: true })
        .click();
    }
    expect(await state()).toBe("in_progress");
    await openGuide.click();
    await guide.getByRole("button", { name: "稍后设置", exact: true }).click();
    expect(await state()).toBe("deferred");
    await page.reload();
    await expect(openGuide).toHaveCount(0);
    await openSettingsSection(page, "模型接入");
    await openModelChannel(settings, "API 服务");
    await settings.getByText("接入引导与网关", { exact: true }).click();
    await settings.getByRole("button", { name: "重新运行接入引导" }).click();
    await guide
      .getByRole("button", { name: "进入工作区", exact: true })
      .click();
    expect(await state()).toBe("done");
    await expect(guide).toHaveCount(0);
    const methods = settings.getByRole("tablist", { name: "API 服务类型" });
    await expect(
      methods.getByRole("tab", { name: "官方直连 API" }),
    ).toBeVisible();
    await expandProviderAdvanced(settings);
    const provider = settings.getByLabel("提供商", { exact: true });
    await provider.fill("官方连接草稿");
    await methods.getByRole("tab", { name: "中转路由 Gateway" }).click();
    await expect(
      settings.getByRole("region", {
        name: "中转站 API Key 配置",
        exact: true,
      }),
    ).toBeVisible();
    await methods.getByRole("tab", { name: "官方直连 API" }).click();
    await expandProviderAdvanced(settings);
    await expect(provider).toHaveValue("官方连接草稿");
  });
}

test("桌面 CLI 表单遵循 Pen 的宽度与对称留白", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto("/");
  await openSettingsSection(page, "模型接入");
  await openModelChannel(page, "CLI 直连");
  const form = page.locator('[data-pencil-node="bIgHz"]');
  const { width, left, right } = await form.evaluate((node) => {
    const frame = node.getBoundingClientRect();
    const field = node
      .querySelector(".cli-tool-field")!
      .getBoundingClientRect();
    return {
      width: frame.width,
      left: field.left - frame.left,
      right: frame.right - field.right,
    };
  });
  expect(width).toBe(520);
  expect(left).toBe(24);
  expect(right).toBe(left);
});

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 1280, height: 540 },
]) {
  test(`首次接入独立占用工作区且主按钮始终可达 ${viewport.height}`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize(viewport);
    await page.goto("/");
    const home = page.getByRole("region", { name: "开始创作", exact: true });
    await home
      .getByRole("button", { name: "连接你的 AI", exact: true })
      .click();
    const guide = page.getByRole("dialog", {
      name: "连接你的 AI",
      exact: true,
    });
    await expect(guide).toBeVisible();
    await expect(guide).toHaveClass(/first-run-guide/);
    await expect(guide.locator(".first-run-guide-content")).toHaveCSS(
      "text-align",
      "start",
    );
    await expect(
      guide.getByRole("button", { name: "进入工作区" }),
    ).toBeInViewport();
    await expect(
      guide.getByRole("button", { name: "稍后设置" }),
    ).toBeInViewport();
    const frame = (await guide.boundingBox())!;
    expect(frame.width).toBe(viewport.width);
    expect(frame.height).toBe(viewport.height);
    await expect(guide.locator(".model-guide-options button")).toHaveCount(4);
    await guide.screenshot({
      path: info.outputPath(`first-run-${viewport.height}.png`),
    });
    await guide.getByRole("button", { name: "API 服务", exact: true }).click();
    const detail = page.getByRole("dialog", {
      name: "连接 API 服务",
      exact: true,
    });
    const returnButton = detail.getByRole("button", { name: "返回接入方式" });
    const finishButton = detail.getByRole("button", { name: "进入工作区" });
    await expect(returnButton).toBeInViewport();
    await expect(finishButton).toBeInViewport();
    await detail.screenshot({
      path: info.outputPath(`api-config-${viewport.height}.png`),
    });
    await returnButton.click();
    await expect(guide).toBeVisible();
    await guide.getByRole("button", { name: "API 服务", exact: true }).click();
    await finishButton.click();
    await expect(guide).toHaveCount(0);
    await expect(
      home.getByRole("button", { name: "开始创建项目", exact: true }),
    ).toBeVisible();
  });
}
