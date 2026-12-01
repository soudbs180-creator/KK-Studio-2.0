import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const { mobile: mobileVersion } = JSON.parse(
  readFileSync(
    new URL("../../config/platform-versions.json", import.meta.url),
    "utf8",
  ),
) as { mobile: string };

const phoneUA =
  "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36";
const traffic = new WeakMap<Page, { blocked: string[]; errors: string[] }>();
test.beforeEach(async ({ context, page, baseURL }) => {
  const record = { blocked: [] as string[], errors: [] as string[] };
  traffic.set(page, record);
  expect((await context.storageState()).origins).toEqual([]);
  page.on("pageerror", (error) => record.errors.push(error.message));
  await context.route("**/*", async (route) => {
    const request = route.request(),
      url = new URL(request.url());
    if (
      url.origin !== baseURL ||
      !["GET", "HEAD"].includes(request.method()) ||
      /^\/(?:mobile\/)?(?:api|v1|kk-agent|gateway)(?:\/|$)/.test(url.pathname)
    ) {
      record.blocked.push(`${request.method()} ${url.origin}${url.pathname}`);
      await route.abort("blockedbyclient");
    } else await route.continue();
  });
  await context.routeWebSocket(/.*/, (socket) => {
    record.blocked.push(`WebSocket ${socket.url()}`);
    socket.close();
  });
});
test.afterEach(async ({ page }) => {
  await test.info().attach("network-and-runtime", {
    body: JSON.stringify(traffic.get(page), null, 2),
    contentType: "application/json",
  });
  expect(
    traffic.get(page)!.blocked,
    "no spontaneous external, API, POST or WebSocket requests",
  ).toEqual([]);
  expect(traffic.get(page)!.errors, "no uncaught runtime errors").toEqual([]);
});

