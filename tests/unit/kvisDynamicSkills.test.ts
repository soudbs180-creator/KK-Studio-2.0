import assert from "node:assert/strict";
import test from "node:test";
import {
  VISUAL_SKILL_IDS,
  productIdentitySchema,
} from "../../packages/creation-contracts/index.ts";
import {
  VISUAL_SKILL_CATALOG,
  VISUAL_SKILL_LABELS,
  selectDynamicVisualSkills,
} from "../../src/domain/visualSkillCatalog.ts";
import {
  adaptBrandVisuals,
  adaptPromptForModelFamily,
  adaptVisualPlanSizes,
  analyzeProductStructureDraft,
  evaluateSeriesVisualConsistency,
  formatReversePromptDescription,
  optimizeVisualPrompt,
  planEcommerceHeroLayout,
  planLightingAndMaterial,
  planPosterTypographyZones,
} from "../../src/domain/visualSkillOperators.ts";
import { visualIntelligencePlugin } from "../../src/features/visual-intelligence/index.ts";
import { step, visualPlan } from "../support/kvisPlanFixture.ts";

test("all 15 canonical visual skills have valid descriptors and Chinese labels", () => {
  assert.equal(VISUAL_SKILL_IDS.length, 15);
  for (const id of VISUAL_SKILL_IDS) {
    const desc = VISUAL_SKILL_CATALOG[id];
    assert.ok(desc, `missing descriptor for ${id}`);
    assert.equal(desc.id, id);
    assert.ok(VISUAL_SKILL_LABELS[id]?.length > 0);
  }
});

test("dynamic skill selector loads minimal subsets by complexity and resolves dependencies", () => {
  const lightReverse = selectDynamicVisualSkills({
    userGoal: "反推这张参考图的提示词",
    complexity: "light",
  });
  assert.deepEqual(lightReverse, ["visual.reference-reverse-prompt"]);

  const localized = selectDynamicVisualSkills({
    userGoal: "把瓶盖换成哑光银色，冻结其余区域",
    complexity: "localized_edit",
    hasProductIdentity: true,
    hasEditableMask: true,
  });
  assert.deepEqual(localized, [
    "visual.localized-image-edit",
    "visual.product-consistency-check",
    "visual.image-quality-assess",
  ]);

  const commercialPoster = selectDynamicVisualSkills({
    userGoal: "奢华黑曜石玻璃香水品牌海报排版，侧逆光影，适配多尺寸",
    domain: "brand_poster",
    complexity: "standard",
    hasProductIdentity: true,
    targetRatios: ["1:1", "9:16"],
    targetModelId: "comfy-sdxl-v1",
  });
  assert.ok(commercialPoster.length <= 8);
  assert.ok(commercialPoster.includes("visual.composition-plan"));
  assert.ok(commercialPoster.includes("visual.lighting-material-plan"));
  assert.ok(commercialPoster.includes("visual.poster-typography"));
  assert.ok(
    commercialPoster.indexOf("visual.composition-plan") <
      commercialPoster.indexOf("visual.lighting-material-plan"),
  );
});

test("executable skill operators produce schema-valid plans, prompts, and series audits", () => {
  const base = visualPlan([step("gen", "generate", "visual_designer")]);
  const branded = adaptBrandVisuals(base, {
    brandName: "KK Atelier",
    palette: "曜石黑与香槟金",
    tone: "克制高级感",
  });
  assert.match(branded.lightingMaterialColor.paletteNotes, /曜石黑与香槟金/);

  const detail = planEcommerceHeroLayout(branded, "detail");
  assert.equal(detail.domain, "ecommerce_detail");
  assert.equal(detail.compositionAndWhitespace.editableCopyBlocks, 3);

  const poster = planPosterTypographyZones(detail, 2);
  assert.equal(poster.slots.length, 2);
  assert.equal(poster.plan.outputSpec.deliverableFormat, "layered_artboard");

  const lighting = planLightingAndMaterial(poster.plan, [
    "黑曜石玻璃",
    "拉丝金属",
  ]);
  assert.match(lighting.keyLight, /柔光屏/);

  const multi = adaptVisualPlanSizes(
    {
      ...branded,
      assetBindings: {
        ...branded.assetBindings,
        products: [
          { productId: "prod-1", revision: 2, strictIdentityLock: true },
        ],
      },
    },
    ["1:1", "9:16", "16:9"],
  );
  assert.equal(multi.length, 3);
  assert.equal(evaluateSeriesVisualConsistency(multi).consistent, true);

  const drifted = [
    multi[0],
    {
      ...multi[1],
      lightingMaterialColor: {
        ...multi[1].lightingMaterialColor,
        paletteNotes: "荧光紫霓虹",
      },
    },
  ];
  const audit = evaluateSeriesVisualConsistency(drifted);
  assert.equal(audit.consistent, false);
  assert.equal(audit.issues.length, 1);

  const reverse = formatReversePromptDescription(
    "# 主体：黑曜石香水瓶\n- 光影：侧逆柔光，干净暗色背景",
  );
  assert.ok(!reverse.includes("# 主体"));
  assert.ok(reverse.endsWith("。"));

  const sdxl = adaptPromptForModelFamily("", branded, "comfy-sdxl");
  assert.equal(sdxl.modelFamily, "sdxl_comfy");
  const flux = adaptPromptForModelFamily("", branded, "flux-1.1-pro");
  assert.equal(flux.modelFamily, "flux_natural");
  assert.ok(optimizeVisualPrompt(branded).positivePrompt.length > 0);
});

test("kk.visual-intelligence plugin executes deterministic skill capabilities", async () => {
  const instance = visualIntelligencePlugin.factory({
    getPort: () => async () => ({
      text: "干净商业静物产品图",
      adapter: "codex",
    }),
  } as never);
  const base = visualPlan([step("gen", "generate", "visual_designer")]);

  const multiOut = (await instance.capabilities["visual.multi-size-adapt"](
    { plan: base, ratios: ["1:1", "3:4"] },
    {},
  )) as unknown[];
  assert.equal(multiOut.length, 2);

  const profile = productIdentitySchema.parse({
    schemaVersion: 1,
    productId: "prod-camera",
    revision: 1,
    name: "复古旁轴相机",
    category: "数码相机",
    updatedAt: "2026-11-29T08:00:00.000Z",
    canonicalAssetId: "asset-0123456789abcdef01234567",
    components: [
      {
        id: "lens",
        name: "定焦镜头环",
        exactCount: 1,
        relativePosition: "机身正中偏右",
      },
    ],
    geometryInvariants: {
      aspectRatioRange: [1.3, 1.5],
      silhouetteSummary: "矩形旁轴机身配圆形金属镜头筒",
    },
    materialsAndColors: ["阳极氧化铝", "荔枝纹皮革"],
    skus: [
      {
        skuId: "silver-black",
        name: "银黑经典款",
        colorName: "银黑",
        colorHex: "#1F1F1F",
        materialSummary: "银色顶盖与黑色蒙皮",
      },
    ],
  });
  const struct = analyzeProductStructureDraft(profile);
  assert.equal(struct.productId, "prod-camera");
  const structJson = (await instance.capabilities[
    "visual.product-structure-analyze"
  ](profile, {})) as string;
  assert.match(structJson, /定焦镜头环/);
});
