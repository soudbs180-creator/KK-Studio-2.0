# Token 用量账本与统计摘要（module: usage）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module usage`

## 定位

记录与聚合本地模型请求的 Token 消耗、延迟、成功/失败状态及可选外部成本字段，提供按日汇总、按模型拆分与 KPI 指标查询。

## 对外接口

- 存储与读写（`tokenUsageStore.ts`）：`TOKEN_USAGE_STORAGE_KEY`（`"kk:token-usage-records"`）、`getUsageRecords`、`saveUsageRecords`、`clearUsageRecords`、`recordUsage`。
- 统计聚合：`getDailySummaries`、`getModelBreakdown`、`getUsageKpis`、`seedSampleUsageIfEmpty`。
- 类型导出：`TokenUsageRecord`、`DailyUsageSummary`、`UsageKpis`。

## 依赖

- 零外部源码依赖（纯 TypeScript，内置内存回退 Map + `localStorage` 读写）。

## 当前状态

- 2026-11-06：已接入 `PlansSettings.tsx`、`ProfileUsagePage.tsx`、`ProfileUsageCards.tsx`、`ProfileUsageCharts.tsx`；真实计费与云端平台额度本身（FEAT-018）仍为 `PROTOTYPE`。
- 2026-11-11：模块卡初始化。

## 决策与坑

- Token 用量 ≠ 真实价格（核心红线）：严禁根据 Token 数量自行伪造或推算 `costUsd`；仅当上游明确返回 `costReceipt` / 精确费用时才允许记录费用，未取得报价保持未知。
- 示例数据边界：`seedSampleUsageIfEmpty` 仅可用于明确标注的演示/预览视图，不得把示例数据当成真实历史扣费账单展示。
- 无状态污染兼容：在无 DOM/Node 单测环境中通过 `inMemoryStore` 兜底，修改持久化逻辑时需保持双环境可用。

## 参考

- 关联功能卡：`docs/features/feat-018-credits.md`、`docs/features/feat-031-unified-task-state.md`
- UI 消费方：`src/components/settings/ProfileUsagePage.tsx`、`src/components/settings/PlansSettings.tsx`