async function insideAndTouchable(page: Page, locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const bounds = await locator.evaluate((element) => {
    const box = element.getBoundingClientRect(),
      hit = document.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2,
      );
    return {
      width: box.width,
      height: box.height,
      x: box.x,
      right: box.right,
      y: box.y,
      bottom: box.bottom,
      hit: !!hit && element.contains(hit),
    };
  });
  expect(bounds.width).toBeGreaterThanOrEqual(44);
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.right).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.bottom).toBeLessThanOrEqual(page.viewportSize()!.height);
  expect(bounds.hit).toBe(true);
}
async function phoneReady(page: Page) {
  await expect(page).toHaveURL(/\/mobile\//);
  await expect(
    page.getByRole("button", { name: "打开菜单", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".app")).toHaveCount(0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}
async function newCreation(page: Page) {
  if (
    !(await page
      .getByRole("button", { name: "新创作", exact: true })
      .first()
      .isVisible())
  )
    await page.getByRole("button", { name: "打开菜单", exact: true }).click();
  await page
    .getByRole("button", { name: "新创作", exact: true })
    .first()
    .click();
  await expect(page.getByText("从一句想法开始", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "创作输入", exact: true }),
  ).toBeVisible();
}

for (const width of [320, 390]) {
  for (const theme of ["light", "dark"] as const) {
    test(`Pen phone settings keep theme states on one row ${width} ${theme}`, async ({
      page,
    }, info) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/mobile/settings", { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: "通用设置", exact: true }).click();
      const selected = page.getByRole("button", {
        name: theme === "light" ? "浅色" : "深色",
        exact: true,
      });
      await selected.click();
      await expect(selected).toHaveAttribute("aria-pressed", "true");
      await expect(selected).toHaveCSS(
        "background-color",
        theme === "light" ? "rgb(237, 237, 237)" : "rgb(51, 51, 51)",
      );
      const choices = ["跟随系统", "浅色", "深色"].map((name) =>
        page.getByRole("button", { name, exact: true }),
      );
      const boxes = [];
      for (const choice of choices) {
        await expect(choice).toHaveCSS("border-radius", "8px");
        const box = (await choice.boundingBox())!;
        expect(box.height).toBe(48);
        expect(box.x).toBeGreaterThanOrEqual(16);
        expect(box.x + box.width).toBeLessThanOrEqual(width - 16);
        boxes.push(box);
      }
      expect(
        Math.max(...boxes.map((b) => b.y)) - Math.min(...boxes.map((b) => b.y)),
      ).toBeLessThanOrEqual(1);
      const unselected = choices[theme === "light" ? 2 : 1];
      const text = unselected.getByText(theme === "light" ? "深色" : "浅色", {
        exact: true,
      });
      await expect(text).toHaveCSS(
        "color",
        theme === "light" ? "rgb(98, 98, 98)" : "rgb(160, 160, 160)",
      );
      const box = (await unselected.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await expect(text).toHaveCSS(
        "color",
        theme === "light" ? "rgb(37, 37, 37)" : "rgb(219, 219, 219)",
      );
      await page.mouse.move(0, 0);
      await page.mouse.up();
      await expect(selected).toHaveAttribute("aria-pressed", "true");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      await page.screenshot({
        path: info.outputPath(`phone-settings-${width}-${theme}.png`),
      });
    });
  }
}

for (const profile of [
  {
    name: "phone portrait",
    viewport: { width: 390, height: 844 },
    userAgent: phoneUA,
    isMobile: true,
    hasTouch: true,
  },
  {
    name: "phone short screen",
    viewport: { width: 390, height: 480 },
    userAgent: phoneUA,
    isMobile: true,
    hasTouch: true,
  },
  {
    name: "desktop browser at phone width",
    viewport: { width: 390, height: 844 },
  },
  {
    name: "phone landscape",
    viewport: { width: 844, height: 390 },
    userAgent: phoneUA,
    isMobile: true,
    hasTouch: true,
  },
]) {
  const { name, ...options } = profile;
  test.describe(name, () => {
    test.use(options);
    test("automatically loads the independent phone UI and usable creation controls", async ({
      page,
    }) => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await phoneReady(page);
      await newCreation(page);
      await insideAndTouchable(
        page,
        page.getByRole("button", { name: "打开菜单", exact: true }),
      );
      await page.getByRole("button", { name: "打开菜单", exact: true }).click();
      for (const label of ["项目", "素材", "设置"])
        await insideAndTouchable(
          page,
          page.getByRole("button", { name: label, exact: true }),
        );
      await page.screenshot({
        path: test.info().outputPath("phone-drawer.png"),
      });
      await page.getByRole("button", { name: "关闭面板", exact: true }).click();
      await insideAndTouchable(
        page,
        page.getByRole("textbox", { name: "创作输入", exact: true }),
      );
      await page.screenshot({
        path: test.info().outputPath("phone-creation.png"),
      });
    });

    test("empty text composer keeps model and adjacent controls usable after input blur", async ({
      page,
    }) => {
      await page.goto("/mobile/", { waitUntil: "domcontentloaded" });
      await phoneReady(page);
      await newCreation(page);
      const input = page.getByRole("textbox", {
        name: "创作输入",
        exact: true,
      });
      const model = page.getByRole("button", { name: "选择模型", exact: true });
      const touch = "hasTouch" in options && options.hasTouch;
      await expect(model).toHaveCount(1);
      await input.click();
      await insideAndTouchable(page, model);
      const box = (await model.boundingBox())!;
      const x = box.x + box.width / 2,
        y = box.y + box.height / 2;
      if (touch) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchStart",
          touchPoints: [{ x, y }],
        });
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchCancel",
          touchPoints: [],
        });
        await cdp.detach();
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(0, 0);
        await page.mouse.up();
      }
      await expect(
        page.getByRole("dialog").getByText("选择模型", { exact: true }),
      ).toHaveCount(0);
      await expect(model).toBeVisible();
      if (touch) await model.tap();
      else await model.click();
      await expect(
        page.getByRole("dialog").getByText("选择模型", { exact: true }),
      ).toBeVisible();
      const close = page.getByRole("button", { name: "关闭面板", exact: true });
      await expect
        .poll(() =>
          close.evaluate((element) => {
            for (
              let node: Element | null = element;
              node;
              node = node.parentElement
            )
              if (Number(getComputedStyle(node).opacity) !== 1) return false;
            return true;
          }),
        )
        .toBe(true);
      await insideAndTouchable(page, close);
      await expect(
        page.getByText("还没有模型连接。", { exact: true }),
      ).toBeVisible();
      await page.screenshot({
        path: test.info().outputPath("empty-composer-model-picker.png"),
      });
      await page.getByRole("button", { name: "关闭面板", exact: true }).click();
      await expect(model).toBeVisible();
      await expect(input).toHaveValue("");
      await input.click();
      const add = page.getByRole("button", { name: "上传", exact: true });
      if (touch) await add.tap();
      else await add.click();
      await expect(page.getByText("上传", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "关闭面板", exact: true }).click();
      await input.click();
      await page.getByRole("button", { name: "参数选项", exact: true }).click();
      const expand = page.getByRole("button", {
        name: "展开输入",
        exact: true,
      });
      if (touch) await expand.tap();
      else await expand.click();
      await expect(input).toHaveCSS("height", "132px");
      await page.getByRole("button", { name: "参数选项", exact: true }).click();
      await page.getByRole("button", { name: "收起输入", exact: true }).click();
      await expect(input).toHaveCSS("height", "48px");
      await model.focus();
      await model.press("Enter");
      await expect(
        page.getByRole("dialog").getByText("选择模型", { exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "关闭面板", exact: true }).click();
      await input.fill(
        "Unsent composer draft survives model selection and reload",
      );
      await model.click();
      await page.getByRole("button", { name: "关闭面板", exact: true }).click();
      await expect(input).toHaveValue(
        "Unsent composer draft survives model selection and reload",
      );
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(input).toHaveValue(
        "Unsent composer draft survives model selection and reload",
      );
      await expect(
        page.getByRole("button", { name: "发送", exact: true }),
      ).toBeDisabled();
      await newCreation(page);
      await expect(input).toHaveValue("");
      await expect(model).toHaveCount(1);
    });
  });
}

