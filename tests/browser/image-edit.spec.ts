import type { Locator } from "@playwright/test";
import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test, type Page } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import {
  editArchiveEvidence,
  editRequestEvidence,
} from "./inpaintParityEvidence.ts";
import {
  openOfficialApi,
  expandProviderAdvanced,
  openSettingsSection,
  uploadCanvasMedia,
} from "./helpers";

for (const width of [390, 320]) {
  test(`手机 ${width} 从原图进入六项编辑工具并另存裁剪副本`, async ({
    page,
  }, info) => {
    await page.setViewportSize({ width, height: width === 390 ? 926 : 568 });
    await page.emulateMedia({
      reducedMotion: "reduce",
      colorScheme: width === 390 ? "light" : "dark",
    });
    await page.goto("/");
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    if (width === 390) {
      await openSettingsSection(page, "通用设置");
      await page.getByRole("radio", { name: "浅色", exact: true }).check();
      await page
        .getByRole("button", { name: "返回工作区", exact: true })
        .click();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    }
    await page.getByRole("button", { name: "添加资源", exact: true }).click();
    await addNodeChoice(page, "图片");
    const node = page.getByTestId(/^canvas-node-added-image-/).first();
    await uploadCanvasMedia(node, "image");
    const media = node.locator(".uploaded-image");
    const size = await media.evaluate((image: HTMLImageElement) => [
      image.naturalWidth,
      image.naturalHeight,
    ]);
    await media.dblclick();
    await page.getByRole("button", { name: "图片编辑", exact: true }).click();
    const editor = page.getByRole("dialog", { name: "图片编辑", exact: true });
    const toolGrid = editor.getByRole("group", { name: "手机编辑工具" });
    const copy = editor.getByRole("button", { name: "预览并另存为副本" });
    await expect(editor.getByRole("img", { name: "原图" })).toBeVisible();
    await expect(
      editor.getByText(size.join(" × "), { exact: true }),
    ).toBeVisible();
    await expect(toolGrid.getByRole("button")).toHaveCount(6);
    await expect(
      toolGrid.getByRole("button", { name: /^前后对比/ }),
    ).toBeDisabled();
    const box = (await copy.boundingBox())!;
    expect(Math.abs(box.width - (width - 32))).toBeLessThan(1);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
    await page.screenshot({
      path: info.outputPath("mobile-image-editor.png"),
      animations: "disabled",
    });

    await copy.click();
    const copyPreview = page.getByRole("dialog", { name: "副本预览" });
    const link = copyPreview.getByRole("link", { name: "下载副本" });
    await expect(link).toHaveAttribute("download", "blue-hour-副本.png");
    const saved = page.waitForEvent("download");
    await link.click();
    const download = await saved;
    expect(download.suggestedFilename()).toBe("blue-hour-副本.png");
    expect(await readFile(await download.path())).toEqual(
      await readFile("public/fixtures/demo/blue-hour.png"),
    );
    await copyPreview.getByRole("button", { name: "返回图片编辑" }).click();

    await toolGrid.getByRole("button", { name: /^裁剪/ }).click();
    const crop = editor.getByRole("region", { name: "裁切设置" });
    await crop.getByRole("button", { name: "1:1", exact: true }).click();
    await crop.getByRole("button", { name: "另存副本" }).click();
    const result = crop.getByRole("img", { name: "裁切结果" });
    await expect(result).toBeVisible();
    expect(
      await result.evaluate(
        (image: HTMLImageElement) => image.naturalWidth === image.naturalHeight,
      ),
    ).toBe(true);
    await expect(crop.getByRole("link", { name: "下载裁切图" })).toBeVisible();
    await editor.getByRole("button", { name: "关闭图片编辑" }).click();
    for (const [tool, settings] of [
      ["局部重绘", "重绘设置"],
      ["高清增强", "高清增强设置"],
      ["图片拆分", "图片拆分设置"],
    ] as const) {
      await toolGrid
        .getByRole("button", { name: new RegExp(`^${tool}`) })
        .click();
      if (tool === "图片拆分") {
        await expect(
          editor.getByRole("combobox", { name: "图片编辑执行连接" }),
        ).toBeVisible();
        await editor
          .getByRole("button", { name: "返回图片编辑", exact: true })
          .click();
      } else {
        await expect(
          editor.getByRole("region", { name: settings, exact: true }),
        ).toBeVisible();
        await editor.getByRole("button", { name: "关闭图片编辑" }).click();
      }
    }
    await toolGrid.getByRole("button", { name: /^扩图/ }).click();
    await expect(
      editor.getByRole("combobox", { name: "图片编辑执行连接" }),
    ).toBeVisible();
    await editor
      .getByRole("button", { name: "返回图片编辑", exact: true })
      .click();
    await editor.getByRole("button", { name: "返回图片预览" }).click();
    await page.getByRole("button", { name: "关闭素材预览" }).click();
    expect(
      await media.evaluate((image: HTMLImageElement) => [
        image.naturalWidth,
        image.naturalHeight,
      ]),
    ).toEqual(size);
    await media.dblclick();
    await page.getByRole("button", { name: "图片编辑", exact: true }).click();
    await toolGrid.getByRole("button", { name: /^扩图/ }).click();
    await editor
      .getByRole("button", { name: "前往模型设置", exact: true })
      .click();
    await expect(editor).toHaveCount(0);
    await expect(
      page.getByRole("region", { name: "设置", exact: true }),
    ).toBeVisible();
  });
}

async function openMoreEditorTools(dialog: Locator) {
  const more = dialog.locator("details.image-edit-more");
  if ((await more.getAttribute("open")) === null)
    await more.locator("summary").click();
}

async function canvasImageAction(page: Page, name: string) {
  const node = page.locator(".canvas-node-image").first();
  if ((await node.getAttribute("data-selected")) !== "true")
    await node.locator(".uploaded-image").click();
  await expect(node).toHaveClass(/is-selected/);
  const toolbar = page.getByRole("toolbar", { name: /^图片操作：/ });
  await expect(toolbar).toBeVisible();
  await expect(node.getByRole("button", { name, exact: true })).toHaveCount(0);
  if (name === "放大查看参考图片") {
    await expect
      .poll(async () => {
        const [bar, card, caption, hud, frame] = await Promise.all([
          toolbar.boundingBox(),
          node.locator(".image-preview").boundingBox(),
          node
            .locator(".canvas-card-header, .image-caption")
            .first()
            .boundingBox(),
          page.locator(".canvas-hud").boundingBox(),
          node.boundingBox(),
        ]);
        if (!bar || !card || !hud || !frame) return false;
        const gap = await toolbar.evaluate((element) =>
          Number.parseFloat(
            getComputedStyle(element).getPropertyValue("--kk-space-2"),
          ),
        );
        const safeTop = hud.y + hud.height + gap;
        const aboveFits =
          Math.min(card.y, caption?.y ?? card.y) - bar.height - gap >= safeTop;
        return aboveFits
          ? bar.y >= safeTop - 1 && bar.y + bar.height <= card.y + 1
          : bar.y >= frame.y + frame.height - 1;
      })
      .toBe(true);
    await node.locator(".uploaded-image").dblclick();
    return;
  }
  if (name === "宫格切片") {
    await toolbar
      .getByRole("button", { name: "图片更多操作" })
      .evaluate((button) => (button as HTMLElement).click());
    await page.getByRole("menuitem", { name, exact: true }).click();
  } else {
    await toolbar
      .getByRole("button", { name, exact: true })
      .evaluate((button) => (button as HTMLElement).click());
  }
}

