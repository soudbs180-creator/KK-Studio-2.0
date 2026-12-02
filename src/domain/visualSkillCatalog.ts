import {
  KVIS_CONTRACT_VERSION,
  VISUAL_SKILL_IDS,
  visualSkillDescriptorSchema,
  type CanonicalVisualSkillId,
  type VisualComplexityTier,
  type VisualSkillCostTier,
  type VisualSkillDescriptor,
  type VisualTaskDomain,
} from "../../packages/creation-contracts/index.ts";

export const VISUAL_SKILL_LABELS: Record<CanonicalVisualSkillId, string> = {
  "visual.product-structure-analyze": "产品结构分析",
  "visual.reference-reverse-prompt": "参考图反推",
  "visual.prompt-optimize": "提示词优化",
  "visual.commercial-photography": "商业摄影设计",
  "visual.composition-plan": "构图规划",
  "visual.lighting-material-plan": "光影与材质规划",
  "visual.svg-composition-control": "构图示意",
  "visual.localized-image-edit": "图像局部编辑",
  "visual.product-consistency-check": "产品一致性检查",
  "visual.brand-adaptation": "品牌视觉适配",
  "visual.ecommerce-hero-detail": "电商主图与详情页设计",
  "visual.poster-typography": "海报排版",
  "visual.multi-size-adapt": "多尺寸适配",
  "visual.multi-model-prompt-adapt": "多模型提示词适配",
  "visual.image-quality-assess": "独立图像质检",
};

function defineSkill(
  id: CanonicalVisualSkillId,
  spec: Omit<
    VisualSkillDescriptor,
    "schemaVersion" | "id" | "version" | "title"
  >,
): VisualSkillDescriptor {
  return visualSkillDescriptorSchema.parse({
    schemaVersion: KVIS_CONTRACT_VERSION,
    id,
    version: "1.0.0",
    title: VISUAL_SKILL_LABELS[id],
    ...spec,
  });
}

export const VISUAL_SKILL_CATALOG: Readonly<
  Record<CanonicalVisualSkillId, VisualSkillDescriptor>
