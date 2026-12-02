# 统一网关核心验证记录

- 日期：2026-11-19（修正 `independent-review-1092ef39.md` 全部 F1–F8 缺陷并同步至新版 `D:/KK Design` 与 `KK-Studio-2.0`）
- 状态：`PARTIAL`（离线契约、路由策略、协议分流、外围自愈与按需学习管线已实现并通过全部 16 项独立对抗探针 + 286 项单测与静态门禁；真实 Provider、Windows 安装端、真实 DPAPI 与浏览器登录待后续分片联调）
- 工作树：`D:/kk-studio/.worktrees/TASK-AI-GATEWAY-001-unified-core`（分支 `feat/TASK-AI-GATEWAY-001-unified-core`，已基于 `a92178f0f07343a2be441850080ff36d630b596a` 变基）
- 主仓基线：`a92178f0f07343a2be441850080ff36d630b596a`（`TASK-CROSSPLATFORM-ROUTE-SINGLE-SOURCE-20261117` 已合入 `main`、关闭关单、回收工作树并释放 `app-shell` 锁；并同步进入主力开发目录 `D:/KK Design`）
- 认领任务：`TASK-AI-GATEWAY-001`（`ai-gateway`）与 `TASK-MODEL-ROUTE-POLICY-20261117`（`models`），均由 `Antigravity` 持有。

## 已完成实现与交付物

1. **核心模块（严格落在 `ai-gateway` 与 `models` 边界内，零跨切片越界，纯 TS 同构无 `node:*` / 第三方依赖）**：
   - `src/features/ai-gateway/routePlan.ts`：`LogicalChannelKind`、`CapabilitySource`、`ModelRouteReason`、`ModelFallbackPolicy`、`canScheduleLogicalChannel`（强制 CLI/Web 一阶段 `direct-only` 与三态就绪校验）、`toPublicRoutePlan`（去敏）、`clampPromptCacheKey`（64 字安全钳位）、`TransportCapabilityTracker`（按 `(provider, model, channelKind, capabilityRevision)` 分域 WS→HTTP 回退与 connection `draining`）、`StageTrace`。
   - `src/features/ai-gateway/protocolResilience.ts`：`buildResponsesTransportPayload`（HTTP 完整历史 vs WS `previous_response_id` 续接 + 配对 `function_call_output` + 抑制重复 `developer` + 漂移回退）、`extractVerifiedFinalResponseId`、`ForeignReasoningSanitizer`（跨供应商两步剥离 + `foreign_compaction_dropped` + 24h 分域签名缓存）、`ConfigOwnershipLedgerManager`（字段所有权 + `user_drift_preserved` + 断连回滚预览）、`GatewayToolSafetyGuard`（`length` 截断拦截、SHA-256 审批指纹、`commitIntent` 双重 replay policy、3 次重复失败熔断、Gemini/Anthropic 方言 Schema 清洗与纠错摘要）、`isWithinNormalizedDataRoot` & `runReversibleStop`。
   - `src/features/ai-gateway/channels/registry.ts`、`channels/chatStream.ts`、`accountPool.ts`、`scheduler.ts`、`liveAccounts.ts`、`index.ts`：三修订号递增、`Stream Peek`（心跳与首有意义事件前失败可换道，首块后禁止重连）、`AccountPool.peekCandidates` 与作用域 429 冷却（`(account, channel, model)`）、`Scheduler.previewRoutePlan`（严格零副作用）、`STALE_ROUTE_PLAN` 阻断、`fallbackPolicy` 显式降级、传输失败/WS 426/取消不惩罚账号健康。
   - `src/features/models/capabilityAggregation.ts` & `src/features/models/index.ts`：修复 `resolveAutoRoutingChannel` 禁止显式指定模型静默扩搜替换，新增四层模型身份、原因感知虚拟模型路由、`NO_CAPABLE_CHANNEL`、`resolveEffectiveContextWindow`（用户配置 > 100% 官方保守最小 > 中转隔离）与 `resolveThinkingVariant`。
