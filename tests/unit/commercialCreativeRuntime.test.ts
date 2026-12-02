import test from "node:test";
import assert from "node:assert/strict";
import { createAppControlPlane } from "../../src/app/appControlPlane.ts";
import { matchingMasterSize } from "../../src/features/creation/commercialMaster.ts";
import { pendingCommercialDeliveries } from "../../src/app/useCommercialMasterDelivery.ts";
import { publishCommercialSlices } from "../../src/app/appCommercialSlices.ts";
import { compileCommercialSheet } from "../../src/app/commercialSheet.ts";
import {
  createProject,
  projectChatView,
  createTask,
  normalizeCreationSnapshot,
  emptySnapshot,
} from "../../src/domain/creationModel.ts";
import { confirmedAestheticMethods } from "../../src/domain/assets.ts";
import { createCleanCreativeBranch } from "../../src/domain/creativeBranch.ts";
import { guardAgentInstruction } from "../../src/features/agent/agentCreativeContext.ts";
import {
  createKkMemoryStore,
  InMemoryMemoryDriver,
  MemoryService,
} from "../../src/features/memory/index.ts";
import type { AssetEvaluationRecord } from "../../packages/creation-contracts/index.ts";

const product = "asset-" + "1".repeat(24),
  sheet = "asset-" + "2".repeat(24);
const image = {
  id: "image",
  assetId: product,
  name: "example.png",
  mime: "image/png",
  size: 100,
};
const file = {
  id: "sheet",
  assetId: sheet,
  name: "brief.xlsx",
  mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  size: 200,
};

test("home commercial planner compiles the actual mounted capabilities and preserves separate original, guide and slice nodes", async () => {
  const plane = createAppControlPlane({
    getProject: () => undefined,
    getProjects: () => [],
    getRuntimeContext: () => ({}),
    getPlanTools: () => [],
    canDecompose: () => false,
    isProjectWritable: () => true,
    decomposition: {
      id: "unused",
      decompose: async () => {
        throw Error("unused");
      },
    },
    deliverDecomposition: async () => {
      throw Error("unused");
    },
  });
  try {
    await plane.ready;
    const { guides, instructions } = await compileCommercialSheet(
      plane.host,
      [
        ["页面类型", "主标题", "尺寸", "产品参数"],
        ["首图", "静音", "1200x1200", "35W"],
        ["连续 A+", "正视图", "1464x600", "35W"],
        ["连续 A+", "材质", "1464x600", "35W"],
      ],
      file,
      [image],
      async ({ svg, ...guide }) => {
        assert.match(svg, /^<svg /);
        return {
          ...guide,
          assetId: "asset-" + guide.height.toString(16).padStart(24, "0"),
        };
      },
    );
    assert.match(instructions, /未知视角禁编造锁/);
    assert.match(instructions, /35W/);
    const project = createProject({
      model: "sample-model",
      kind: "image",
      prompt: instructions,
      attachments: [image],
      requirementSheets: [file],
      commercialGuides: guides,
    });
    assert.equal(project.items.filter((n) => n.referenceOnly).length, 4);
    assert.deepEqual(
      project.items
        .find((n) => n.commercialSlices)
        ?.commercialSlices?.map((n) => n.y),
      [0, 600],
    );
    assert.deepEqual(
      project.items.find((n) => n.commercialSlices)?.commercialProductAssetIds,
      [product],
    );
    assert.equal(project.items.at(-1)?.assetId, sheet);
    assert.equal(project.items[0].referenceOnly, undefined);
  } finally {
    plane.dispose();
  }
});

test("a clean creative chat preserves the original thread and starts a fresh draft after three corrections", async () => {
  const project = createProject({
    model: "",
    modelSelection: { source: "codex", model: "gpt-image-2" },
    kind: "image",
    prompt: "保留产品轮廓",
    attachments: [image],
  });
  const chat = project.chats![project.activeChatId!];
  chat.agentThreadId = "original";
  for (const content of ["不对", "还是没对", "改回去"])
    chat.messages.push({ id: crypto.randomUUID(), role: "user", content });
  const fork = createCleanCreativeBranch(projectChatView(project));
  assert.notEqual(fork.activeChatId, chat.id);
  assert.equal(fork.chats![chat.id].agentThreadId, "original");
  assert.equal(fork.agentThreadId, undefined);
  assert.equal(fork.composerDraft.creativeContextMode, "fresh_creative");
  assert.match(fork.composerDraft.prompt, /保留产品轮廓/);
  assert.doesNotMatch(fork.composerDraft.prompt, /改回去/);
  assert.deepEqual(fork.messages, []);
  const guarded = await guardAgentInstruction(
    fork,
    "fresh_creative",
    "为产品制作首图",
    "为产品制作首图",
    [product],
    "test-turn",
  );
  assert.match(guarded, /生效规则/);
  assert.ok(guarded.includes(product));
});

