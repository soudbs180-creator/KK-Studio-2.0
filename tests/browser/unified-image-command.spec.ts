import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test, type Page, type Route } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  openOfficialApi,
  expandProviderAdvanced,
  waitForConversationPanelSettled,
  panCanvasToRevealAction,
} from "./helpers";
import type { ProviderConnection } from "../../src/domain/providerConnections";

const generationsEndpoint = "https://models.example.test/v1/images/generations";
const editsEndpoint = "https://models.example.test/v1/images/edits";
const providerKey = "kk-studio-next:provider-connections:v1";
const creationKey = "kk-studio-next:creation:v1";
const pixel =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const referencePath = "public/fixtures/demo/blue-hour.png";

async function openWorkspace(page: Page): Promise<void> {
  // Browser credentials intentionally live in memory; stay in the same document.
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  await waitForConversationPanelSettled(page);
}

async function configure(page: Page, model = "image-test"): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("API Key", { exact: true }).fill("fixture-key");
  await page.getByLabel("模型名称").fill(model);
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
}

async function selectImageNode(page: Page) {
  // A new project is intentionally empty; create the source through the UI.
  await expect(page.locator(".canvas-node-image")).toHaveCount(0);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const node = page.locator(".canvas-node-image").first();
  await expect(node).toHaveClass(/is-selected/);
  await expect(
    page.getByTestId("image-composer").getByLabel("图片提示词"),
  ).toBeVisible();
  return node;
}

async function selectAddedImageNode(page: Page) {
  const node = page.getByTestId(/^canvas-node-added-image-/).first();
  await node.click();
  await expect(
    page.getByTestId("image-composer").getByLabel("图片提示词"),
  ).toBeVisible();
  return node;
}

async function expectComposerExpansion(
  composer: ReturnType<Page["locator"]>,
  expanded: boolean,
) {
  await expect(
    composer.getByRole("button", {
      name: expanded ? "收起提示词" : "展开提示词",
      exact: true,
    }),
  ).toHaveAttribute("aria-expanded", String(expanded));
  const size = await composer.evaluate((el) => ({
    input: el.querySelector("textarea")!.clientHeight,
    collapsed: parseFloat(
      getComputedStyle(el).getPropertyValue(
        "--kk-canvas-screen-editor-text-height",
      ),
    ),
    height: el.clientHeight,
    limit: parseFloat(getComputedStyle(el).maxHeight),
  }));
  if (expanded) expect(size.input).toBeGreaterThan(size.collapsed);
  else expect(size.input).toBeCloseTo(size.collapsed, 0);
  expect(size.height).toBeLessThanOrEqual(Math.ceil(size.limit));
}

async function chooseOneOutput(
  node: ReturnType<Page["locator"]>,
): Promise<void> {
  const count = node.getByRole("button", { name: "生成数量", exact: true });
  if (await count.count()) {
    await count.click();
    await node.getByRole("button", { name: "生成 1 个", exact: true }).click();
  }
}

async function snapshot(page: Page): Promise<{
  projects: Array<{
    id: string;
    items: Array<Record<string, unknown>>;
    tasks: Array<Record<string, unknown>>;
    canvas: { edges: Array<Record<string, unknown>> };
  }>;
  activeProjectId: string | null;
}> {
  return page.evaluate(async (key) => {
    // Large projects deliberately stop updating the bounded recovery copy.
    const local = JSON.parse(localStorage.getItem(key) ?? "null");
    const indexed = await new Promise<{ revision: number } | null>(
      (resolve, reject) => {
        const open = indexedDB.open("kk-studio-next", 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const read = db
            .transaction("creation", "readonly")
            .objectStore("creation")
            .get("snapshot");
          read.onsuccess = () => {
            db.close();
            resolve(read.result ?? null);
          };
          read.onerror = () => {
            db.close();
            reject(read.error);
          };
        };
      },
    );
    const value =
      !indexed || (local && local.revision > indexed.revision)
        ? local
        : indexed;
    return value as {
      projects: Array<{
        id: string;
        items: Array<Record<string, unknown>>;
        tasks: Array<Record<string, unknown>>;
        canvas: { edges: Array<Record<string, unknown>> };
      }>;
      activeProjectId: string | null;
    };
  }, creationKey);
}

async function activeProject(page: Page) {
  const state = await snapshot(page);
  return state.projects.find(
    (project) => project.id === state.activeProjectId,
  )!;
}

