import { addNodeChoice } from "../support/addNodeChoice.mjs";
import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { type Page } from "@playwright/test";
import type { CreationSnapshot } from "../../src/features/creation/model";
import {
  openOfficialApi,
  expandModelCatalog,
  expandProviderAdvanced,
} from "./helpers";
type StorageTestWindow = Window & {
  storageTest: {
    reads: number;
    writes: number | unknown[];
    saved: CreationSnapshot | null;
  };
};

async function stored(page: Page) {
  return page.evaluate(() =>
    JSON.parse(localStorage.getItem("kk-studio-next:creation:v1") ?? "null"),
  );
}

test("原生连续保存更新 CAS，删除等待异步确认且取消保留项目", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const state = {
      saved: null as CreationSnapshot | null,
      pending: null as null | ((result: string) => void),
      confirmations: 0,
    };
    Object.assign(window, {
      nativeAcceptance: state,
      __TAURI_INTERNALS__: {
        invoke: async (
          command: string,
          args: {
            snapshot?: CreationSnapshot;
            expectedRevision?: number | null;
          },
        ) => {
          if (command === "read_creation_snapshot")
            return {
              status: state.saved ? "loaded" : "missing",
              snapshot: state.saved,
            };
          if (command === "write_creation_snapshot") {
            if (args.expectedRevision !== (state.saved?.revision ?? null))
              throw new Error("conflict: stale native revision");
            state.saved = args.snapshot!;
            return;
          }
          if (command === "list_library_files") return [];
          if (command === "plugin:dialog|message") {
            state.confirmations++;
            return new Promise<string>((resolve) => {
              state.pending = resolve;
            });
          }
          if (command === "credential_get") return null;
          throw new Error(`Unexpected IPC: ${command}`);
        },
      },
      // The Rust plugin replaces the browser API with an async implementation.
      confirm: () => {
        throw new Error(
          "Do not use the plugin's legacy window.confirm override",
        );
      },
    });
  });
  type NativeWindow = Window & {
    nativeAcceptance: {
      saved: CreationSnapshot | null;
      pending: ((result: string) => void) | null;
      confirmations: number;
    };
  };
  const saved = () =>
    page.evaluate(
      () => (window as unknown as NativeWindow).nativeAcceptance.saved,
    );
  await page.goto("/");
  const prompt = page.getByLabel("创作提示词");
  await prompt.fill("原生第一次保存");
  await expect
    .poll(async () => (await saved())?.homeDraft.prompt)
    .toBe("原生第一次保存");
  await prompt.fill("原生第二次保存");
  await expect
    .poll(async () => (await saved())?.homeDraft.prompt)
    .toBe("原生第二次保存");
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "展开侧边栏", exact: true }).click();
  await page
    .getByRole("button", { name: "创建未分组项目", exact: true })
    .click();
  const input = page.getByRole("textbox", { name: "项目名称", exact: true });
  await input.fill("确认保护项目");
  await input.press("Enter");
  await expect
    .poll(async () => (await saved())?.projects[0]?.name)
    .toBe("确认保护项目");
  const original = (await saved())!.projects[0];
  const entry = page
    .locator(".sidebar .project-entry")
    .filter({ hasText: "确认保护项目" });
  const remove = async () => {
    await entry.getByRole("button", { name: "更多项目设置" }).click();
    await entry
      .getByRole("menuitem", { name: "删除项目", exact: true })
      .click();
    await expect
      .poll(() =>
        page.evaluate(() =>
          Boolean((window as unknown as NativeWindow).nativeAcceptance.pending),
        ),
      )
      .toBe(true);
    await expect(entry).toHaveCount(1);
    expect((await saved())?.projects).toHaveLength(1);
    expect((await saved())?.projects[0]).toEqual(original);
  };
  const respond = (result: string) =>
    page.evaluate((answer) => {
      const state = (window as unknown as NativeWindow).nativeAcceptance;
      state.pending!(answer);
      state.pending = null;
    }, result);
  await remove();
  await respond("取消");
  await expect(entry).toHaveCount(1);
  expect((await saved())?.projects[0]).toEqual(original);
  await remove();
  await respond("确认");
  await expect(entry).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (await saved())?.projects.filter(
          (project) => project.trashedAt === undefined,
        ).length,
    )
    .toBe(0);
  const trashed = (await saved())!;
  expect(trashed.activeProjectId).toBeNull();
  expect(trashed.projects).toHaveLength(1);
  expect(trashed.projects[0]).toEqual({
    ...original,
    updatedAt: expect.any(Number),
    trashedAt: expect.any(Number),
  });
  expect(
    await page.evaluate(
      () => (window as unknown as NativeWindow).nativeAcceptance.confirmations,
    ),
  ).toBe(2);
  await page
    .getByRole("button", { name: "项目显示与排序", exact: true })
    .click();
  await page
    .getByRole("menuitemcheckbox", { name: "项目垃圾箱 (1)", exact: true })
    .click();
  const trashEntry = page
    .getByLabel("侧栏项目垃圾箱")
    .locator(".project-entry");
  await trashEntry
    .getByRole("button", { name: "更多项目设置", exact: true })
    .click();
  await trashEntry
    .getByRole("menuitem", { name: "恢复项目", exact: true })
    .click();
  await expect
    .poll(async () => (await saved())?.projects[0]?.trashedAt)
    .toBeUndefined();
  expect((await saved())?.projects[0]).toEqual({
    ...original,
    updatedAt: expect.any(Number),
    trashedAt: undefined,
  });
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("读取失败后的重试和编辑不会写入空项目", async ({ page }) => {
  await page.addInitScript(() => {
    const state = { reads: 0, writes: [] as unknown[] };
    Object.assign(window, {
      storageTest: state,
      __TAURI_INTERNALS__: {
        invoke: async (command: string, args: { snapshot?: unknown }) => {
          if (command === "read_creation_snapshot") {
            state.reads++;
            throw new Error("corrupt: 项目与备份均损坏，未覆盖原件");
          }
          if (command === "write_creation_snapshot") {
            state.writes.push(args.snapshot);
            return;
          }
          if (command === "credential_get") return null;
          throw new Error(`Unexpected IPC: ${command}`);
        },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: /重新读取|重试保存/ }).click();
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  const search = page.getByTestId("catalog-panel");
  await search.getByLabel("搜索内容").fill("不匹配的项目");
  await expect(search.getByRole("alert")).toBeVisible();
  await expect(search.getByText("没有找到结果", { exact: true })).toHaveCount(
    0,
  );
  const readCount = () =>
    page.evaluate(
      () => (window as unknown as StorageTestWindow).storageTest.reads,
    );
  const previousReads = await readCount();
  await search.getByRole("button", { name: "重新读取" }).click();
  await expect.poll(readCount).toBeGreaterThan(previousReads);
  await expect(search.getByLabel("搜索内容")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toBeHidden();
  await page.getByLabel("创作提示词").fill("保留我的未保存草稿");
  await expect(page.getByRole("alert")).toContainText(/读取|保护/);
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as StorageTestWindow).storageTest.reads,
      ),
    )
    .toBeGreaterThan(1);
  expect(
    await page.evaluate(
      () => (window as unknown as StorageTestWindow).storageTest.writes,
    ),
  ).toEqual([]);
  expect(
    await page.evaluate(() =>
      localStorage.getItem("kk-studio-next:creation:v1"),
    ),
  ).toBeNull();
  await page.reload();
  await expect(page.getByRole("alert")).toContainText(/读取|保护/);
  expect(
    await page.evaluate(
      () => (window as unknown as StorageTestWindow).storageTest.writes,
    ),
  ).toEqual([]);
});

test("写入失败重试成功后清除过期错误并保留内容", async ({ page }) => {
  await page.addInitScript(() => {
    const state = { writes: 0, saved: null as unknown };
    Object.assign(window, {
      storageTest: state,
      __TAURI_INTERNALS__: {
        invoke: async (command: string, args: { snapshot?: unknown }) => {
          if (command === "read_creation_snapshot")
            return { status: "missing", snapshot: null };
          if (command === "write_creation_snapshot") {
            state.writes++;
            if (state.writes === 1) throw new Error("io: synthetic disk full");
            state.saved = args.snapshot;
            return;
          }
          if (command === "credential_get") return null;
          throw new Error(`Unexpected IPC: ${command}`);
        },
      },
    });
  });
  await page.goto("/");
  await page.getByLabel("创作提示词").fill("写盘失败后保留的内容");
  await expect(page.getByRole("alert")).toContainText("保存失败");
  await page.getByRole("button", { name: "重试保存", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as StorageTestWindow).storageTest.saved?.homeDraft
            .prompt,
      ),
    )
    .toBe("写盘失败后保留的内容");
  await expect(page.locator(".creation-storage-notice")).toHaveCount(0);
  await expect(page.getByLabel("创作提示词")).toHaveValue(
    "写盘失败后保留的内容",
  );
});

