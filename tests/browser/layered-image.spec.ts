import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { CreationSnapshot } from "../../src/domain/creationTypes";
import {
  openWorkspace,
  panCanvasToRevealAction,
  showCanvasNavigation,
} from "./helpers";

test.use({ actionTimeout: 7000 });

const endpoint = "http://127.0.0.1:18189";
const model = "birefnet.safetensors";
const sourceName = "layer-original.png";

async function snapshot(page: Page): Promise<CreationSnapshot> {
  return page.evaluate(
    () =>
      new Promise<CreationSnapshot>((resolve, reject) => {
        const request = indexedDB.open("kk-studio-next", 1);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction("creation", "readonly");
          const record = transaction.objectStore("creation").get("snapshot");
          transaction.oncomplete = () => {
            db.close();
            resolve(record.result);
          };
          transaction.onerror = () => {
            db.close();
            reject(transaction.error);
          };
        };
      }),
  );
}

async function sourcePng(
  page: Page,
  variant: "original" | "front" | "back" | "wrong-size",
) {
  return Buffer.from(
    await page.evaluate((variant) => {
      const canvas = document.createElement("canvas");
      canvas.width = variant === "wrong-size" ? 48 : 96;
      canvas.height = 64;
      const ctx = canvas.getContext("2d")!;
      if (variant !== "front") {
        ctx.fillStyle = "#25415e";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (variant === "front") {
        ctx.fillStyle = "#e6343a";
        ctx.fillRect(40, 18, 26, 32);
      }
      if (variant === "original") {
        ctx.fillStyle = "#ffa100";
        ctx.fillRect(40, 18, 26, 32);
        ctx.fillStyle = "#49d858";
        ctx.fillRect(10, 7, 19, 13);
      }
      return canvas.toDataURL().split(",")[1];
    }, variant),
    "base64",
  );
}

async function setup(
  page: Page,
  width: number,
  variant: "original" | "back" | "live" = "original",
) {
  await page.setViewportSize({ width, height: 844 });
  await page.addInitScript(
    ({ key, endpoint }) => {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(
        key,
        JSON.stringify([
          {
            id: "layer-comfy",
            provider: "ComfyUI",
            displayName: "分层验收 ComfyUI",
            kind: "local_comfyui",
            model: "ComfyUI",
            baseUrl: endpoint,
            authMode: "none",
            state: "active",
            concurrencyLimit: 1,
            capabilities: {
              modalities: ["image"],
              operations: ["generate"],
              maxOutputs: 2,
              async: true,
            },
          },
        ]),
      );
    },
    { key: "kk-studio-next:provider-connections:v1", endpoint },
  );
  await openWorkspace(page);
  const node = page.getByTestId("canvas-node-image");
  await node
    .locator('input[type="file"]')
    .first()
    .setInputFiles(
      variant === "live"
        ? "public/fixtures/demo/blue-hour.png"
        : {
            name: sourceName,
            mimeType: "image/png",
            buffer: await sourcePng(page, variant),
          },
    );
  await expect(node.locator(".uploaded-image")).toBeVisible();
  return node;
}

async function openLayers(page: Page, node: Locator) {
  await showCanvasNavigation(page);
  const nav = page.getByRole("button", { name: "画布缩放", exact: true });
  await nav.click();
  await page.getByRole("menuitemradio", { name: "50%", exact: true }).click();
  await node.focus();
  await node.press("Enter");
  const more = page.getByRole("button", { name: "图片更多操作" });
  await panCanvasToRevealAction(page, more);
  await more.click();
  await page.getByRole("menuitem", { name: "图层编辑", exact: true }).click();
  const layers = page.getByRole("dialog", { name: "图层", exact: true });
  await expect(layers.getByLabel("搜索图层")).toBeVisible();
  return layers;
}

async function downloadFrom(page: Page, dialog: Locator, name: string) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    dialog.getByRole("button", { name, exact: true }).click(),
  ]);
  return readFile(await download.path());
}

async function inspectPng(page: Page, png: Buffer) {
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = "data:image/png;base64," + data;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    const pixel = (x: number, y: number) =>
      Array.from(ctx.getImageData(x, y, 1, 1).data);
    return {
      width: image.width,
      height: image.height,
      logo: pixel(13, 10),
      subject: pixel(60, 23),
      shape: pixel(48, 40),
    };
  }, png.toString("base64"));
}

