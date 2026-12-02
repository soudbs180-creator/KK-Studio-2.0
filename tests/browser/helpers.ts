import { expect, test, type Page, type Locator } from "@playwright/test";
import {
  CREATION_STORAGE_KEY,
  createProject,
  createTask,
  emptySnapshot,
  projectChatView,
  serializeCreationSnapshot,
  type ChatItem,
  type CreationTask,
} from "../../src/features/creation/model";
import { BASE_CANVAS_ITEMS } from "../../src/domain/canvasItems";
import { createProjectCanvas } from "../../src/domain/projectCanvas";
import {
  MODEL_PROVIDER_STORAGE_KEY,
  parseModelProvider,
} from "../../src/domain/modelProvider";

export const touchTest = test.extend({ hasTouch: true });

/** Exercise desktop chrome with browser-local project fixtures and no native windows. */
export async function useDesktopChrome(page: Page): Promise<void> {
  await page.addInitScript((key) => {
    let callbackId = 0;
    Object.assign(window, {
      isTauri: true,
      __TAURI_INTERNALS__: {
        metadata: {
          currentWindow: { label: "main" },
          currentWebview: { label: "main" },
        },
        transformCallback: () => ++callbackId,
        unregisterCallback: () => undefined,
        invoke: async (command: string, args: { snapshot?: unknown }) => {
          switch (command) {
            case "read_creation_snapshot": {
              const raw = localStorage.getItem(key);
              return raw
                ? { status: "loaded", snapshot: JSON.parse(raw) }
                : { status: "missing", snapshot: null };
            }
            case "write_creation_snapshot":
              localStorage.setItem(key, JSON.stringify(args.snapshot));
              return;
            case "plugin:event|listen":
              return ++callbackId;
            case "plugin:event|unlisten":
              return;
            case "plugin:window|is_maximized":
            case "desktop_update_enabled":
              return false;
            case "list_library_files":
              return [];
            default:
              throw new Error(`Unsupported layout fixture IPC: ${command}`);
          }
        },
      },
      __TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined },
    });
  }, CREATION_STORAGE_KEY);
}

export async function openWorkspace(
  page: Page,
  chats?: Record<string, ChatItem>,
): Promise<void> {
  await openSeededProject(page, chats);
}

export async function cardHeaderDragPoint(node: Locator) {
  return node.locator(".canvas-card-header").evaluate((header) => {
    const rect = header.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(x, y);
    if (
      !hit ||
      !header.closest("[data-canvas-node]")?.contains(hit) ||
      hit.closest("button,input,textarea")
    )
      throw new Error("The card header is not reachable for dragging");
    return { x, y };
  });
}

export async function importGalleryImages(panel: Locator, count = 1) {
  const images = await panel.evaluate((_, count) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 8;
    const context = canvas.getContext("2d")!;
    return Array.from({ length: count }, (_, index) => {
      context.fillStyle = `rgb(${index * 17}, 75, 120)`;
      context.fillRect(0, 0, 8, 8);
      return canvas.toDataURL().split(",")[1];
    });
  }, count);
  await panel.locator("input[type=file]").setInputFiles(
    images.map((png, index) => ({
      name: `冷风-${index + 1}.png`,
      mimeType: "image/png",
      buffer: Buffer.from(png, "base64"),
    })),
  );
  await expect(panel.locator(".asset-feedback")).toContainText(
    `已导入 ${count} 项`,
  );
}

/** Conversation tools belong to the text variant; fresh home defaults to image. */
export async function selectHomeConversation(page: Page): Promise<void> {
  const home = page.getByRole("region", { name: "开始创作", exact: true });
  await home.getByRole("button", { name: "模型", exact: true }).click();
  const menu = home.getByRole("menu", { name: "选择模型", exact: true });
  await menu.getByRole("tab", { name: "对话 / 推理", exact: true }).click();
  await menu
    .getByRole("menuitemradio", { name: /^自动调配 \(Auto-Routing\)/ })
    .click();
  await ensureHomeMore(page);
}

