parent: TASK-DESIGN-COMPOSER-20261110

# 历史验证出处

补录状态为 NOT RUN。当前台账为 TODO。已有源码边界研究，构图、底图、文案到画布的运行链未验收。 原任务状态与原口径分别见协调台账和 [roadmap.md](./roadmap.md)。本次核对的是文档出处，功能现场验收仍待原件或新的运行回合。

源文档来自导入提交 `23f34a12df6dcdb2118cb15001ed0223ce6cf1fe`，Git blob 为 `06b2aebb26e8db77727e652f4d515c6c534cd221`。

## 2026-11-28 实现缺口复核

检查历史验收分支 `e8401b83` 和主仓现行源码 `91f6e873`。[S2 场景契约](../../../src/domain/layeredSceneModel.ts) 已支持图层、栅格资产与可编辑文字。[项目组合工具](../../../src/features/projects/projectRecordTools.ts) 已有组合、成员和带版本的修订。这两处可提供素材与编辑基础。

- **任务与产物身份**。未找到可执行的 `DesignTemplate` → `CompositionRun` → `RenderedAsset` 契约和生产入口。缺把模板版本、槽位及单次执行身份串到最终素材的回执。
- **渲染链**。缺无字底图、`textSlots` 文案来源、超长文字三种确定性处理、审查和渲染器的联动。原定义的 `design_render_template`、`design_bind_slot`、`design_export`、`canvas_attach_rendered_asset` 未检出注册。
- **验收**。接通后需用同一模板从真实底图跑到成图和画布，验证来源链、失败、取消、重试和重载，分别核对 Web/Windows 输出。原任务为 TODO，现场轮次待补。
