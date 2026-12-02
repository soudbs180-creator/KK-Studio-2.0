import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test, type Page, type Route } from "@playwright/test";
import {
  openOfficialApi,
  expandProviderAdvanced,
  openWorkspace,
  panCanvasToRevealAction,
  showCanvasNavigation,
  waitForConversationPanelSettled,
} from "./helpers";
import {
  CREATION_STORAGE_KEY,
  createProject,
  type CreationSnapshot,
} from "../../src/features/creation/model";

const vision = "http://127.0.0.1:61998/v1";
const image = "https://reference-edits.example.test/v1";
const registryKey = "kk-studio-next:provider-connections:v1";
const port = {
  id: "vision-fixture",
  kind: "user_byok",
  provider: "Vision Fixture",
  displayName: "Vision Fixture",
  model: "vision-chat-fixture",
  baseUrl: vision,
  credentialRef: "vision-fixture-ref",
  authMode: "none",
  protocol: "openai-chat",
  state: "active",
  concurrencyLimit: 1,
  capabilities: {
    modalities: ["text"],
    operations: ["chat", "generate"],
    async: false,
  },
};

function readSnapshot(page: Page) {
  return page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key) ?? "null") as CreationSnapshot,
    CREATION_STORAGE_KEY,
  );
}

const splitEndpoint = "http://127.0.0.1:18189";
const splitModel = "birefnet.safetensors";
const splitConnection = {
  id: "combined-layer-fixture",
  kind: "local_comfyui",
  provider: "ComfyUI",
  displayName: "分层验收 ComfyUI",
  model: "ComfyUI",
  baseUrl: splitEndpoint,
  authMode: "none",
  state: "active",
  concurrencyLimit: 1,
  capabilities: {
    modalities: ["image"],
    operations: ["generate"],
    maxOutputs: 2,
    async: true,
  },
};

async function scope(page: Page, withSplit = false) {
  await page.addInitScript(
    ({ key, ports }) => {
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
      const missing = ports.filter(
        ({ id }) => !saved.some((item: { id: string }) => item.id === id),
      );
      if (missing.length)
        localStorage.setItem(key, JSON.stringify([...saved, ...missing]));
    },
    { key: registryKey, ports: withSplit ? [port, splitConnection] : [port] },
  );
  const seed = createProject({
    prompt: "",
    model: "",
    kind: "image",
    attachments: [],
  });
  const original = seed.chats![seed.activeChatId!];
  const chat = (id: string, name: string) => ({
    ...original,
    id,
    name,
    mainAgent: "direct" as const,
    messages: [],
    draft: { ...original.draft, conversationChannel: "direct" as const },
  });
  await openWorkspace(page, {
    a: chat("a", "原对话"),
    b: chat("b", "另一对话"),
  });
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page
    .getByLabel("提供商", { exact: true })
    .fill("Reference image fixture");
  await page.getByLabel("接口地址").fill(image);
  await page.getByLabel("API Key", { exact: true }).fill("fixture-only");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await expect(page.locator(".provider-status")).toContainText(
    "连接信息已保存",
  );
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page.evaluate(
    ({ registryKey, image }) => {
      const connections = JSON.parse(localStorage.getItem(registryKey) ?? "[]");
      const connection = connections.find(
        (entry: { baseUrl: string }) => entry.baseUrl === image,
      );
      localStorage.setItem(
        "kk-studio:model-catalog:v1",
        JSON.stringify([
          {
            ...connection,
            fetchedAt: Date.now(),
            models: [
              {
                id: "image-test",
                kind: "image",
                source: "manual",
                image: {
                  generate: true,
                  edit: true,
                  inpaint: true,
                  maxReferences: 6,
                },
              },
            ],
          },
        ]),
      );
    },
    { registryKey, image },
  );
  return (await readSnapshot(page)).activeProjectId!;
}

async function solid(page: Page, fill: string) {
  return page.evaluate((fill) => {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 64;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 96, 64);
    return canvas.toDataURL().split(",")[1];
  }, fill);
}