export async function ensureHomeMore(page: Page): Promise<void> {
  const more = page.getByRole("button", { name: "更多创作选项", exact: true });
  if (
    (await more.isVisible()) &&
    (await more.getAttribute("aria-expanded")) !== "true"
  )
    await more.click();
}

export async function openConversationOptions(page: Page): Promise<void> {
  const menu = page.locator(".conversation-header-more");
  if (!(await menu.evaluate((node) => (node as HTMLDetailsElement).open)))
    await menu.getByLabel("会话更多").click();
}

/** Persisted paused task fixture; the application must never invent demo tasks. */
export async function openTaskWorkspace(page: Page): Promise<void> {
  const task = createTask(
    createProject({
      prompt: "任务面板布局回归",
      model: "fixture-task",
      kind: "image",
      attachments: [],
    }),
  );
  task.id = "task-panel-paused";
  task.error = "任务已暂停，待用户恢复";
  await openSeededProject(page, undefined, [task]);
}

/** API scenarios explicitly choose their fixture; a fresh home stays on Codex. */
export async function selectHomeApiModel(
  page: Page,
  model?: string,
): Promise<void> {
  const profile = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) ?? "{}"),
    MODEL_PROVIDER_STORAGE_KEY,
  );
  const query = model ?? profile.model;
  if (!query)
    throw new Error("API fixture must declare a model before selecting it");
  await page
    .locator(".start-composer")
    .getByRole("button", { name: "模型", exact: true })
    .click();
  const menu = page.getByRole("menu", { name: "选择模型" });
  await menu.getByRole("tab", { name: "图像生成", exact: true }).click();
  await menu.getByRole("searchbox").fill(query);
  const choices = menu.getByRole("menuitemradio");
  await expect(choices).toHaveCount(1);
  await choices.click();
}

export async function uploadCanvasMedia(
  node: Locator,
  kind: "image" | "video",
): Promise<void> {
  await node
    .locator(`input[type="file"][accept^="${kind}/"]:not([multiple])`)
    .setInputFiles(
      kind === "image"
        ? "public/fixtures/demo/blue-hour.png"
        : "public/fixtures/demo/blue-hour-motion.webm",
    );
  const media = node.locator(
    kind === "image" ? ".uploaded-image" : ".video-placeholder video",
  );
  await expect(media).toBeVisible();
  await expect
    .poll(() =>
      media.evaluate((element) =>
        element instanceof HTMLImageElement
          ? element.naturalWidth > 0
          : (element as HTMLVideoElement).readyState >= 1,
      ),
    )
    .toBe(true);
}

/** Exercise project controls in the expanded rail; the current home defaults compact. */
export async function expandSidebar(page: Page): Promise<void> {
  const sidebar = page.getByRole("complementary", { name: "工作台侧栏" });
  const expand = sidebar.getByRole("button", {
    name: "展开侧边栏",
    exact: true,
  });
  if (await expand.isVisible()) await expand.click();
  await expect(sidebar).not.toHaveClass(/is-collapsed/);
}

export async function openSettings(page: Page): Promise<void> {
  const openSettings = page.getByRole("button", {
    name: "打开设置",
    exact: true,
  });
  const settings = (await openSettings.count())
    ? openSettings
    : page.getByRole("button", { name: "设置", exact: true });
  await expect(settings).toHaveCount(1);
  await settings.click();
}

export async function openSettingsSection(
  page: Page,
  name: string,
): Promise<void> {
  await openSettings(page);
  await selectSettingsSection(page, name);
  if (name === "模型接入") {
    const api = page
      .getByRole("group", { name: "选择接入方式" })
      .getByRole("button", { name: "API 服务", exact: true });
    if (await api.isVisible()) await api.click();
  }
}
export async function showSettingsCategories(page: Page): Promise<Locator> {
  const dialog = page.getByRole("region", { name: "设置", exact: true });
  const nav = dialog.getByRole("navigation", {
    name: "设置分类",
    includeHidden: true,
  });
  await nav.waitFor({ state: "attached" });
  if (await nav.isHidden())
    await dialog
      .getByRole("button", { name: "返回设置分类", exact: true })
      .click();
  await expect(nav).toBeVisible();
  return nav;
}
export async function selectSettingsSection(
  page: Page,
  name: string,
): Promise<void> {
  const nav = await showSettingsCategories(page);
  const label = name === "快捷键管理" ? /^(快捷键管理|快捷键)$/ : name;
  await nav.getByRole("button", { name: label, exact: true }).click();
}

