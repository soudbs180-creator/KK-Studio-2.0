---
parent: TASK-AI-GATEWAY-001
---

# 统一网关核心与全场景实施计划

1. `BLOCKED`：等待 `TASK-CROSSPLATFORM-ROUTE-SINGLE-SOURCE-20261117` 按正常流程合入并释放 `app-shell`（kernel）锁；随后认领 `TASK-AI-GATEWAY-001`（`ai-gateway`）与 `TASK-MODEL-ROUTE-POLICY-20261117`（`models`）及对应切片任务。
2. **Batch 1（P0 · 模型与路由纯度）**：
   - 先编写 T1–T4 失败测试（`capabilityAggregation.test.ts`、`gatewayRoutePlan.test.ts`）观察 RED；
   - 实现四层模型身份、原因感知虚拟模型路由、`ModelFallbackPolicy`、封堵 `resolveAutoRoutingChannel` 与 `liveAccounts.ts` 静默换模；
   - 实现 `ChannelRegistry` revision、候选五态分类、零副作用 `previewRoutePlan()` 与 `dispatch` stale plan 拒绝，观察转 GREEN。
3. **Batch 2（P0 · WS/HTTP 分流、Stream Peek、Scoped Cooldown 与真实终态）**：
   - 先编写 T5–T8、T12 失败测试（`gatewayHealthAndStreamPeek.test.ts`、`responsesTransportAndFinalId.test.ts`）观察 RED；
   - 实现首包预读（识别 HTTP 200 假成功流与心跳隔离）、`canFailover / shouldPenalizeAccount / CooldownScope` 三分离、`requestId+attemptId+accountRef` 三重关联；
   - 复用 `gatewayTranslate.ts` 与 `textProtocolEvents.ts`，实现 Responses HTTP/WS 分流、WS→HTTP 分域回退与 draining、真实 `final_response_id` 终态门禁，观察转 GREEN。
4. **Batch 3（P1 · 官方原生窗口、异源推理自愈、五类渠道与工具安全全家桶）**：
   - 先编写 T9、T13、T14 及五类渠道边界/Ownership 失败测试观察 RED；
   - 实现官方原生上下文窗口隔离与变体档位校准（`modelContextWindow.ts` / `modelCatalogRepository.ts`）；
   - 实现跨供应商 `foreignReasoningSanitizer.ts`、`cli_backend / web_session` direct-only 守卫与 CLI Ownership Ledger（含断开预览）；
   - 实现 `length` 截断拦截、`commitIntent`、审批指纹、连续同参失败熔断、BM25 按需工具检索、Schema 方言清洗与校验自愈、以及 `StageTrace`，观察转 GREEN。
5. **Batch 4（P1 · 用户告知触发的按需学习管线）**：
   - 先编写 T10、T11 失败测试（`gatewayReferenceMonitor.test.ts`）观察 RED；
   - 实现 `config/gateway-reference-sources.json`、`scripts/gateway-reference-monitor.mjs`（含 `watchPaths` 过滤、重复能力跳过表、原子写报告、方案 A 逐仓原子 CAS 推进 `monitor-baseline`）与 `package.json` 脚本，观察转 GREEN；取消或停用任何后台定时轮询依赖。
6. **Batch 5（P2 · CLI / Desktop 多开数据根隔离与停止回滚）**：
   - 先编写 T15 失败测试（`desktopAgentLifecycle.test.ts` + Rust 单测）观察 RED；
   - 实现 `stop()` 失败状态回滚与 Rust 规范化数据根包含校验，观察转 GREEN。
7. **收尾与独立审查**：同步更新 `MODULE.md`、`FEAT-038`、`ADR-046` 与 `verification.md`，跑通全量门禁后提交 `submit` 进入独立 SHA 审查；真实付费 Provider、Desktop 安装包与真实 CLI/Web 会话另列未验。
