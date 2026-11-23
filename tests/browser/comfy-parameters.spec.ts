import { test, expect } from "@playwright/test";
import { build } from "esbuild";
import path from "node:path";
import {
  buildGifWorkflow,
  buildMultiShot,
} from "../../src/features/comfyui/multiShotVideo.ts";
import { applySongSettings } from "../../src/features/comfyui/songWorkflow.ts";
import type {} from "./comfy-workflow.spec.ts";

test("workflow parameters synchronize both panels and restore without the global registry", async ({
  page,
}, info) => {
  const bundle = await build({
    entryPoints: [path.resolve("tests/support/comfyCanvasHarness.tsx")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "ComfyCanvasHarness",
    loader: { ".css": "empty" },
  });
  await page.goto("/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(async () => {
    window.comfyHarness = await window.ComfyCanvasHarness.mount({
      positive: { class_type: "CLIPTextEncode", inputs: { text: "cat" } },
      negative: { class_type: "CLIPTextEncode", inputs: { text: "blur" } },
      size: {
        class_type: "EmptyLatentImage",
        inputs: { width: 512, height: 768 },
      },
      sampler: {
        class_type: "KSampler",
        inputs: {
          positive: ["positive", 0],
          negative: ["negative", 0],
          seed: 42,
          steps: 20,
          sampler_name: "euler",
        },
      },
      model: {
        class_type: "CheckpointLoaderSimple",
        inputs: { ckpt_name: "sd15.safetensors" },
      },
    });
  });
  const host = page.locator("#comfy-harness");
  const card = host.getByTestId("canvas-node-comfy-card");
  await card.focus();
  await card.press("Enter");
  const properties = host.getByRole("region", { name: "节点属性" });
  await expect(properties).toBeVisible();
  const node = card.getByTestId("comfy-workflow-node");
  await node.locator(".comfy-node-parameters summary").click();
  await node
    .getByRole("textbox", { name: /正向提示词/ })
    .fill("blue glass sphere");
  await expect(
    properties.getByRole("textbox", { name: /正向提示词/ }),
  ).toHaveValue("blue glass sphere");
  await properties.getByRole("spinbutton", { name: /Seed/ }).fill("123456");
  await expect(node.getByRole("spinbutton", { name: /Seed/ })).toHaveValue(
    "123456",
  );
  await page.evaluate(async () => {
    await window.comfyHarness.flush();
    localStorage.removeItem("kk-studio.comfyui.workflows.v1");
    window.comfyHarness.reopen();
  });
  await card.focus();
  await card.press("Enter");
  await expect(
    properties.getByRole("textbox", { name: /正向提示词/ }),
  ).toHaveValue("blue glass sphere");
  await expect(
    properties.getByRole("spinbutton", { name: /Seed/ }),
  ).toHaveValue("123456");
  await expect(
    card.getByRole("combobox", { name: "选择 ComfyUI 工作流" }),
  ).toContainText("Fixture API workflow");
  const restored = await page.evaluate(
    () => window.comfyHarness.state().items[0].comfyWorkflow?.snapshot,
  );
  expect(restored?.workflow.sampler.inputs?.negative).toEqual(["negative", 0]);
  await page.screenshot({ path: info.outputPath("parameters-restored.png") });
  await info.attach("restored-workflow", {
    body: JSON.stringify(restored),
    contentType: "application/json",
  });
  await page.evaluate(() => window.comfyHarness.close());
});

test("歌曲和循环动图显示单层表单，设置可展开，生成在字段下方", async ({
  page,
}) => {
  const bundle = await build({
    entryPoints: [path.resolve("tests/support/comfyCanvasHarness.tsx")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "ComfyCanvasHarness",
    loader: { ".css": "empty" },
  });
  const songGraph = buildMultiShot([{ prompt: "song", seconds: 1 }]);
  songGraph.output = {
    class_type: "SaveAudioMP3",
    inputs: { audio: ["audioTrim1", 0] },
  };
  const forms = [
    {
      title: "歌曲",
      fields: 3,
      graph: applySongSettings(songGraph, {
        caption: "piano",
        lyrics: "verse",
        duration: 3,
      }),
    },
    {
      title: "循环动图",
      fields: 4,
      graph: buildGifWorkflow("pinwheel", {
        size: "512x288",
        frames: 8,
        delayMs: 130,
      }),
    },
  ];
  for (const { title, fields, graph } of forms) {
    await page.goto("/");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    await page.evaluate(async (graph) => {
      window.comfyHarness = await window.ComfyCanvasHarness.mount(graph);
    }, graph);
    const card = page.getByTestId("comfy-workflow-node");
    await card.locator(".comfy-node-parameters summary").click();
    await expect(card.locator("header strong")).toHaveText(title);
    const settings = card.getByRole("button", { name: "工作流设置" });
    await expect(settings).toHaveAttribute("aria-expanded", "false");
    const controls = card
      .locator(":scope > fieldset")
      .locator("input,textarea,select");
    await expect(controls).toHaveCount(fields);
    const action = card.getByRole("button", { name: "快速生成" });
    await expect(action).toHaveCount(1);
    const last = await controls.last().boundingBox(),
      button = await action.boundingBox();
    expect(button!.y).toBeGreaterThanOrEqual(last!.y + last!.height - 1);
    await settings.click();
    await expect(card.getByLabel("选择 ComfyUI 工作流")).toBeVisible();
    await settings.click();
    await expect(card.getByLabel("选择 ComfyUI 工作流")).toHaveCount(0);
  }
});