async function patchProvider(
  page: Page,
  patch: Partial<ProviderConnection>,
): Promise<void> {
  await page.evaluate(
    ({ key, patch }) => {
      const current = JSON.parse(
        localStorage.getItem(key) ?? "[]",
      ) as ProviderConnection[];
      localStorage.setItem(
        key,
        JSON.stringify(current.map((item) => ({ ...item, ...patch }))),
      );
    },
    { key: providerKey, patch },
  );
}

async function routeImageResult(route: Route): Promise<void> {
  await route.fulfill({
    json: {
      data: [{ b64_json: pixel }],
    },
  });
}

test("已归档图片结果使用上方选择工具栏，收藏重绘对比删除保留原件", async ({
  page,
}, testInfo) => {
  // Exercise the full photograph and IndexedDB archive, with an explicit I/O budget.
  test.slow();
  const network: Array<{
    event: string;
    at: number;
    status?: number;
    error?: string;
  }> = [];
  page.on("response", (response) => {
    if (response.url() === generationsEndpoint)
      network.push({
        event: "response",
        at: Date.now(),
        status: response.status(),
      });
  });
  page.on("requestfailed", (request) => {
    if (request.url() === generationsEndpoint)
      network.push({
        event: "failed",
        at: Date.now(),
        error: request.failure()?.errorText,
      });
  });
  await configure(page);
  await page.route(generationsEndpoint, async (route) => {
    network.push({ event: "fixture-request", at: Date.now() });
    await route.fulfill({
      json: {
        data: [{ b64_json: readFileSync(referencePath).toString("base64") }],
      },
    });
    network.push({ event: "fixture-fulfilled", at: Date.now() });
  });
  await openWorkspace(page);
  await selectImageNode(page);
  const source = page.getByTestId("image-composer");
  await source.getByLabel("图片提示词").fill("结果图片工具栏验收");
  await chooseOneOutput(source);
  await source.getByRole("button", { name: "生成图片", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  try {
    await expect
      .poll(async () => (await activeProject(page)).tasks.at(-1)?.status, {
        timeout: 15000,
      })
      .toBe("succeeded");
  } finally {
    const task = (await activeProject(page)).tasks.at(-1)!;
    await testInfo.attach("generation-timing", {
      body: JSON.stringify({
        network,
        status: task.status,
        error: task.error,
        count: task.requestedOutputs,
        completed: task.completedOutputs,
      }),
      contentType: "application/json",
    });
  }
  const project = await activeProject(page);
  const id = project.tasks.at(-1)!.resultItemId as string;
  const result = project.items.find((item) => item.id === id)!;
  const node = page.getByTestId(`canvas-node-${id}`);
  await node.focus();
  await node.press("Escape");
  await expect(page.getByRole("toolbar", { name: /^图片操作：/ })).toHaveCount(
    0,
  );
  const resultImage = node.locator(".demo-result-preview img");
  await panCanvasToRevealAction(page, resultImage);
  await resultImage.click();
  const actions = page.getByRole("toolbar", { name: /^图片操作：/ });
  await expect(actions).toBeVisible();
  await expect(page.getByRole("dialog", { name: /^预览/ })).toHaveCount(0);
  await expect(node.locator("footer")).toHaveCount(0);
  const cardBox = (await node.locator(".canvas-media-card").boundingBox())!;
  const toolbarBox = (await actions.boundingBox())!;
  expect(toolbarBox.y).toBeGreaterThan(cardBox.y + cardBox.height);
  for (const width of [390, 1099, 1920]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1080 });
    const canvas = (await page.getByTestId("infinite-canvas").boundingBox())!;
    const card = (await node.locator(".canvas-media-card").boundingBox())!;
    const image = (await node
      .locator(".demo-result-preview img")
      .boundingBox())!;
    const x = image.x + image.width / 2,
      y = image.y + image.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + canvas.y + 20 - card.y, { steps: 8 });
    await page.mouse.up();
    await expect(actions).toBeVisible();
    await expect
      .poll(async () => {
        const current = await node.locator(".canvas-media-card").boundingBox();
        const bar = await actions.boundingBox();
        return Boolean(current && bar && bar.y > current.y + current.height);
      })
      .toBe(true);
    const actionHeight = (await actions.boundingBox())!.height;
    await node.focus();
    await node.press("Escape");
    await expect(actions).toHaveCount(0);
    const current = (await node.locator(".canvas-media-card").boundingBox())!;
    const pan = { x: canvas.x + 12, y: canvas.y + canvas.height - 120 };
    await page.mouse.move(pan.x, pan.y);
    await page.mouse.down({ button: "middle" });
    const hud = (await page.locator(".canvas-hud").boundingBox())!;
    const safeCardY = hud.y + hud.height + actionHeight + 48;
    await page.mouse.move(pan.x, pan.y + safeCardY - current.y, {
      steps: 8,
    });
    await page.mouse.up({ button: "middle" });
    const reselect = node.locator(".demo-result-preview img");
    const visibleImage = (await reselect.boundingBox())!;
    await reselect.click({
      position: { x: visibleImage.width / 2, y: visibleImage.height - 8 },
    });
    await expect(actions).toBeVisible();
    await expect
      .poll(async () => {
        const current = await node.locator(".canvas-media-card").boundingBox();
        const bar = await actions.boundingBox();
        return Boolean(current && bar && bar.y + bar.height < current.y);
      })
      .toBe(true);
  }
  await actions
    .getByRole("button", { name: "图片更多操作", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "编辑标签", exact: true }).click();
  const tagEditor = page.getByRole("dialog", { name: "编辑标签", exact: true });
  await tagEditor.getByRole("button", { name: "收藏", exact: true }).click();
  await expect(
    tagEditor.getByRole("button", { name: "收藏", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(async () => (await activeProject(page)).favoriteIds)
    .toContain(id);
  await tagEditor
    .getByRole("button", { name: "关闭标签编辑", exact: true })
    .click();
  await actions.getByRole("button", { name: /加入对比/ }).click();
  await expect(
    page.getByRole("region", { name: "图片对比选择" }),
  ).toContainText("1/4");
  const previewMenu = actions.getByRole("button", {
    name: "图片更多操作",
    exact: true,
  });
  await panCanvasToRevealAction(page, previewMenu);
  await previewMenu.click();
  await page.getByRole("menuitem", { name: "预览", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: `预览${result.title}` }),
  ).toBeVisible();
  await page.getByRole("button", { name: "关闭素材预览" }).click();
  await expect(previewMenu).toBeFocused();
  await panCanvasToRevealAction(
    page,
    actions.getByRole("button", { name: "局部重绘" }),
  );
  await actions.getByRole("button", { name: "局部重绘" }).click();
  await expect(page.getByRole("dialog", { name: "局部重绘" })).toBeVisible();
  let editRequests = 0;
  await page.route(editsEndpoint, async (route) => {
    const request = route.request();
    expect(request.postDataBuffer()).toBeTruthy();
    expect(
      request.postDataBuffer()!.includes(readFileSync(referencePath)),
    ).toBe(true);
    editRequests++;
    await routeImageResult(route);
  });
  await page.getByLabel("重绘指令").fill("编辑已归档生成结果，原图保留");
  await page.getByRole("checkbox", { name: "只改选区" }).uncheck();
  await page.getByRole("button", { name: "开始重绘", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect
    .poll(async () => (await activeProject(page)).tasks.at(-1)?.status)
    .toBe("succeeded");
  expect(editRequests).toBe(1);
  expect((await activeProject(page)).tasks.at(-1)?.sourceItemId).toBe(id);
  await page
    .getByRole("dialog", { name: "局部重绘" })
    .getByRole("button", { name: "取消", exact: true })
    .click();
  await page.screenshot({ path: testInfo.outputPath("selected-result.png") });
  const more = actions.getByRole("button", {
    name: "图片更多操作",
    exact: true,
  });
  await more.scrollIntoViewIfNeeded();
  await more.click();
  await page
    .getByRole("menuitem", { name: `删除${result.title}`, exact: true })
    .click();
  await expect(node).toHaveCount(0);
  await expect(actions).toHaveCount(0);
  await expect(page.getByRole("region", { name: "图片对比选择" })).toHaveCount(
    0,
  );
  expect((await activeProject(page)).tasks.at(-1)?.status).toBe("succeeded");
  expect(
    await page.evaluate(async (assetId) => {
      const request = indexedDB.open("kk-studio-assets", 1);
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      return new Promise<boolean>((resolve, reject) => {
        const read = db.transaction("blobs").objectStore("blobs").get(assetId);
        read.onsuccess = () => {
          db.close();
          resolve(Boolean(read.result));
        };
        read.onerror = () => {
          db.close();
          reject(read.error);
        };
      });
    }, result.assetId as string),
  ).toBe(true);
});

test("active project canvas uses the provider command for a non-root source and archives a linked result", async ({
  page,
}) => {
  await configure(page);
  await page.route(generationsEndpoint, routeImageResult);
  let editRequestBody: Buffer | undefined;
  await page.route(editsEndpoint, async (route) => {
    editRequestBody = route.request().postDataBuffer() ?? undefined;
    await routeImageResult(route);
  });
  await openWorkspace(page);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const sourceNode = await selectAddedImageNode(page);
  const source = page.getByTestId("image-composer");
  const sourceItemId = await sourceNode.getAttribute("data-node-id");
  const prompt = "非根节点的真实图片生成";
  await source.getByLabel("图片提示词").fill(prompt);
  await chooseOneOutput(source);
  await source.getByRole("button", { name: "生成图片", exact: true }).click();

  await page.getByRole("button", { name: "批准并提交" }).click();

  await expect
    .poll(async () => (await activeProject(page)).tasks.at(-1)?.status)
    .toBe("succeeded");
  const project = await activeProject(page);
  const task = project.tasks.at(-1)!;
  expect(task.sourceItemId).toBe(sourceItemId);
  const resultId = task.resultItemId as string;
  const result = project.items.find((item) => item.id === resultId)!;
  expect(result.result).toMatchObject({ source: "provider" });
  expect(result.assetId).toMatch(/^asset-[a-f0-9]{24}$/i);
  expect(
    project.canvas.edges.some(
      (edge) =>
        edge.source === sourceItemId &&
        edge.target === resultId &&
        edge.kind === "result",
    ),
  ).toBe(true);

  const archived = await page.evaluate(async (assetId) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("kk-studio-assets", 1);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return await new Promise<unknown>((resolve, reject) => {
      const request = db.transaction("blobs").objectStore("blobs").get(assetId);
      request.onsuccess = () => {
        db.close();
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
    });
  }, result.assetId as string);
  expect(archived).toMatchObject({ metadata: { assetId: result.assetId } });

  const resultNode = page.getByTestId(`canvas-node-${resultId}`);
  await resultNode.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("image-composer")).toBeVisible();
  await expect(
    page.getByTestId("image-composer").getByRole("button", {
      name: "生成图片",
      exact: true,
    }),
  ).toBeVisible();
  const resultComposer = page.getByTestId("image-composer");
  for (const expanded of [false, true]) {
    if (expanded)
      await resultComposer.getByRole("button", { name: "展开提示词" }).click();
    await expectComposerExpansion(resultComposer, expanded);
    await expect
      .poll(() =>
        resultComposer.evaluate((element) =>
          element
            .getAnimations({ subtree: true })
            .every((animation) => animation.playState !== "running"),
        ),
      )
      .toBe(true);
    const card = (await resultNode
      .locator(".canvas-media-card")
      .boundingBox())!;
    const geometry = await resultComposer.evaluate((element, card) => {
      const refs = element
        .querySelector(".reference-slots, .composer-refs")
        ?.getBoundingClientRect();
      const input = element.querySelector("textarea")!.getBoundingClientRect();
      const controls = element
        .querySelector(".creation-controls")!
        .getBoundingClientRect();
      const composer = element.getBoundingClientRect();
      const scale = composer.height / (element as HTMLElement).offsetHeight;
      return {
        composerGap:
          Math.max(
            composer.top - card.y - card.height,
            card.y - composer.bottom,
          ) / scale,
        referenceBottom: refs?.bottom ?? composer.top,
        inputTop: input.top,
        inputBottom: input.bottom,
        controlsTop: controls.top,
        controlsBottom: controls.bottom,
        viewport: innerHeight,
      };
    }, card);
    expect(geometry.inputTop).toBeGreaterThan(geometry.referenceBottom);
    expect(geometry.composerGap).toBeCloseTo(12, 0);
    expect(geometry.inputBottom).toBeLessThan(geometry.controlsTop);
    expect(geometry.controlsBottom).toBeLessThan(geometry.viewport);
    const generate = resultComposer.getByRole("button", {
      name: "生成图片",
      exact: true,
    });
    expect(
      await generate.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return element.contains(
          document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          ),
        );
      }),
    ).toBe(true);
  }
  await resultComposer.getByRole("button", { name: "收起提示词" }).click();
  await resultComposer.getByLabel("图片提示词").fill("继续编辑已生成图片");
  await chooseOneOutput(resultComposer);
  await resultComposer
    .getByRole("button", { name: "生成图片", exact: true })
    .click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect
    .poll(async () => (await activeProject(page)).tasks.length)
    .toBe(2);
  await expect
    .poll(async () => (await activeProject(page)).tasks.at(-1)?.status)
    .toBe("succeeded");
  const editedProject = await activeProject(page);
  const editedTask = editedProject.tasks.at(-1)!;
  expect(editedTask.sourceItemId).toBe(resultId);
  expect(editedTask.attachments as Array<Record<string, unknown>>).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ assetId: result.assetId }),
    ]),
  );
  expect(editRequestBody).toBeDefined();
});

