# KVIS 视觉智能（module: visual-intelligence）

## 定位

标准内核插件。通过应用宿主提供的视觉 Port 与确定性领域算子分发 KVIS 视觉能力。

## 对外接口

- `visualIntelligencePlugin`、`visualIntelligenceCapabilitySchemas`、`VISUAL_CAPTION_PORT`。
- `vision.caption` 保持原能力名和输入输出，宿主负责原图身份、发送审批、连接及对话绑定。
- 本地确定性视觉能力：`visual.svg-composition-control`、`visual.prompt-optimize`、`visual.multi-size-adapt`、`visual.multi-model-prompt-adapt`、`visual.poster-typography`、`visual.ecommerce-hero-detail`、`visual.lighting-material-plan`、`visual.brand-adaptation`、`visual.product-structure-analyze`、`visual.reference-reverse-prompt`、`visual.aesthetic-distill`、`visual.requirement-sheet-parse`、`visual.product-identity-guard`、`visual.continuous-aplus-plan`。

## 依赖

契约包与能力底座、领域层确定性 KVIS 算子。由应用装配层注入 `VisualIntelligencePorts`。

## 当前状态

- 首页与画布需求表共用结构化解析、身份锁和构图编译。主 Agent 可按当前项目投影调用这些算子，并按母画布构图裁切已归档的生成原图。
- 画布原图反推经宿主审批后按原件、项目、会话和模型连接缓存。真实模型质量仍待供应商验收。
- 15 项 KVIS 视觉技能目录与按需动态选择器已收口，本地算子具备独立契约校验与执行能力。

## 决策与坑

- 缺少宿主 Port 时由内核禁用插件。外部请求沿用宿主审批，切换项目或连接后拒绝派发。
- 按任务复杂度与预算动态加载必要技能（上限 8 项），禁止全量注入知识库与技能描述。