async function upload(
  page: Page,
  pixels: string,
  name = "source.png",
  index = 0,
) {
  const node = page.locator('[data-canvas-node][data-kind="image"]').nth(index);
  await node
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name,
      mimeType: "image/png",
      buffer: Buffer.from(pixels, "base64"),
    });
  await expect(node.locator(".uploaded-image")).toBeVisible();
}

function outcome(id: string, rejected = false) {
  return {
    report: {
      referenceId: id,
      compositionScore: 0.8,
      colorContrastScore: 0.8,
      safeWhitespaceRatio: 0.3,
      whitespaceEnoughForCopy: true,
      styleFitScore: 0.8,
      verdict: rejected ? "rejected" : "suitable",
      strengths: [],
      risks: [],
      textOverlayStrategy: "editable_text_layer",
    },
    subject: { x: 0.125, y: 0.125, width: 0.75, height: 0.75 },
    logos: [{ x: 0.25, y: 0.25, width: 0.125, height: 0.25 }],
    copy: [{ x: 0.5, y: 0.25, width: 0.125, height: 0.25 }],
  };
}

async function replyVision(route: Route, value: unknown) {
  await route.fulfill({
    contentType: "text/event-stream",
    body: [
      "data: " +
        JSON.stringify({
          choices: [
            {
              delta: { content: JSON.stringify(value) },
              finish_reason: "stop",
            },
          ],
        }),
      "",
      "data: [DONE]",
      "",
      "",
    ].join("\n"),
  });
}

async function openReversePrompt(page: Page, source: string) {
  await upload(page, source);
  const node = page.getByTestId("canvas-node-image");
  await node.locator(".image-preview").click();
  await page.getByRole("button", { name: "图片更多操作", exact: true }).click();
  await page.getByRole("menuitem", { name: "反推提示词", exact: true }).click();
  return page.getByRole("dialog", { name: "图像反推提示词", exact: true });
}

test("反推弹窗未配置时保持空白，不能复制或回填", async ({ page }) => {
  await openWorkspace(page);
  await page.evaluate((key) => localStorage.removeItem(key), registryKey);
  const dialog = await openReversePrompt(page, await solid(page, "#407080"));
  await expect(dialog.getByRole("status")).toContainText("尚未配置视觉连接");
  await expect(
    dialog.getByRole("textbox", { name: "反推提示词正文" }),
  ).toHaveValue("");
  await expect(dialog.getByRole("button", { name: "仅复制" })).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "填入生成框" }),
  ).toBeDisabled();
});

