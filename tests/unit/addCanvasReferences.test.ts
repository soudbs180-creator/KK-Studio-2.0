import assert from "node:assert/strict";
import test from "node:test";
import type {
  CanvasCollectionItem,
  CanvasReference,
} from "../../src/domain/canvasItems.ts";
import { addCanvasReferences } from "../../src/components/canvas/addCanvasReferences.ts";
import {
  cardLayout,
  cardSelectionLayout,
} from "../../src/domain/canvasGraph.ts";

test("普通上传不自动分配主体或风格，帧角色仍保留", () => {
  const source = {
    id: "target",
    title: "视频",
    description: "",
    kind: "video",
  } as CanvasCollectionItem;
  const added: CanvasCollectionItem[] = [];
  addCanvasReferences({
    parentId: source.id,
    parent: { x: 0, y: 0 },
    source,
    references: [{ title: "首帧.png", kind: "image", frame: "first" }],
    existingReferences: [],
    addNode: (_kind, item) => {
      added.push({ id: "reference", ...item } as CanvasCollectionItem);
      return "reference";
    },
    onConnect: () => undefined,
    onConnectionNotice: () => undefined,
  });
  assert.equal(added.length, 1);
  assert.equal(added[0].referenceSlot, undefined);
  assert.equal(added[0].referenceFrame, "first");
});

test("canvas batch upload skips rejected slots and fills later valid capacity", () => {
  const source = {
    id: "target",
    title: "目标",
    description: "",
    kind: "image",
  } as CanvasCollectionItem;
  const existingReferences: CanvasReference[] = [
    {
      id: "edge-style",
      assetId: "asset-style",
      title: "已有风格",
      slot: "风格",
    },
    {
      id: "edge-material",
      assetId: "asset-material",
      title: "已有材质",
      slot: "材质",
    },
    {
      id: "edge-composition",
      assetId: "asset-composition",
      title: "已有构图",
      slot: "构图",
    },
  ];
  const added: CanvasCollectionItem[] = [];
  const connections: string[] = [];
  const notices: string[] = [];
  const references: CanvasReference[] = [
    { title: "重复风格", slot: "风格", assetId: "asset-new-style" },
    { title: "有效主体", slot: "主体", assetId: "asset-new-subject" },
  ];

  addCanvasReferences({
    parentId: source.id,
    parent: { x: 800, y: 240 },
    source,
    references,
    existingReferences,
    addNode: (_kind, item) => {
      const id = `added-${added.length}`;
      added.push({ id, kind: _kind, ...item } as CanvasCollectionItem);
      return id;
    },
    onConnect: (id) => connections.push(id),
    onConnectionNotice: (message) => notices.push(message),
  });

  assert.equal(added.length, 1);
  assert.equal(added[0]?.referenceSlot, "主体");
  assert.deepEqual(connections, ["added-0"]);
  assert.ok(notices.some((message) => message.includes("风格槽已有参考图")));
});

test("canvas reference nodes avoid the target card when the viewport is tight", () => {
  const source = {
    id: "target",
    title: "目标",
    description: "",
    kind: "image",
  } as CanvasCollectionItem;
  const added: CanvasCollectionItem[] = [];

  addCanvasReferences({
    parentId: source.id,
    parent: { x: 200, y: 240 },
    source,
    references: [{ title: "主体", slot: "主体", assetId: "asset-subject" }],
    existingReferences: [],
    visibleWorldLeft: 16,
    visibleWorldRight: 900,
    addNode: (_kind, item) => {
      const id = `added-${added.length}`;
      added.push({ id, kind: _kind, ...item } as CanvasCollectionItem);
      return id;
    },
    onConnect: () => undefined,
    onConnectionNotice: () => undefined,
  });

  assert.equal(added.length, 1);
  const reference = added[0];
  const referenceX = reference.position.x;
  const target = cardSelectionLayout(source);
  const targetLeft = 200 + target.left;
  assert.ok(
    referenceX + cardLayout(reference).width + 32 <= targetLeft ||
      targetLeft + target.width + 32 <= referenceX,
  );
});

test("canvas reference placement preserves negative visible world coordinates", () => {
  const source = {
    id: "target",
    title: "目标",
    description: "",
    kind: "image",
  } as CanvasCollectionItem;
  const added: CanvasCollectionItem[] = [];

  addCanvasReferences({
    parentId: source.id,
    parent: { x: -500, y: 240 },
    source,
    references: [{ title: "主体", slot: "主体", assetId: "asset-subject" }],
    existingReferences: [],
    visibleWorldLeft: -1184,
    visibleWorldRight: -16,
    addNode: (_kind, item) => {
      const id = `added-${added.length}`;
      added.push({ id, kind: _kind, ...item } as CanvasCollectionItem);
      return id;
    },
    onConnect: () => undefined,
    onConnectionNotice: () => undefined,
  });

  const reference = added[0];
  const targetLeft = -500 + cardSelectionLayout(source).left;
  assert.equal(
    reference.position.x + cardLayout(reference).width + 32,
    targetLeft,
  );
  assert.ok(reference.position.x >= -1184);
});