async function editUiEvidence(page: Page, file: string) {
  const state = await page.evaluate(async () => ({
    url: location.href,
    route: location.pathname,
    mode: document
      .querySelector("[data-runtime-mode]")
      ?.getAttribute("data-runtime-mode"),
    entry: document
      .querySelector("[data-runtime-entry]")
      ?.getAttribute("data-runtime-entry"),
    viewport: { width: innerWidth, height: innerHeight },
    regionCount: document.querySelector('[data-testid="edit-region-count"]')
      ?.textContent,
    layers: [...document.querySelectorAll(".image-edit-viewport canvas")].map(
      (c) => ({
        width: (c as HTMLCanvasElement).width,
        height: (c as HTMLCanvasElement).height,
      }),
    ),
    clear: [
      ...document.querySelectorAll<HTMLButtonElement>(
        '.image-edit-toolbar button[aria-label="清除"]',
      ),
    ].map((b) => ({
      disabled: b.disabled,
      height: b.getBoundingClientRect().height,
      fontSize: getComputedStyle(b).fontSize,
    })),
    scripts: await Promise.all(
      [...document.scripts]
        .filter((s) => s.src)
        .map(async (s) => ({
          url: s.src,
          sha256: Array.from(
            new Uint8Array(
              await crypto.subtle.digest(
                "SHA-256",
                await (await fetch(s.src)).arrayBuffer(),
              ),
            ),
          )
            .map((v) => v.toString(16).padStart(2, "0"))
            .join(""),
        })),
    ),
    styles: [...document.styleSheets].map((s) => s.href).filter(Boolean),
  }));
  await writeFile(file, JSON.stringify(state, null, 2) + "\n");
}

async function activeEditProject(page: Page) {
  return page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("kk-studio-next:creation:v1")!)
        .projects[0],
  );
}
async function rectangles(
  page: Page,
  dialog: ReturnType<Page["locator"]>,
  count: number,
) {
  await dialog.getByRole("button", { name: "矩形选区", exact: true }).click();
  const image = (await dialog.locator("canvas.image-original").boundingBox())!;
  for (let i = 0; i < count; i++) {
    const x = (
      count === 2
        ? [0.12, 0.82]
        : count === 3
          ? [0.08, 0.45, 0.82]
          : [0.06, 0.29, 0.57, 0.85]
    )[i];
    await page.mouse.move(
      image.x + image.width * x,
      image.y + image.height * 0.42,
    );
    await page.mouse.down();
    await page.mouse.move(
      image.x + image.width * (x + 0.05),
      image.y + image.height * 0.48,
    );
    await page.mouse.up();
  }
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    `${count} 个编辑区域`,
  );
}

test("declining the first crop approval cancels every queued crop and preserves the draft", async ({
  page,
}) => {
  await configureEdit(page, true);
  let requests = 0;
  await page.route(
    "https://models.example.test/v1/images/edits",
    async (route) => {
      requests++;
      await route.abort();
    },
  );
  const dialog = await editor(page, true);
  await rectangles(page, dialog, 2);
  await dialog.getByRole("textbox", { name: "重绘指令" }).fill("改为玻璃材质");
  await dialog.getByRole("button", { name: "开始重绘", exact: true }).click();
  await page
    .getByRole("dialog", { name: "人工审批任务" })
    .getByRole("button", { name: "取消任务", exact: true })
    .click();
  await expect
    .poll(async () =>
      (await activeEditProject(page)).tasks.map(
        (task: { status: string }) => task.status,
      ),
    )
    .toEqual(["cancelled", "cancelled"]);
  await expect(
    dialog.getByRole("button", { name: "开始重绘", exact: true }),
  ).toBeEnabled();
  expect(requests).toBe(0);
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "2 个编辑区域",
  );
});

test("桌面重绘设置分开显示参考图、提示词、模型和底栏并可切换整图", async ({
  page,
}) => {
  await configureEdit(page, false);
  const dialog = await editor(page, true);
  const input = dialog.locator(".image-edit-input");
  await expect(
    input.getByRole("button", { name: "上传重绘参考图" }),
  ).toBeVisible();
  await expect(input.getByRole("textbox", { name: "重绘指令" })).toBeVisible();
  await expect(input.getByRole("button", { name: "重绘模型" })).toBeVisible();
  await expect(input.locator("[data-voice-state]")).toHaveCount(1);
  await expect(
    dialog
      .locator("footer.image-edit-footer")
      .getByRole("button", { name: "开始重绘" }),
  ).toBeVisible();
  const editorY = (await input
    .getByRole("textbox", { name: "重绘指令" })
    .boundingBox())!.y;
  const modelY = (await input
    .getByRole("button", { name: "重绘模型" })
    .boundingBox())!.y;
  const submitY = (await dialog
    .getByRole("button", { name: "开始重绘" })
    .boundingBox())!.y;
  expect(modelY).toBeGreaterThan(editorY);
  expect(submitY).toBeGreaterThan(modelY);
  const selectionOnly = dialog.getByLabel("只改选区", { exact: true });
  await expect(selectionOnly).toBeChecked();
  await input.getByRole("textbox", { name: "重绘指令" }).fill("将建筑变为暖色");
  const submit = dialog.getByRole("button", { name: "开始重绘", exact: true });
  await expect(submit).toBeDisabled();
  await expect(dialog.getByRole("status")).toContainText("请先框选或涂抹");
  await selectionOnly.uncheck();
  await expect(selectionOnly).not.toBeChecked();
  await expect(submit).toBeEnabled();
});

