# 能力注册中心（module: capabilities）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module capabilities`

## 定位（≤3 行）

插件与能力底座内核。承载 `PluginHost` 插件装配/热替换/事件隔离与 `CapabilityRegistry` 能力分发、内置图片能力（蒙版/扩图/超分/拆层/宫格/视觉描述）及外部软件桥。

## 对外接口（index.ts 导出的核心符号与职责）

- `PluginHost`、`PluginContext`、`PluginFactory`、`PluginStatus`、`PluginState`、`PluginInstance`、`PluginSlotRenderer`：`registerPlugin`、`unregisterPlugin`、`replacePlugin`、`list`、`subscribe`、`publish`、`runCapability`、`runMcpTool`、`renderSlot`。
- `CapabilityRegistry`、`CapabilityRegistryError`、`createImageCapabilityRegistry`；能力声明与执行器：`inpaint`/`outpaint`/`upscale`/`layerSplit`/`gridSplit`/`visionCaption`。
- 注入 Port：`registerVisionCaptionExecutor`（qwen-vl/provider-api 真实多模态链）、`registerGridSplitPlanner`（image-edit 公开入口）、`dispatchVisionCaption`。
- `UniversalExternalAppBridge` 及其 profile/action 类型；`candidatePaths` 支持宿主注入真实安装候选。

## 依赖（仅列消费的契约、Port、事件或能力）

仅本切片与 `packages/creation-contracts`（R5）：构造注入 Port、Zod 事件 parser 与能力输入/输出 parser，保持单一任务/资产/Provider 运行时。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- 2026-11-12 W1：`image.grid-split` 接入注册表/executor（注入 image-edit 规划 Port）；visionCaption 的 qwen-vl/provider-api 接通可注入真实多模态链并保留降级/错误边界；externalBridge 补真实探针/子进程回归。
- 2026-11-17 7B：`PluginHost` 将声明校验、实例过滤与故障归属保留在适配器，事件交付使用共享信号管道。
- 2026-11-19：宫格分发在提交前校验原图身份、裁切边界、格序和格形；无效计划或取消均不提交。
- FEAT-040 扩图 / FEAT-041 高清修复 / FEAT-042 图层拆分 REAL；FEAT-035 蒙版编辑 PARTIAL。
- KVIS `vision.caption` 只返回已接通适配器的图像描述。取消、超时、空结果与未配置均不会生成替代文案。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. R5 最硬边界：本目录只能 import 自身与 `packages/creation-contracts/`；外部能力（多模态/宫格/外部软件）一律经注入 Port 接线。
2. manifest 是唯一投影源，settingsSchema/MCP/插槽只从 manifest 投影，禁手写第二份清单（ADR-028/D6）。
3. `INITIALIZING` 可读 Port/订阅/`onCleanup`，`ACTIVE` 才能发事件/派发能力；缺 Port/版本冲突先禁用，工厂/事件/executor/插槽异常只降级所属插件。
4. `replacePlugin` 候选就绪前保留旧实例；切换后旧上下文不可再派发，已执行任务不重试。
5. `list()` 声明为防御性快照，`revision` 防无关插件变化引起 UI 重挂载；降级/清理不删用户共享数据。
6. 插件间只走事件与能力，严禁直接 import；同进程异常边界不是第三方不受信代码沙箱。
7. 降级须发 `CapabilityFallbackEvent`，不吞原因；未注入执行器时诚实失败，严禁假通过；`fixture` 不算真实模型效果，REAL 以 `runtimeEvidence` 为准。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-035-image-mask-editing.md`、`feat-040`/`041`/`042`/`045`；ADR-026/028/030/032/039；`docs/changes/2026-11-11-plugin-kernel-a1/spec.md`；`tests/unit/pluginHost.test.ts`；`config/architecture-rules.cjs`（R5）。无 Figma 节点。
