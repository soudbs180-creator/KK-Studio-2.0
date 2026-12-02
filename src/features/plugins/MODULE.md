# 画布插件运行时与加载器（module: plugins）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module plugins`

## 定位

负责画布扩展插件（如 html/markdown/sticky-note/svg 内置插件与外部插件包）的节点类型注册、状态存储、ESM/沙箱加载、权限端口及受限 RPC 桥。

## 对外接口

- 节点与状态注册（`nodeRegistry.ts`、`pluginStore.ts`）：`registerPluginNodes`、`listPluginNodeDefinitions`、`subscribePluginNodes`、`pluginSafeStorage`、`createPluginStore`、`pluginStore`。
- 加载器与运行时桥（`pluginLoader.ts`、`pluginRuntime.ts`、`pluginTypes.ts`）：`createPluginLoader`、`pluginLoader`、`setPluginRuntime`、`injectPluginCss`、`readPluginTheme`、`CanvasPlugin`、`PluginNodeContext`。
- 沙箱与包验证（未直接经 `index.ts` 全量开放）：`verifyPluginPackage`（`pluginPackage.ts`）、`createPackagePlugin`（`pluginPackageRuntime.ts`）、`createPluginPermissionPort`（`pluginPermissions.ts`）、`mountPluginSandbox`（`pluginSandbox.ts`）、`createPluginRpc`（`pluginRpc.ts`）。

## 依赖

- 底座：`packages/creation-contracts`（`pluginManifestSchema`、`PermissionPort`、`PLUGIN_*` 限制常量）、`src/runtime/{appInfo,logger}`。
- 兄弟切片与平台：`../agent/index.ts`、`@tauri-apps/api/core`、`react`。

## 当前状态

- 插件节点有正文且被选中时，公共工具栏承载插件声明的编辑与预览操作，以及喜欢、标签和移除操作。缺失插件保留公共操作。

- 2026-10-09：FEAT-013 处于 `PARTIAL`；四种内置插件已在固定 1421、Web 生产与 fresh Tauri 验证创建/编辑/离线渲染/持久化恢复。
- P5 沙箱（`pluginPackageRuntime`）目前仅作实验性 Web T1，默认禁用；连接器目录与远程 Desktop 插件尚未接线。
- 2026-11-11：模块卡初始化；后续将与 A1 宿主业务插件架构严格区分「业务模块插件」与「第三方画布扩展插件」。

## 决策与坑

- 实验沙箱开关门禁：`createPackagePlugin` 默认 `enabled=false` 拒绝执行第三方代码，且目前仅允许贡献画布节点（capabilities/adapters/skills 尚报错拦截），严禁擅自开启生产默认加载。
- Iframe 沙箱与 CSP 边界：`pluginSandbox.ts` 外层可信 frame 将不可信内部 frame 导航钉死到 `blob:` 且 `frame-src 'none'`，RPC 单包体积与超时受 `PLUGIN_RPC_MAX_BYTES`/`TIMEOUT_MS` 限制。
- 双重持久化区分：`pluginStore` 存安装状态到 `localStorage`（键 `canvas-plugins`），插件画布节点实例数据随项目快照保存；坏数据需保留主备保护。
- 原型上游真源：`pluginTypes.ts` 对齐 `vendor/canvas-plugins/sdk/src/types.ts`，修改公共签名需保持上游镜像兼容。

## 参考

- 功能卡：`docs/features/feat-013-connectors.md`
- 架构决策：`docs/architecture/adr/ADR-031-plugin-permissions-and-sandbox.md`
- 宿主渲染：`src/components/nodes/PluginNode.tsx`、`src/components/settings/PluginManagerSettings.tsx`