test("three crops retain partial success, allow a region retry and keep the original and unrelated pixels", async ({
  page,
}) => {
  await configureEdit(page, true);
  let requests = 0;
  const output = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 32;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(0, 0, 32, 32);
    return c.toDataURL().split(",")[1];
  });
  await page.route(
    "https://models.example.test/v1/images/edits",
    async (route) => {
      requests++;
      // Hold the retried output so an older success cannot satisfy its wait.
      if (requests === 4)
        await new Promise((resolve) => setTimeout(resolve, 750));
      if (requests === 2)
        await route.fulfill({
          status: 400,
          json: { error: { message: "fixture invalid crop" } },
        });
      else await route.fulfill({ json: { data: [{ b64_json: output }] } });
    },
  );
  const dialog = await editor(page, true);
  await rectangles(page, dialog, 3);
  await dialog.getByRole("textbox", { name: "重绘指令" }).fill("区域改为红色");
  await dialog.getByRole("button", { name: "开始重绘", exact: true }).click();
  for (let i = 0; i < 3; i++)
    await page.getByRole("button", { name: "批准并提交" }).click();
  await expect
    .poll(async () =>
      (await activeEditProject(page)).tasks.map(
        (t: { status: string }) => t.status,
      ),
    )
    .toEqual(["succeeded", "failed", "succeeded"]);
  await expect(
    dialog.getByRole("button", { name: "重试该区域", exact: true }),
  ).toHaveCount(1);
  const originalTaskIds = new Set(
    (await activeEditProject(page)).tasks.map(
      (task: { id: string }) => task.id,
    ),
  );
  await dialog.getByRole("button", { name: "重试该区域", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect
    .poll(async () => (await activeEditProject(page)).tasks.length)
    .toBe(4);
  const retryTasks = (await activeEditProject(page)).tasks.filter(
    (task: { id: string }) => !originalTaskIds.has(task.id),
  );
  expect(retryTasks).toHaveLength(1);
  const retryTaskId = retryTasks[0].id;
  await expect
    .poll(
      async () =>
        (await activeEditProject(page)).tasks.find(
          (task: { id: string }) => task.id === retryTaskId,
        )?.status,
    )
    .toBe("succeeded");
  const project = await activeEditProject(page),
    tasks = project.tasks;
  expect(tasks).toHaveLength(4);
  expect(tasks.at(-1).id).toBe(retryTaskId);
  expect(
    new Set(
      tasks.map((t: { imageEdit: { groupId: string } }) => t.imageEdit.groupId),
    ).size,
  ).toBe(1);
  expect(requests).toBe(4);
  const original = await archivedPixels(page, tasks[0].imageEdit.sourceAssetId),
    result = await archivedPixels(page, tasks.at(-1).outputs[0].assetId);
  expect(
    project.items.find(
      (item: { assetId: string }) =>
        item.assetId === tasks[0].imageEdit.sourceAssetId,
    ),
  ).toBeTruthy();
  const mask = new Set<number>();
  for (const region of tasks[0].imageEdit.document.regions)
    for (const [y, x, end] of region.runs)
      for (let p = x; p < end; p++) mask.add(y * original.width + p);
  let red = 0;
  for (let p = 0; p < original.width * original.height; p++) {
    if (!mask.has(p))
      expect(result.pixels.slice(p * 4, p * 4 + 4)).toEqual(
        original.pixels.slice(p * 4, p * 4 + 4),
      );
    else if (result.pixels[p * 4] > original.pixels[p * 4]) red++;
  }
  expect(red).toBe(mask.size);
});

