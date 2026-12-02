import assert from "node:assert/strict";
import { test } from "node:test";
import { createProject } from "../../src/domain/creationModel.ts";
import { writeDesignCard } from "../../src/domain/designCompositionWriteback.ts";
import {
  bindDesignComposition,
  describeRenderedAsset,
  type CompositionRun,
  type DesignTemplate,
} from "../../src/domain/designComposition.ts";

const frame = { x: 0, y: 0, width: 1, height: 1 };
const appearance = { visible: true, locked: false, opacity: 1 };

test("design writeback rebase keeps newer deletion, movement and ownership", () => {
  const project = createProject({
    kind: "text",
    prompt: "",
    model: "",
    attachments: [],
  });
  const oldCard = {
    id: "old",
    kind: "image" as const,
    assetId: "asset-layout",
    title: "旧标题",
    description: "",
  };
  const lineage = {
    assetRef: oldCard.assetId,
    width: 40,
    height: 50,
    format: "png" as const,
    rendererVersion: "renderer",
    runId: "run",
    templateId: "template",
    templateVersion: 1,
    sourceAssets: [],
    imageSources: [],
    textSlots: {},
  };
  const write = {
    mode: "enrich" as const,
    item: { ...oldCard, designComposition: lineage },
    position: { x: 10, y: 20 },
  };
  const deleted = { ...project, items: [] };
  assert.equal(writeDesignCard(deleted, write, true, 1), deleted);
  assert.throws(() => writeDesignCard(deleted, write, false, 1), /发生变化/);
  const newPosition = { x: 30, y: 40 };
  const renamed = { ...oldCard, title: "较新的标题" };
  const moved = {
    ...project,
    items: [renamed],
    canvas: { ...project.canvas, positions: { old: newPosition } },
  };
  const rebased = writeDesignCard(moved, write, true, 1);
  assert.deepEqual(rebased.canvas.positions.old, newPosition);
  assert.deepEqual(rebased.items[0], {
    ...renamed,
    designComposition: lineage,
  });
  const replaced = {
    ...moved,
    items: [{ ...renamed, assetId: "asset-replaced" }],
  };
  assert.equal(writeDesignCard(replaced, write, true, 1), replaced);
  assert.equal(
    writeDesignCard(replaced, { ...write, mode: "insert" }, true, 1),
    replaced,
  );
});
const template: DesignTemplate = {
  id: "poster",
  version: 2,
  artboard: {
    id: "artboard",
    width: 1200,
    height: 800,
    workflowAttachments: [],
    layers: [
      {
        kind: "Background",
        id: "background",
        frame: { x: 0, y: 0, width: 1, height: 1 },
        ...appearance,
        assetRef: "placeholder",
      },
      {
        kind: "EditableText",
        id: "headline",
        frame,
        ...appearance,
        text: "占位文案",
        role: "brand_copy",
        typography: {
          fontFamily: "Microsoft YaHei",
          fontSize: 48,
          fontWeight: 400,
          lineHeight: 1.25,
          letterSpacing: 0,
          align: "left",
          color: "#222222",
        },
      },
    ],
  },
  slots: [
    { kind: "image", name: "base", layerId: "background" },
    {
      kind: "text",
      name: "headline",
      layerId: "headline",
      maxLines: 2,
      overflow: "shrink",
    },
  ],
};
const run: CompositionRun = {
  id: "run-one",
  templateId: "poster",
  templateVersion: 2,
  textSlots: { headline: "山雨将至" },
  imageSlots: { base: "source-one" },
};

test("binds a real editable layer and preserves the template, typography and overflow declaration", () => {
  const before = structuredClone(template);
  const result = bindDesignComposition(template, run);
  assert.deepEqual(result, bindDesignComposition(template, run));
  assert.deepEqual(template, before);
  const layers = result.artboard.layers;
  assert.equal(
    layers[0].kind === "Background" && layers[0].assetRef,
    "source-one",
  );
  assert.equal(layers[1].kind === "EditableText" && layers[1].text, "山雨将至");
  assert.deepEqual(result.textLayout, [
    { layerId: "headline", maxLines: 2, overflow: "shrink" },
  ]);
  assert.deepEqual(result.sourceAssets, ["source-one"]);
});

test("rejects stale templates and missing, unknown or duplicate slots", () => {
  assert.throws(
    () => bindDesignComposition(template, { ...run, templateVersion: 1 }),
    /TEMPLATE_REVISION_MISMATCH/,
  );
  assert.throws(
    () => bindDesignComposition(template, { ...run, textSlots: {} }),
    /SLOT_UNBOUND/,
  );
  assert.throws(
    () =>
      bindDesignComposition(template, {
        ...run,
        textSlots: { ...run.textSlots, extra: "未声明" },
      }),
    /UNKNOWN_COMPOSITION_SLOT/,
  );
  assert.throws(
    () =>
      bindDesignComposition(
        { ...template, slots: [...template.slots, template.slots[1]] },
        run,
      ),
    /DUPLICATE_COMPOSITION_SLOT/,
  );
  assert.throws(
    () =>
      bindDesignComposition(
        { ...template, slots: [template.slots[0]] },
        { ...run, textSlots: {} },
      ),
    /TEXT_WITHOUT_SLOT/,
  );
});

test("records run, template and renderer lineage and rejects original asset overwrite", () => {
  const composition = bindDesignComposition(template, run);
  const output = {
    assetRef: "rendered-one",
    width: 1200,
    height: 800,
    format: "png" as const,
    rendererVersion: "renderer-v1",
  };
  assert.deepEqual(describeRenderedAsset(composition, output), {
    ...output,
    runId: "run-one",
    templateId: "poster",
    templateVersion: 2,
    sourceAssets: ["source-one"],
  });
  assert.throws(
    () =>
      describeRenderedAsset(composition, { ...output, assetRef: "source-one" }),
    /REUSES_SOURCE/,
  );
  assert.throws(
    () => describeRenderedAsset(composition, { ...output, width: 800 }),
    /DIMENSIONS_MISMATCH/,
  );
});