test("净底图独立排版并在刷新后保留可编辑文字与图形", async ({ page }) => {
  const node = await setup(page, 1280, "back");
  const layers = await openLayers(page, node);
  await layers
    .getByRole("button", { name: "添加品牌文案", exact: true })
    .click();
  const copy = layers.getByRole("textbox", { name: "文案", exact: true });
  await copy.fill("净底图直接排版");
  await copy.press("Tab");
  await layers
    .getByRole("button", { name: "添加装饰与形状", exact: true })
    .click();
  await layers.getByLabel("图形类型").selectOption("Ellipse");
  const exported = JSON.parse(
    (await downloadFrom(page, layers, "导出图层 JSON")).toString(),
  );
  const current = (await snapshot(page)).projects[0];
  const image = current.items.find((item) => item.title === sourceName)!;
  expect(current.tasks).toEqual([]);
  expect(exported.artboards[0]).toEqual(image.layeredImage?.artboard);
  expect(exported.artboards[0].layers).toMatchObject([
    { kind: "Background", assetRef: image.assetId, locked: true },
    { kind: "EditableText", text: "净底图直接排版" },
    { kind: "Vector", shapes: [{ kind: "Ellipse" }] },
  ]);
  const png = await downloadFrom(page, layers, "导出 PNG");
  expect(await inspectPng(page, png)).toMatchObject({
    width: 96,
    height: 64,
    subject: [37, 65, 94, 255],
    shape: [52, 88, 164, 255],
  });
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: current.name })
    .click();
  const reopened = await openLayers(page, node);
  await reopened.getByRole("button", { name: "品牌文案", exact: true }).click();
  await expect(
    reopened.getByRole("textbox", { name: "文案", exact: true }),
  ).toHaveValue("净底图直接排版");
  await reopened
    .getByRole("button", { name: "装饰与形状", exact: true })
    .click();
  await expect(reopened.getByLabel("图形类型")).toHaveValue("Ellipse");
});