test("反推弹窗确认后才发送原图，回填实际返回的提示词", async ({ page }) => {
  await page.addInitScript(
    ({ key, connection }) => {
      localStorage.setItem(key, JSON.stringify([connection]));
    },
    { key: registryKey, connection: port },
  );
  await openWorkspace(page);
  const source = await solid(page, "#306048");
  const prompt = "绿色静物，侧面柔光与简洁背景。";
  let requests = 0;
  await page.route(vision + "/chat/completions", async (route) => {
    requests++;
    const body = route.request().postDataJSON();
    expect(body.model).toBe(port.model);
    expect(body.messages[0].content[1].image_url.url).toBe(
      "data:image/png;base64," + source,
    );
    await route.fulfill({
      contentType: "text/event-stream",
      body: `data: ${JSON.stringify({ choices: [{ delta: { content: prompt }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    });
  });
  const dialog = await openReversePrompt(page, source);
  const analyze = dialog.getByRole("button", { name: "分析原图", exact: true });
  const field = dialog.getByRole("textbox", { name: "反推提示词正文" });
  await expect(field).toHaveValue("");
  page.once("dialog", async (confirmation) => {
    expect(confirmation.message()).toContain(port.model);
    expect(requests).toBe(0);
    await confirmation.dismiss();
  });
  await analyze.click();
  await expect(dialog.getByRole("status")).toContainText("已取消视觉请求");
  await expect(field).toHaveValue("");
  expect(requests).toBe(0);
  page.once("dialog", async (confirmation) => {
    expect(requests).toBe(0);
    await confirmation.accept();
  });
  await analyze.click();
  await expect(dialog.getByRole("status")).toContainText("视觉特征已提取");
  await expect(field).toHaveValue(prompt);
  expect(requests).toBe(1);
  await dialog.getByRole("button", { name: "填入生成框" }).click();
  await expect(dialog).toHaveCount(0);
  await expect
    .poll(async () => {
      const snapshot = await readSnapshot(page);
      return snapshot.projects
        .find((project) => project.id === snapshot.activeProjectId)
        ?.items.find((item) => item.kind === "image")?.prompt;
    })
    .toBe(prompt);
});

test("单图替换只修改主体，保护 LOGO 和文案并回写原对话", async ({
  page,
}, info) => {
  const projectId = await scope(page);
  const source = await solid(page, "rgb(20, 40, 60)");
  const result = await solid(page, "rgb(80, 150, 20)");
  await upload(page, source);
  await expect
    .poll(
      async () =>
        (await readSnapshot(page)).projects
          .find((p) => p.id === projectId)
          ?.items.find((entry) => entry.kind === "image")?.assetId,
    )
    .toMatch(/^asset-/);
  const original = (await readSnapshot(page)).projects.find(
    (p) => p.id === projectId,
  )!;
  const item = original.items.find((entry) => entry.kind === "image")!;
  let visionRequests = 0;
  let editRequests = 0;
  const release = Promise.withResolvers<void>();
  await page.route(vision + "/chat/completions", async (route) => {
    visionRequests++;
    const request = route.request().postDataJSON();
    expect(request.messages[0].content[1].image_url.url).toBe(
      "data:image/png;base64," + source,
    );
    await replyVision(route, outcome(item.id));
  });
  await page.route(image + "/images/edits", async (route) => {
    editRequests++;
    expect(route.request().postData()).toContain("主体矩形");
    expect(route.request().postData()).toContain('name="mask"');
    await release.promise;
    await route.fulfill({ json: { data: [{ b64_json: result }] } });
  });
  try {
    await openReferenceDialog(page, 0);
    const dialog = page.getByRole("dialog", {
      name: "参考图替换",
      exact: true,
    });
    await dialog.getByRole("button", { name: "开始分析", exact: true }).click();
    await expect(dialog.getByText("已准备好", { exact: true })).toBeVisible();
    expect(visionRequests).toBe(1);
    expect(editRequests).toBe(0);
    await dialog.getByLabel("替换要求").fill("将主体替换为绿色便携音箱");
    await expect(
      dialog.getByRole("button", { name: "开始替换", exact: true }),
    ).toBeDisabled();
    await dialog.getByRole("checkbox", { name: /^确认/ }).check();
    await page.screenshot({ path: info.outputPath("single-protection.png") });
    await dialog.getByRole("button", { name: "开始替换", exact: true }).click();
    await page.getByRole("button", { name: "批准并提交", exact: true }).click();
    await expect.poll(() => editRequests).toBe(1);
    await page.getByRole("tab", { name: "另一对话", exact: true }).click();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.getByRole("button", { name: "新建项目", exact: true }).click();
    await expect
      .poll(async () => (await readSnapshot(page)).activeProjectId)
      .not.toBe(projectId);
    release.resolve();
    await expect
      .poll(async () => {
        const snapshot = await readSnapshot(page);
        const project = snapshot.projects.find((p) => p.id === projectId);
        const task = project?.tasks.find((t) => t.sourceItemId === item.id);
        return {
          origin: task?.originChatId,
          status: task?.status,
          originalReply: project?.chats?.a.messages.some(
            (m) => m.role === "assistant" && m.taskId === task?.id,
          ),
          otherReply: project?.chats?.b.messages.some(
            (m) => m.taskId === task?.id,
          ),
        };
      })
      .toEqual({
        origin: "a",
        status: "succeeded",
        originalReply: true,
        otherReply: false,
      });
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page
      .locator(".project-library-card")
      .filter({ hasText: original.name })
      .click();
    await page.getByRole("tab", { name: "原对话", exact: true }).click();
    await expect(
      page.getByText("参考图替换完成。已归档到原项目画布。", { exact: true }),
    ).toBeVisible();
    expect(editRequests).toBe(1);
    const final = (await readSnapshot(page)).projects.find(
      (p) => p.id === projectId,
    )!;
    const task = final.tasks.find((t) => t.sourceItemId === item.id)!;
    const generated = page
      .getByTestId("canvas-node-" + task.resultItemId)
      .locator("img")
      .first();
    const pixels = await generated.evaluate(
      async (element: HTMLImageElement) => {
        await element.decode();
        const canvas = document.createElement("canvas");
        canvas.width = element.naturalWidth;
        canvas.height = element.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(element, 0, 0);
        return [
          [2, 2],
          [28, 22],
          [53, 22],
          [65, 42],
        ].map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data));
      },
    );
    expect(pixels).toEqual([
      [20, 40, 60, 255],
      [20, 40, 60, 255],
      [20, 40, 60, 255],
      [80, 150, 20, 255],
    ]);
    expect(
      final.items
        .filter((entry) => entry.kind === "text")
        .map(({ id, prompt, title, result }) => ({
          id,
          prompt,
          title,
          text: result?.text,
        })),
    ).toEqual(
      original.items
        .filter((entry) => entry.kind === "text")
        .map(({ id, prompt, title, result }) => ({
          id,
          prompt,
          title,
          text: result?.text,
        })),
    );
    expect(final.items.find((entry) => entry.id === item.id)?.assetId).toBe(
      item.assetId,
    );
    await page.screenshot({
      path: info.outputPath("original-chat-result.png"),
    });
  } finally {
    release.resolve();
  }
});

for (const width of [320, 390]) {
  test(`${width}px 拆分期间保护替换提交并续接到同一原项目`, async ({
    page,
  }, info) => {
    test.setTimeout(60_000);
    page.setDefaultTimeout(10_000);
    const projectId = await scope(page, true);
    await page.setViewportSize({ width, height: 844 });
    const source = await solid(page, "#14283c");
    const edited = await solid(page, "#509614");
    await upload(page, source);
    await expect
      .poll(async () => {
        const project = (await readSnapshot(page)).projects.find(
          (p) => p.id === projectId,
        );
        return project?.items.find((item) => item.kind === "image")?.assetId;
      })
      .toMatch(/^asset-/);
    const original = (await readSnapshot(page)).projects.find(
      (p) => p.id === projectId,
    )!;
    const item = original.items.find((entry) => entry.kind === "image")!;
    const releaseSplit = Promise.withResolvers<void>();
    const releaseEdit = Promise.withResolvers<void>();
    let splits = 0;
    let edits = 0;
    await page.route(splitEndpoint + "/**", async (route) => {
      const { pathname, searchParams } = new URL(route.request().url());
      const headers = { "access-control-allow-origin": "*" };
      if (pathname.endsWith("/LoadBackgroundRemovalModel"))
        return route.fulfill({
          headers,
          json: {
            LoadBackgroundRemovalModel: {
              input: { required: { bg_removal_name: [[splitModel]] } },
            },
          },
        });
      if (pathname === "/upload/image")
        return route.fulfill({
          headers,
          json: { name: "source.png", subfolder: "", type: "input" },
        });
      if (pathname === "/prompt") {
        splits++;
        return route.fulfill({
          headers,
          json: { prompt_id: "parallel-split" },
        });
      }
      if (pathname === "/history/parallel-split") {
        await releaseSplit.promise;
        return route.fulfill({
          headers,
          json: {
            "parallel-split": {
              outputs: {
                saveForeground: { images: [{ filename: "front.png" }] },
                saveBackground: { images: [{ filename: "back.png" }] },
              },
            },
          },
        });
      }
      if (pathname === "/view")
        return route.fulfill({
          headers,
          contentType: "image/png",
          body: Buffer.from(
            searchParams.get("filename") === "front.png" ? edited : source,
            "base64",
          ),
        });
      return route.fulfill({ headers, json: {} });
    });
    await page.route(vision + "/chat/completions", (route) =>
      replyVision(route, outcome(item.id)),
    );
    await page.route(image + "/images/edits", async (route) => {
      edits++;
      await releaseEdit.promise;
      await route.fulfill({ json: { data: [{ b64_json: edited }] } });
    });
    try {
      await showCanvasNavigation(page);
      await page.getByRole("button", { name: "画布缩放", exact: true }).click();
      await page
        .getByRole("menuitemradio", { name: "50%", exact: true })
        .click();
      const node = page.getByTestId("canvas-node-" + item.id);
      await node.focus();
      await node.press("Enter");
      const more = page.getByRole("button", { name: "图片更多操作" });
      await more.scrollIntoViewIfNeeded();
      await panCanvasToRevealAction(page, more);
      await more.click();
      await page
        .getByRole("menuitem", { name: "图层编辑", exact: true })
        .click();
      const layers = page.getByRole("dialog", { name: "图层", exact: true });
      await layers
        .getByRole("button", { name: "图片拆分", exact: true })
        .click();
      const split = page.getByRole("dialog", { name: "图片拆分", exact: true });
      await expect(split.getByLabel("背景分离模型")).toHaveValue(splitModel);
      await split
        .getByRole("button", { name: "开始拆分", exact: true })
        .click();
      await expect.poll(() => splits).toBe(1);
      await split
        .getByRole("button", { name: "返回图层", exact: true })
        .click();
      await layers.getByRole("button", { name: "关闭", exact: true }).click();
      await page.getByRole("button", { name: "打开对话", exact: true }).click();
      await openReferenceDialog(page, 0);
      const reference = page.getByRole("dialog", {
        name: "参考图替换",
        exact: true,
      });
      await reference
        .getByRole("button", { name: "开始分析", exact: true })
        .click();
      await expect(
        reference.getByText("已准备好", { exact: true }),
      ).toBeVisible();
      await reference.getByLabel("替换要求").fill("主体替换为绿色便携音箱");
      await reference.getByRole("checkbox", { name: /^确认/ }).check();
      const replace = reference.getByRole("button", {
        name: "开始替换",
        exact: true,
      });
      await replace.click();
      await expect(reference.getByRole("alert")).toHaveText(
        "原项目有任务正在处理。",
      );
      expect(edits).toBe(0);
      releaseSplit.resolve();
      await expect
        .poll(
          async () => {
            const state = await readSnapshot(page);
            return state.projects
              .find((entry) => entry.id === projectId)
              ?.items.find((node) => node.id === item.id)?.layeredImage
              ?.splitTaskId;
          },
          { timeout: 15000 },
        )
        .toBeTruthy();
      await replace.click();
      await page
        .getByRole("button", { name: "批准并提交", exact: true })
        .click();
      await expect.poll(() => edits).toBe(1);
      await page.getByRole("button", { name: "项目库", exact: true }).click();
      await page.getByRole("button", { name: "新建项目", exact: true }).click();
      await expect
        .poll(async () => (await readSnapshot(page)).activeProjectId)
        .not.toBe(projectId);
      const otherId = (await readSnapshot(page)).activeProjectId;
      releaseEdit.resolve();
      await expect
        .poll(
          async () => {
            const state = await readSnapshot(page);
            const project = state.projects.find((p) => p.id === projectId)!;
            const layerTask = project.tasks.find(
              (t) => t.imageCapability?.capabilityId === "image.layer-split",
            );
            const replacement = project.tasks.find(
              (t) => t.id !== layerTask?.id && t.sourceItemId === item.id,
            );
            const sourceNode = project.items.find(
              (node) => node.id === item.id,
            );
            return {
              active: state.activeProjectId,
              source: sourceNode?.assetId,
              splitDelivered: Boolean(
                layerTask?.id &&
                sourceNode?.layeredImage?.splitTaskId === layerTask.id,
              ),
              replacementDelivered: Boolean(
                replacement?.resultItemId &&
                project.items.some(
                  (node) => node.id === replacement.resultItemId,
                ),
              ),
              originalReply: project.chats?.a.messages.filter(
                (m) => m.role === "assistant" && m.taskId === replacement?.id,
              ).length,
              otherReply: project.chats?.b.messages.filter(
                (m) => m.taskId === replacement?.id,
              ).length,
            };
          },
          { timeout: 15000 },
        )
        .toEqual({
          active: otherId,
          source: item.assetId,
          splitDelivered: true,
          replacementDelivered: true,
          originalReply: 1,
          otherReply: 0,
        });
      await page.getByRole("button", { name: "项目库", exact: true }).click();
      await page
        .locator(".project-library-card")
        .filter({ hasText: original.name })
        .click();
      await page.getByRole("button", { name: "打开对话", exact: true }).click();
      await waitForConversationPanelSettled(page);
      await expect(
        page.getByText("参考图替换完成。已归档到原项目画布。", { exact: true }),
      ).toBeInViewport();
      await page.screenshot({
        path: info.outputPath("combined-delivery.png"),
        animations: "disabled",
      });
    } finally {
      releaseSplit.resolve();
      releaseEdit.resolve();
    }
  });
}

async function addImage(page: Page, pixels: string, label: string) {
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const node = page.getByTestId(/^canvas-node-added-image-/).last();
  await node
    .locator('input[type="file"]')
    .first()
    .setInputFiles({
      name: label,
      mimeType: "image/png",
      buffer: Buffer.from(pixels, "base64"),
    });
  await expect(node.locator(".uploaded-image")).toBeVisible();
  return (await node.getAttribute("data-node-id"))!;
}

async function openReferenceDialog(page: Page, count: number) {
  await page.getByRole("button", { name: "添加对话素材", exact: true }).click();
  await page
    .getByRole("dialog", { name: "添加参考来源", exact: true })
    .getByRole("button", { name: "参考图替换", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: /参考图替换/ });
  if (count > 1) {
    const boxes = dialog
      .getByRole("group", { name: "原始参考图" })
      .getByRole("checkbox");
    for (let i = 0; i < count; i++) await boxes.nth(i).check();
  }
  return dialog;
}

test("多图逐项确认，诊断失败和替换失败各自重试，跳过项不派发", async ({
  page,
}, info) => {
  const projectId = await scope(page);
  const pixels = await Promise.all(
    ["#123456", "#654321", "#405060", "#309040"].map((color) =>
      solid(page, color),
    ),
  );
  await upload(page, pixels[0], "first.png");
  const ids = [
    (await page.getByTestId("canvas-node-image").getAttribute("data-node-id"))!,
    await addImage(page, pixels[1], "second.png"),
    await addImage(page, pixels[2], "skip.png"),
  ];
  const analyzed: string[] = [];
  const edits: string[] = [];
  await page.route(vision + "/chat/completions", async (route) => {
    const dataUrl = route.request().postDataJSON().messages[0].content[1]
      .image_url.url;
    const index = pixels.indexOf(dataUrl.split(",")[1]);
    const id = ids[index];
    expect(id).toBeTruthy();
    analyzed.push(id);
    if (id === ids[1] && analyzed.filter((item) => item === id).length === 1) {
      await route.fulfill({ status: 503, body: "fixture" });
      return;
    }
    await replyVision(route, outcome(id, id === ids[2]));
  });
  await page.route(image + "/images/edits", async (route) => {
    const key = route.request().headers()["idempotency-key"];
    edits.push(key);
    await route.fulfill(
      edits.length === 1
        ? { status: 400, json: { error: { message: "fixture rejection" } } }
        : { json: { data: [{ b64_json: pixels[3] }] } },
    );
  });

  const dialog = await openReferenceDialog(page, 3);
  await dialog.getByRole("button", { name: "开始分析" }).click();
  await expect(dialog.getByText("分析失败", { exact: true })).toBeVisible();
  await expect(
    dialog.getByText("已跳过，请更换图片", { exact: true }),
  ).toBeVisible();
  expect(edits).toHaveLength(0);
  await dialog.getByRole("button", { name: "重试分析" }).click();
  await expect(dialog.getByText("已准备好", { exact: true })).toHaveCount(2);
  expect(analyzed).toEqual([ids[0], ids[1], ids[2], ids[1]]);
  const confirmations = dialog.getByRole("checkbox", { name: /^确认/ });
  await expect(confirmations).toHaveCount(2);
  await dialog.getByLabel("替换要求").fill("将产品主体改为绿色款");
  await confirmations.nth(0).check();
  await expect(
    dialog.getByRole("button", { name: "开始替换 1 张" }),
  ).toBeEnabled();
  await confirmations.nth(1).check();
  await page.screenshot({ path: info.outputPath("multi-confirmation.png") });
  await dialog.getByRole("button", { name: "开始替换 2 张" }).click();
  await page.getByRole("button", { name: "批准并提交", exact: true }).click();
  await expect.poll(() => edits.length).toBe(1);
  await page.getByRole("button", { name: "批准并提交", exact: true }).click();
  await expect.poll(() => edits.length).toBe(2);
  const replacements = page.getByRole("region", {
    name: "参考图替换",
    exact: true,
  });
  await expect(replacements.getByText(/替换失败/)).toBeVisible();
  await expect(replacements.getByText(/替换完成/)).toBeVisible();
  await replacements.getByRole("button", { name: /^重试/ }).click();
  await page.getByRole("button", { name: "批准并提交", exact: true }).click();
  await expect.poll(() => edits.length).toBe(3);
  await expect(replacements.getByText(/替换完成/)).toHaveCount(2);

  await expect
    .poll(async () => {
      const project = (await readSnapshot(page)).projects.find(
        (item) => item.id === projectId,
      )!;
      return {
        sources: project.tasks
          .filter((task) => !task.retryOfTaskId)
          .map((task) => task.sourceItemId),
        replies: project.chats!.a.messages.filter(
          (message) =>
            message.role === "assistant" &&
            message.content.startsWith("参考图替换完成"),
        ).length,
        secondChat: project.chats!.b.messages.length,
        retrySource: project.tasks.find((task) => task.retryOfTaskId)
          ?.sourceItemId,
      };
    })
    .toEqual({
      sources: [ids[0], ids[1]],
      replies: 2,
      secondChat: 0,
      retrySource: ids[0],
    });
  expect(new Set(edits).size).toBe(3);
});

test("取消分析隔离迟到回执，取消替换队列阻止未批准项提交", async ({ page }) => {
  const projectId = await scope(page);
  const source = await solid(page, "#123456");
  await upload(page, source);
  const first = (await page
    .getByTestId("canvas-node-image")
    .getAttribute("data-node-id"))!;
  const second = await addImage(
    page,
    await solid(page, "#654321"),
    "second.png",
  );
  let edits = 0;
  let requests = 0;
  const release = Promise.withResolvers<void>();
  await page.route(vision + "/chat/completions", async (route) => {
    const data = route.request().postDataJSON().messages[0].content[1]
      .image_url.url;
    if (++requests === 1) await release.promise;
    await replyVision(
      route,
      outcome(data.endsWith(source) ? first : second),
    ).catch(() => undefined);
  });
  await page.route(image + "/images/edits", async (route) => {
    edits++;
    await route.fulfill({ status: 400 });
  });
  try {
    const dialog = await openReferenceDialog(page, 2);
    await dialog.getByRole("button", { name: "开始分析" }).click();
    await expect.poll(() => requests).toBe(1);
    await dialog.getByRole("button", { name: "取消分析" }).click();
    await expect(dialog.getByText("分析已取消", { exact: true })).toHaveCount(
      2,
    );
    release.resolve();
    await expect(dialog.getByRole("checkbox", { name: /^确认/ })).toHaveCount(
      0,
    );
    await dialog.getByRole("button", { name: "开始分析" }).click();
    await expect(dialog.getByText("已准备好", { exact: true })).toHaveCount(2);
    expect(requests).toBe(3);
    for (const checkbox of await dialog
      .getByRole("checkbox", { name: /^确认/ })
      .all())
      await checkbox.check();
    await dialog.getByLabel("替换要求").fill("将产品主体改为绿色款");
    await dialog.getByRole("button", { name: "开始替换 2 张" }).click();
    const approval = page.getByRole("dialog", { name: "人工审批任务" });
    await approval
      .getByRole("button", { name: "取消任务", exact: true })
      .click();
    await expect
      .poll(async () => {
        const project = (await readSnapshot(page)).projects.find(
          (item) => item.id === projectId,
        )!;
        return project.tasks.map((task) => task.status);
      })
      .toEqual(["cancelled", "cancelled"]);
    expect(edits).toBe(0);
    await expect(
      page.getByRole("dialog", { name: "人工审批任务" }),
    ).toHaveCount(0);
  } finally {
    release.resolve();
  }
});

test("取消已发出的替换保留原任务核对状态并停止剩余项", async ({
  page,
}, info) => {
  const projectId = await scope(page);
  const firstImage = await solid(page, "#365470");
  await upload(page, firstImage);
  const first = (await page
    .getByTestId("canvas-node-image")
    .getAttribute("data-node-id"))!;
  const second = await addImage(
    page,
    await solid(page, "#715030"),
    "second.png",
  );
  let posts = 0;
  const hold = Promise.withResolvers<void>();
  await page.route(vision + "/chat/completions", (route) =>
    replyVision(
      route,
      outcome(
        route
          .request()
          .postDataJSON()
          .messages[0].content[1].image_url.url.endsWith(firstImage)
          ? first
          : second,
      ),
    ),
  );
  await page.route(image + "/images/edits", async (route) => {
    posts++;
    await hold.promise;
    await route.abort().catch(() => undefined);
  });
  try {
    const dialog = await openReferenceDialog(page, 2);
    await dialog.getByRole("button", { name: "开始分析" }).click();
    await expect(dialog.getByText("已准备好", { exact: true })).toHaveCount(2);
    for (const checkbox of await dialog
      .getByRole("checkbox", { name: /^确认/ })
      .all())
      await checkbox.check();
    await dialog.getByLabel("替换要求").fill("将主体换成哑光黑");
    await dialog.getByRole("button", { name: "开始替换 2 张" }).click();
    await page.getByRole("button", { name: "批准并提交", exact: true }).click();
    await expect.poll(() => posts).toBe(1);
    const panel = page.getByRole("region", { name: "参考图替换", exact: true });
    await panel
      .getByRole("button", { name: "取消参考图替换", exact: true })
      .click();
    await expect(panel.getByText(/受理不明，需核对原任务/)).toBeVisible();
    await expect(panel.getByText(/已取消/)).toBeVisible();
    await expect
      .poll(async () => {
        const project = (await readSnapshot(page)).projects.find(
          (item) => item.id === projectId,
        )!;
        return project.tasks.map((task) => [task.status, task.submissionState]);
      })
      .toEqual([
        ["unknown", "unknown"],
        ["cancelled", "intent"],
      ]);
    expect(posts).toBe(1);
    await page.screenshot({
      path: info.outputPath("replacement-cancelled.png"),
    });
  } finally {
    hold.resolve();
  }
});
