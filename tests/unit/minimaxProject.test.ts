import { workspaceAssets } from "../../src/domain/assets.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  importMiniMaxProject,
  importedProjectId,
  openMiniMaxWorkspace,
  type MiniMaxCanvas,
} from "../../src/features/projects/minimaxProject.ts";
import {
  minimaxExchangePayload,
  prepareMiniMaxZip,
} from "../../src/features/projects/minimaxExchangePayload.ts";
import { IMAGE_COMPARE_NODE } from "../../src/domain/canvasItems.ts";
import { withDroppedImage } from "../../src/domain/canvasMediaDrag.ts";
import { decodeSnapshot } from "../../src/domain/creationSnapshotCodec.ts";
const canvas: MiniMaxCanvas = {
  sourceId: "mm-source",
  fingerprint: "abcd",
  name: "原工程",
  nodes: [
    {
      id: "first",
      name: "图片",
      kind: "image",
      position: { x: 42, y: 71 },
      assetId: "asset-0123456789abcdef01234567",
      prompt: null,
      issue: null,
    },
    {
      id: "next",
      name: "说明",
      kind: "text",
      position: { x: 300, y: 25 },
      assetId: null,
      prompt: "continue",
      issue: null,
    },
  ],
  edges: [{ id: "edge", source: "first", target: "next" }],
  warnings: [],
};
test("import keeps source identity, positions and immutable references after storage decoding", () => {
  const p = importMiniMaxProject(canvas);
  assert.equal(p.id, importedProjectId(canvas));
  const saved = decodeSnapshot({
    version: 2,
    revision: 1,
    activeProjectId: p.id,
    projects: [p],
    homeDraft: {},
  });
  assert.equal(saved.projects[0].items[0].assetId, canvas.nodes[0].assetId);
  assert.deepEqual(saved.projects[0].canvas.positions.first, { x: 42, y: 71 });
  assert.equal(saved.projects[0].canvas.edges[0].target, "next");
  assert.notEqual(
    importedProjectId({ ...canvas, fingerprint: "changed" }),
    p.id,
  );
});

test("editable ZIP keeps workspace position across projection to a single parent group", () => {
  const project = importMiniMaxProject({
    ...canvas,
    groups: [
      {
        id: "frame-a",
        name: "设计",
        position: { x: -80, y: 25 },
        size: { width: 160, height: 100 },
        zIndex: 1,
      },
    ],
    nodes: [
      { ...canvas.nodes[0], parentId: "frame-a" },
      { ...canvas.nodes[1], text: "# 中文\n\n内容" },
    ],
  });
  const { exchange, blockers } = prepareMiniMaxZip(project);
  assert.deepEqual(blockers, []);
  const image = exchange.nodes[0];
  const group = exchange.nodes.find((node) => node.id === "frame-a")!;
  assert.equal(image.parentId, "frame-a");
  assert.deepEqual(
    { x: group.x + image.x, y: group.y + image.y },
    project.canvas.positions.first,
  );
  assert.equal(group.x, -80);
  assert.equal(group.y, 25);
  assert.ok(group.size!.width >= image.x + image.size!.width);
  assert.ok(group.size!.height >= image.y + image.size!.height);
  assert.deepEqual(
    exchange.nodes.map((node) => node.zIndex),
    [0, 2, 1],
  );
  assert.equal(exchange.nodes[1].text, "# 中文\n\n内容");
  assert.deepEqual(exchange.edges, [
    { id: "edge", source: "first", target: "next" },
  ]);
});

test("editable ZIP leaves containing imported group bounds intact", () => {
  const project = importMiniMaxProject({
    ...canvas,
    groups: [
      {
        id: "frame-a",
        name: "设计",
        position: { x: -80, y: 25 },
        size: { width: 900, height: 900 },
        zIndex: -20,
      },
    ],
    nodes: [
      { ...canvas.nodes[0], parentId: "frame-a" },
      { ...canvas.nodes[1], text: "# 中文" },
    ],
  });
  const { exchange, blockers } = prepareMiniMaxZip(project);
  assert.deepEqual(blockers, []);
  const group = exchange.nodes[2];
  assert.equal(group.x, -80);
  assert.equal(group.y, 25);
  assert.deepEqual(group.size, { width: 900, height: 900 });
  assert.deepEqual(
    exchange.nodes.map((node) => node.zIndex),
    [1, 2, 0],
  );
});