for (const width of [320, 390]) {
  test(`${width}px 编辑锁定与排序、无模型禁用、拆分失败回退、原项目写回和导出`, async ({
    page,
  }, info) => {
    test.setTimeout(60_000);
    let inventory = false;
    let prompts = 0;
    let finish = false;
    const outputs = new Map<string, Buffer>();
    await page.route(endpoint + "/**", async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      const json = (value: unknown, status = 200) =>
        route.fulfill({
          status,
          json: value,
          headers: { "access-control-allow-origin": "*" },
        });
      if (url.pathname.startsWith("/object_info/"))
        return json(
          inventory && url.pathname.endsWith("/LoadBackgroundRemovalModel")
            ? {
                LoadBackgroundRemovalModel: {
                  input: { required: { bg_removal_name: [[model]] } },
                },
              }
            : {},
        );
      if (url.pathname === "/upload/image")
        return json({ name: sourceName, subfolder: "", type: "input" });
      if (url.pathname === "/prompt") {
        const { prompt } = req.postDataJSON();
        expect(prompt.model.inputs.bg_removal_name).toBe(model);
        expect(prompt.image.inputs.image).toBe(sourceName);
        expect(prompt.saveForeground.inputs.images).toEqual(["foreground", 0]);
        expect(prompt.saveBackground.inputs.images).toEqual(["background", 0]);
        return json({ prompt_id: "layer-" + ++prompts });
      }
      if (url.pathname.startsWith("/history/")) {
        const id = url.pathname.split("/").pop()!;
        if (id === "layer-1")
          return json({ [id]: { status: { status_str: "error" } } });
        if (id === "layer-3" && !finish) return json({});
        return json({
          [id]: {
            outputs: {
              saveBackground: {
                images: [
                  {
                    filename: id === "layer-2" ? "wrong-size.png" : "back.png",
                  },
                ],
              },
              saveForeground: { images: [{ filename: "front.png" }] },
            },
          },
        });
      }
      if (url.pathname === "/view")
        return route.fulfill({
          contentType: "image/png",
          body: outputs.get(url.searchParams.get("filename")!),
          headers: { "access-control-allow-origin": "*" },
        });
      return json({}, 404);
    });

    const node = await setup(page, width);
    for (const variant of ["front", "back", "wrong-size"] as const)
      outputs.set(variant + ".png", await sourcePng(page, variant));
    await expect
      .poll(async () =>
        (await snapshot(page)).projects[0]?.items.some(
          (item) => item.title === sourceName && Boolean(item.assetId),
        ),
      )
      .toBe(true);
    const initial = (await snapshot(page)).projects[0];
    const layers = await openLayers(page, node);
    const rect = (await layers.boundingBox())!;
    expect(rect.x).toBeGreaterThanOrEqual(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(width);
    await expect(
      layers.getByRole("button", { name: "上移", exact: true }),
    ).toBeDisabled();
    await expect(
      layers.getByRole("button", { name: "下移", exact: true }),
    ).toBeDisabled();
    await layers
      .getByRole("button", { name: "添加品牌文案", exact: true })
      .click();
    const copy = layers.getByRole("textbox", { name: "文案", exact: true });
    await copy.fill("夏季系列");
    await copy.press("Tab");
    await layers
      .getByRole("button", { name: "添加装饰与形状", exact: true })
      .click();
    await layers.getByLabel("图形类型").selectOption("Ellipse");
    await layers.getByRole("slider").press("Home");
    for (let i = 0; i < 5; i++)
      await layers.getByRole("slider").press("PageUp");
    await expect(layers.getByRole("slider")).toHaveValue("50");
    await layers.getByRole("button", { name: "下移", exact: true }).click();
    await layers
      .getByRole("button", { name: "添加LOGO 保护", exact: true })
      .click();
    await expect(layers.getByRole("slider")).toBeDisabled();
    await expect(
      layers.getByRole("button", { name: "下移", exact: true }),
    ).toBeDisabled();
    await layers.getByLabel("搜索图层").fill("夏季系列");
    await expect(layers.locator(".image-layer-list li")).toHaveCount(1);
    await layers.getByLabel("搜索图层").clear();
    await layers.screenshot({ path: info.outputPath("layers-before.png") });

    await layers.getByRole("button", { name: "图片拆分", exact: true }).click();
    const split = page.getByRole("dialog", { name: "图片拆分", exact: true });
    const submit = split.getByRole("button", { name: "开始拆分", exact: true });
    await expect(split.getByRole("status")).toContainText("暂无可用的拆分模型");
    await expect(submit).toBeDisabled();
    expect(prompts).toBe(0);
    inventory = true;
    await split.getByRole("button", { name: "刷新模型", exact: true }).click();
    await expect(split.getByLabel("背景分离模型")).toHaveValue(model);
    await submit.click();
    await expect
      .poll(
        async () =>
          (await snapshot(page)).projects
            .find((project) => project.id === initial.id)
            ?.tasks.at(-1)?.status,
      )
      .toBe("failed");
    await split.getByRole("button", { name: "重试拆分", exact: true }).click();
    await expect(split.getByRole("status")).toContainText(
      "拆分图层尺寸与原图不一致",
    );
    const failed = (await snapshot(page)).projects.find(
      (project) => project.id === initial.id,
    )!;
    const original = failed.items.find((item) => item.title === sourceName)!;
    expect(original.layeredImage?.splitTaskId).toBeUndefined();
    expect(original.layeredImage?.artboard.layers[0]).toMatchObject({
      assetRef: original.assetId,
      locked: true,
    });
    await submit.click();
    await expect.poll(() => prompts).toBe(3);
    await split.getByRole("button", { name: "返回图层", exact: true }).click();
    await layers.getByRole("button", { name: "关闭", exact: true }).click();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    await expect
      .poll(async () => (await snapshot(page)).activeProjectId)
      .not.toBe(initial.id);
    const otherId = (await snapshot(page)).activeProjectId;
    finish = true;
    await expect
      .poll(
        async () =>
          (await snapshot(page)).projects
            .find((project) => project.id === initial.id)
            ?.items.find((item) => item.id === original.id)?.layeredImage
            ?.splitTaskId,
      )
      .toBeTruthy();
    const done = await snapshot(page);
    expect(done.activeProjectId).toBe(otherId);
    const project = done.projects.find((project) => project.id === initial.id)!;
    const task = project.tasks.at(-1)!;
    const stored = project.items.find((item) => item.id === original.id)!;
    expect(stored.assetId).toBe(original.assetId);
    expect(task.originChatId).toBe(initial.activeChatId);
    expect(stored.layeredImage).toMatchObject({
      sourceAssetId: original.assetId,
      splitTaskId: task.id,
    });
    expect(stored.layeredImage?.artboard.layers).toMatchObject([
      {
        kind: "Background",
        assetRef: task.outputs?.find((output) => output.index === 1)?.assetId,
        locked: true,
      },
      {
        kind: "SubjectForeground",
        assetRef: task.outputs?.find((output) => output.index === 0)?.assetId,
      },
      { kind: "Vector", opacity: 0.5, shapes: [{ kind: "Ellipse" }] },
      { kind: "EditableText", text: "夏季系列" },
      { kind: "LogoProtection", assetRef: original.assetId, locked: true },
    ]);
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page
      .locator(".project-library-card")
      .filter({ hasText: "Agent 验证项目" })
      .click();
    const reopened = await openLayers(page, node);
    await expect(
      reopened.getByRole("button", { name: "主体前景", exact: true }),
    ).toBeVisible();
    const exportedScene = JSON.parse(
      (await downloadFrom(page, reopened, "导出图层 JSON")).toString(),
    );
    expect(exportedScene.artboards[0]).toEqual(stored.layeredImage?.artboard);
    const png = await downloadFrom(page, reopened, "导出 PNG");
    const pixels = await inspectPng(page, png);
    expect(pixels).toMatchObject({
      width: 96,
      height: 64,
      logo: [73, 216, 88, 255],
      subject: [230, 52, 58, 255],
    });
    expect(pixels.shape).not.toEqual(pixels.subject);
    await info.attach("exported-layers.png", {
      body: png,
      contentType: "image/png",
    });
    await reopened.screenshot({ path: info.outputPath("layers-after.png") });
  });
}