2. **按需上游学习管线**：
   - `config/gateway-reference-sources.json`、`scripts/gateway-reference-monitor.mjs`、`package.json`（`npm run gateway:learn`）：支持 `--check`、`--advance`、`--fetch`、`--repo`、`--output`、`watchPaths` 过滤、锁定 `refs/heads/research` SHA 校验，原子写入报告后再按方案 A 逐仓 CAS 更新 `refs/heads/monitor-baseline`。
3. **测试与联合推进产出**：
   - `tests/unit/unifiedGatewayModelRouting.test.ts`
   - `tests/unit/unifiedGatewayRoutePlanAndResilience.test.ts`
   - `tests/unit/gatewayReferenceMonitor.test.ts`
   - `D:/kk-studio/output/gateway-learning-20261118/report.{md,json}`
   - `D:/kk-studio/output/gateway-learning-20261118/UNIFIED-BATTLEFRONT-PLAN-AND-PROMPTS.md`

## 本轮最终代码后实测结果（Node v24.20.0 · F1–F8 修复后复验）

- `npm run typecheck` -> exit 0
- `npx eslint src/features/ai-gateway src/features/models scripts/gateway-reference-monitor.mjs tests/unit/unifiedGateway*.test.ts tests/unit/gatewayReferenceMonitor.test.ts tests/unit/accountPoolFailover.test.ts tests/unit/aiGatewaySharedPool.test.ts --max-warnings 0` -> exit 0（0 errors, 0 warnings）
- `npm run health:check` -> 对本轮全部新增/修改文件 **0** 新增违规（exit 0）
- `npm run footguns:check` -> 1259 文件 **0** 发现（exit 0）
- `npm run rules:check` -> 41 rule IDs, 0 violations（exit 0）
- `npm run markdown:check` -> 174 active files, 0 violations（exit 0）
- `npm run index:check` -> 47 ADR files, 0 violations（exit 0）
- `npm run doc:commands:check` -> 235 active Markdown files, 0 violations（exit 0）
- `git diff --check` -> exit 0
- `Codex-Independent-Reviewer` 原始 16 项对抗边界探针（`independent-probes.test.mjs`，对应 F1–F8）-> **16 passed, 0 failed**
- 单元与回归测试（`unifiedGatewayModelRouting.test.ts`、`unifiedGatewayRoutePlanAndResilience.test.ts`、`gatewayReferenceMonitor.test.ts`、`aiGateway*.test.ts`、`capabilityAggregation.test.ts`、`accountPoolFailover.test.ts`、`gatewayCooldownQueue.test.ts`、`model*.test.ts`）-> **286 passed, 0 failed**
- `npm run gateway:learn -- --check --repo CodexPlusPlus --output D:/kk-studio/output/gateway-learning-20261118` -> exit 0（识别 `research` `7abbcf27` 到 `monitor-baseline` `70fb845e` 共 45 个受监视文件变更，`research` ref 与基线均零篡改）
- `node scripts/governance/kk-task.mjs doctor` -> `issues: []`（exit 0）

## 保留边界（真实产物未演进为 DONE/REAL）

- 全部测试均基于离线 mock/fixture 适配器、临时裸仓与内存中转对象，未发起真实付费 Provider HTTP/WS 请求，未联调真实 CLI 登录、真实浏览器 OAuth、真实 Windows DPAPI 宿主、Tauri 安装版多开进程或本机物理显卡 ComfyUI。
- `generation-server`、`providers`、`agent` 与 `app-shell` 的跨切片接线与 UI 对齐已拆分写入 `D:/kk-studio/output/gateway-learning-20261118/UNIFIED-BATTLEFRONT-PLAN-AND-PROMPTS.md`，按并行波次派发后续 Agent 实施。
- `FEAT-038`、`TASK-AI-GATEWAY-001` 与 `TASK-MODEL-ROUTE-POLICY-20261117` 按规范等待独立审查（不自审、不擅自合入 `main`）。

## 2026-11-27 现场验收补证

源码 `9976efc480a336e9d9b44021adbe205155f43c97`。实际执行核心调度器的入口，测试适配器负责计数。完整网关和外部适配器接线沿用原 PARTIAL 边界。独立运行日志 SHA-256 为 `516e90e383d7731d5da6465d75662d6b64329b85c3208b64d654e6db10228d17`。

[本轮场景与附件](acceptance/round-1.json)。