export async function chooseCliTool(scope: Page | Locator, label: string) {
  const form = scope.locator('[data-pencil-node="bIgHz"]:visible');
  const picker = form.getByRole("combobox", { name: "CLI 工具", exact: true });
  if ((await picker.innerText()).trim() !== label) {
    await picker.click();
    await form.getByRole("option", { name: label, exact: true }).click();
  }
  const guide = form.getByRole("button", {
    name: "路径与授权指引",
    exact: true,
  });
  if ((await guide.getAttribute("aria-expanded")) !== "true")
    await guide.click();
}

export async function openModelChannel(
  scope: Page | Locator,
  name: string,
): Promise<void> {
  const cli = scope.locator('[data-pencil-node="bIgHz"]:visible');
  if (await cli.isVisible()) {
    if (name === "CLI 直连") return;
    await cli.getByRole("button", { name: "取消", exact: true }).click();
  }
  const entry = scope.getByRole("button", { name, exact: true });
  const tab = scope.getByRole("tab", { name, exact: true });
  const saved = scope.locator('[data-pencil-node="xwfhh"]');
  await expect(entry.or(tab).or(saved)).toBeVisible();
  if (await saved.isVisible()) {
    const filters: Record<string, string> = {
      "API 服务": '[data-channel="official"],[data-channel="relay"]',
      "CLI 直连": '[data-channel="cli"]',
      本地模型: '[data-channel="local"]',
      账号授权: '[data-channel="oauth"]',
    };
    const configured = saved
      .locator(filters[name])
      .getByRole("button", { name: "配置", exact: true })
      .first();
    if (await configured.isVisible()) {
      await configured.click();
      return;
    }
    await saved.getByRole("button", { name: "添加连接", exact: true }).click();
  }
  if (await entry.isVisible()) await entry.click();
  else if ((await tab.getAttribute("aria-selected")) !== "true")
    await tab.click();
}

export async function openOfficialApi(scope: Page | Locator): Promise<void> {
  await openModelChannel(scope, "API 服务");
  await scope.getByRole("tab", { name: "官方直连 API", exact: true }).click();
}

export async function expandProviderAdvanced(
  scope: Page | Locator,
): Promise<void> {
  const advanced = scope
    .locator(".provider-form details.settings-usage-guide")
    .filter({ hasText: "展开连接名称与模型" });
  await expect(advanced).toBeVisible();
  if ((await advanced.getAttribute("open")) === null)
    await advanced.locator("summary").click();
  await expect(advanced).toHaveAttribute("open", "");
}

export async function expandModelCatalog(scope: Page | Locator): Promise<void> {
  const details = scope.locator(".provider-model-catalog > details");
  await expect(details).toBeVisible();
  if ((await details.getAttribute("open")) === null)
    await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", "");
}

