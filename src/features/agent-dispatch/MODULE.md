# Agent 调度器（module: agent-dispatch）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module agent-dispatch`

## 定位

纯逻辑、表驱动 Agent 派工层：按能力/健康/额度/冷却筛选候选，做优先级/成本排序、预算闸门与失败回退链。零网络调用，时间源可注入。

## 对外接口

`index.ts` 提供 Dispatcher、AgentRegistry、派工类型及 TeamMode 的公开入口。

- `agentRegistry.ts`：`AgentRegistry`、`createAgentRegistry`、`sanitizeCandidate`、`isCandidateAvailable`、`filterCandidates`（含 default export）。
- `dispatcher.ts`：`Dispatcher` / `createDispatcher`、`selectCandidate` / `handleDispatchFallback`、`COST_TIER_RANK`、`isMediaCapability`、`filterEligibleCandidates`、`sortCandidates`、`explainNoCandidates`、`formatFallbackNotification`。
- `budgetGate.ts`：`evaluateBudgetGate`、`requireBudgetConfirm`、`shouldAllow`、`COST_TIER_ESTIMATE`、`estimateCostFromTier`、`resolveRemaining`；类型 `BudgetClass`、`BudgetSnapshot`、`BudgetGateDecision`。
- `quotaSignals.ts`：`classifyQuotaSignal`、`sanitizeSecrets`、`markExhausted` / `clearExhausted`、`applyCooldown` / `applyQuotaSignal`、`shouldSkipCandidate`、`adaptToChannelHealthTracker`；默认冷却 60s / 6h / 30s。
- `dispatchTypes.ts`：`TeamMode` / `AgentKind` / `AgentRoleHint` / `CostTier` / `HealthStatus` / `QuotaState` / `DispatchCandidate` / `QuotaSignal` / `SkipReason`。

## 依赖

依赖 `src/domain/agentSignalPipeline.ts` 的纯契约，通过 `HealthTrackerLike` 适配健康追踪。

## 当前状态

- 7A-3：额度失败走语义管道，注册表内的 Journal 幂等写入。

- 2026-11-11 `f62c7b4e`：R2 格式归零；2026-11-09 `0469a819`：PR84 快进快照。
- `docs/agent-dispatch.md` 明确为「说明书先行」：调度办法正在落地建设中，几个小零件还在做，不代表此刻已全部上线。
- 7C：应用的本机文本团队使用既有候选筛选、预算闸门和额度 Journal；工单依赖及人工裁决由 Agent 委派层处理。
- FEAT-030「Agent 编排与画布交付契约」为 PARTIAL，关联 `docs/agent-backends.md` 的 L1 主 Agent 选型。

## 决策与坑

1. 六步固定：Filter（能力/health≠down/未耗尽/冷却到期）→ Sort → Budget → Fallback → NoCandidate → 纯函数。
2. 主 Agent 不直接生图/生视频（`isMediaCapability` 拦截），只规划、收摘要。
3. 排序键固定：priorityBias → 剩余额度 → costTier → 探测延迟 → id 稳定兜底；硬件自适应调度延后 Phase 2。
4. 付费派工必须过 `evaluateBudgetGate`；超预算或预算为零须 L2 人工确认，不得自动放行。
5. 失败/429 由 `classifyQuotaSignal` 归一化并登记后轮换候选；通知文案非阻塞。
6. 无候选返回结构化解释（缺凭据、建议换模型等），不得抛异常。
7. `sanitizeSecrets` 深 scrub：密钥/Token 不进返回值、日志或回退通知。
8. 冷却默认：限流 60s / 耗尽 6h / 服务端错误 30s；`resetAt` 到期才可复活。
9. 本层零网络/零 IO、时间源可注入；判定须可用纯单测覆盖。
10. 接线前不得对外宣称调度已生效；状态变化以任务表流水为准，不写进本卡。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-030-agent-orchestration.md`；`docs/agent-dispatch.md`、`docs/agent-backends.md`；ADR-026 / ADR-028 / ADR-030；`output/dispatch-board-20261109/board.md`（Task 1.11 / 1.12 来源）。纯逻辑层，无 Figma 节点。
