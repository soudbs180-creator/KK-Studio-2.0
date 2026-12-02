import assert from "node:assert/strict";
import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { expect } from "@playwright/test";

export const graph = (page) =>
  page.evaluate(async () => {
    const s = (
      await window.__TAURI_INTERNALS__.invoke("read_creation_snapshot")
    ).snapshot;
    const p = s.projects.find((p) => p.id === s.activeProjectId);
    return {
      id: p.id,
      items: p.items,
      edges: p.canvas.edges,
      groups: p.canvas.groups,
      positions: p.canvas.positions,
    };
  });

async function visiblePoint(target) {
  const point = await target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    for (let y = 18; y < r.height; y += 24)
      for (let x = 18; x < r.width; x += 24) {
        if (el.contains(document.elementFromPoint(r.x + x, r.y + y)))
          return { x, y };
      }
    return null;
  });
  assert.ok(point, "Original image must be visible beside the drag source");
  return point;
}

export async function checkLibraryDrag(page, canvas) {
  await page.getByRole("button", { name: "资源管理", exact: true }).click();
  const panel = page.getByTestId("asset-panel");
  await panel.locator("input[type=file]").setInputFiles({
    name: "drop-source.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/v9sAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  const card = panel.getByRole("button", {
    name: "选择 drop-source.png",
    exact: true,
  });
  await card.waitFor();
  const assetId = await card.getAttribute("data-asset-key");
  const beforeDrop = await graph(page);
  const original = beforeDrop.items.find((item) => item.kind === "image");
  assert.ok(original && original.assetId !== assetId);
  const frame = canvas.locator("[data-canvas-node]").filter({ visible: true });
  const target = canvas.locator('[data-node-id="' + original.id + '"]');
  await target.waitFor();
  const spot = await visiblePoint(target);
  const paint = () => target.evaluate((el) => getComputedStyle(el).zIndex);
  const initialLayer = await paint();
  await card.dragTo(target, { targetPosition: spot, timeout: 8000 });
  await expect
    .poll(
      async () =>
        (await graph(page)).items.find((i) => i.id === original.id)?.assetId,
      { timeout: 12000 },
    )
    .toBe(assetId);
  const after = await graph(page);
  assert.deepEqual(
    after.items.map((i) => i.id),
    beforeDrop.items.map((i) => i.id),
  );
  assert.deepEqual(after.groups, beforeDrop.groups);
  assert.equal(
    await paint(),
    initialLayer,
    "Replacing an image preserves its visible stacking layer",
  );
  assert.deepEqual(after.edges, beforeDrop.edges);
  assert.deepEqual(
    after.positions[original.id],
    beforeDrop.positions[original.id],
  );
  const blank = await canvas.evaluate((el) => {
    const r = el.getBoundingClientRect();
    for (let y = 75; y < r.height - 35; y += 32)
      for (let x = 75; x < r.width - 35; x += 32) {
        const hit = document.elementFromPoint(r.x + x, r.y + y);
        if (
          hit &&
          el.contains(hit) &&
          !hit.closest(
            "[data-canvas-node],button,input,textarea,[role=toolbar],dialog",
          )
        )
          return { x, y };
      }
    return null;
  });
  assert.ok(blank, "Canvas has a visible empty drop location");
  await card.dragTo(canvas, { targetPosition: blank, timeout: 8000 });
  await expect
    .poll(async () => (await graph(page)).items.length, { timeout: 12000 })
    .toBe(beforeDrop.items.length + 1);
  const added = await graph(page);
  assert.ok(
    added.items.some(
      (i) =>
        !beforeDrop.items.some((old) => old.id === i.id) &&
        i.assetId === assetId,
    ),
  );
  assert.deepEqual(added.edges, beforeDrop.edges);
  await panel.getByRole("button", { name: "关闭资产管理" }).click();
  assert.equal(await frame.count(), added.items.length);
  console.log(
    JSON.stringify({
      libraryDragUpdatedOriginal: true,
      keptPositionLayerOrderAndEdges: true,
      groupedTarget:
        beforeDrop.groups?.some((g) => g.itemIds.includes(original.id)) ??
        false,
      dropOnBlankCreatedNode: true,
    }),
  );
}

