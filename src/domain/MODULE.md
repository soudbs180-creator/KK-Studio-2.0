# 领域纯核心（module: domain）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module domain`

## 定位（≤3 行）

纯领域层，无统一 `index.ts`，按文件直接导入。承载画布图/历史/原子操作、创作快照、供应商连接状态、配置工具、网关翻译、路由分组、隐私掩码、分镜光学等纯函数与 zod schema。

## 对外接口（index.ts 导出的核心符号与职责）

无 `index.ts` 桶文件；每个 `src/domain/*.ts` 即出口。核心：

- 画布：`canvasGraph.ts`、`canvasItems.ts`、`canvasOperations.ts`、`canvasOperationReducer.ts`、`canvasHistory.ts`、`canvasViewport.ts`。
- 创作/快照：`creationTypes.ts`、`creationSnapshotCodec.ts`、`creationRecovery.ts`、`stagePlan.ts`、`superagent/engine.ts`。
- KVIS 纯领域引擎：`visualPlanCompiler.ts`、`visualReviewEngine.ts`、`visualEvolution.ts`、`visualContextAssembler.ts`。
- 连接与配置：`providerConnections.ts`（`connectionState` / `verificationStatus` / `isConnectionReady`）、`configTools.ts`（`configToolNames`、`ConfigToolName`、`configConnectionFields`、`assertConfigPayloadSafe`、`parseConfigToolInput`、`safeConfigToolResult`）。
- 网关/路由/隐私：`gatewayTranslate.ts`（`toWireBody` / `fromWireEvent` / `CanonicalRequest`）、`routingGroups.ts`（`rankAccounts` / `routeIntent`）、`privacyMask.ts`（`PrivacyMask`）、`gatewayCooldown.ts`。
- 浏览器契约：`browserContracts.ts`、`browserSession.ts`、`browserProviderCatalog.ts`。

## 依赖（仅列消费的契约、Port、事件或能力）

仅 `src/domain/` 内部与 zod。R6/domain 禁止 → `src/(非 domain)`；R6/frameworks 禁止 React/Tauri；R6/node 禁止 Node 核心模块。不消费 features / integrations / components。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- 2026-11-07 `04278bfb`：R1–R8 架构违规归零、接线孤儿模块。
- 2026-11-06 `96797c6c`：Figma 现行来源同步 + 组件三层 Token 化门禁全绿。
- 2026-11-09 `0469a819`：PR84 快进同步快照。
- FEAT-001 为 REAL，其余关联卡片（003/022/025/030/031/043/044 等）多为 PARTIAL。
- KVIS 计划编译已校验依赖、审批和执行参数。双轨审核按计划规则收集证据，缺证据交人工。视觉协调器和桌面入口待接线。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. 纯核心不得引入 IO、存储、网络、React/Tauri 或 Node 内建；依赖反转靠注入 Port，不靠 import。
2. 连接状态词表固定 `available/unavailable/connected+verification/unhealthy/exhausted/cooldown/cancelled/unknown`；不用布尔 `connected`，未验证或未重探测一律 `unknown`。
3. 配置写操作必须走 `kk_config_propose → apply → rollback`；凭据只存 `credentialRef`，`assertConfigPayloadSafe` 是入参红线。
4. `configConnectionFields` 是连接字段唯一真值，不另建第二套连接表。
5. ADR-022：项目内普通聊天与快照 v3 不可降级迁移；每个 chat 保存主 Agent 选择、新聊天默认 Codex、切换保留输入不发送。
6. 统一任务态 9 态（queued/running/unknown/partial/succeeded/failed/cancelled/offline/interrupted）；`unknown` 必须核对受理，不得重复提交。
7. 成本估算不是实际扣费，fixture 回执不得投影成账单金额；冲突报价与 token 冒充价格必须拒绝。
8. 画布操作是严格原子操作集；导入拒绝冲突身份与越界边，PNG 用真实存档图片渲染。
9. R6/domain 单向：features 可依赖 domain，domain 不可反向依赖 features。
10. 纯函数测试只证明纯行为；真实 Provider、设备、原生持久化与发布验收另列，不得据此宣称 REAL。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-001-canvas-workbench.md`、`feat-022-settings.md`、`feat-025-demo-media.md`、`feat-030-agent-orchestration.md`、`feat-031-unified-task-state.md`、`feat-043-advanced-canvas.md`；ADR-022 / ADR-026 / ADR-027 / ADR-029 / ADR-030 / ADR-037；`docs/agent-backends.md`；`config/architecture-rules.cjs`（R6）。纯逻辑层，无 Figma 节点。