test("同 revision 的不同草稿不能被误标为已保存", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("创作提示词").fill("耐久原件");
  await expect
    .poll(async () => (await stored(page))?.homeDraft.prompt)
    .toBe("耐久原件");
  await page.evaluate(() => {
    const durable = JSON.parse(
      localStorage.getItem("kk-studio-next:creation:v1")!,
    );
    sessionStorage.setItem(
      "kk-studio-next:creation:v1:pending",
      JSON.stringify({
        baseRevision: durable.revision,
        snapshot: {
          ...durable,
          homeDraft: { ...durable.homeDraft, prompt: "不同内容的同版本草稿" },
        },
      }),
    );
  });
  await page.reload();
  await expect(page.getByRole("alert")).toContainText(/冲突|版本/);
  expect((await stored(page)).homeDraft.prompt).toBe("耐久原件");
});

test("重新读取同一项目后搜索与改名使用新原件", async ({ page }) => {
  await page.addInitScript(() => {
    const snapshot = (remote: boolean) => ({
      version: 2,
      revision: remote ? 5 : 1,
      activeProjectId: "same-project",
      homeDraft: {},
      projects: [
        {
          id: "same-project",
          name: "同一项目",
          likedIds: ["image"],
          items: [
            {
              id: "image",
              kind: "image",
              title: remote ? "远端新名称" : "旧名称",
              description: remote ? "远端描述" : "旧描述",
              prompt: remote ? "远端草稿" : "旧草稿",
            },
            ...(remote
              ? [
                  {
                    id: "added-text-remote",
                    kind: "text",
                    title: "另一窗口新增",
                    description: "保留",
                  },
                ]
              : []),
          ],
        },
      ],
    });
    const state = { conflict: false, saved: null as unknown };
    Object.assign(window, {
      storageTest: state,
      __TAURI_INTERNALS__: {
        invoke: async (command: string, args: { snapshot?: unknown }) => {
          if (command === "read_creation_snapshot")
            return {
              status: "loaded",
              snapshot: state.saved ?? snapshot(state.conflict),
            };
          if (command === "credential_get") return null;
          if (command === "write_creation_snapshot") {
            if (!state.conflict) {
              state.conflict = true;
              throw new Error("conflict: another window");
            }
            state.saved = args.snapshot;
            return;
          }
          throw new Error(`Unexpected IPC: ${command}`);
        },
      },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "同一项目" })
    .click();
  await expect(page.getByRole("alert")).toContainText("读取保护");
  await page.getByRole("button", { name: "重新读取", exact: true }).click();
  await expect(page.getByTestId("canvas-node-added-text-remote")).toBeVisible();
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  const search = page.getByTestId("catalog-panel");
  await search.getByRole("tab", { name: "画布", exact: true }).click();
  await search.getByLabel("搜索内容", { exact: true }).fill("远端新名称");
  await expect(search.locator(".catalog-result")).toHaveCount(1);
  await search.getByLabel("搜索内容", { exact: true }).fill("旧名称");
  await expect(search.locator(".catalog-result")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);
  await page.getByRole("button", { name: "喜欢与标签", exact: true }).click();
  await page.getByRole("menuitem", { name: "我喜欢的", exact: true }).click();
  const likes = page.getByTestId("canvas-likes-panel");
  await expect(likes).toContainText("远端新名称");
  await likes.getByRole("button", { name: "编辑", exact: true }).click();
  await likes.getByLabel("喜欢名称").fill("本次改名");
  await likes.getByRole("button", { name: "保存名称", exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as StorageTestWindow).storageTest.saved
            ?.projects[0].items[0].title,
      ),
    )
    .toBe("本次改名");
  const items = await page.evaluate(
    () =>
      (window as unknown as StorageTestWindow).storageTest.saved!.projects[0]
        .items,
  );
  expect(items).toHaveLength(2);
  expect(items[0].prompt).toBe("远端草稿");
});

test("A/B 项目的连线、视口和位置在切换及刷新后保持隔离", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "yes");
    localStorage.setItem(
      "kk-studio-next:creation:v1",
      JSON.stringify({
        version: 2,
        revision: 1,
        activeProjectId: null,
        homeDraft: {},
        projects: ["A", "B"].map((id) => ({
          id,
          name: `项目 ${id}`,
          items: [
            {
              id: "image",
              kind: "image",
              title: "图片创建卡片",
              description: "",
            },
            {
              id: "video1",
              kind: "video",
              title: "视频卡片 1",
              description: "",
            },
          ],
        })),
      }),
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "项目 A" })
    .click();
  const node = page.locator('[data-node-id="image"]');
  await node.focus();
  await node.press("ArrowRight");
  const edge = page.getByRole("button", {
    name: "连接 图片创建卡片 → 视频卡片 1",
    exact: true,
  });
  await edge.focus();
  await edge.press("Delete");
  await expect(edge).toHaveCount(0);
  const canvas = page.getByTestId("infinite-canvas");
  await canvas.focus();
  await canvas.press("Control+-");
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  const a = (await stored(page)).projects.find(
    (project: { id: string }) => project.id === "A",
  ).canvas;
  expect(a.positions.image.x).toBe(90);
  expect(a.edges).toEqual([]);
  expect(a.viewport.scale).toBeLessThan(1);
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "项目 B" })
    .click();
  await expect(node).toHaveCSS("left", "82px");
  await expect(edge).toHaveCount(1);
  await node.focus();
  await node.press("ArrowDown");
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "项目 A" })
    .click();
  await expect(node).toHaveCSS("left", "90px");
  await expect(edge).toHaveCount(0);
  const transform = await page
    .getByTestId("canvas-stage")
    .evaluate((element) => {
      const matrix = new DOMMatrix(getComputedStyle(element).transform);
      return { scale: matrix.a, x: matrix.e, y: matrix.f };
    });
  expect(transform.scale).toBeCloseTo(a.viewport.scale, 5);
  expect(transform.x).toBeCloseTo(a.viewport.x, 3);
  expect(transform.y).toBeCloseTo(a.viewport.y, 3);
  const b = (await stored(page)).projects.find(
    (project: { id: string }) => project.id === "B",
  ).canvas;
  expect(b.positions.image).toEqual({ x: 82, y: 115 });
  expect(b.edges).toHaveLength(1);
  expect(b.viewport.scale).toBe(1);
});