test("four independent regions send one full image mask and reject an unmappable return safely", async ({
  page,
}) => {
  await configureEdit(page, true);
  let requests = 0;
  const square =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  await page.route(
    "https://models.example.test/v1/images/edits",
    async (route) => {
      requests++;
      await route.fulfill({ json: { data: [{ b64_json: square }] } });
    },
  );
  const dialog = await editor(page, true);
  await rectangles(page, dialog, 4);
  await dialog.getByRole("textbox", { name: "重绘指令" }).fill("区域改为红色");
  await dialog.getByRole("button", { name: "开始重绘", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect
    .poll(async () => (await activeEditProject(page)).tasks.at(-1)?.status)
    .toBe("failed");
  const project = await activeEditProject(page),
    task = project.tasks.at(-1);
  expect(project.tasks).toHaveLength(1);
  expect(task.imageEdit.crop).toMatchObject({
    x: 0,
    y: 0,
    width: 100,
    height: 80,
  });
  expect(task.imageSize).toBeUndefined();
  expect(task.outputs[0].error).toContain("无法可靠映射");
  expect(project.items).toHaveLength(1);
  expect(requests).toBe(1);
});

test("confirmed color instructions send with an empty composer and native union retains a labeled annotation", async ({
  page,
}) => {
  await configureEdit(page, true);
  let requests = 0;
  await page.route(
    "https://models.example.test/v1/images/edits",
    async (route) => {
      requests++;
      await route.fulfill({
        json: {
          data: [
            {
              b64_json:
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
            },
          ],
        },
      });
    },
  );
  const dialog = await editor(page, true);
  await openMoreEditorTools(dialog);
  await dialog.getByRole("button", { name: "取色标注", exact: true }).click();
  for (const [x, y, instruction] of [
    [50, 40, "改成水流"],
    [71, 29, "改为金属"],
  ] as const) {
    const box = (await dialog.locator("canvas.image-original").boundingBox())!;
    await page.mouse.click(
      box.x + (box.width * x) / 100,
      box.y + (box.height * y) / 80,
    );
    await dialog
      .getByRole("textbox", { name: "色块修改意见" })
      .fill(instruction);
    await dialog.getByRole("button", { name: "确认", exact: true }).click();
  }
  await expect(
    dialog.locator(".image-edit-tags").getByRole("button"),
  ).toHaveCount(2);
  await expect(dialog.getByRole("textbox", { name: "重绘指令" })).toHaveValue(
    "",
  );
  await dialog.getByRole("button", { name: "开始重绘", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect
    .poll(async () => (await activeEditProject(page)).tasks.at(-1)?.status)
    .toBe("succeeded");
  const task = (await activeEditProject(page)).tasks.at(-1);
  expect(task.attachments).toHaveLength(2);
  expect(task.imageEdit.nativeMask).toBe(true);
  expect(task.prompt).toContain("红色-A：改成水流");
  expect(task.prompt).toContain("红色-B：改为金属");
  expect(requests).toBe(1);
});

async function editor(
  page: Page,
  configured = false,
  separateColors = false,
  original?: { name: string; mimeType: string; buffer: Buffer },
) {
  if (!configured) await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const node = page.locator(".canvas-node-image").first();
  const fixture = configured
    ? await page.evaluate((separateColors) => {
        const c = document.createElement("canvas");
        c.width = 100;
        c.height = 80;
        const ctx = c.getContext("2d")!;
        const gradient = ctx.createLinearGradient(0, 0, 100, 80);
        gradient.addColorStop(0, "#dddddd");
        gradient.addColorStop(1, "#999999");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 100, 80);
        ctx.fillStyle = "#2255aa";
        if (separateColors) {
          for (const [x, y] of [
            [20, 18],
            [68, 18],
            [20, 58],
            [68, 58],
          ])
            ctx.fillRect(x, y, 8, 8);
        } else {
          ctx.fillRect(35, 25, 30, 30);
          ctx.fillStyle = "#55bb44";
          ctx.fillRect(67, 25, 8, 8);
        }
        return c.toDataURL().split(",")[1];
      }, separateColors)
    : undefined;
  await node
    .locator('input[type="file"]')
    .first()
    .setInputFiles(
      original ??
        (fixture
          ? {
              name: "mask-fixture.png",
              mimeType: "image/png",
              buffer: Buffer.from(fixture, "base64"),
            }
          : "public/fixtures/demo/blue-hour.png"),
    );
  await expect(node.locator(".uploaded-image")).toBeVisible();
  await canvasImageAction(page, "局部重绘");
  return page.getByRole("dialog", { name: "局部重绘" });
}

test("image capability actions open production setup when a local connection is missing", async ({
  page,
}) => {
  const dialog = await editor(page);
  const modes = dialog.getByRole("group", { name: "图片编辑模式" });
  await modes.getByRole("button", { name: "高清增强", exact: true }).click();
  await expect(
    dialog.getByRole("region", { name: "高清增强设置" }),
  ).toContainText("尚未配置本地");
  await modes.getByRole("button", { name: "局部重绘", exact: true }).click();
  for (const label of ["扩图", "图层拆分"]) {
    await openMoreEditorTools(dialog);
    const button = dialog.getByRole("button", { name: label, exact: true });
    await expect(button).toBeVisible();
    await expect(button).toBeEnabled();
    await button.click();
    const setup = page.getByRole("dialog", { name: label, exact: true });
    await expect(setup).toBeVisible();
    expect(
      await setup.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    ).not.toBe("rgba(0, 0, 0, 0)");
    await expect(setup.getByText(/尚未配置本地/)).toBeVisible();
    await expect(
      setup.getByRole("button", { name: "前往模型设置", exact: true }),
    ).toBeEnabled();
    await setup.getByRole("button", { name: "关闭", exact: true }).click();
  }
});

test("manual grid slicing previews, adjusts and downloads local PNG copies without changing the original", async ({
  page,
}, info) => {
  const redraw = await editor(page);
  await openMoreEditorTools(redraw);
  const entry = redraw.getByRole("button", { name: "宫格切片", exact: true });
  await entry.click();
  const modal = page.getByRole("dialog", { name: "手动宫格切片", exact: true });
  const cell = modal.getByRole("button", { name: "选择切片 #1", exact: true });
  const width = modal.getByRole("spinbutton", { name: "宽度", exact: true });
  const height = modal.getByRole("spinbutton", { name: "高度", exact: true });
  const x = modal.getByRole("spinbutton", { name: "X", exact: true });
  const confirm = modal.getByRole("button", { name: "切出 6 张", exact: true });
  await expect(modal.getByRole("button", { name: /^选择切片 #/ })).toHaveCount(
    6,
  );
  await expect(cell).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(modal.locator(".manual-grid-fields label").first()).toHaveCSS(
    "display",
    "grid",
  );
  const readOriginalAsset = async () =>
    (await activeEditProject(page))?.items[0]?.assetId;
  await expect.poll(readOriginalAsset).toBeTruthy();
  const originalAsset = await readOriginalAsset();
  const initialWidth = Number(await width.inputValue());
  const initialHeight = Number(await height.inputValue());
  const handle = (await modal.locator('[data-corner="右下"]').boundingBox())!;
  const targetX = handle.x + handle.width / 2;
  const targetY = handle.y + handle.height / 2;
  await page.mouse.move(targetX, targetY);
  await page.mouse.down();
  await page.mouse.move(targetX - 12, targetY - 9);
  await page.mouse.up();
  expect(Number(await width.inputValue())).toBeLessThan(initialWidth);
  expect(Number(await height.inputValue())).toBeLessThan(initialHeight);
  await cell.focus();
  await cell.press("ArrowRight");
  await expect(x).toHaveValue("1");
  await x.fill("100000");
  await expect(modal.getByRole("alert")).toHaveText(/必须在原图内/);
  await expect(confirm).toBeDisabled();
  await modal.getByRole("button", { name: "重置切片" }).click();
  await expect(x).toHaveValue("0");
  await width.fill(String(initialWidth - 7));
  await expect(confirm).toBeEnabled();
  await modal.screenshot({ path: info.outputPath("manual-grid-2x3.png") });
  await confirm.click();

  const results = page.getByRole("dialog", { name: "宫格切片结果" });
  await expect(results.getByRole("link", { name: /^下载 #/ })).toHaveCount(6);
  const downloaded = page.waitForEvent("download");
  await results.getByRole("link", { name: "下载 #1", exact: true }).click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toMatch(/-1\.png$/);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  expect(bytes.readUInt32BE(16)).toBe(initialWidth - 7);
  expect(bytes.readUInt32BE(20)).toBe(initialHeight);
  expect((await activeEditProject(page)).items[0].assetId).toBe(originalAsset);
  await results.screenshot({
    path: info.outputPath("manual-grid-results.png"),
  });
  await results.getByRole("button", { name: "返回调整" }).click();
  await expect(width).toHaveValue(String(initialWidth - 7));
  await modal.getByRole("combobox", { name: "布局" }).selectOption("3");
  await expect(modal.getByRole("button", { name: /^选择切片 #/ })).toHaveCount(
    9,
  );
  await expect(width).toHaveValue(String(initialWidth));
  await modal.screenshot({ path: info.outputPath("manual-grid-3x3.png") });
  await page.keyboard.press("Escape");
  await expect(entry).toBeFocused();
  await redraw.getByRole("button", { name: "取消", exact: true }).click();
  await canvasImageAction(page, "宫格切片");
  await expect(modal).toBeVisible();
});

for (const width of [320, 390]) {
  test(`${width}px 手动宫格可微调并逐张下载`, async ({ page }, info) => {
    const redraw = await editor(page);
    await page.setViewportSize({ width, height: 844 });
    await openMoreEditorTools(redraw);
    await redraw.getByRole("button", { name: "宫格切片", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "手动宫格切片" });
    const preview = (await dialog.boundingBox())!;
    expect(preview.x).toBeGreaterThanOrEqual(0);
    expect(preview.x + preview.width).toBeLessThanOrEqual(width);
    const size = dialog.getByRole("spinbutton", { name: "宽度", exact: true });
    const layout = dialog.getByRole("combobox", { name: "布局" });
    await expect(layout).toHaveValue("2");
    expect((await layout.boundingBox())!.width).toBeGreaterThan(
      (await size.boundingBox())!.width * 2,
    );
    await size.fill(String(Number(await size.inputValue()) - 1));
    await dialog.screenshot({
      path: info.outputPath("manual-grid-narrow.png"),
    });
    await dialog
      .getByRole("button", { name: "切出 6 张", exact: true })
      .click();
    const results = page.getByRole("dialog", { name: "宫格切片结果" });
    await expect(results.getByRole("link", { name: /^下载 #/ })).toHaveCount(6);
    const pending = page.waitForEvent("download");
    await results.getByRole("link", { name: "下载 #1", exact: true }).click();
    expect((await pending).suggestedFilename()).toMatch(/-1\.png$/);
    await results.screenshot({
      path: info.outputPath("manual-grid-result-narrow.png"),
    });
  });
}

test("saved mixed masks can be cleared, undone and redone before whole-image editing", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1099, height: 900 });
  await configureEdit(page, false);
  const dialog = await editor(page, true);
  await rectangles(page, dialog, 1);
  await dialog.getByRole("button", { name: "标注", exact: true }).click();
  let box = (await dialog.locator("canvas.image-original").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.65);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.65);
  await page.mouse.up();
  await openMoreEditorTools(dialog);
  await dialog.getByRole("button", { name: "取色标注", exact: true }).click();
  box = (await dialog.locator("canvas.image-original").boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await dialog
    .getByRole("textbox", { name: "色块修改意见" })
    .fill("区域修改意见");
  await dialog.getByRole("button", { name: "确认", exact: true }).click();
  await dialog.getByRole("textbox", { name: "重绘指令" }).fill("全图改为红色");
  await expect
    .poll(
      async () =>
        (await activeEditProject(page))?.items[0]?.imageEditDraft?.regions
          .length,
    )
    .toBe(3);
  await expect
    .poll(async () => (await activeEditProject(page)).items[0].imageEditPrompt)
    .toBe("全图改为红色");
  const original = (await activeEditProject(page)).items[0];
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(dialog).toBeHidden();
  await canvasImageAction(page, "局部重绘");
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "3 个编辑区域",
  );
  await expect(
    dialog.getByRole("button", { name: "撤销编辑", exact: true }),
  ).toBeDisabled();
  await openMoreEditorTools(dialog);
  const clear = dialog.getByRole("button", {
    name: "清除",
    exact: true,
  });
  await expect(clear).toBeVisible();
  await dialog.getByRole("button", { name: "复位图片", exact: true }).click();
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "3 个编辑区域",
  );
  await clear.click();
  await expect
    .poll(
      async () =>
        (await activeEditProject(page)).items[0].imageEditDraft?.regions.length,
    )
    .toBe(0);
  await expect(clear).toBeDisabled();
  await expect(dialog.getByRole("textbox", { name: "重绘指令" })).toHaveValue(
    "全图改为红色",
  );
  await dialog.getByRole("button", { name: "撤销编辑", exact: true }).click();
  await expect
    .poll(async () => (await activeEditProject(page)).items[0].imageEditDraft)
    .toEqual(original.imageEditDraft);
  await dialog.getByRole("button", { name: "重做编辑", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await activeEditProject(page)).items[0].imageEditDraft?.regions.length,
    )
    .toBe(0);
  const cleared = (await activeEditProject(page)).items[0];
  expect(cleared.assetId).toBe(original.assetId);
  expect(cleared.imageEditDraft.colorCounters).toEqual(
    original.imageEditDraft.colorCounters,
  );
  await page.screenshot({ path: info.outputPath("cleared-mask-editor.png") });
  await editUiEvidence(page, info.outputPath("cleared-mask-editor.json"));
  const output = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 100;
    c.height = 80;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(0, 0, 100, 80);
    return c.toDataURL().split(",")[1];
  });
  let requests = 0;
  await page.route(
    "https://models.example.test/v1/images/edits",
    async (route) => {
      requests++;
      expect(
        route.request().postDataBuffer()!.toString("latin1"),
      ).not.toContain('name="mask"');
      await route.fulfill({ json: { data: [{ b64_json: output }] } });
    },
  );
  const submit = dialog.getByRole("button", { name: "开始重绘", exact: true });
  await expect(submit).toBeDisabled();
  await dialog.getByRole("checkbox", { name: "只改选区" }).uncheck();
  await submit.click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect
    .poll(async () => (await activeEditProject(page)).tasks.at(-1)?.status)
    .toBe("succeeded");
  const task = (await activeEditProject(page)).tasks.at(-1);
  expect(task.imageEdit).toBeUndefined();
  expect(task.imageEditContext.originalAssetId).toBe(original.assetId);
  expect(requests).toBe(1);
  const results = dialog.getByRole("group", { name: "已完成结果" });
  await expect(results).toHaveAttribute("data-pencil-node", "U0NVUO");
  await results.getByRole("button", { name: /查看结果/ }).click();
  const preview = dialog.getByRole("region", { name: "编辑结果预览" });
  await expect(preview).toHaveAttribute("data-pencil-node", "c77VI");
  await expect(preview.locator('[data-pencil-node="o1nBa"]')).toBeVisible();
  await expect(preview.getByRole("img")).toBeVisible();
  await preview.getByRole("button", { name: "查看前后对比" }).click();
  await expect(preview.getByRole("slider", { name: "对比位置" })).toHaveValue(
    "50",
  );
  await expect(
    preview.getByRole("button", { name: "查看前后对比" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(dialog.getByRole("dialog", { name: "图片对比" })).toHaveCount(0);
  await dialog.screenshot({
    path: info.outputPath("inline-editor-result.png"),
  });
  await preview.getByRole("button", { name: "返回编辑" }).click();
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "0 个编辑区域",
  );
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.locator(".project-library-card").first().click();
  await canvasImageAction(page, "局部重绘");
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "0 个编辑区域",
  );
  expect(
    (await activeEditProject(page)).items[0].imageEditDraft.colorCounters,
  ).toEqual(original.imageEditDraft.colorCounters);
});

for (const count of [2, 4])
  test(`empty composer compiles ${count} color instructions once and keeps crop opinions separate`, async ({
    page,
  }, info) => {
    await configureEdit(page, true);
    const dialog = await editor(page, true, true);
    await openMoreEditorTools(dialog);
    await dialog.getByRole("button", { name: "取色标注", exact: true }).click();
    const instructions = Array.from(
      { length: count },
      (_, i) => `唯一意见${i}：${"保持质感".repeat(136)}`,
    );
    for (let i = 0; i < count; i++) {
      const box = (await dialog
        .locator("canvas.image-original")
        .boundingBox())!;
      const [x, y] = [
        [24, 22],
        [72, 22],
        [24, 62],
        [72, 62],
      ][i];
      await page.mouse.click(
        box.x + (box.width * x) / 100,
        box.y + (box.height * y) / 80,
      );
      await dialog
        .getByRole("textbox", { name: "色块修改意见" })
        .fill(instructions[i]);
      await dialog.getByRole("button", { name: "确认", exact: true }).click();
    }
    await expect(dialog.getByRole("textbox", { name: "重绘指令" })).toHaveValue(
      "",
    );
    const output = await page.evaluate((full) => {
      const c = document.createElement("canvas");
      c.width = full ? 100 : 32;
      c.height = full ? 80 : 32;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#ff0000";
      ctx.fillRect(0, 0, c.width, c.height);
      return c.toDataURL().split(",")[1];
    }, count === 4);
    let requests = 0;
    await page.route(
      "https://models.example.test/v1/images/edits",
      async (route) => {
        requests++;
        await route.fulfill({ json: { data: [{ b64_json: output }] } });
      },
    );
    await dialog.getByRole("button", { name: "开始重绘", exact: true }).click();
    const taskCount = count === 4 ? 1 : 2;
    for (let i = 0; i < taskCount; i++)
      await page
        .getByRole("button", { name: "批准并提交" })
        .click({ timeout: 5000 });
    await expect
      .poll(async () =>
        (await activeEditProject(page)).tasks.map(
          (t: { status: string }) => t.status,
        ),
      )
      .toEqual(Array(taskCount).fill("succeeded"));
    const tasks = (await activeEditProject(page)).tasks;
    expect(requests).toBe(taskCount);
    for (const [i, task] of tasks.entries()) {
      expect(task.prompt.length).toBeLessThanOrEqual(4000);
      for (const [j, text] of instructions.entries())
        expect(task.prompt.split(text).length - 1).toBe(
          count === 4 || i === j ? 1 : 0,
        );
    }
    await page.screenshot({
      path: info.outputPath(`color-only-${count}-success.png`),
    });
    await editUiEvidence(
      page,
      info.outputPath(`color-only-${count}-success.json`),
    );
  });
test("unified image tools keep original coordinates across zoom, reset and undo/redo", async ({
  page,
}, info) => {
  const dialog = await editor(page);
  await expect(
    dialog.getByRole("button", { name: "矩形选区", exact: true }),
  ).toBeVisible();
  const viewport = dialog.getByRole("region", { name: "图片编辑画布" });
  await expect(viewport.locator("canvas.image-original")).toBeVisible();
  await dialog.getByRole("button", { name: "矩形选区", exact: true }).click();
  const box = (await viewport.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6);
  await page.mouse.up();
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "1 个编辑区域",
  );
  await expect
    .poll(
      async () =>
        (await activeEditProject(page))?.items.find(
          (i: { imageEditDraft?: { regions: unknown[] } }) => i.imageEditDraft,
        )?.imageEditDraft?.regions.length,
    )
    .toBe(1);
  const before = await page.evaluate(
    () =>
      JSON.parse(
        localStorage.getItem("kk-studio-next:creation:v1")!,
      ).projects[0].items.find(
        (i: { imageEditDraft?: unknown }) => i.imageEditDraft,
      )?.imageEditDraft,
  );
  await page.mouse.wheel(0, -250);
  await dialog.getByRole("button", { name: "复位图片", exact: true }).click();
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "1 个编辑区域",
  );
  await dialog.getByRole("button", { name: "撤销编辑", exact: true }).click();
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "0 个编辑区域",
  );
  await expect
    .poll(
      async () =>
        (await activeEditProject(page))?.items.find(
          (i: { imageEditDraft?: { regions: unknown[] } }) => i.imageEditDraft,
        )?.imageEditDraft?.regions.length,
    )
    .toBe(0);
  await dialog.getByRole("button", { name: "重做编辑", exact: true }).click();
  await expect
    .poll(
      async () =>
        (await activeEditProject(page))?.items.find(
          (i: { imageEditDraft?: { regions: unknown[] } }) => i.imageEditDraft,
        )?.imageEditDraft?.regions.length,
    )
    .toBe(1);
  const after = await page.evaluate(
    () =>
      JSON.parse(
        localStorage.getItem("kk-studio-next:creation:v1")!,
      ).projects[0].items.find(
        (i: { imageEditDraft?: unknown }) => i.imageEditDraft,
      )?.imageEditDraft,
  );
  // Missing counters and an empty record have the same meaning. History keeps
  // counters monotonic, while dimensions, region IDs and every run stay exact.
  expect({ ...after, colorCounters: after.colorCounters ?? {} }).toEqual({
    ...before,
    colorCounters: before.colorCounters ?? {},
  });
  await expect(
    dialog.getByRole("button", { name: "开始重绘", exact: true }),
  ).toBeDisabled();
  await page.screenshot({ path: info.outputPath("mask-editor.png") });
});

async function configureEdit(page: Page, native: boolean) {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await page.getByRole("button", { name: "API 服务", exact: true }).click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("fixture-key");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page.evaluate((native) => {
    const connections = JSON.parse(
      localStorage.getItem("kk-studio-next:provider-connections:v1")!,
    );
    localStorage.setItem(
      "kk-studio:model-catalog:v1",
      JSON.stringify(
        connections.map(
          (c: { id: string; baseUrl: string; credentialRef: string }) => ({
            ...c,
            fetchedAt: Date.now(),
            models: [
              {
                id: "image-test",
                kind: "image",
                sizes: ["1024x1024", "2048x2048"],
                image: {
                  generate: true,
                  edit: !native,
                  inpaint: native,
                  maxReferences: 6,
                },
                source: "manual",
              },
            ],
          }),
        ),
      ),
    );
    window.dispatchEvent(new Event("kk:model-provider-changed"));
  }, native);
}

async function archivedPixels(page: Page, assetId: string) {
  return page.evaluate(async (id) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("kk-studio-assets", 1);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const row = await new Promise<{ blob: Blob }>((resolve, reject) => {
      const r = db.transaction("blobs").objectStore("blobs").get(id);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    db.close();
    const bitmap = await createImageBitmap(row.blob),
      canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return {
      width: canvas.width,
      height: canvas.height,
      pixels: Array.from(
        ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      ),
    };
  }, assetId);
}

for (const native of [true, false])
  test(`${native ? "native PNG mask" : "annotated reference fallback"} sends a square edit and protects every outside pixel`, async ({
    page,
  }, info) => {
    await configureEdit(page, native);
    let body: Buffer | undefined;
    let contentType = "";
    let requests = 0;
    const output = await page.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = c.height = 32;
      const ctx = c.getContext("2d")!;
      ctx.fillStyle = "#ff0000";
      ctx.fillRect(0, 0, 32, 32);
      return c.toDataURL().split(",")[1];
    });
    await page.route(
      "https://models.example.test/v1/images/edits",
      async (route) => {
        requests++;
        body = route.request().postDataBuffer()!;
        contentType = route.request().headers()["content-type"];
        await route.fulfill({ json: { data: [{ b64_json: output }] } });
      },
    );
    const dialog = await editor(page, true);
    const viewport = dialog.getByRole("region", { name: "图片编辑画布" });
    await dialog.getByRole("button", { name: "矩形选区", exact: true }).click();
    const box = (await viewport.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.43, box.y + box.height * 0.43);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.57, box.y + box.height * 0.57);
    await page.mouse.up();
    await expect(dialog.getByTestId("edit-region-count")).toHaveText(
      "1 个编辑区域",
    );
    await dialog
      .getByRole("textbox", { name: "重绘指令" })
      .fill("把选区改为红色");
    await page.evaluate(() => document.fonts.ready);
    await dialog.locator("textarea").blur();
    const beforeDom = await dialog.evaluate((element) => element.outerHTML);
    await dialog.screenshot({
      path: info.outputPath("inpaint-before.png"),
      animations: "disabled",
      caret: "hide",
    });
    await dialog.screenshot({
      path: info.outputPath("inpaint-before-control.png"),
      animations: "disabled",
      caret: "hide",
    });
    await dialog.getByRole("button", { name: "开始重绘", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "批准并提交" }),
    ).toBeVisible();
    expect(requests).toBe(0);
    await page
      .getByRole("button", { name: "批准并提交" })
      .click({ timeout: 5000 });
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("kk-studio-next:creation:v1")!,
            ).projects[0].tasks.at(-1)?.status,
        ),
      )
      .toBe("succeeded");
    const task = await page.evaluate(() =>
      JSON.parse(
        localStorage.getItem("kk-studio-next:creation:v1")!,
      ).projects[0].tasks.at(-1),
    );
    expect(task.imageSize).toBe("1024x1024");
    expect(task.imageEdit.nativeMask).toBe(native);
    expect(body!.toString("latin1").includes('name="mask"')).toBe(native);
    expect(task.attachments).toHaveLength(native ? 1 : 2);
    const before = await archivedPixels(page, task.imageEdit.sourceAssetId),
      after = await archivedPixels(page, task.outputs[0].assetId);
    expect([after.width, after.height]).toEqual([before.width, before.height]);
    const selected = new Set<number>();
    for (const region of task.imageEdit.document.regions)
      for (const [y, start, end] of region.runs)
        for (let x = start; x < end; x++) selected.add(y * before.width + x);
    let changed = 0;
    for (let p = 0; p < before.width * before.height; p++) {
      if (!selected.has(p)) {
        for (let c = 0; c < 4; c++)
          if (before.pixels[p * 4 + c] !== after.pixels[p * 4 + c])
            throw new Error(`outside pixel changed at ${p}`);
      } else if (before.pixels[p * 4] !== after.pixels[p * 4]) changed++;
    }
    expect(changed).toBeGreaterThan(0);
    expect(requests).toBe(1);
    await expect(page.locator(".project-save-state")).toContainText("已保存");
    const dispatches = await page.evaluate(
      () => performance.getEntriesByName("kk:capability:image.inpaint").length,
    );
    expect(dispatches).toBe(1);
    const project = await activeEditProject(page);
    const assets = await editArchiveEvidence(page);
    const afterDom = await dialog.evaluate((element) => element.outerHTML);
    await dialog.screenshot({
      path: info.outputPath("inpaint-after.png"),
      animations: "disabled",
      caret: "hide",
    });
    await dialog.screenshot({
      path: info.outputPath("inpaint-after-control.png"),
      animations: "disabled",
      caret: "hide",
    });
    await page.reload();
    const restored = await activeEditProject(page);
    expect(restored.tasks).toEqual(project.tasks);
    expect(await editArchiveEvidence(page)).toEqual(assets);
    await info.attach("inpaint-parity", {
      body: Buffer.from(
        JSON.stringify(
          {
            native,
            dispatches,
            requests,
            request: await editRequestEvidence(body!, contentType),
            project,
            assets,
            restored,
            beforeDom,
            afterDom,
          },
          null,
          2,
        ),
      ),
      contentType: "application/json",
    });
  });

