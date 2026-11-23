import { expect, test } from "@playwright/test";
import { fixtureVideo, approveMediaTask } from "./mediaHelpers";
import { openOfficialApi, expandProviderAdvanced } from "./helpers";

for (const scenario of ["video", "audio", "custom-voice"] as const) {
  const kind = scenario === "video" ? "video" : "audio";
  const customVoice = scenario === "custom-voice";
  test(`首页选择 ${scenario} 后提交对应参数并归档`, async ({ page }) => {
    const model = kind === "video" ? "veo-3.1-generate-preview" : "tts-1";
    const baseUrl =
      kind === "video"
        ? "https://api.12ai.org/v1"
        : "http://127.0.0.1:19439/v1";
    const requests = kind === "video" ? await fixtureVideo(page) : [];
    let speechRequests = 0;
    if (kind === "audio")
      await page.route(`${baseUrl}/audio/speech`, async (route) => {
        speechRequests++;
        expect(route.request().postDataJSON()).toMatchObject({
          model,
          voice: customVoice ? "nova" : "alloy",
          response_format: customVoice ? "wav" : "mp3",
          speed: customVoice ? 1.05 : 1,
        });
        await route.fulfill({
          contentType: customVoice ? "audio/wav" : "audio/mpeg",
          path: customVoice
            ? "public/fixtures/demo/blue-hour-ambient.wav"
            : "tests/fixtures/media/silence.mp3",
        });
      });
    await page.goto("/");
    await page.getByRole("button", { name: "模型", exact: true }).click();
    await page
      .getByRole("menu")
      .getByRole("button", { name: "模型接入…", exact: true })
      .click();
    await openOfficialApi(page);
    await expandProviderAdvanced(page);
    await page.getByLabel("接口地址").fill(baseUrl);
    await page.getByLabel("API Key", { exact: true }).fill("fixture-media-key");
    await page.getByLabel("模型名称").fill(model);
    await page.getByRole("button", { name: "保存连接", exact: true }).click();
    await page.getByRole("button", { name: "返回工作区", exact: true }).click();
    await page.getByRole("button", { name: "模型", exact: true }).click();
    const menu = page.getByRole("menu", { name: "选择模型" });
    await menu.getByRole("searchbox").fill(model);
    await menu
      .getByRole("menuitemradio")
      .filter({ hasText: model })
      .first()
      .click();
    if (customVoice) {
      const trigger = page.getByRole("button", {
        name: "语音参数",
        exact: true,
      });
      await trigger.click();
      const parameters = page.getByRole("dialog", { name: "语音参数选项" });
      const search = parameters.getByRole("searchbox");
      await search.fill("missing-voice");
      await expect(parameters.getByRole("status")).toHaveText("没有匹配的音色");
      await search.fill("nOv");
      await parameters
        .getByRole("combobox", { name: "音色", exact: true })
        .selectOption("nova");
      await parameters.getByLabel("格式").selectOption("wav");
      await parameters.getByRole("slider").press("ArrowRight");
      await trigger.click();
      await expect(trigger).toHaveText("nova · WAV · 1.05×");
    }
    await page.getByLabel("创作提示词").fill("A quiet scene");
    await page
      .getByRole("button", { name: "开始创建项目", exact: true })
      .click();
    if (kind === "video") {
      await expect(
        page.getByRole("dialog", { name: "人工审批任务" }),
      ).toBeVisible();
      expect(requests.filter((r) => r.method === "POST")).toHaveLength(0);
      await approveMediaTask(page);
    }
    const savedTask = () =>
      page.evaluate(() => {
        const snapshot = JSON.parse(
          localStorage.getItem("kk-studio-next:creation:v1")!,
        );
        return snapshot.projects.find(
          (p: { id: string }) => p.id === snapshot.activeProjectId,
        )?.tasks[0];
      });
    await expect
      .poll(async () => (await savedTask())?.status)
      .toBe("succeeded");
    expect((await savedTask()).media.kind).toBe(kind);
    expect((await savedTask()).outputs[0].assetId).toBeTruthy();
    expect(
      kind === "audio"
        ? speechRequests
        : requests.filter((r) => r.method === "POST").length,
    ).toBe(1);
  });
}
