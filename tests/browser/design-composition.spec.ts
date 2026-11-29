import { expect, test } from "@playwright/test";
import {
  openConversationOptions,
  openWorkspace,
  uploadCanvasMedia,
} from "./helpers";
import { startAgentServer } from "../helpers/agentServer";
import { CREATION_STORAGE_KEY } from "../../src/features/creation/model";

test("设计模板用真实归档底图渲染 PNG，写回画布并可重开", async ({
  page,
}, info) => {
  const agent = await startAgentServer("idle");
  try {
    await page.addInitScript(
      (endpoint) => localStorage.setItem("canvas-agent-url", endpoint),
      agent.url,
    );
    await openWorkspace(page);
    await uploadCanvasMedia(page.getByTestId("canvas-node-image"), "image");
    const sourceId = () =>
      page.evaluate((key) => {
        const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
        return (
          saved.projects?.[0]?.items?.find(
            (item: { id: string }) => item.id === "image",
          )?.assetId ?? ""
        );
      }, CREATION_STORAGE_KEY);
    await expect.poll(sourceId).toMatch(/^asset-[a-f0-9]{24}$/);
    const original = await sourceId();
    await openConversationOptions(page);
    await page.getByRole("button", { name: "连接 Codex", exact: true }).click();
    await expect(page.locator(".chat-agent-banner")).toContainText("已连接");
    await page.getByLabel("对话内容").fill("合成一张本地版式验证图");
    await page.getByRole("button", { name: "发送消息", exact: true }).click();
    await expect.poll(() => agent.turns.length).toBe(1);

    const rect = { x: 0, y: 0, width: 1, height: 1 };
    const layer = { locked: false, visible: true, opacity: 1, frame: rect };
    const template = {
      id: "fixture-poster",
      version: 1,
      artboard: {
        id: "poster",
        workflowAttachments: [],
        width: 320,
        height: 200,
        layers: [
          {
            ...layer,
            id: "bg",
            kind: "Background",
            locked: true,
            assetRef: original,
          },
          {
            ...layer,
            id: "band",
            kind: "Vector",
            frame: { x: 0, y: 0, width: 1, height: 0.5 },
            shapes: [
              { id: "shape", kind: "Rectangle", frame: rect, fill: "#663b16" },
            ],
          },
          {
            ...layer,
            id: "caption",
            kind: "EditableText",
            text: "占位",
            role: "brand_copy",
            frame: { x: 0.1, y: 0.05, width: 0.8, height: 0.4 },
            typography: {
              fontFamily: "sans-serif",
              fontSize: 40,
              fontWeight: 700,
              lineHeight: 1.2,
              letterSpacing: 0,
              align: "left",
              color: "#ffffff",
            },
          },
        ],
      },
      slots: [
        { kind: "image", name: "source", layerId: "bg" },
        {
          kind: "text",
          name: "headline",
          layerId: "caption",
          maxLines: 1,
          overflow: "shrink",
        },
      ],
    };
    async function submit(requestId: string, image = original) {
      const finished = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === "/canvas/result" &&
          request.postDataJSON()?.requestId === requestId,
      );
      agent.emit("tool_call", {
        requestId,
        name: "canvas_apply_ops",
        input: {
          ops: [
            {
              type: "canvas_operation",
              operation: {
                op: "compose_design",
                payload: {
                  cardId: "real-design-poster",
                  title: "本地测试版式",
                  position: { x: 310, y: 290 },
                  template,
                  run: {
                    id: "run-live-layout",
                    templateId: template.id,
                    templateVersion: 1,
                    imageSlots: { source: image },
                    textSlots: { headline: "本地设计渲染 2026" },
                  },
                },
              },
            },
          ],
        },
      });
      await page.getByRole("button", { name: "允许", exact: true }).click();
      return (await finished).postDataJSON().result;
    }

    await page.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (value, key) {
        if (
          value?.projects?.some((project: { items: { id: string }[] }) =>
            project.items.some(({ id }) => id === "real-design-poster"),
          )
        ) {
          IDBObjectStore.prototype.put = put;
          throw new DOMException("设计结果保存测试中断", "UnknownError");
        }
        return put.call(this, value, key);
      };
    });
    const failed = await submit("real-composer-failed-save");
    expect(failed.applied ?? 0).toBe(0);
    expect(failed.rejected?.[0]).toContain("设计结果保存测试中断");
    await expect(
      page.getByTestId("canvas-node-real-design-poster"),
    ).toHaveCount(0);
    expect(
      await page.evaluate(
        (key) => localStorage.getItem(key),
        CREATION_STORAGE_KEY,
      ),
    ).not.toContain("real-design-poster");
    const retry = page.getByRole("button", { name: "重试保存", exact: true });
    await retry.click();
    await expect(retry).toHaveCount(0);

    const output = await submit("real-composer-1");
    const result = output.outputs?.[0]?.data;
    expect(output.rejected).toEqual([]);
    expect(result).toMatchObject({
      runId: "run-live-layout",
      templateId: template.id,
      templateVersion: 1,
      width: 320,
      height: 200,
      format: "png",
      sourceAssets: [original],
      assetRef: expect.stringMatching(/^asset-[a-f0-9]{24}$/),
    });
    expect(result.assetRef).not.toBe(original);

    const card = page.getByTestId("canvas-node-real-design-poster");
    async function imageSignature() {
      const image = card.locator(".uploaded-image").first();
      await expect(image).toBeVisible();
      return image.evaluate(async (node: HTMLImageElement) => {
        await node.decode();
        const canvas = document.createElement("canvas");
        canvas.width = node.naturalWidth;
        canvas.height = node.naturalHeight;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(node, 0, 0);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        const white = Array.from(
          { length: canvas.width * 100 },
          (_, i) =>
            pixels[i * 4] > 245 &&
            pixels[i * 4 + 1] > 245 &&
            pixels[i * 4 + 2] > 245,
        ).filter(Boolean).length;
        const encoded = await (await fetch(node.src)).arrayBuffer();
        const sha = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", encoded)),
          (value) => value.toString(16).padStart(2, "0"),
        ).join("");
        return {
          width: canvas.width,
          height: canvas.height,
          band: Array.from(pixels.slice(0, 4)),
          white,
          sha,
        };
      });
    }
    const png = await imageSignature();
    expect(png).toMatchObject({
      width: 320,
      height: 200,
      band: [102, 59, 22, 255],
    });
    expect(png.white).toBeGreaterThan(20);
    expect(png.sha.slice(0, 24)).toBe(result.assetRef.slice("asset-".length));
    const replay = await submit("real-composer-replay");
    expect(replay.outputs?.[0]?.data?.assetRef).toBe(result.assetRef);
    await expect(card).toHaveCount(1);
    const blocked = await submit(
      "real-composer-rejected",
      "asset-000000000000000000000000",
    );
    expect(blocked.rejected?.[0]).toContain("当前画布之外");
    await expect(card).toHaveCount(1);
    await page.reload();
    await page.getByRole("button", { name: "项目库", exact: true }).click();
    await page.locator(".project-library-card").first().click();
    expect(await imageSignature()).toEqual(png);
    const persisted = await page.evaluate((key) => {
      const snapshot = JSON.parse(localStorage.getItem(key) ?? "{}");
      return snapshot.projects
        ?.flatMap(
          (project: { items: { id: string; designComposition?: unknown }[] }) =>
            project.items,
        )
        .find((item: { id: string }) => item.id === "real-design-poster")
        ?.designComposition;
    }, CREATION_STORAGE_KEY);
    expect(persisted).toMatchObject({
      runId: "run-live-layout",
      templateId: template.id,
      templateVersion: 1,
      sourceAssets: [original],
      imageSources: [
        { assetId: original, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) },
      ],
      textSlots: { headline: "本地设计渲染 2026" },
      rendererVersion: "kk-layered-2d/1",
    });
    await card.screenshot({
      path: info.outputPath("composition-reopened.png"),
    });
  } finally {
    await agent.close();
  }
});