test("archived image previews expose the shared lightbox and edit actions", async ({
  page,
}) => {
  const dialog = await editor(page);
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await canvasImageAction(page, "放大查看参考图片");
  const lightbox = page.getByRole("dialog", { name: /预览/ });
  await expect(
    lightbox.getByRole("button", { name: "重绘当前图片", exact: true }),
  ).toBeVisible();
  await lightbox
    .getByRole("button", { name: "重绘当前图片", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "矩形选区", exact: true }),
  ).toBeVisible();
});
for (const color of [false, true])
  test(`a second touch cancels a pending ${color ? "color fill" : "brush"} and never creates an accidental mask`, async ({
    page,
  }) => {
    await page.goto("/");
    const dialog = await editor(page, true);
    if (color) await openMoreEditorTools(dialog);
    await dialog
      .getByRole("button", {
        name: color ? "取色标注" : "标注",
        exact: true,
      })
      .click();
    const viewport = dialog.getByRole("region", { name: "图片编辑画布" });
    await viewport.evaluate((element) => {
      const r = element.getBoundingClientRect(),
        image = element
          .querySelector("canvas.image-original")!
          .getBoundingClientRect();
      const event = (type: string, id: number, x: number, y: number) =>
        element.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            pointerId: id,
            pointerType: "touch",
            clientX: r.x + x,
            clientY: r.y + y,
            button: 0,
          }),
        );
      const x = image.x - r.x + image.width / 2,
        y = image.y - r.y + image.height / 2;
      event("pointerdown", 1, x, y);
      event("pointermove", 1, x + 5, y + 5);
      event("pointerdown", 2, x + 30, y + 30);
      event("pointermove", 2, x + 50, y + 50);
      event("pointerup", 2, x + 50, y + 50);
      event("pointerup", 1, x + 5, y + 5);
    });
    await expect(dialog.getByTestId("edit-region-count")).toHaveText(
      "0 个编辑区域",
    );
  });