test("editable ZIP blocks prompts and unresolved source objects from becoming Markdown", () => {
  const project = importMiniMaxProject({
    ...canvas,
    nodes: [
      canvas.nodes[0],
      canvas.nodes[1],
      {
        ...canvas.nodes[1],
        id: "unresolved",
        issue: "原件缺失",
        text: "预览文字",
      },
      {
        ...canvas.nodes[1],
        id: "unknown",
        kind: "table",
        text: "预览文字",
      },
      { ...canvas.nodes[1], id: "generated", text: "商品海报" },
    ],
  });
  const generated = project.items[4];
  generated.description = "模型生成的广告正文";
  generated.result!.source = "provider";
  assert.deepEqual(
    prepareMiniMaxZip(project).blockers.map(({ id }) => id),
    ["next", "unresolved", "unknown"],
  );
  const source = minimaxExchangePayload(project);
  assert.equal(source.nodes[1].prompt, "continue");
  assert.equal(source.nodes[2].text, "预览文字");
  assert.equal(source.nodes[3].text, "预览文字");
  assert.equal(prepareMiniMaxZip(project).exchange.nodes[4].text, "商品海报");
});

test("editable ZIP blocks plugin objects and nested groups without changing source writeback", () => {
  const project = importMiniMaxProject({
    ...canvas,
    groups: [{ id: "frame-b", name: "嵌套" }],
    nodes: [{ ...canvas.nodes[0], parentId: "frame-b" }, canvas.nodes[1]],
  });
  project.importedGroupLayouts![0].parentId = "frame-a";
  project.items[1].plugin = { type: "example:table" };
  const { blockers } = prepareMiniMaxZip(project);
  assert.deepEqual(
    blockers.map((item) => item.id),
    ["next", "frame-b"],
  );
  assert.equal(
    minimaxExchangePayload(project).nodes.find((node) => node.id === "frame-b")
      ?.parentId,
    "frame-a",
  );
});
test("MiniMax source writeback rejects image comparisons even before their inputs are connected", () => {
  const project = importMiniMaxProject(canvas);
  const original = project.items[1];
  const edges = project.canvas.edges;
  project.items[1] = { ...original, plugin: { type: IMAGE_COMPARE_NODE } };
  project.canvas.edges = [];
  assert.throws(() => minimaxExchangePayload(project), /图片对比.*KK 项目包/);
  assert.equal(
    prepareMiniMaxZip(project).blockers.some(({ id }) => id === "next"),
    true,
  );

  project.items[1] = original;
  project.canvas.edges = edges.map((edge) => ({ ...edge, compareInput: "A" }));
  assert.throws(() => minimaxExchangePayload(project), /图片对比.*KK 项目包/);
});

test("replacing image changes the selected object only and preserves its prior asset", () => {
  const p = importMiniMaxProject(canvas);
  const old = p.items[0];
  const update = withDroppedImage(
    old,
    "asset-aaaaaaaaaaaaaaaaaaaaaaaa",
    "修改后",
  );
  assert.equal(update.id, old.id);
  assert.equal(update.parentAssetId, old.assetId);
  assert.notEqual(update.assetId, old.assetId);
  assert.equal(old.assetId, canvas.nodes[0].assetId);
});

