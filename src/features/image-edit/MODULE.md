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

- 手机页复用桌面编辑器，320/390 裁剪/回退/副本已验；真实回图待验。
- 2026-12-01 UI-05：灯箱 `PTZpR` + 对比 `c77VI`/`o1nBa`；冒烟 `ui-05-lightbox-compare.spec.ts`。
- 2026-11-03：扩图/高清/图层拆分 Desktop ComfyUI `REAL`；局部重绘（FEAT-035）`PARTIAL`。
- 2026-11：`gridSplit`/`archiveGridSplit`/`GridSplitPlannerPort` 落地；模块卡待统一 `PluginManifest`。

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