test("narrow image editor keeps its draggable toolbar within the canvas and persists edits after closing", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const dialog = await editor(page);
  const viewport = dialog.getByRole("region", { name: "图片编辑画布" });
  await dialog.getByRole("button", { name: "矩形选区", exact: true }).click();
  const image = (await dialog.locator("canvas.image-original").boundingBox())!;
  await page.mouse.move(
    image.x + image.width * 0.3,
    image.y + image.height * 0.3,
  );
  await page.mouse.down();
  await page.mouse.move(
    image.x + image.width * 0.5,
    image.y + image.height * 0.5,
  );
  await page.mouse.up();
  const toolbar = dialog.locator(".image-edit-toolbar"),
    grip = dialog.getByRole("button", { name: "拖动编辑工具栏" });
  const handle = (await grip.boundingBox())!;
  await page.mouse.move(
    handle.x + handle.width / 2,
    handle.y + handle.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(2000, -1000);
  await page.mouse.up();
  const bounds = (await viewport.boundingBox())!,
    tools = (await toolbar.boundingBox())!;
  expect(tools.x).toBeGreaterThanOrEqual(bounds.x);
  expect(tools.y).toBeGreaterThanOrEqual(bounds.y);
  expect(tools.x + tools.width).toBeLessThanOrEqual(
    bounds.x + bounds.width + 1,
  );
  expect(tools.y + tools.height).toBeLessThanOrEqual(
    bounds.y + bounds.height + 1,
  );
  await page.screenshot({ path: info.outputPath("mask-editor-narrow.png") });
  await dialog.getByRole("button", { name: "取消", exact: true }).click();
  await canvasImageAction(page, "局部重绘");
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "1 个编辑区域",
  );
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.locator(".project-library-card").first().click();
  await canvasImageAction(page, "局部重绘");
  await expect(dialog.getByTestId("edit-region-count")).toHaveText(
    "1 个编辑区域",
  );
});