test("两个窗口并发保存时保留先提交的原件和冲突草稿", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByLabel("创作提示词").fill("initial");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("kk-studio-next:creation:v1") ?? "{}")
            .homeDraft?.prompt,
      ),
    )
    .toBe("initial");
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByLabel("创作提示词")).toHaveValue("initial");
  await page.getByLabel("创作提示词").fill("first window saved");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("kk-studio-next:creation:v1") ?? "{}")
            .homeDraft?.prompt,
      ),
    )
    .toBe("first window saved");
  await second.getByLabel("创作提示词").fill("second window unsaved");
  await expect(second.getByRole("alert")).toContainText(/其他窗口|另一窗口/);
  expect(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("kk-studio-next:creation:v1")!)
          .homeDraft.prompt,
    ),
  ).toBe("first window saved");
  const download = second.waitForEvent("download");
  await second.getByRole("button", { name: "下载未保存草稿" }).click();
  const downloaded = JSON.parse(
    await readFile((await (await download).path())!, "utf8"),
  );
  expect(downloaded.homeDraft.prompt).toBe("second window unsaved");
  await second.getByRole("button", { name: "重新读取", exact: true }).click();
  await expect(second.getByLabel("创作提示词")).toHaveValue(
    "first window saved",
  );
});

test("画布参数不会在重开项目后回到默认值", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "打开设置", exact: true }).click();
  await page.getByRole("button", { name: "模型接入", exact: true }).click();
  await page.getByRole("button", { name: "API 服务", exact: true }).click();
  await openOfficialApi(page);
  await expandProviderAdvanced(page);
  await page.getByLabel("接口地址").fill("https://models.example.test/v1");
  await page.getByLabel("模型名称").fill("image-test");
  await page.getByRole("button", { name: "保存连接", exact: true }).click();
  await expandModelCatalog(page);
  await page.getByLabel("当前模型用途").selectOption("image");
  await page.getByLabel("支持的图片尺寸").fill("1024x1024, 1536x1024");
  await page
    .getByRole("button", { name: "保存此模型参数声明", exact: true })
    .click();
  await page.getByRole("button", { name: "返回工作区", exact: true }).click();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.locator(".canvas-node")).toHaveCount(0);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const node = page.locator("[data-testid^='canvas-node-added-image-']");
  await node.focus();
  await node.press("Enter");
  const editor = page.getByTestId("image-composer");
  await editor.getByTitle("使用当前模型声明支持的尺寸").click();
  await editor
    .getByRole("button", { name: "1536x1024 · 3:2", exact: true })
    .click();
  await node.press("Escape");
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "未命名项目" })
    .click();
  await node.focus();
  await node.press("Enter");
  await expect(editor.getByTitle("使用当前模型声明支持的尺寸")).toHaveText(
    "3:2 · 1536x1024 · 最小",
  );
});

test("画布位置与新增身份在保存重开后保持", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page.getByRole("button", { name: "新建项目", exact: true }).click();
  await expect(page.locator(".canvas-node")).toHaveCount(0);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const node = page
    .locator("[data-testid^='canvas-node-added-image-']")
    .first();
  const initialLeft = parseFloat(
    await node.evaluate((element) => getComputedStyle(element).left),
  );
  await node.focus();
  for (let index = 0; index < 8; index++) await node.press("ArrowRight");
  await expect(node).toHaveCSS("left", `${initialLeft + 64}px`);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  await expect(page.locator(".project-save-state")).toContainText("已保存");
  await page.reload();
  await page.getByRole("button", { name: "项目库", exact: true }).click();
  await page
    .locator(".project-library-card")
    .filter({ hasText: "未命名项目" })
    .click();
  await expect(node).toHaveCSS("left", `${initialLeft + 64}px`);
  await page.getByRole("button", { name: "添加资源", exact: true }).click();
  await addNodeChoice(page, "图片");
  const ids = await page
    .locator("[data-node-id]")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-node-id")),
    );
  expect(new Set(ids).size).toBe(ids.length);
});
