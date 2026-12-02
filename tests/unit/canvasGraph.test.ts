import test from "node:test";
import assert from "node:assert/strict";
import {
  connectionGeometry,
  cardLayout,
  cardSelectionLayout,
  cardVisualBounds,
  deleteConnection,
  restoreConnection,
} from "../../src/domain/canvasGraph.ts";
import { BASE_CANVAS_ITEMS } from "../../src/domain/canvasItems.ts";

test("连接锚点随两端移动且不改变节点坐标", () => {
  const nodes = { image: { x: 82, y: 107 }, video1: { x: 709, y: 50 } };
  const edge = { id: "connector-video1", source: "image", target: "video1" };
  const before = structuredClone(nodes);
  const a = connectionGeometry(edge, nodes, BASE_CANVAS_ITEMS)!;
  assert.deepEqual(a.start, { x: 402, y: 225 });
  const b = connectionGeometry(
    edge,
    { ...nodes, image: { x: 112, y: 127 } },
    BASE_CANVAS_ITEMS,
  )!;
  assert.equal(b.start.x - a.start.x, 30);
  assert.equal(b.start.y - a.start.y, 20);
  assert.deepEqual(b.end, a.end);
  assert.deepEqual(nodes, before);
});

test("连接在图片、两种视频标签高度和结果卡片的可见侧边中点", () => {
  const items = [
    ...BASE_CANVAS_ITEMS,
    { id: "text", kind: "text" as const, title: "文本", description: "" },
  ];
  const nodes = Object.fromEntries(
    items.map((item, i) => [item.id, { x: i * 700, y: i * 100 }]),
  );
  for (const a of items)
    for (const b of items) {
      const geometry = connectionGeometry(
        { id: "test", source: a.id, target: b.id },
        nodes,
        items,
      )!;
      const source = cardVisualBounds(a),
        target = cardVisualBounds(b);
      assert.equal(geometry.start.x, nodes[a.id].x + source.x + source.width);
      assert.equal(
        geometry.start.y,
        nodes[a.id].y + source.y + source.height / 2,
      );
      assert.equal(geometry.end.x, nodes[b.id].x + target.x);
      assert.equal(
        geometry.end.y,
        nodes[b.id].y + target.y + target.height / 2,
      );
    }
});

test("删除和撤销只影响目标连接，节点缺失时不恢复悬空连接", () => {
  const edge = { id: "a", source: "image", target: "video1" };
  const other = { id: "b", source: "image", target: "video2" };
  const remaining = deleteConnection([edge, other], "a");
  assert.deepEqual(remaining, [other]);
  assert.deepEqual(restoreConnection(remaining, edge, BASE_CANVAS_ITEMS), [
    other,
    edge,
  ]);
  assert.deepEqual(
    restoreConnection(
      remaining,
      edge,
      BASE_CANVAS_ITEMS.filter((x) => x.id !== "video1"),
    ),
    [other],
  );
  assert.deepEqual(restoreConnection([edge], edge, BASE_CANVAS_ITEMS), [edge]);
});

test("上传图片保留原件比例元数据，预览本体沿用Pen520×220", () => {
  const source = {
    ...BASE_CANVAS_ITEMS[0],
    preview: "asset://uploaded-reference",
    mediaWidth: 1600,
    mediaHeight: 900,
  };
  assert.deepEqual(cardVisualBounds(source), {
    x: 0,
    y: 34,
    width: 520,
    height: 220,
  });
  assert.equal(source.mediaWidth, 1600);
  assert.equal(source.mediaHeight, 900);
});

test("空图片选中不预留屏幕输入框，手动尺寸和连线仍按卡片本体计算", () => {
  const item = BASE_CANVAS_ITEMS[0];
  assert.deepEqual(cardSelectionLayout(item), cardLayout(item));
  assert.equal(cardLayout(item).width, 320);
  assert.equal(cardLayout(item).height, 208);
  const resized = {
    ...item,
    canvasPresentation: { width: 640, height: 416 },
  };
  assert.deepEqual(cardVisualBounds(resized), {
    x: 0,
    y: 56,
    width: 640,
    height: 360,
  });
  assert.deepEqual(cardSelectionLayout(resized), cardLayout(resized));
  assert.deepEqual(cardLayout(resized).anchor, { x: 640, y: 236 });
});

for (const [label, width, height] of [
  ["宽图", 1200, 300],
  ["16:9", 1200, 675],
  ["竖图", 600, 900],
  ["方图", 600, 600],
] as const) {
  test(`${label}结果与参考图共用Pen本体，选中不改变锚点`, () => {
    const result = {
      ...BASE_CANVAS_ITEMS[0],
      id: "result",
      mediaWidth: width,
      mediaHeight: height,
      result: {
        id: "result",
        kind: "image" as const,
        title: label,
        description: "synthetic geometry fixture",
        source: "demo" as const,
      },
    };
    assert.deepEqual(cardVisualBounds(result), {
      x: 0,
      y: 34,
      width: 520,
      height: 220,
    });
    assert.deepEqual(cardLayout(result).anchor, { x: 520, y: 144 });
    assert.equal(cardLayout(result).collapsedHeight, 254);
    assert.deepEqual(cardSelectionLayout(result), cardLayout(result));
  });
}

test("全部媒体的空态、已载入、结果和手动尺寸使用同一套世界几何", () => {
  for (const [kind, width, height, top] of [
    ["image", 520, 220, 34],
    ["video", 460, 220, 32],
    ["audio", 320, 112, 28],
    ["text", 280, 156, 28],
  ] as const) {
    const base = { id: kind, kind, title: kind, description: "" };
    if (kind !== "text")
      assert.deepEqual(cardVisualBounds(base), {
        x: 0,
        y: 28,
        width: 320,
        height: 180,
      });
    for (const variant of [
      { ...base, preview: "asset://source" },
      {
        ...base,
        result: {
          id: kind,
          kind,
          title: kind,
          description: "",
          source: "local" as const,
          src: "asset://result",
        },
      },
      { ...base, generationStatus: "pending" as const, generationIndex: 0 },
    ]) {
      assert.deepEqual(cardVisualBounds(variant), {
        x: 0,
        y: top,
        width,
        height,
      });
      assert.equal(cardLayout(variant).height, top + height);
      assert.deepEqual(cardSelectionLayout(variant), cardLayout(variant));
      const manual = {
        ...variant,
        canvasPresentation: { width: width * 2, height: (top + height) * 2 },
      };
      assert.deepEqual(cardVisualBounds(manual), {
        x: 0,
        y: top * 2,
        width: width * 2,
        height: height * 2,
      });
      assert.deepEqual(cardLayout(manual).anchor, {
        x: width * 2,
        y: top * 2 + height,
      });
    }
  }
});