> = {
  "visual.product-structure-analyze": defineSkill(
    "visual.product-structure-analyze",
    {
      description: "解析产品组件关系、外观比例、材质分区与禁改 Logo 区域。",
      domains: ["product_photography", "ecommerce_hero", "ecommerce_detail"],
      triggerKeywords: ["产品结构", "组件", "比例", "外观", "SKU"],
      permissions: ["asset:read", "product-identity:read"],
      dependencies: [],
      costInfo: {
        tier: "zero",
        estimatedPromptTokens: 280,
        requiresPaidMediaGeneration: false,
      },
      inputContractSummary: "ProductIdentity 档案与标准参考图元数据",
      outputContractSummary: "组件守卫约束、比例锁与禁改区域摘要",
      verificationMethod: "结构化字段完整性与禁改区零重叠校验",
      failurePolicy: "degrade_to_deterministic",
    },
  ),
  "visual.reference-reverse-prompt": defineSkill(
    "visual.reference-reverse-prompt",
    {
      description: "将参考图视觉观察提炼为简洁、可直接复制的自然语言提示词。",
      domains: ["reverse_analysis", "product_photography", "creative_campaign"],
      triggerKeywords: ["反推", "参考图描述", "提取提示词", "reverse"],
      permissions: ["asset:read", "memory:read"],
      dependencies: [],
      costInfo: {
        tier: "low",
        estimatedPromptTokens: 320,
        requiresPaidMediaGeneration: false,
      },
      inputContractSummary: "原始视觉描述与用户提示词风格偏好",
      outputContractSummary: "去模块化的精炼自然语言提示词",
      verificationMethod: "非空自然段校验与凭据零泄露检查",
      failurePolicy: "degrade_to_deterministic",
    },
  ),
  "visual.prompt-optimize": defineSkill("visual.prompt-optimize", {
    description: "按视觉基因收敛冗余标签，融合主体构图、光学参数与禁用项。",
    domains: ["product_photography", "brand_poster", "creative_campaign"],
    triggerKeywords: ["提示词优化", "润色", "精简提示词", "写提示词"],
    permissions: ["memory:read", "product-identity:read"],
    dependencies: [],
    costInfo: {
      tier: "zero",
      estimatedPromptTokens: 220,
      requiresPaidMediaGeneration: false,
    },
    inputContractSummary: "VisualPlan 与当前生效的 VisualDNA 规则",
    outputContractSummary: "自然语言正向描述与明确负向排除项",
    verificationMethod: "必含主体方向、光学规格且不含禁止词",
    failurePolicy: "degrade_to_deterministic",
  }),
  "visual.commercial-photography": defineSkill(
    "visual.commercial-photography",
    {
      description: "规划商业棚拍焦段、景深、视角与产品摆放透视。",
      domains: ["product_photography", "ecommerce_hero"],
      triggerKeywords: ["商业摄影", "棚拍", "静物", "产品照片", "微距"],
      permissions: ["product-identity:read"],
      dependencies: ["visual.composition-plan"],
      costInfo: {
        tier: "zero",
        estimatedPromptTokens: 260,
        requiresPaidMediaGeneration: false,
      },
      inputContractSummary: "产品类型、拍摄目标与主体框比例",
      outputContractSummary: "CameraOptics 光学参数与商业影棚布景",
      verificationMethod: "焦段 4-2000mm 与光圈 f/0.7-f/64 契约校验",
      failurePolicy: "degrade_to_deterministic",
    },
  ),
  "visual.composition-plan": defineSkill("visual.composition-plan", {
    description: "计算主体归一化落位区间与安全留白带，防止裁切与拥挤。",
    domains: ["product_photography", "brand_poster", "ecommerce_hero"],
    triggerKeywords: ["构图", "留白", "主体位置", "居中", "三分法"],
    permissions: ["canvas:read"],
    dependencies: [],
    costInfo: {
      tier: "zero",
      estimatedPromptTokens: 180,
      requiresPaidMediaGeneration: false,
    },
    inputContractSummary: "目标留白比、构图参考特征与画幅比例",
    outputContractSummary: "主体 NormalizedBounds 与留白安全区列表",
    verificationMethod: "归一化坐标 0..1 边界与最小留白比校验",
    failurePolicy: "abort_with_reason",
  }),
  "visual.lighting-material-plan": defineSkill(
    "visual.lighting-material-plan",
    {
      description: "依据材质反射特性规划主光、辅光、轮廓光与背景纯净度。",
      domains: ["product_photography", "ecommerce_hero", "brand_poster"],
      triggerKeywords: ["布光", "光影", "材质", "反光", "玻璃", "金属", "磨砂"],
      permissions: ["product-identity:read", "memory:read"],
      dependencies: ["visual.composition-plan"],
      costInfo: {
        tier: "zero",
        estimatedPromptTokens: 240,
        requiresPaidMediaGeneration: false,
      },
      inputContractSummary: "产品材质标签与视觉基因灯光偏好",
      outputContractSummary: "主辅轮廓光方案、材质表现重点与背景纯净度",
      verificationMethod: "lightingMaterialColor 五要素非空契约校验",
      failurePolicy: "degrade_to_deterministic",
    },
  ),
  "visual.svg-composition-control": defineSkill(
    "visual.svg-composition-control",
    {
      description: "将构图规划与留白区域编译为确定性本地 SVG 控图示意。",
      domains: ["product_photography", "brand_poster", "ecommerce_hero"],
      triggerKeywords: ["SVG", "构图示意", "控图", "线框"],
      permissions: ["canvas:read"],
      dependencies: ["visual.composition-plan"],
      costInfo: {
        tier: "zero",
        estimatedPromptTokens: 120,
        requiresPaidMediaGeneration: false,
      },
      inputContractSummary: "含主体框与留白区的 VisualPlan",
      outputContractSummary: "带语义图层标识的确定性 SVG 矢量文档",
      verificationMethod: "SVG 根节点尺寸与主体/留白矩形元素核验",
      failurePolicy: "degrade_to_deterministic",
    },
  ),
  "visual.localized-image-edit": defineSkill("visual.localized-image-edit", {
    description: "冻结非修改区域像素，仅对指定蒙版范围执行局部编辑修复。",
    domains: ["localized_retouch", "product_photography"],
    triggerKeywords: ["局部编辑", "重绘", "换色", "去字", "蒙版"],
    permissions: ["canvas:read", "asset:read", "canvas:write-candidate"],
    dependencies: [],
    costInfo: {
      tier: "medium",
      estimatedPromptTokens: 300,
      requiresPaidMediaGeneration: true,
    },
    inputContractSummary: "原图资产 ID、可编辑区域蒙版与修改指令",
    outputContractSummary: "局部修复候选图与非蒙版区像素零改动证明",
    verificationMethod: "verifyUnmaskedPixelsUnchanged RGBA 逐像素比对",
    failurePolicy: "request_human_takeover",
  }),
  "visual.product-consistency-check": defineSkill(
    "visual.product-consistency-check",
    {
      description: "对比生成候选图与产品标准档案的组件数量、比例与禁改区。",
      domains: ["product_photography", "ecommerce_hero", "ecommerce_detail"],
      triggerKeywords: ["一致性", "产品核对", "结构检查", "变形检查"],
      permissions: ["asset:read", "product-identity:read"],
      dependencies: [],
      costInfo: {
        tier: "low",
        estimatedPromptTokens: 360,
        requiresPaidMediaGeneration: false,
      },
      inputContractSummary: "候选图观察特征与 ProductIdentity 标准档案",
      outputContractSummary: "硬性一票否决结论与具体异常定位区域",
      verificationMethod: "硬性检查项覆盖率与否决门禁校验",
      failurePolicy: "request_human_takeover",
    },
  ),
  "visual.brand-adaptation": defineSkill("visual.brand-adaptation", {
    description: "注入品牌主色阶、广告调性与 Logo 保护约束，防止风格跑偏。",
    domains: ["brand_poster", "ecommerce_hero", "creative_campaign"],
    triggerKeywords: ["品牌", "VI", "品牌色", "调性", "KV"],
    permissions: ["memory:read", "product-identity:read"],
    dependencies: [],
    costInfo: {
      tier: "zero",
      estimatedPromptTokens: 220,
      requiresPaidMediaGeneration: false,
    },
    inputContractSummary: "品牌色调说明、禁用元素与当前 VisualPlan",
    outputContractSummary: "绑定品牌色板、调性关键词与文案分层硬约束的方案",
    verificationMethod: "色彩备注、商业调性与 burnInBrandCopy=false 校验",
    failurePolicy: "degrade_to_deterministic",
  }),
  "visual.ecommerce-hero-detail": defineSkill("visual.ecommerce-hero-detail", {
    description: "按电商首屏主图与详情卖点卡规范规划主体占比与文案安全留白。",
    domains: ["ecommerce_hero", "ecommerce_detail"],
    triggerKeywords: ["电商", "主图", "详情页", "白底图", "卖点图"],
    permissions: ["product-identity:read"],
    dependencies: ["visual.composition-plan"],
    costInfo: {
      tier: "zero",
      estimatedPromptTokens: 250,
      requiresPaidMediaGeneration: false,
    },
    inputContractSummary: "电商页面类型（主图/详情）与产品档案",
    outputContractSummary: "首屏高识别主体占比与卖点信息分层留白框",
    verificationMethod: "主体面积比区间与可编辑文案块数量校验",
    failurePolicy: "degrade_to_deterministic",
  }),
  "visual.poster-typography": defineSkill("visual.poster-typography", {
    description: "计算主副标题与行动点排版安全框，杜绝文字直接烧录进底图。",
    domains: ["brand_poster", "ecommerce_hero", "creative_campaign"],
    triggerKeywords: ["海报", "排版", "标题区", "文案位", "版式"],
    permissions: ["canvas:read"],
    dependencies: ["visual.composition-plan"],
    costInfo: {
      tier: "zero",
      estimatedPromptTokens: 240,
      requiresPaidMediaGeneration: false,
    },
    inputContractSummary: "VisualPlan 留白带与所需可编辑文案层级数",
    outputContractSummary: "分层排版框坐标、字阶建议与主体零遮挡证明",
    verificationMethod: "排版框与主体框交集面积校验且 burnInBrandCopy=false",
    failurePolicy: "degrade_to_deterministic",
  }),
  "visual.multi-size-adapt": defineSkill("visual.multi-size-adapt", {
    description: "将单套视觉方案自适应重排为多画幅规格，保持留白与产品比例。",
    domains: ["multi_size_adaptation", "ecommerce_hero", "brand_poster"],
    triggerKeywords: ["多尺寸", "延展", "横竖版", "多画幅", "适配规格"],
    permissions: ["canvas:read"],
    dependencies: ["visual.composition-plan"],
    costInfo: {
      tier: "zero",
      estimatedPromptTokens: 200,
      requiresPaidMediaGeneration: false,
    },
    inputContractSummary: "基准 VisualPlan 与目标画幅比例列表",
    outputContractSummary: "逐画幅重算宽高、主体框与留白带的派生方案组",
    verificationMethod: "各规格 visualPlanSchema 校验及最小留白达标检查",
    failurePolicy: "abort_with_reason",
  }),
  "visual.multi-model-prompt-adapt": defineSkill(
    "visual.multi-model-prompt-adapt",
    {
      description: "按目标生图模型家族转换自然语言提示词、负向词与控制参数。",
      domains: ["product_photography", "brand_poster", "creative_campaign"],
      triggerKeywords: ["多模型", "Flux", "ComfyUI", "SDXL", "模型适配"],
      permissions: ["memory:read"],
      dependencies: ["visual.prompt-optimize"],
      costInfo: {
        tier: "zero",
        estimatedPromptTokens: 190,
        requiresPaidMediaGeneration: false,
      },
      inputContractSummary: "基准提示词、VisualPlan 与目标模型标识",
      outputContractSummary: "适配目标模型语法的正负向提示词与采样建议",
      verificationMethod: "模型家族特征策略匹配与非空提示词校验",
      failurePolicy: "degrade_to_deterministic",
    },
  ),
  "visual.image-quality-assess": defineSkill("visual.image-quality-assess", {
    description: "独立评估构图留白、材质光影真实感、文字伪影与视觉基因契合度。",
    domains: ["product_photography", "ecommerce_hero", "brand_poster"],
    triggerKeywords: ["质检", "审核", "质量评估", "瑕疵检测"],
    permissions: ["asset:read", "memory:read", "product-identity:read"],
    dependencies: [],
    costInfo: {
      tier: "low",
      estimatedPromptTokens: 340,
      requiresPaidMediaGeneration: false,
    },
    inputContractSummary: "候选图观测指标、实测留白比与 VisualPlan 审核标准",
    outputContractSummary: "VisualReviewReport 硬否决项与软审美评分及修复动作",
    verificationMethod: "visualReviewReportSchema 与评分阈值一致性校验",
    failurePolicy: "request_human_takeover",
  }),
};

