# 图像编辑与能力工作流（module: image-edit）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module image-edit`

## 定位

负责画布局部重绘（蒙版绘制、区域裁剪、像素保护回贴）与 ComfyUI 图片能力工作流（扩图 outpaint、高清修复 upscale、图层拆分 layer-split）的编辑器 UI 与运行时编排。

## 对外接口

- 编辑器 UI：`EditToolbar`、`ImageCanvasLayers`、`ImageLightboxStage`、`ColorInstruction`、`RegionPromptOverlay`、`RegionRetryList`、`ImageCapabilityDialog`、`ImageCapabilityActions`。
- 蒙版与像素：`brushMask`、`rectangleMask`、`floodMask`、`mergeRuns`、`subtractRuns`、`blendMaskedPixels`、`composePixels`、`annotateImage`、`computeGridSplitCells`、`splitGridImage`、`MAX_EDIT_PIXELS`。
- 任务与工作流：`createImageEditRuntime`、`planEditRegions`、`imageRegeneration`、`readImageEditSnapshot`、`validateEdit`、`compileEditPrompt`。
- 重导出边界：从 `runtime/canvasCommandRuntime.tsx` 透传 `useCanvasImageGeneration` 等画布命令上下文。

## 依赖

- 契约与底座：`packages/creation-contracts`、`src/domain/{imageEdit*,canvasItems,creationTypes,mediaAlpha,providerConnections}`、`src/runtime/canvasCommandRuntime.tsx`、`src/shared/ui/Dialog.tsx`。
- 外部/兄弟切片公开入口：`../comfyui/index.ts`、`../models/index.ts`、`src/integrations/providers/providerStore.ts`。

## 当前状态

- 工具、关联预览和下载已验。结果条读取已归档结果，真实回图待验。裁切切回重绘保留用户拖动位置。

- 2026-11-03：扩图（FEAT-040）、高清修复（FEAT-041）、图层拆分（FEAT-042）已在 Desktop ComfyUI 达 `REAL`。
- 2026-11-03：局部蒙版重绘（FEAT-035）保持 `PARTIAL`，原生像素保护与归档已验，外部模型效果与 12ai 链路继续跟进。
- 2026-11-11：模块卡初始化，待统一 `PluginManifest`。
- 2026-11-12（W1-PRE-A）：`gridSplit.ts` 落地无 DOM 宫格切分纯逻辑（`computeGridSplitCells` / `splitGridImage`）及单测（仅算法，未改 UI）。
- 2026-11-15（U2A）：图卡和编辑工具栏接入独立手动切片。复用归档原图和 `gridSplit.ts`，支持 2×3 / 3×3、像素微调与 PNG 下载；重叠或越界不执行。局部 PNG 不创建生成任务。
- 2026-11-16（W1）：`archiveGridSplit` 通过 `AssetPort` 读取归档草稿并逐张保存 PNG，回执保留位置和父素材身份。
- 2026-11-19：离线验证 `GridSplitPlannerPort` 可替换。挂载的 `kk_archive_grid_split` 使用独立栅格接口，检查原件、当前项目/聊天/节点及取消，返回归档回执。

## 决策与坑

- 原图前置门禁：`imageCapabilityAction` 与工作流要求图片已归档（具备 `assetId`），未归档图片禁止触发能力调用。
- 选区外零污染：`pixels.ts` 羽化距离向内计算，零蒙版区域逐字节复制原图 RGBA 像素，绝不覆盖未选中区域。
- 溯源防改写：沿用 `promptHash`/`parentId`/`origins` 小驼峰契约；重绘必须生成候选槽位，严禁原地替换已交付槽位。
- 标注色隔离：`palette.ts` 标注色为持久化图像数据，独立于 UI 主题 Token。
- 工作流唯一节点校验：`capabilityFromWorkflow` 要求目标 ComfyUI 节点与输入口唯一，不唯一直接报错拒绝猜测。
- `mask.ts` 与 `schema.ts` 为 P3 迁移兼容入口（标注 `@deprecated`），新代码勿继续向兼容层加逻辑。
- 兼容透传：`index.ts` 目前重导出 `runtime/canvasCommandRuntime`，迁移插件时需转为标准 Capability/Event。

## 参考

- 功能卡：`docs/features/feat-035-image-mask-editing.md`、`feat-040-outpaint.md`、`feat-041-upscale.md`、`feat-042-layer-split.md`
- 架构决策：`docs/architecture/adr/ADR-010-unified-image-mask.md`、`ADR-032-independent-image-capabilities-and-lineage.md`