test.describe("wide browser", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test("keeps the desktop entry", async ({ page, baseURL }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(`${baseURL}/`);
    await expect(page.locator(".app")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "打开菜单", exact: true }),
    ).toHaveCount(0);
  });
});

for (const profile of [
  { name: "Android phone", width: 390, height: 844, ua: phoneUA, ipad: false },
  {
    name: "iPad with desktop UA",
    width: 1194,
    height: 834,
    ua: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15",
    ipad: true,
  },
]) {
  test.describe(profile.name, () => {
    test.use({
      viewport: { width: profile.width, height: profile.height },
      userAgent: profile.ua,
      isMobile: true,
      hasTouch: true,
    });
    test("the mobile interface keeps model connections and redirects legacy ComfyUI links", async ({
      page,
    }) => {
      if (profile.ipad) {
        await page.addInitScript(() => {
          Object.defineProperty(navigator, "platform", {
            get: () => "MacIntel",
          });
          Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 });
        });
      }
      await page.goto("/");
      await phoneReady(page);
      await page.getByRole("button", { name: "打开菜单", exact: true }).click();
      await expect(page.getByRole("button", { name: /ComfyUI/i })).toHaveCount(
        0,
      );
      await page.getByRole("button", { name: "模型连接", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "添加连接", exact: true }),
      ).toBeVisible();
      for (const path of ["comfy", "comfy/new"]) {
        await page.goto("/mobile/" + path);
        await expect(page).toHaveURL(/\/mobile\/connections\/?$/);
        await expect(
          page.getByRole("button", { name: /提交|工作流|ComfyUI/i }),
        ).toHaveCount(0);
      }
      await page.goto("/?view=desktop");
      await page
        .getByRole("navigation", { name: "主导航" })
        .getByRole("button", { name: "项目库" })
        .click();
      await page
        .getByRole("button", { name: "新建项目", exact: true })
        .first()
        .click();
      await page.getByRole("button", { name: "添加资源", exact: true }).click();
      await expect(
        page.getByRole("menuitem", { name: "图片", exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("menuitem", { name: /ComfyUI/ })).toHaveCount(
        0,
      );
    });
  });
}

