import assert from "node:assert/strict";
import test from "node:test";
import {
  confirmedVisualReferencesSchema,
  productIdentitySchema,
  visualPlanSchema,
  type ConfirmedVisualReference,
} from "../../packages/creation-contracts/index.ts";
import {
  createProject,
  emptySnapshot,
  serializeCreationSnapshot,
} from "../../src/domain/creationModel.ts";
import { decodeSnapshot } from "../../src/domain/creationSnapshotCodec.ts";
import { createProjectCanvas } from "../../src/domain/projectCanvas.ts";
import {
  assertProjectVisualInputs,
  createConfirmedVisualDraft,
  latestProductProfiles,
  projectVisualReferences,
  saveProjectProduct,
  saveProjectVisualReferences,
} from "../../src/domain/projectVisualInputs.ts";
import {
  prepareVisualStagePlan,
  compileVisualPlanPrompt,
} from "../../src/domain/visualPlanCompiler.ts";
import { collectReferencedAssetIds } from "../../src/features/projects/projectPackage.ts";

const productAsset = "asset-100000000000000000000000";
const layoutAsset = "asset-200000000000000000000000";
const styleAsset = "asset-300000000000000000000000";
const refs: ConfirmedVisualReference[] = [
  { assetId: layoutAsset, role: "composition", feature: "主体靠左" },
  { assetId: styleAsset, role: "style", feature: "低饱和影调" },
];

function setup() {
  const project = createProject({
    kind: "image",
    prompt: "产品概念图",
    model: "",
    attachments: [],
  });
  project.items = [productAsset, layoutAsset, styleAsset].map(
    (assetId, index) => ({
      id: `node-${index}`,
      assetId,
      kind: "image",
      title: "草稿原件",
      description: "",
    }),
  );
  const profile = productIdentitySchema.parse({
    schemaVersion: 1,
    productId: "speaker",
    revision: 1,
    name: "便携音箱",
    category: "音频",
    canonicalAssetId: productAsset,
    geometryInvariants: {
      aspectRatioRange: [1.8, 2.1],
      silhouetteSummary: "圆角长方形",
    },
    materialsAndColors: ["磨砂铝"],
    skus: [
      {
        skuId: "standard",
        name: "标准款",
        colorName: "岩灰",
        materialSummary: "磨砂铝",
      },
    ],
    components: [
      {
        id: "knob",
        name: "音量旋钮",
        exactCount: 1,
        relativePosition: "机身顶面",
      },
    ],
    updatedAt: "2026-11-27",
  });
  project.visualInputs = saveProjectProduct(project, profile);
  project.visualInputs = saveProjectVisualReferences(project, refs);
  return { project, profile };
}

test("versions and conversation-scoped assignments survive snapshot decoding and keep archived originals portable", () => {
  const { project, profile } = setup();
  project.visualInputs = saveProjectProduct(project, {
    ...profile,
    revision: 2,
    name: "便携蓝牙音箱",
  });
  assert.throws(
    () => saveProjectProduct(project, { ...profile, revision: 2 }),
    /已经更新/,
  );
  assert.equal(
    projectVisualReferences({ ...project, activeChatId: "another-chat" })
      .length,
    0,
  );
  const decoded = decodeSnapshot(
    serializeCreationSnapshot({
      ...emptySnapshot(),
      version: 3,
      activeProjectId: project.id,
      projects: [{ ...project, items: [], canvas: createProjectCanvas([]) }],
    }),
  );
  assert.deepEqual(
    decoded.projects[0].visualInputs?.profiles.map(({ revision }) => revision),
    [1, 2],
  );
  assert.equal(
    latestProductProfiles(decoded.projects[0])[0].name,
    "便携蓝牙音箱",
  );
  assert.deepEqual(projectVisualReferences(decoded.projects[0]), refs);
  assert.deepEqual(collectReferencedAssetIds(decoded), [
    productAsset,
    layoutAsset,
    styleAsset,
  ]);
});

test("the wire prompt receives only scoped features and the selected product revision", () => {
  const { project, profile } = setup();
  const proposal = createConfirmedVisualDraft(
    project,
    "设计一张新品展示图",
    profile.productId,
  );
  const prompt = compileVisualPlanPrompt(proposal).positivePrompt;
  assert.match(prompt, /参考图仅影响构图：主体靠左/);
  assert.match(prompt, /参考图仅影响风格：低饱和影调/);
  assert.match(prompt, /音量旋钮 × 1/);
  assert.doesNotMatch(prompt, /asset-|草稿原件/);
  assert.deepEqual(proposal.assetBindings.references, []);
  assert.equal(proposal.preservedContent.sourceAssetId, undefined);
  assert.equal(
    prepareVisualStagePlan(proposal, project.activeChatId!).stages[0]
      .workItems[0].visualStep?.requiresAdapter,
    false,
  );
  project.visualInputs = saveProjectProduct(project, {
    ...profile,
    revision: 2,
    name: "新音箱",
  });
  assert.doesNotThrow(() => assertProjectVisualInputs(project, proposal));
  assert.doesNotMatch(
    compileVisualPlanPrompt(proposal).positivePrompt,
    /新音箱/,
  );
  assert.throws(
    () =>
      assertProjectVisualInputs(project, {
        ...proposal,
        assetBindings: {
          ...proposal.assetBindings,
          confirmedInputs: { references: refs, productBrief: "伪造摘要" },
        },
      }),
    /已保存版本/,
  );
  assert.equal(
    visualPlanSchema.safeParse({
      ...proposal,
      assetBindings: {
        ...proposal.assetBindings,
        products: [
          {
            productId: profile.productId,
            revision: 1,
            strictIdentityLock: true,
          },
        ],
      },
    }).success,
    false,
  );
});

test("cross-purpose features, duplicate inputs and raw use of a scoped image are rejected", () => {
  const { project } = setup();
  assert.equal(
    confirmedVisualReferencesSchema.safeParse([
      { ...refs[0], feature: "低饱和影调" },
    ]).success,
    false,
  );
  assert.equal(
    confirmedVisualReferencesSchema.safeParse([
      refs[0],
      { ...refs[1], assetId: layoutAsset },
    ]).success,
    false,
  );
  const proposal = createConfirmedVisualDraft(project, "参考图分析");
  assert.throws(
    () =>
      assertProjectVisualInputs(project, {
        ...proposal,
        assetBindings: {
          ...proposal.assetBindings,
          confirmedInputs: undefined,
          references: [
            {
              assetId: layoutAsset,
              role: "composition",
              weight: 1,
              allowMultiRoleReuse: false,
            },
          ],
        },
      }),
    /指定用途/,
  );
  assert.throws(
    () =>
      saveProjectVisualReferences(project, [
        { ...refs[0], assetId: "asset-400000000000000000000000" },
      ]),
    /归档/,
  );
  project.visualInputs = saveProjectVisualReferences(project, []);
  assert.throws(() => assertProjectVisualInputs(project, proposal), /已变化/);
});
