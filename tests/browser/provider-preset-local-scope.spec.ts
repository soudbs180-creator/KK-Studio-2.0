import { expect, test, type Page } from "@playwright/test";
import {
  openModelChannel,
  expandProviderAdvanced,
  openOfficialApi,
  openSettingsSection,
} from "./helpers";

async function method(page: Page, name: string): Promise<void> {
  if (name === "本地") await openModelChannel(page, "本地模型");
  else await openOfficialApi(page);
  await expandProviderAdvanced(page);
}

for (const width of [390, 1920]) {
  test(`本地预设清除远程分类与搜索，保留两个渠道的连接草稿 ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await openSettingsSection(page, "模型接入");
    await method(page, "API Key（官方）");
    await page.getByLabel("提供商", { exact: true }).fill("官方草稿不应被清除");
    const picker = page.locator(".provider-presets");
    await picker.locator("summary").click();
    await picker.getByRole("button", { name: "官方", exact: true }).click();
    await picker.getByLabel("搜索服务商", { exact: true }).fill("OpenAI");
    await method(page, "本地");
    await expect(picker.getByLabel("搜索服务商", { exact: true })).toHaveValue(
      "",
    );
    await expect(
      picker.getByRole("button", { name: "全部", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(picker.locator(".provider-preset-item")).toHaveCount(7);
    await expect(
      picker.locator(".provider-preset-item .preset-card-label"),
    ).toHaveText([
      "LM Studio",
      "Ollama",
      "llama.cpp",
      "LocalAI",
      "vLLM",
      "Jan",
      "ComfyUI",
    ]);
    await page.getByLabel("提供商", { exact: true }).fill("本地草稿也要保留");
    await method(page, "API Key（官方）");
    await expect(page.getByLabel("提供商", { exact: true })).toHaveValue(
      "官方草稿不应被清除",
    );
    await method(page, "本地");
    await expect(page.getByLabel("提供商", { exact: true })).toHaveValue(
      "本地草稿也要保留",
    );
  });

  test(`远程预设详情不能留在本地，合法本地预设仍可应用 ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await openSettingsSection(page, "模型接入");
    await method(page, "API Key（官方）");
    const picker = page.locator(".provider-presets");
    await picker.locator("summary").click();
    const remote = picker
      .locator(".provider-preset-item")
      .filter({ has: page.getByText("OpenAI", { exact: true }) });
    await expect(
      remote.getByRole("link", { name: "文档", exact: true }),
    ).toBeVisible();
    await method(page, "本地");
    await expect(remote).toHaveCount(0);
    await expect(
      picker.getByRole("link", { name: "官网", exact: true }),
    ).toHaveCount(0);
    await expect(page.getByLabel("接口地址", { exact: true })).toHaveValue(
      "http://127.0.0.1:8080/v1",
    );
    await picker.locator(".preset-card-grid").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: test.info().outputPath(`local-preset-scope-${width}.png`),
      animations: "disabled",
    });
    await picker
      .locator(".provider-preset-item")
      .filter({ has: page.getByText("LM Studio", { exact: true }) })
      .getByRole("button", { name: "一键填入", exact: true })
      .click();
    await expect(page.getByLabel("接口地址", { exact: true })).toHaveValue(
      "http://127.0.0.1:1234/v1",
    );
    const local = page.getByRole("region", {
      name: "本地模型服务",
      exact: true,
    });
    await expect(local.getByLabel("API Key", { exact: true })).toHaveCount(0);
    await expect(local.getByText(/免密仅用于 localhost/)).toBeVisible();
  });
}