test.describe("phone browser flows", () => {
  test.use({ userAgent: phoneUA, isMobile: true, hasTouch: true });
  test("Pen project actions stay above the list in the independent mobile client", async ({
    page,
  }, info) => {
    await page.goto("/mobile/projects");
    const create = page.getByRole("button", { name: "新建项目", exact: true });
    const importProject = page.getByRole("button", {
      name: "导入项目…",
      exact: true,
    });
    const filter = page.getByRole("button", { name: "筛选项目", exact: true });
    await expect(create).toHaveCount(1);
    await expect(importProject).toHaveCount(1);
    await expect(filter).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: "新创作", exact: true }),
    ).toHaveCount(0);
    await create.tap();
    await page
      .getByRole("textbox", { name: "新项目名称" })
      .fill("手机对接核验");
    await page.getByRole("button", { name: "创建项目", exact: true }).tap();
    await expect(page).toHaveURL(/\/mobile\/?$/);
    await page.goto("/mobile/projects");
    await expect(page.getByText("手机对接核验", { exact: true })).toBeVisible();
    await insideAndTouchable(page, importProject);
    await page.screenshot({ path: info.outputPath("expo-projects-390.png") });
    await importProject.tap();
    await insideAndTouchable(
      page,
      page
        .getByRole("dialog")
        .getByRole("button", { name: "选择项目包并预检恢复" }),
    );
    await page.screenshot({
      path: info.outputPath("expo-project-import-390.png"),
      animations: "disabled",
    });
    await page.goto("/mobile/library");
    await page.getByRole("button", { name: "管理创作库", exact: true }).tap();
    await expect(
      page.getByText("搜索与管理创作库", { exact: true }),
    ).toBeVisible();
    const libraryActions = page.getByRole("dialog");
    await insideAndTouchable(
      page,
      libraryActions.getByRole("button", { name: "导入库文件", exact: true }),
    );
    await page.screenshot({
      path: info.outputPath("expo-library-actions-390.png"),
      animations: "disabled",
    });
    await page.goto("/mobile/tasks");
    await expect(page.getByText("还没有任务", { exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath("expo-tasks-empty-390.png"),
    });
    await page.goto("/mobile/settings?section=memory");
    await expect(page.getByRole("button", { name: "新建记忆" })).toBeEnabled();
    await page.screenshot({
      path: info.outputPath("expo-memory-management-390.png"),
    });
  });

  for (const [entry, control] of [
    ["选择模型", "管理连接"],
    ["添加附件", "从设备上传图片"],
    ["开始输入创作内容", "创作输入"],
  ]) {
    test(`the empty home action ${entry} opens its own creation control`, async ({
      page,
    }) => {
      await page.goto("/mobile/");
      await phoneReady(page);
      await page.getByRole("button", { name: entry, exact: true }).tap();
      if (entry === "开始输入创作内容") {
        await expect(
          page.getByRole("textbox", { name: control, exact: true }),
        ).toBeFocused();
      } else {
        await expect(
          page
            .getByRole("dialog")
            .getByRole("button", { name: control, exact: true }),
        ).toBeVisible();
      }
    });
  }

  test("honors the explicit desktop entry without hiding existing desktop data access", async ({
    page,
    baseURL,
  }) => {
    await page.goto("/?view=desktop", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(`${baseURL}/?view=desktop`);
    await expect(page.locator(".app")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "打开菜单", exact: true }),
    ).toHaveCount(0);
  });

  test("drawer routes, persisted draft, optional login and direct settings reload retain local creation", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await phoneReady(page);
    await newCreation(page);
    const input = page.getByRole("textbox", { name: "创作输入", exact: true });
    const draft = "KK Mobile local draft survives reload and optional login";
    await input.fill(draft);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            new Promise<string[]>((resolve, reject) => {
              const open = indexedDB.open("kk-mobile-creation-v1");
              open.onerror = () => reject(open.error);
              open.onsuccess = () => {
                const db = open.result,
                  transaction = db.transaction("snapshots", "readonly"),
                  read = transaction
                    .objectStore("snapshots")
                    .get("local-browser-v1");
                read.onsuccess = () =>
                  resolve(
                    JSON.parse(read.result).projects.map(
                      (project: { composerDraft: { prompt: string } }) =>
                        project.composerDraft.prompt,
                    ),
                  );
                read.onerror = () => reject(read.error);
                transaction.oncomplete = () => db.close();
              };
            }),
        ),
      )
      .toContain(draft);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(input).toHaveValue(draft);
    for (const [label, path, entry, control] of [
      ["项目", "/mobile/projects", "新建项目", "创建项目"],
      ["素材", "/mobile/materials", "导入资产", "导入图片"],
      ["设置", "/mobile/settings", "个人资料", "连接账号（可选）"],
    ]) {
      await page.getByRole("button", { name: "打开菜单", exact: true }).click();
      await insideAndTouchable(
        page,
        page.getByRole("button", { name: label, exact: true }),
      );
      await page.getByRole("button", { name: label, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await page.getByRole("button", { name: entry, exact: true }).click();
      await insideAndTouchable(
        page,
        page.getByRole("button", { name: control, exact: true }),
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(390);
      await page.screenshot({
        path: test.info().outputPath(`route-${label}.png`),
      });
      if (label !== "设置") {
        await page
          .getByRole("button", { name: "关闭面板", exact: true })
          .click();
        await page.getByRole("tab", { name: "创作", exact: true }).click();
        await expect(input).toHaveValue(draft);
      }
    }
    await expect(
      page.getByText("仅此浏览器，无需登录", { exact: false }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "连接账号（可选）", exact: true })
      .click();
    await expect(
      page.getByRole("textbox", { name: "邮箱", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "继续本机创作", exact: true })
      .click();
    await expect(input).toHaveValue(draft);
    await page.goto("/mobile/settings?section=updates", {
      waitUntil: "domcontentloaded",
    });
    await expect(
      page.getByText(`手机网页版 · 当前版本 ${mobileVersion}`, {
        exact: false,
      }),
    ).toBeVisible();
    await page.goto("/mobile/settings?section=account", {
      waitUntil: "domcontentloaded",
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("仅此浏览器，无需登录", { exact: false }),
    ).toBeVisible();
    await page.goto("/mobile/");
    await expect(input).toHaveValue(draft);
  });

  test("cold direct settings deep links and reload stay on the independent phone settings page", async ({
    page,
  }) => {
    await page.goto("/mobile/settings", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/mobile\/settings$/);
    await expect(
      page.getByRole("button", { name: "个人资料", exact: true }),
    ).toBeVisible();
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/mobile\/settings$/);
    await expect(
      page.getByRole("button", { name: "个人资料", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".app")).toHaveCount(0);
  });

  test("missing mobile bundles and static files return real 404 responses", async ({
    page,
  }) => {
    await page.goto("/mobile/", { waitUntil: "domcontentloaded" });
    await phoneReady(page);
    const responses = await page.evaluate(async () =>
      Promise.all(
        [
          "/mobile/_expo/static/js/web/does-not-exist-qa.js",
          "/mobile/assets/does-not-exist-qa.css",
          "/assets/does-not-exist-qa.js",
        ].map(async (path) => {
          const response = await fetch(path);
          return {
            path,
            status: response.status,
            type: response.headers.get("content-type"),
            body: await response.text(),
          };
        }),
      ),
    );
    for (const response of responses) {
      expect(response.status, response.path).toBe(404);
      expect(response.body).not.toContain("/mobile/_expo/");
      expect(response.body).not.toMatch(
        /<script\b[^>]*\bsrc=["']\/assets\/index-/i,
      );
    }
  });
});