for (const media of [
  { label: "横图", width: 1200, height: 675, viewport: 1920 },
  { label: "竖图", width: 600, height: 900, viewport: 1280 },
  { label: "方图", width: 600, height: 600, viewport: 960 },
  { label: "宽图", width: 1200, height: 300, viewport: 1280 },
]) {
  test(`结果${media.label}编辑器在展开终态紧接主体且生成按钮可点击`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: media.viewport, height: 720 });
    await configure(page);
    const image = await page.evaluate(({ width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d")!.fillRect(0, 0, width, height);
      return canvas.toDataURL("image/png").split(",")[1];
    }, media);
    await page.route(generationsEndpoint, (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ data: [{ b64_json: image }] }),
      }),
    );
    await openWorkspace(page);
    const closeChat = page.getByRole("button", {
      name: "收起对话",
      exact: true,
    });
    if (await closeChat.isVisible()) await closeChat.click();
    await expect(page.locator(".conversation-panel")).toBeHidden();
    await selectImageNode(page);
    const source = page.getByTestId("image-composer");
    await source.getByLabel("图片提示词").fill("比例与终态布局回归");
    await chooseOneOutput(source);
    await source.getByRole("button", { name: "生成图片", exact: true }).click();
    await page.getByRole("button", { name: "批准并提交", exact: true }).click();
    await expect
      .poll(async () => (await activeProject(page)).tasks.at(-1)?.status)
      .toBe("succeeded");
    const resultId = (await activeProject(page)).tasks.at(-1)!
      .resultItemId as string;
    const result = page.getByTestId(`canvas-node-${resultId}`);
    await expect
      .poll(() =>
        result.locator(".demo-result-preview img").evaluate((element) => ({
          width: (element as HTMLImageElement).naturalWidth,
          height: (element as HTMLImageElement).naturalHeight,
        })),
      )
      .toEqual({ width: media.width, height: media.height });
    await result.focus();
    await result.press("Enter");
    const composer = page.getByTestId("image-composer");
    await expect(composer).toBeVisible();
    if (media.label === "横图" || media.label === "宽图") {
      await page.getByRole("button", { name: "画布缩放", exact: true }).click();
      await page
        .getByRole("menuitemradio", { name: "50%", exact: true })
        .click();
      const canvas = await page.getByTestId("infinite-canvas").boundingBox();
      await page.mouse.move(canvas!.x + 20, canvas!.y + canvas!.height / 2);
      for (let step = 0; step < 20; step++) {
        const zoom = await page
          .getByRole("button", { name: "画布缩放", exact: true })
          .textContent();
        if (parseFloat(zoom ?? "100") <= 25) break;
        await page.mouse.wheel(0, 120);
      }
      await expect(
        page.getByRole("button", { name: "画布缩放", exact: true }),
      ).toContainText(/2[0-5]%/);
    }
    for (const expanded of [false, true]) {
      if (expanded)
        await composer
          .getByRole("button", { name: "展开提示词", exact: true })
          .click();
      await expectComposerExpansion(composer, expanded);
      await expect
        .poll(() =>
          composer.evaluate((element) =>
            element
              .getAnimations({ subtree: true })
              .every((animation) => animation.playState !== "running"),
          ),
        )
        .toBe(true);
      const card = (await result.locator(".canvas-media-card").boundingBox())!;
      const geometry = await composer.evaluate((element, card) => {
        const box = element.getBoundingClientRect();
        const scale = box.width / (element as HTMLElement).offsetWidth;
        return {
          gap:
            Math.max(box.top - card.y - card.height, card.y - box.bottom) /
            scale,
          bottom: box.bottom,
          viewport: innerHeight,
        };
      }, card);
      expect(geometry.gap).toBeCloseTo(12, 0);
      expect(geometry.bottom).toBeLessThan(geometry.viewport);
      const generate = composer.getByRole("button", {
        name: "生成图片",
        exact: true,
      });
      expect(
        await generate.evaluate((element) => {
          const box = element.getBoundingClientRect();
          return element.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            ),
          );
        }),
      ).toBe(true);
      const port = result.getByRole("button", { name: /添加下游/ });
      expect(
        await port.evaluate((element) => {
          const box = element.getBoundingClientRect();
          return element.contains(
            document.elementFromPoint(
              box.x + box.width / 2,
              box.y + box.height / 2,
            ),
          );
        }),
      ).toBe(true);
    }
  });
}