/** Give Agent tests a real project containing the canonical demo graph. */
export async function openSeededProject(
  page: Page,
  chats?: Record<string, ChatItem>,
  tasks?: CreationTask[],
  modelAllowlist?: string[],
): Promise<void> {
  await page.goto("/");
  const providerRaw = await page.evaluate(
    (key) => localStorage.getItem(key),
    MODEL_PROVIDER_STORAGE_KEY,
  );
  const model = parseModelProvider(providerRaw).profile.model || "kk-image-2";
  const base = createProject({
    prompt: "",
    model,
    kind: "image",
    attachments: [],
  });
  base.chats![base.activeChatId!].mainAgent = "codex";
  base.chats![base.activeChatId!].draft.conversationChannel = "codex";
  base.chats![base.activeChatId!].messages = [];
  if (chats) {
    base.chats = chats;
    base.activeChatId = Object.keys(chats)[0];
  }
  if (modelAllowlist !== undefined)
    base.chats![base.activeChatId!].modelAllowlist = modelAllowlist;
  const items = BASE_CANVAS_ITEMS.map((item) => ({
    ...item,
    model: item.kind === "image" ? model : item.model,
  }));
  const project = {
    ...base,
    name: "Agent 验证项目",
    items,
    canvas: createProjectCanvas(items),
    messages: [],
    ...(tasks
      ? {
          tasks: tasks.map((task) => ({
            ...task,
            originChatId: base.activeChatId,
          })),
        }
      : {}),
  };
  const snapshot = serializeCreationSnapshot({
    ...emptySnapshot(),
    version: 3,
    // Home drafts may already have been saved to IndexedDB in this context.
    // The local recovery copy only wins when its revision is newer.
    revision: Date.now(),
    activeProjectId: project.id,
    projects: [projectChatView(project)],
  });
  await page.evaluate(({ key, value }) => localStorage.setItem(key, value), {
    key: CREATION_STORAGE_KEY,
    value: JSON.stringify(snapshot),
  });
  await page.reload();
  if ((page.viewportSize()?.width ?? 1920) >= 768) await expandSidebar(page);
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "Agent 验证项目" })
    .click();
  await expect(page.getByRole("region", { name: "无限画布" })).toBeVisible();
  await expect(page.getByTestId("canvas-node-image")).toBeVisible();
  // The conversation panel is intentionally collapsed on compact screens.
  await expect(page.getByLabel("执行方式")).toBeAttached();
  await waitForConversationPanelSettled(page);
}

export async function waitForConversationPanelSettled(
  page: Page,
): Promise<void> {
  await expect
    .poll(
      () =>
        page.locator(".conversation-panel").evaluate((panel) => {
          const animation = panel
            .getAnimations()
            .find(
              (item) =>
                "animationName" in item &&
                (item as CSSAnimation).animationName ===
                  "conversation-panel-enter",
            );
          return !animation || animation.playState === "finished";
        }),
      // CI runners can start the compact conversation transition after the
      // first layout frame. Give the real animation a bounded settling window
      // instead of turning a scheduling delay into a flaky product failure.
      { timeout: 5000 },
    )
    .toBe(true);
}

export async function showCanvasNavigation(page: Page): Promise<void> {
  // Wide frames keep navigation beside an open conversation. If a compact
  // conversation overlay owns the canvas, use the real close action before
  // testing controls that are intentionally hidden in that state.
  if (await page.locator(".canvas-top-right").isHidden()) {
    await page.getByRole("button", { name: "收起对话", exact: true }).click();
  }
  await expect(page.getByRole("group", { name: "画布导航" })).toBeVisible();
}

/** CI fonts can report sub-pixel boxes; keep layout contracts within half a pixel. */
export function expectApproxBox(
  box: { x: number; y: number; width: number; height: number } | null,
  expected: { x: number; y: number; width: number; height: number },
  precision = 0,
): void {
  expect(box).not.toBeNull();
  expect(box!.x).toBeCloseTo(expected.x, precision);
  expect(box!.y).toBeCloseTo(expected.y, precision);
  expect(box!.width).toBeCloseTo(expected.width, precision);
  expect(box!.height).toBeCloseTo(expected.height, precision);
}

/** Hosted Edge may report used px as 116.016 for an authored 116px contract. */
export async function expectApproxCssPx(
  locator: {
    evaluate: (
      pageFunction: (el: Element, prop: string) => string,
      arg: string,
    ) => Promise<string>;
  },
  property: string,
  expected: number,
  tolerance = 0.5,
): Promise<void> {
  const raw = await locator.evaluate(
    (el, prop) => getComputedStyle(el).getPropertyValue(prop),
    property,
  );
  const actual = Number.parseFloat(raw);
  expect(
    Number.isFinite(actual),
    `expected finite ${property}, got ${raw}`,
  ).toBe(true);
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

export { panCanvasToRevealAction } from "../support/canvasPointer.mjs";