test("真实 ComfyUI BiRefNet 归档两张 PNG，并可从原项目导出", async ({
  page,
  request,
}, info) => {
  test.skip(
    process.env.KK_U2D_LIVE_COMFY !== "1",
    "需要在 127.0.0.1:18189 启动本地 BiRefNet 验收工作流",
  );
  test.setTimeout(120_000);
  expect(
    (
      await request.get(endpoint + "/object_info/LoadBackgroundRemovalModel")
    ).ok(),
  ).toBe(true);
  const node = await setup(page, 390, "live");
  const layers = await openLayers(page, node);
  await layers
    .getByRole("button", { name: "添加品牌文案", exact: true })
    .click();
  await layers.getByRole("button", { name: "图片拆分", exact: true }).click();
  const split = page.getByRole("dialog", { name: "图片拆分", exact: true });
  await expect(split.getByLabel("背景分离模型")).toHaveValue(model);
  await split.getByRole("button", { name: "开始拆分", exact: true }).click();
  await expect(split.getByRole("status")).toContainText(
    "主体与背景已保存到原项目",
    { timeout: 90_000 },
  );
  await expect
    .poll(async () => {
      const project = (await snapshot(page)).projects[0];
      return project.items.some(
        (item) => item.layeredImage?.splitTaskId === project.tasks.at(-1)?.id,
      );
    })
    .toBe(true);
  const current = (await snapshot(page)).projects[0];
  const task = current.tasks.at(-1)!;
  expect(task.status).toBe("succeeded");
  expect(task.outputs?.map((output) => output.status)).toEqual([
    "succeeded",
    "succeeded",
  ]);
  const source = current.items.find((item) => item.id === task.sourceItemId)!;
  expect(source.layeredImage?.splitTaskId).toBe(task.id);
  expect(source.layeredImage?.artboard.layers).toMatchObject([
    { kind: "Background", locked: true },
    { kind: "SubjectForeground" },
    { kind: "EditableText" },
  ]);
  await info.attach("live-receipt.json", {
    body: JSON.stringify({
      projectId: current.id,
      source: source.assetId,
      image: source.layeredImage,
      taskId: task.id,
      outputs: task.outputs,
    }),
    contentType: "application/json",
  });
  await split.screenshot({ path: info.outputPath("real-split.png") });
  await split.getByRole("button", { name: "返回图层", exact: true }).click();
  const png = await downloadFrom(page, layers, "导出 PNG");
  const pixels = await inspectPng(page, png);
  expect(pixels.width).toBeGreaterThan(1);
  expect(pixels.height).toBeGreaterThan(1);
  await info.attach("real-export.png", { body: png, contentType: "image/png" });
});
