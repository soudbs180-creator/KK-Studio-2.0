# 创意工作流与逐帧拉片（module: workflows）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module workflows`

## 定位

承接剧本/小说分镜生成、一致性圣经提取与两轮局部修复（`storyboardWorkflow`/`storyboardRepair`），以及客户端视频解复用与逐帧拉片切镜（`videoFrames` + MP4Box/ts-ebml 适配器）。

## 对外接口

- 分镜工作流（`storyboardWorkflow.ts`、`storyboardRepair.ts`）：`runStoryboardPipeline`、`storyboardToCanvas`、`storyboardAssets`、`extractContinuityBible`、`repairStoryboardShots`、`reviewStoryboard`。
- 拉片切镜（`videoFrames.ts`）：`analyzeVideoSource`、`VideoShotReference` 类型。

## 依赖

- 底座与领域：`src/domain/{assets,canvasItems,projectCanvas,storyboardBible,storyboardPipeline,videoShotBreakdown}`。
- 适配器隔离的第三方库：`mp4box`（BSD）、`ts-ebml`（MIT）。

## 当前状态

- 2026-11-05：FEAT-044 处于 `PARTIAL`；分镜管线、一致性审计/资产投影与客户端拉片已通过单元测试与浏览器接线验证（`TASK-DEEP-WATER-20261105`），外部真实模型与 Desktop 终验待完成。
- 2026-11-11：模块卡初始化。

## 决策与坑

- 第三方解码库严禁泄漏与禁引 AGPL：`mp4box` 与 `ts-ebml` 仅限在 `videoDemuxAdapter.ts`/`webmDemuxAdapter.ts` 内部使用；切镜公式（`0.75*deltaRGB + 0.25*deltaHist`）与光学模型均为独立实现，严禁复制 AGPL 参考代码。
- 视频来源与解码保护：`analyzeVideoSource` 只允许读取本地 `data:video/(mp4|webm)` 或 `blob:` 原件，并在缺乏 `VideoDecoder` 时显式报错，同时内置 120s 超时与 `AbortSignal` 取消。
- 长文分镜串行上限与防兜底：剧本分段每次真实任务 ≤ 4000 字，模型失败必须保留原文与已持久化结果，严禁回退到演示假数据；分镜修复最多两轮且固定原镜号与角色/道具字段。

## 参考

- 功能卡：`docs/features/feat-044-storyboard-optics-shots.md`
- 架构决策：`docs/architecture/adr/ADR-037-deep-water-creative-contracts.md`
- UI 接线：`src/app/useStoryboardWorkflow.ts`、`src/components/nodes/VideoShotBreakdownControl.tsx`