test("desktop editing modes and tools follow Pen and preserve the redraw selection", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const dialog = await editor(page);
  const modes = dialog.getByRole("group", { name: "图片编辑模式" });
  const tools = dialog.getByRole("group", { name: "选区工具", exact: true });
  const preview = dialog.getByRole("region", { name: "图片编辑画布" });
  const viewing = dialog.getByRole("group", { name: "图片查看工具" });
  await expect(dialog.getByRole("heading", { name: "图片编辑" })).toBeVisible();
  await expect(modes.getByRole("button")).toHaveText([
    "高清增强",
    "局部重绘",
    "裁切",
  ]);
  await expect(tools.getByRole("button", { name: "矩形选区" })).toBeVisible();
  const stage = (await preview.boundingBox())!;
  const toolBox = (await tools.boundingBox())!;
  expect(toolBox.y - stage.y).toBeLessThan(stage.height / 4);
  expect((await viewing.boundingBox())!.y).toBeGreaterThanOrEqual(
    stage.y + stage.height,
  );
  const grip = tools.getByRole("button", { name: "拖动编辑工具栏" });
  const grab = (await grip.boundingBox())!;
  await page.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    grab.x + grab.width / 2,
    stage.y + stage.height - grab.height / 2,
  );
  await page.mouse.up();
  await openMoreEditorTools(dialog);
  await expect(tools.locator("details")).toHaveAttribute("data-side", "above");
  await tools.getByRole("button", { name: "取色标注" }).click();
  await expect(tools.locator("summary")).toBeFocused();
  const dragged = (await tools.boundingBox())!;
  await dialog
    .getByRole("textbox", { name: "重绘指令" })
    .fill("在原图上保留草稿");
  await modes.getByRole("button", { name: "裁切", exact: true }).click();
  const crop = dialog.getByRole("region", { name: "裁切设置" });
  await expect(crop.getByRole("button", { name: "另存副本" })).toBeEnabled();
  const ratios = crop.getByRole("group", { name: "宽高比例" });
  await ratios.getByRole("button", { name: "1:1" }).click();
  const height = crop.getByRole("spinbutton", { name: "高度" });
  const width = crop.getByRole("spinbutton", { name: "宽度" });
  const squareSize = Number(await height.inputValue());
  await expect(width).toHaveValue(String(squareSize));
  await width.fill(String(squareSize - 24));
  await expect(height).toHaveValue(String(squareSize - 24));
  await width.fill(String(squareSize - 8));
  await expect(height).toHaveValue(String(squareSize - 8));
  await ratios.getByRole("button", { name: "自由" }).click();
  const requestedWidth = Number(await width.inputValue()) - 8;
  await width.fill(String(requestedWidth));
  await crop.getByRole("button", { name: "另存副本" }).click();
  await expect(crop.getByRole("link", { name: "下载裁切图" })).toBeVisible();
  await expect
    .poll(() =>
      crop
        .getByRole("img", { name: "裁切结果" })
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    )
    .toBe(requestedWidth);
  await modes.getByRole("button", { name: "局部重绘", exact: true }).click();
  await expect(dialog.getByRole("textbox", { name: "重绘指令" })).toHaveValue(
    "在原图上保留草稿",
  );
  expect(Math.abs((await tools.boundingBox())!.y - dragged.y)).toBeLessThan(2);
});

