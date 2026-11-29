# 扩展运行时与 UI 插槽（module: extensions）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module extensions`

## 定位（≤3 行）

Clean-Room 扩展运行时桥与 UI 插槽注册生态。提供"持久注册表 + 瞬时挂载"的 SlotRegistry、React 插槽组件、错误边界与事件/中间件管线；治理 v3 spec §4 指定的底座 UI 插槽。

## 对外接口（index.ts 导出的核心符号与职责）

- 类型：`DisposeFn`、`ExtensionSlotId`、`SlotMountContext`、`SlotDefinition`、`SlotHandle`、`ExtensionStorage`、`ToastOptions`、`ExtensionUI`、`MiddlewareNext`/`MiddlewareHandler`、`ExtensionContext`/`ExtensionFactory`/`ExtensionRegistration`/`ExtensionManifest`/`ExtensionRuntimeBridge`。
- 注册与投影：`SlotRegistry`（含 `replaceExtension`）+ `slotRegistry`、`connectPluginSlots(host, registry?)`、`ExtensionRuntimeBridgeImpl`、`SimpleEventEmitter`、`SimpleMiddlewarePipeline`、`createExtensionContext`、`getOrCreateGlobalBridge` + `extensionBridge`。
- UI 层：`ExtensionSlot`、`ExtensionSlotProps`、`useExtensionSlot`、`ExtensionSlotErrorBoundary`。

## 依赖（仅列消费的契约、Port、事件或能力）

仅自身 `extensionTypes.ts`、React 及 `capabilities/index.ts` 公开宿主状态类型；UI renderer 通过 `host.renderSlot` 调用，不直接导入业务插件（Clean-Room，无 AGPL/网络/凭据）。由 `App.tsx`、`canvas/*`、`ConversationComposer.tsx`、`TopBar.tsx`、设置页挂载。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- 2026-11-11 `5dbf7812`（A1）：新增 `connectPluginSlots` 与 `SlotRegistry.replaceExtension`，把 `PluginHost` 清单声明原子投影进现有插槽；App 入口/视觉未改。
- 2026-11-05 `752f7dbd`：P0–P4 接线完成；FEAT-013 连接器目录仍 PARTIAL。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. "Persistent Registry, Transient Mounts"：注册跨 React 卸载存活，勿在每次 mount 重复 register；`register()` 返回 `SlotHandle`，卸载须 dispose。
2. `SlotRegistration` 只含 JSON 元数据，`render` 函数由同插件工厂产出；`revision` 未变时不重复注册，避免无关插件重挂载。
3. 底座降级/卸载撤回贡献，候选替换失败保留旧插槽；`replaceExtension` 单次原子替换，不留空帧。
4. `ExtensionSlotErrorBoundary` 隔离单扩展异常；同进程 React/DOM 边界不等于第三方权限沙箱。
5. Clean-Room 合成类型，严禁 AGPL 代码；禁用第二套插槽或手写扩展清单；单测须显式清理单例。
6. 无自有 Figma 节点，视觉遵循 `docs/FIGMA-SYNC.md` Token 单向链。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-013-connectors.md`；ADR-028/030/031/039；`docs/changes/2026-11-11-plugin-kernel-a1/spec.md`；`extensionTypes.ts`。Figma：`https://www.figma.com/design/ZiadpErDoFweCjG3uHjkM3/KK-Studio?node-id=91-2`。