const COST_RANK: Record<VisualSkillCostTier, number> = {
  zero: 0,
  low: 1,
  medium: 2,
  high: 3,
};

export interface DynamicVisualSkillQuery {
  readonly userGoal: string;
  readonly domain?: VisualTaskDomain;
  readonly complexity?: VisualComplexityTier;
  readonly hasProductIdentity?: boolean;
  readonly hasEditableMask?: boolean;
  readonly targetRatios?: readonly string[];
  readonly targetModelId?: string;
  readonly maxSkills?: number;
  readonly maxPromptTokens?: number;
  readonly maxCostTier?: VisualSkillCostTier;
}

function seedLightOrEditSkills(
  query: DynamicVisualSkillQuery,
  goal: string,
): CanonicalVisualSkillId[] {
  if (query.complexity === "light") {
    if (/反推|reverse/i.test(goal) || query.domain === "reverse_analysis")
      return ["visual.reference-reverse-prompt"];
    if (query.hasEditableMask || /换色|去字|删除文字|局部|重绘/i.test(goal))
      return ["visual.localized-image-edit"];
    return ["visual.prompt-optimize"];
  }
  const out: CanonicalVisualSkillId[] = ["visual.localized-image-edit"];
  if (query.hasProductIdentity) out.push("visual.product-consistency-check");
  out.push("visual.image-quality-assess");
  return out;
}

