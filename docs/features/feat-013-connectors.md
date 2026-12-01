# 连接器目录（FEAT-013）

- 状态：PARTIAL
- 领域：intelligence
- 最近更新：2026-10-09
- 关联任务：TASK-UI-005、TASK-CAP-001、TASK-MINIMAX-001、PLUGIN-DESKTOP-001、TASK-PLUGIN-DEV-001、TASK-PLUGIN-RECOVERY-001、TASK-PLUGIN-MARKDOWN-001、TASK-DESKTOP-FLUSH-001

## 用户可见入口

- Desktop 扩展页的「插件」内可查看已安装插件和插件工具服务目录。自定义插件打开设置中的插件管理，目录的连接设置打开 MCP 服务详情。
- 画布“添加节点”菜单新增「插件」分组：html / markdown / sticky-note / svg 内置插件默认启用。

## 代码位置

- 插件工具服务目录：`src/components/ConnectorCatalog.tsx`（静态 `CONNECTORS` 清单，连接状态在设置中的 MCP 服务详情查看）
- 画布插件系统（已接入，vendor/canvas-plugins 移植）：
  - `src/features/plugins/`（pluginTypes/pluginRuntime/nodeRegistry/pluginStore/pluginLoader）
  - 渲染：`src/components/nodes/PluginNode.tsx`、`src/styles/plugin-nodes.css`
  - 设置管理：`src/components/settings/PluginManagerSettings.tsx`（URL 安装/更新/启停/卸载）
  - 画布模型：`src/domain/canvasItems.ts`（plugin 负载）、`src/domain/canvasGraph.ts`（插件尺寸）
  - Agent 快照/操作：`src/features/agent/agentCanvas.ts`（插件节点翻译）

## 测试与证据

- `tests/unit/pluginLoader.test.ts`（11 项：安装/启停/卸载/本地发现/更新/无效导出/清理，以及远程地址、重定向和旧缓存拒绝）
- `tests/browser/plugins.spec.ts`（添加菜单 → 创建 SVG 插件节点 → plugin 变体渲染）

- 当前回归：`tests/development/plugins.mjs`、`tests/browser/plugin-recovery.spec.ts`、`tests/desktop/plugin-recovery.mjs` 及恢复/JSX/关闭单元。447浏览器、原生8步和邻接TaskHost11/上方动作13实际通过；完整来源与原始失败见[本轮证据](../changes/2026-10-09-plugin-development/verification.md)。

## 当前能力

- Web production preview 中，插件 SDK 契约、注册表、启停 store、HTTPS URL 安装/更新/卸载和内置节点渲染已通过本地测试；第三方插件以应用页面权限执行，应只安装可信来源。
- Web 与 Desktop 的内置插件随应用启动自动发现并默认启用（可在设置 › 插件中停用/卸载）。Desktop 随包插件现从同源 `/plugins/*.js` 模块路径加载，fresh Tauri 已验证发现、添加、渲染、停用和恢复；严格 CSP 未加入 `blob:`。
- 连接器目录页与插件系统尚未合并（UI 形态差异）。

## 差距与后端化

- 开发 public-import、静态 JSX、插件快照字段遗漏、Markdown 外部代码和立即关闭丢失的失败项已实际修复，原始 FAIL 保留。固定1421与Web生产四插件真实正文编辑/恢复通过，fresh Tauri立即关闭、真实IO失败留窗/重试和坏主备保护通过；见[本轮验收](../changes/2026-10-09-plugin-development/verification.md)。其余统一入口与真实能力缺口继续由开放任务承接。
- 将连接器目录页与插件系统合并为统一“连接器/插件”入口。
- 插件 `ctx.ai` 生成能力走本项目资产管线（result 入画布），generateText 提示走对话面板。
- 远程插件仍以应用权限运行，仅允许不含凭据/片段的 HTTPS 地址且禁止自动重定向；本轮不承诺远程代码在 Desktop 中执行。
- 连接器目录页与插件系统尚未合并；插件 `ctx.ai` 真实资产管线和统一入口仍是后续工作。

## TASK-UI-005 更新

首页与图片对话的插件菜单读取实际启用插件；管理入口定位 settings/plugins，MCP 工具单独管理。连接器目录原有 Prototype 与画布插件不是相同实现。 见 [核对与验证](../changes/2026-09-22-ui-feature-parity/verification.md)。

2026-10-29 plugins公开入口进行中；[TASK-MOD-P4-PLUGINS验证](../changes/2026-10-29-p4-plugins/verification.md)。既有产品成熟度不因架构重构自动升级。

2026-10-29 插件清单、权限与分级隔离进行中；[TASK-MOD-P5验证](../changes/2026-10-29-p5-plugin-permissions/verification.md)。既有产品成熟度不因架构重构自动升级。

P5当前边界：新包清单、完整性与权限交集由宿主校验；Web T1仅实验验证，生产门默认关闭；旧JS/随包插件按legacy兼容并有宿主权限。授权界面、原生IPC/更多逃逸面与独审尚未完成，见[ADR-031](../architecture/adr/ADR-031-plugin-permissions-and-sandbox.md)。

候选作者契约：[kk-plugin.json定义](../../packages/creation-contracts/pluginManifest.ts)、[生成JSON Schema](../../packages/creation-contracts/plugin-manifest.schema.json)、[RPC真源](../../packages/creation-contracts/pluginRpcContract.ts)。新包apiVersion为1，未声明/未授权即无权限，宿主授予字段不能由guest消息代填；实验guest通过`KKPlugin.request`访问受限方法，T0/T2/T3和其他贡献当前明确不可用。
