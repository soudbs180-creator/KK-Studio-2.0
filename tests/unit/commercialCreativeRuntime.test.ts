import test from "node:test";
import assert from "node:assert/strict";
import { createAppControlPlane } from "../../src/app/appControlPlane.ts";
import { compileCommercialSheet } from "../../src/app/commercialSheet.ts";
import {
  createProject,
  projectChatView,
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
