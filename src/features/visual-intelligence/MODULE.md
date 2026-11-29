# KVIS 视觉智能（module: visual-intelligence）

## 定位

标准内核插件。通过应用宿主提供的视觉 Port 分发 KVIS 能力。

## 对外接口

- `visualIntelligencePlugin`、`visualIntelligenceCapabilitySchemas`、`VISUAL_CAPTION_PORT`。
- `vision.caption` 保持原能力名和输入输出。宿主负责原图身份、发送审批、连接及对话绑定。

## 依赖

契约包与能力底座。由应用装配层注入 `VisualIntelligencePorts`。

## 当前状态

- 画布原图反推经标准插件装配，真实模型质量仍待供应商验收。
- `visual.svg-composition-control` 本地编译方案。桌面工具将示意归档为原件素材与参考卡片。

## 决策与坑

- 缺少宿主 Port 时由内核禁用插件。外部请求沿用宿主审批，切换项目或连接后拒绝派发。
