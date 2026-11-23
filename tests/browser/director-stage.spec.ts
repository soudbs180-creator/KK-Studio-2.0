import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

async function download(page: Page, label: string) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: label, exact: true }).click(),
  ]);
  const stream = await file.createReadStream();
  const parts: Buffer[] = [];
  for await (const bytes of stream!) parts.push(Buffer.from(bytes));
  return Buffer.concat(parts);
}
test("导演台保存角色姿态、多机位、对象动画及可重开的场景", async ({ page }) => {
  await page.goto("/src/components/director/director.html?project=stage-a");
  await expect(page.getByRole("status")).toHaveText("导演台就绪");
  await page.getByRole("button", { name: "添加对象" }).click();
  await page.getByLabel("控制部位").selectOption("leftShoulder");
  await page.getByLabel("X", { exact: true }).fill("45");
  await page.getByLabel("X", { exact: true }).press("Tab");
  await page.getByLabel("控制部位").selectOption("");
  await page
    .getByRole("combobox", { name: "变换", exact: true })
    .selectOption("position");
  await page.getByLabel("播放位置（秒）").fill("2");
  await page.getByLabel("播放位置（秒）").press("Tab");
  await page.getByLabel("X", { exact: true }).fill("2");
  await page.getByLabel("X", { exact: true }).press("Tab");
  await page.getByLabel("播放位置（秒）").fill("1");
  await page.getByLabel("播放位置（秒）").press("Tab");
  await expect(page.getByLabel("X", { exact: true })).toHaveValue("1");
  const first = await download(page, "导出当前机位 PNG");
  expect(first.subarray(1, 4).toString()).toBe("PNG");
  await page.getByLabel("焦距（毫米）").fill("24");
  await page.getByLabel("焦距（毫米）").press("Tab");
  await page.getByRole("button", { name: "从当前视角新建机位" }).click();
  await page.getByRole("button", { name: "记录机位关键帧" }).click();
  const second = await download(page, "导出当前机位 PNG");
  expect(createHash("sha256").update(first).digest("hex")).not.toBe(
    createHash("sha256").update(second).digest("hex"),
  );
  const file = await download(page, "导出场景");
  const data = JSON.parse(file.toString());
  expect(data.actors[0].base.joints.leftShoulder[0]).toBeCloseTo(Math.PI / 4);
  expect(data.actors[0].keys[0].value.position[0]).toBe(2);
  expect(data.cameras[1].keys[0].value.lens).toBeCloseTo(24);
  await page.getByRole("button", { name: "移除选中对象" }).click();
  await expect(page.getByLabel("对象名称")).toBeDisabled();
  await page.getByRole("button", { name: "撤销" }).click();
  await expect(page.getByLabel("对象名称")).toHaveValue("成年男性素体");
  await page.reload();
  await expect(page.getByRole("status")).toHaveText("已恢复当前项目的导演台");
  await expect(
    page.getByRole("combobox", { name: "机位", exact: true }).locator("option"),
  ).toHaveCount(2);
  await page.goto("/src/components/director/director.html?project=stage-b");
  await expect(page.getByRole("status")).toHaveText("导演台就绪");
  await page.getByLabel("打开场景").setInputFiles({
    name: "场景.kkstage",
    mimeType: "application/json",
    buffer: file,
  });
  await expect(page.getByLabel("对象名称")).toHaveValue("成年男性素体");
  await page.getByRole("button", { name: "播放预演" }).click();
  await expect.poll(() => page.locator("#time").inputValue()).not.toBe("0");
  await page.getByRole("button", { name: "暂停预演" }).click();
});

test("导演台导入本地 GLTF 附件、回读场景，损坏模型保留现有对象", async ({
  page,
}) => {
  const config = JSON.parse(
    await readFile("src-tauri/tauri.conf.json", "utf8"),
  );
  await page.route("**/director.html?project=models", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "Content-Security-Policy": config.app.security.csp,
      },
    });
  });
  await page.goto("/src/components/director/director.html?project=models");
  await expect(page.getByRole("status")).toHaveText("导演台就绪");
  const coords = new Float32Array([-1, 0, 0, 1, 0, 0, 0, 2, 0]);
  const model = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ uri: "geometry.bin", byteLength: coords.byteLength }],
    bufferViews: [
      {
        buffer: 0,
        byteOffset: 0,
        byteLength: coords.byteLength,
        target: 34962,
      },
    ],
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 3,
        type: "VEC3",
        min: [-1, 0, 0],
        max: [1, 2, 0],
      },
    ],
  };
  const source = {
    name: "prop.gltf",
    mimeType: "model/gltf+json",
    buffer: Buffer.from(JSON.stringify(model)),
  };
  const input = page.getByLabel("导入三维模型及贴图");
  await input.setInputFiles([
    source,
    {
      name: "geometry.bin",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(coords.buffer),
    },
  ]);
  await expect(page.getByLabel("对象名称")).toHaveValue("prop.gltf");
  const exported = JSON.parse((await download(page, "导出场景")).toString());
  expect(exported.actors[0].files).toHaveLength(2);
  await input.setInputFiles(source);
  await expect(page.getByRole("status")).toContainText("缺少模型附件");
  await expect(page.getByLabel("对象名称")).toHaveValue("prop.gltf");
  await page.reload();
  await expect(page.getByLabel("对象名称")).toHaveValue("prop.gltf");
});