test("confirmed composition alone crosses the project memory boundary and re-rating withdraws it", async () => {
  const store = createKkMemoryStore({ driver: new InMemoryMemoryDriver() });
  const memory = new MemoryService({
    storage: store.asMemoryStorage(),
    storageForNamespace: (ns) => store.asMemoryStorage(ns),
    settings: { read: () => ({ enabled: true }), write: () => {} },
  });
  const evaluation: AssetEvaluationRecord = {
    assetId: product,
    evaluationId: "v1",
    dimensions: [
      { dimension: "composition", rating: "exemplar", note: "主体靠左" },
      { dimension: "product_structure", rating: "flawed", note: "错误开孔" },
    ],
    overallRating: "partial_exemplar",
    confirmedByUser: true,
    evaluatedAt: new Date().toISOString(),
    failureReasons: [],
  };
  const methods = confirmedAestheticMethods({ evaluation }, []);
  await memory.syncAssetMethods("p", product, "v1", methods, () => true);
  assert.deepEqual(
    (await memory.readProjectAestheticMethods("p")).map((r) => r.content),
    ["主体靠左"],
  );
  assert.equal((await memory.load("global")).records.length, 0);
  await memory.syncAssetMethods(
    "p",
    product,
    "v2",
    confirmedAestheticMethods(
      { evaluation: { ...evaluation, overallRating: "disliked" } },
      [],
    ),
    () => true,
  );
  assert.equal((await memory.readProjectAestheticMethods("p")).length, 0);
});

test("commercial delivery binds each successful provider output to its own guide and survives restart or deletion of a delivered slice", () => {
  const guide = {
    title: "母图",
    assetId: sheet,
    width: 1024,
    height: 1024,
    prompt: "蓝杯",
    productAssetIds: [product],
    slices: [
      { title: "上", y: 0, width: 1024, height: 512 },
      { title: "下", y: 512, width: 1024, height: 512 },
    ],
  };
  assert.equal(
    matchingMasterSize(guide, ["1024x1536", "512x512", "1024x1024"]),
    "1024x1024",
  );
  assert.throws(() => matchingMasterSize(guide, ["1024x1536"]), /比例/);
  const project = createProject({
    prompt: "母图",
    kind: "image",
    model: "image",
    attachments: [image],
    commercialGuides: [guide],
  });
  const source = project.items.find((n) => n.commercialSlices)!;
  const task = {
    ...createTask(project),
    sourceItemId: source.id,
    status: "succeeded" as const,
  };
  const masterId = "asset-" + "3".repeat(24);
  task.outputs = [
    {
      index: 0,
      status: "succeeded",
      assetId: masterId,
      model: task.model,
      createdAt: task.createdAt,
    },
  ];
  project.tasks = [task];
  assert.deepEqual(pendingCommercialDeliveries(project), []);
  project.items.push({
    id: project.id + "-" + task.id + "-result-1",
    kind: "image",
    assetId: masterId,
    title: "结果",
    description: "供应商",
  });
  const [job] = pendingCommercialDeliveries(project);
  const node = {
    id: "test-slice",
    title: "上",
    kind: "image" as const,
    description: "",
    parentAssetId: masterId,
    assetId: "asset-" + "4".repeat(24),
  };
  const failed = publishCommercialSlices(project, [], job, "比例不符");
  assert.match(failed.items.at(-1)!.description, /比例不符/);
  assert.deepEqual(pendingCommercialDeliveries(failed), []);
  const delivered = publishCommercialSlices(failed, [node], job);
  assert.ok(
    delivered.canvas.edges.some(
      (e) => e.source === job.masterId && e.target === node.id,
    ),
  );
  assert.equal(publishCommercialSlices(delivered, [], job), delivered);
  const saved = normalizeCreationSnapshot({
    ...emptySnapshot(),
    version: 3,
    projects: [delivered],
    activeProjectId: project.id,
  });
  assert.ok(saved);
  const restored = saved.projects[0];
  restored.items = restored.items.filter((n) => n.id !== node.id);
  assert.deepEqual(pendingCommercialDeliveries(restored), []);
});