test("V3 audio and long documents remain playable and readable across persisted snapshots", () => {
  const original = structuredClone(canvas);
  original.nodes = [
    { ...original.nodes[0], kind: "audio", prompt: "长".repeat(20000) },
    {
      ...original.nodes[1],
      kind: "text",
      text: "a".repeat(256 * 1024),
      prompt: "保存正文",
    },
  ];
  const p = importMiniMaxProject(original);
  const decoded = decodeSnapshot({
    version: 2,
    revision: 1,
    activeProjectId: p.id,
    projects: [p],
    homeDraft: {},
  }).projects[0];
  assert.equal(
    decoded.items[0].result?.src,
    "kk-asset:" + original.nodes[0].assetId,
  );
  assert.equal(decoded.items[0].result?.source, "local");
  assert.equal(decoded.items[0].prompt?.length, 20000);
  assert.equal(decoded.items[1].result?.text?.length, 256 * 1024);
  assert.equal(decoded.items[1].prompt, "保存正文");
});

test("native untitled frames keep local coordinates and title across a KK edit and reopen", () => {
  const original = structuredClone(canvas);
  original.groups = [
    { id: "frame", name: "", position: { x: 424.5, y: 565.75 } },
  ];
  original.nodes[0].parentId = "frame";
  original.nodes[0].position = { x: 24, y: 48 };
  const p = importMiniMaxProject(original);
  const reopened = decodeSnapshot({
    version: 2,
    revision: 1,
    activeProjectId: p.id,
    projects: [p],
    homeDraft: {},
  }).projects[0];
  assert.deepEqual(reopened.canvas.positions.first, { x: 448.5, y: 613.75 });
  assert.equal(reopened.canvas.groups?.[0].name, "分组");
  reopened.canvas.positions.first.x += 30;
  const { nodes } = minimaxExchangePayload(reopened);
  assert.deepEqual(
    [nodes[0].x, nodes[0].y, nodes[0].parentId],
    [54, 48, "frame"],
  );
  assert.equal(nodes.find((n) => n.id === "frame")?.name, "");
  reopened.canvas.groups![0].name = "品牌素材";
  assert.equal(
    minimaxExchangePayload(reopened).nodes.find((n) => n.id === "frame")?.name,
    "品牌素材",
  );
});

test("open a workspace once, keep sibling edits and restrict the shelf to its real assets", () => {
  const id = "asset-0123456789abcdef01234568";
  const first = {
    ...canvas,
    workspaceId: "mm-workspace-folder",
    workspaceName: "双画布",
    library: [{ id, name: "未上画布的原件", type: "image" as const }],
  };
  const second = {
    ...first,
    sourceId: "mm-page-two",
    name: "画布二",
    library: [],
  };
  const foreign = importMiniMaxProject({
    ...canvas,
    sourceId: "mm-other",
    workspaceId: "mm-unrelated",
    library: [{ id: "foreign-asset", name: "其他工程", type: "image" }],
  });
  const empty = decodeSnapshot({
    version: 2,
    revision: 1,
    activeProjectId: null,
    projects: [foreign],
    homeDraft: {},
  });
  const opened = openMiniMaxWorkspace(empty, second, [first, second]);
  assert.equal(opened.activeProjectId, importedProjectId(second));
  assert.equal(opened.projectGroups.length, 1);
  const sibling = opened.projects.find(
    (p) => p.id === importedProjectId(first),
  )!;
  sibling.name = "KK 中的改名";
  const reopened = openMiniMaxWorkspace(
    opened,
    second,
    [{ ...first, fingerprint: "new" }, second],
    opened.activeProjectId!,
  );
  assert.equal(reopened.projects.length, 3);
  assert.equal(
    reopened.projects.find((p) => p.id === sibling.id)?.name,
    "KK 中的改名",
  );
  const current = reopened.projects.find(
    (p) => p.id === reopened.activeProjectId,
  )!;
  assert.equal(sibling.groupId, current.groupId);
  const shelf = workspaceAssets(current, reopened.projects, []);
  assert.deepEqual(
    new Set(shelf.map((a) => a.id)),
    new Set([id, canvas.nodes[0].assetId]),
  );
  assert.equal(shelf.find((a) => a.id === id)?.name, "未上画布的原件");
});