const STANDARD_RULES: ReadonlyArray<{
  readonly id: CanonicalVisualSkillId;
  readonly match: (query: DynamicVisualSkillQuery, goal: string) => boolean;
}> = [
  {
    id: "visual.product-structure-analyze",
    match: (q) => Boolean(q.hasProductIdentity),
  },
  {
    id: "visual.commercial-photography",
    match: (q, g) =>
      Boolean(q.hasProductIdentity) ||
      q.domain === "product_photography" ||
      /商业摄影|棚拍|产品照片|静物|微距|主图/i.test(g),
  },
  {
    id: "visual.lighting-material-plan",
    match: (_q, g) => /光影|布光|材质|金属|玻璃|磨砂|皮革|反光/i.test(g),
  },
  {
    id: "visual.ecommerce-hero-detail",
    match: (q, g) =>
      q.domain === "ecommerce_hero" ||
      q.domain === "ecommerce_detail" ||
      /电商|主图|详情页|卖点/i.test(g),
  },
  {
    id: "visual.poster-typography",
    match: (q, g) =>
      q.domain === "brand_poster" || /海报|排版|标题|版式/i.test(g),
  },
  {
    id: "visual.brand-adaptation",
    match: (_q, g) => /品牌|VI|调性|KV/i.test(g),
  },
  {
    id: "visual.multi-size-adapt",
    match: (q, g) =>
      Boolean(q.targetRatios && q.targetRatios.length > 1) ||
      q.domain === "multi_size_adaptation" ||
      /多尺寸|横竖版|多画幅/i.test(g),
  },
  {
    id: "visual.multi-model-prompt-adapt",
    match: (q) =>
      Boolean(
        q.targetModelId &&
        /flux|sdxl|comfy|midjourney|kling|seedream/i.test(q.targetModelId),
      ),
  },
  {
    id: "visual.product-consistency-check",
    match: (q) => Boolean(q.hasProductIdentity),
  },
];