test("provider image cancellation cannot publish a late success", async ({
  page,
}) => {
  await configure(page);
  let release: (() => Promise<void>) | undefined;
  await page.route(
    generationsEndpoint,
    (route) =>
      new Promise<void>((resolve) => {
        release = async () => {
          try {
            await routeImageResult(route);
          } catch {
            // Cancellation may abort the intercepted request before the late
            // fixture response is released; that is the behavior under test.
          } finally {
            resolve();
          }
        };
      }),
  );
  await openWorkspace(page);
  await selectImageNode(page);
  const source = page.getByTestId("image-composer");
  await source.getByLabel("图片提示词").fill("取消后不得写入结果");
  await chooseOneOutput(source);
  await source.getByRole("button", { name: "生成图片", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  await expect(
    page.getByRole("button", { name: "取消图片生成" }),
  ).toBeVisible();
  // This case covers an in-flight Provider request. Without waiting for the
  // route, cancellation can legitimately finish before submission.
  await expect.poll(() => Boolean(release)).toBe(true);
  await page.getByRole("button", { name: "取消图片生成" }).click();
  // A request that reached the Provider cannot be proven not to have been
  // accepted after the client aborts it, so it is fenced as unknown.
  await expect
    .poll(async () => (await activeProject(page)).tasks.at(-1)?.status)
    .toBe("unknown");
  await release?.();
  await page.waitForTimeout(100);
  const project = await activeProject(page);
  expect(project.items.some((item) => item.result?.source === "provider")).toBe(
    false,
  );
});

for (const state of ["cooldown", "quarantined"] as const) {
  test(`canvas ${state} rejects submission while preserving the draft`, async ({
    page,
  }) => {
    await configure(page);
    let requests = 0;
    await page.route(generationsEndpoint, async (route) => {
      requests += 1;
      await routeImageResult(route);
    });
    await openWorkspace(page);
    await patchProvider(
      page,
      state === "cooldown"
        ? { state, cooldownUntil: Date.now() + 60 * 60 * 1000 }
        : { state, cooldownUntil: undefined },
    );
    await selectImageNode(page);
    const source = page.getByTestId("image-composer");
    const prompt = `${state} 时保留草稿`;
    await source.getByLabel("图片提示词").fill(prompt);
    await chooseOneOutput(source);
    await source.getByRole("button", { name: "生成图片", exact: true }).click();
    await expect(source.locator("[role=status]")).toContainText(
      state === "cooldown" ? "冷却" : "隔离",
    );
    await expect(source.getByLabel("图片提示词")).toHaveValue(prompt);
    expect(requests).toBe(0);
    expect((await activeProject(page)).tasks).toHaveLength(0);
  });
}

test("uploaded image redraw uses edits with the archived reference bytes", async ({
  page,
}) => {
  // This flow archives and reloads a 2.35 MB original before serializing a
  // multipart request. Give slow CI disks/CPUs a bounded I/O budget while
  // retaining the real image and the complete request-byte assertion.
  test.slow();
  await configure(page);
  let editBody: Buffer | undefined;
  await page.route(editsEndpoint, async (route) => {
    editBody = route.request().postDataBuffer() ?? undefined;
    await routeImageResult(route);
  });
  await openWorkspace(page);
  const source = await selectImageNode(page);
  await source
    .locator('input[type="file"]')
    .first()
    .setInputFiles(referencePath);
  await expect(source.locator(".uploaded-image")).toBeVisible({
    timeout: 15000,
  });
  await source.locator(".uploaded-image").click();
  await page
    .getByRole("toolbar", { name: /^图片操作：/ })
    .getByRole("button", { name: "局部重绘" })
    .click();
  const dialog = page.getByRole("dialog", { name: "局部重绘" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("重绘指令").fill("保留主体并改成蓝调夜景");
  await dialog.getByRole("checkbox", { name: "只改选区" }).uncheck();
  await dialog.getByRole("button", { name: "开始重绘", exact: true }).click();
  await page.getByRole("button", { name: "批准并提交" }).click();
  // The route is registered before submission, so it also captures a request
  // sent during click(). Start the I/O budget after actionability has settled.
  await expect.poll(() => editBody, { timeout: 15000 }).toBeDefined();
  const referenceBytes = readFileSync(referencePath);
  expect(editBody!.includes(referenceBytes)).toBe(true);
  expect(editBody!.toString("utf8")).toContain("image");
  await expect
    .poll(async () => (await activeProject(page)).tasks.at(-1)?.status, {
      timeout: 15000,
    })
    .toBe("succeeded");
});

test("unconfigured canvas generation opens provider settings and keeps the prompt", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await selectImageNode(page);
  const source = page.getByTestId("image-composer");
  const prompt = "未配置时仍保留这段提示词";
  await source.getByLabel("图片提示词").fill(prompt);
  await chooseOneOutput(source);
  await expect(
    source.getByRole("button", { name: "生成图片", exact: true }),
  ).toBeDisabled();
  await source
    .getByRole("button", { name: "前往模型设置", exact: true })
    .click();
  await expect(page.getByRole("region", { name: "设置" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "模型接入", exact: true }),
  ).toBeVisible();
  await expect(source.getByLabel("图片提示词")).toHaveValue(prompt);
});

test("declining canvas approval clears only its source status and sends no request", async ({
  page,
}) => {
  await configure(page);
  let requests = 0;
  await page.route(generationsEndpoint, async (route) => {
    requests++;
    await routeImageResult(route);
  });
  await openWorkspace(page);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const sourceNode = await selectAddedImageNode(page);
  const source = page.getByTestId("image-composer");
  const sourceId = await sourceNode.getAttribute("data-node-id");
  await source.getByLabel("图片提示词").fill("取消审批后保留草稿");
  await chooseOneOutput(source);
  await source.getByRole("button", { name: "生成图片", exact: true }).click();
  await page
    .getByRole("dialog", { name: "人工审批任务" })
    .getByRole("button", { name: "取消任务", exact: true })
    .click();
  await expect
    .poll(async () => (await activeProject(page)).tasks.at(-1)?.status)
    .toBe("cancelled");
  const project = await activeProject(page);
  expect(
    project.items.find((item) => item.id === sourceId)?.generationStatus,
  ).toBeUndefined();
  expect(
    project.items.find((item) => item.id === "image")?.generationStatus,
  ).toBeUndefined();
  await expect(source.getByLabel("图片提示词")).toHaveValue(
    "取消审批后保留草稿",
  );
  expect(requests).toBe(0);
});

test("actual long model identifiers remain readable without covering canvas controls", async ({
  page,
}) => {
  const model =
    "image-provider-model-with-a-long-custom-deployment-identifier-v2026";
  await configure(page, model);
  await openWorkspace(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await selectImageNode(page);
  const source = page.getByTestId("image-composer");
  const button = source.locator(".model-button");
  await expect(button).toHaveAttribute("title", model);
  await expect(button.locator(".model-name")).toHaveText(model);
  expect(
    await button
      .locator(".model-name")
      .evaluate((element) => element.scrollWidth > element.clientWidth),
  ).toBe(true);
  const bounds = await button.boundingBox();
  const params = await source.locator(".image-params").boundingBox();
  expect(
    bounds!.x + bounds!.width <= params!.x ||
      bounds!.y + bounds!.height <= params!.y ||
      params!.x + params!.width <= bounds!.x ||
      params!.y + params!.height <= bounds!.y,
  ).toBe(true);
  await button.click();
  const menu = source.getByRole("menu", { name: "选择模型" });
  await expect(menu.getByText("图片", { exact: true })).toBeVisible();
  await expect(
    menu.getByRole("menuitemradio", { name: model, exact: false }),
  ).toContainText(model);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});