// Seed only this test's private KK project. The chat card, hit testing, drag and persistent writes use the desktop UI.
export async function seedChatFixture(data, projectId) {
  const file = path.join(data, "projects", "creation-v2.json");
  const state = JSON.parse(await readFile(file, "utf8"));
  const p = state.projects.find((p) => p.id === projectId);
  const image = p.items.find((n) => n.id === "image-a");
  const other = p.items.find((n) => n.id === "note-b");
  assert.ok(image?.parentAssetId && other && !p.canvas.groups?.length);
  const chat = p.chats[p.activeChatId];
  chat.draft.conversationChannel = "direct";
  chat.messages.push({
    id: "test-image-reply",
    role: "assistant",
    createdAt: Date.now(),
    content: "![归档结果](kk-asset:" + image.parentAssetId + ")",
  });
  p.canvas.groups = [
    {
      id: "drop-test-group",
      name: "测试分组",
      itemIds: [image.id, other.id],
      borderColor: "#21a673",
      layoutMode: "grid",
      collapseMode: "info",
      createdAt: 1,
      updatedAt: 1,
    },
  ];
  await writeFile(file, JSON.stringify(state), "utf8");
}

export async function checkChatDrag(page) {
  const canvas = page.getByTestId("infinite-canvas");
  if (!(await canvas.isVisible())) {
    await page
      .getByRole("button", { name: /继续已有 MiniMax 项目/ })
      .first()
      .click();
    const list = page.locator(".minimax-project-list");
    await list
      .locator("button[title]")
      .filter({ hasText: "KK Design Exchange T-3" })
      .first()
      .click();
    await list
      .getByRole("button", { name: "继续 KK Design Exchange T-3", exact: true })
      .click();
    await canvas.waitFor();
  }
  const card = page.getByRole("button", {
    name: "查看图片：归档结果",
    exact: true,
  });
  if (!(await card.isVisible())) {
    const open = page.getByRole("button", { name: "打开对话", exact: true });
    if (await open.isVisible()) await open.click();
  }
  await card.waitFor({ timeout: 15000 });
  await expect(card.locator("img")).toHaveJSProperty("naturalWidth", 4, {
    timeout: 8000,
  });
  const before = await graph(page);
  const original = before.items.find((n) => n.id === "image-a");
  const next = original.parentAssetId;
  assert.ok(next && original.assetId !== next);
  assert.ok(
    before.groups.some((g) => g.itemIds.includes(original.id)) &&
      before.edges.some(
        (e) => e.source === original.id || e.target === original.id,
      ),
  );
  const group = canvas.locator('[data-canvas-group="drop-test-group"]');
  const expand = group.getByRole("button", { name: "展开", exact: true });
  if (await expand.isVisible()) await expand.click();
  const target = canvas.locator('[data-node-id="image-a"]');
  const z = await target.evaluate((el) => getComputedStyle(el).zIndex);
  await card.locator("img").dragTo(target, {
    targetPosition: await visiblePoint(target),
    timeout: 8000,
  });
  await expect
    .poll(
      async () =>
        (await graph(page)).items.find((i) => i.id === original.id)?.assetId,
      { timeout: 12000 },
    )
    .toBe(next);
  const after = await graph(page);
  assert.deepEqual(
    after.items.map((i) => i.id),
    before.items.map((i) => i.id),
  );
  assert.deepEqual(after.positions, before.positions);
  assert.deepEqual(after.edges, before.edges);
  assert.deepEqual(after.groups, before.groups);
  assert.equal(await target.evaluate((el) => getComputedStyle(el).zIndex), z);
  assert.deepEqual(
    after.items.find((i) => i.id === original.id).canvasPresentation,
    original.canvasPresentation,
  );
  await expect(target.locator("img").first()).toHaveJSProperty(
    "naturalWidth",
    4,
    { timeout: 8000 },
  );
  await expect(card.getByRole("button", { name: "定位原对象" })).toBeAttached();
  await target.press("Control+z");
  await expect
    .poll(
      async () =>
        (await graph(page)).items.find((i) => i.id === original.id)?.assetId,
    )
    .toBe(original.assetId);
  await target.press("Control+Shift+z");
  await expect
    .poll(
      async () =>
        (await graph(page)).items.find((i) => i.id === original.id)?.assetId,
    )
    .toBe(next);
  const redone = await graph(page);
  assert.deepEqual(redone.groups, before.groups);
  assert.deepEqual(redone.positions, before.positions);
  assert.deepEqual(redone.edges, before.edges);
  console.log(
    JSON.stringify({
      undoAndRedoKeptGraph: true,
      chatSourceLocator: true,
      chatImageUpdatedOriginal: true,
      visibleSourceAndTargetVerified: true,
      positionAndLayerOrderPreserved: true,
      groupMembershipPreserved: true,
      edgesPreserved: after.edges.length,
    }),
  );
  return after;
}