test("图片预览可切换原图和结果，并下载未变更的 JPEG 原件", async ({
  page,
}, testInfo) => {
  await configureEdit(page, true);
  const images = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 100;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#1277a4";
    context.fillRect(0, 0, 100, 100);
    const original = canvas.toDataURL("image/jpeg").split(",")[1];
    context.fillStyle = "#e54835";
    context.fillRect(0, 0, 100, 100);
    return { original, result: canvas.toDataURL("image/png").split(",")[1] };
  });
  await page.route("https://models.example.test/v1/images/edits", (route) =>
    route.fulfill({ json: { data: [{ b64_json: images.result }] } }),
  );
  const original = Buffer.from(images.original, "base64");
  const editorDialog = await editor(page, true, false, {
    name: "原件.jpeg",
    mimeType: "image/jpeg",
    buffer: original,
  });
  await rectangles(page, editorDialog, 1);
  await editorDialog
    .getByRole("textbox", { name: "重绘指令" })
    .fill("换成红色");
  await editorDialog.getByRole("button", { name: "开始重绘" }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect
    .poll(async () => (await activeEditProject(page)).tasks.at(-1)?.status)
    .toBe("succeeded");
  await editorDialog.getByRole("button", { name: "关闭图片编辑" }).click();
  await canvasImageAction(page, "放大查看参考图片");

  const preview = page.getByRole("dialog", { name: "预览参考图片" });
  const nav = preview.getByRole("navigation", { name: "图片浏览" });
  const previous = nav.getByRole("button", { name: "上一张图片" });
  const next = nav.getByRole("button", { name: "下一张图片" });
  await expect(nav).toContainText("1 / 2");
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(nav).toContainText("2 / 2");
  await expect(next).toBeDisabled();
  const stage = preview.getByRole("region", { name: "图片预览画布" });
  await stage.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(nav).toContainText("1 / 2");
  await expect(preview).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(nav).toContainText("2 / 2");
  await previous.click();
  await expect(
    preview.getByRole("heading", { name: "原件.jpeg" }),
  ).toBeVisible();
  await preview.getByRole("button", { name: "查看原件.jpeg" }).click();
  const downloadLink = preview.getByRole("link", { name: "下载原图" });
  await expect(downloadLink).toHaveAttribute("download", "原件.jpeg");
  await page.screenshot({
    path: testInfo.outputPath("related-original-preview.png"),
  });
  const downloaded = page.waitForEvent("download");
  await downloadLink.click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toBe("原件.jpeg");
  expect(await readFile(await download.path())).toEqual(original);
  await page.keyboard.press("Escape");
  await expect(preview).toHaveCount(0);
  await expect(
    page.getByTestId(/^canvas-node-added-image-/).first(),
  ).toHaveClass(/is-selected/);
});