function collectStandardCandidates(
  query: DynamicVisualSkillQuery,
  goal: string,
  maxSkills: number,
): CanonicalVisualSkillId[] {
  const candidates: CanonicalVisualSkillId[] = [
    "visual.composition-plan",
    "visual.svg-composition-control",
  ];
  const push = (id: CanonicalVisualSkillId) => {
    if (!candidates.includes(id)) candidates.push(id);
  };
  for (const rule of STANDARD_RULES) {
    if (rule.match(query, goal)) push(rule.id);
  }
  push("visual.image-quality-assess");
  const lower = goal.toLowerCase();
  for (const id of VISUAL_SKILL_IDS) {
    if (candidates.length >= maxSkills) break;
    if (
      VISUAL_SKILL_CATALOG[id].triggerKeywords.some((kw) =>
        lower.includes(kw.toLowerCase()),
      )
    ) {
      push(id);
    }
  }
  return candidates;
}

export function selectDynamicVisualSkills(
  query: DynamicVisualSkillQuery,
): CanonicalVisualSkillId[] {
  const maxSkills = Math.min(8, Math.max(1, query.maxSkills ?? 8));
  const maxTokens = query.maxPromptTokens ?? 2400;
  const maxCost = COST_RANK[query.maxCostTier ?? "high"];
  const goal = query.userGoal.trim();
  const isLightOrEdit =
    query.complexity === "light" ||
    query.complexity === "localized_edit" ||
    Boolean(query.hasEditableMask) ||
    query.domain === "localized_retouch";
  const candidates = isLightOrEdit
    ? seedLightOrEditSkills(query, goal)
    : collectStandardCandidates(query, goal, maxSkills);

  const resolved: CanonicalVisualSkillId[] = [];
  let usedTokens = 0;
  const visit = (id: CanonicalVisualSkillId) => {
    const desc = VISUAL_SKILL_CATALOG[id];
    if (
      !desc ||
      resolved.includes(id) ||
      resolved.length >= maxSkills ||
      COST_RANK[desc.costInfo.tier] > maxCost
    ) {
      return;
    }
    for (const dep of desc.dependencies) visit(dep as CanonicalVisualSkillId);
    if (resolved.includes(id) || resolved.length >= maxSkills) return;
    if (
      resolved.length > 0 &&
      usedTokens + desc.costInfo.estimatedPromptTokens > maxTokens
    ) {
      return;
    }
    resolved.push(id);
    usedTokens += desc.costInfo.estimatedPromptTokens;
  };
  for (const id of candidates) visit(id);
  return resolved.length > 0 ? resolved : ["visual.prompt-optimize"];
}
