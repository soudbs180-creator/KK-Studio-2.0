parent: TASK-AI-GATEWAY-001

# ADR-046：统一网关 RoutePlan、全场景协议自愈与按需学习边界

- 状态：Accepted（核心离线部分已于 `ai-gateway` / `models` 落地实现并待复审；跨切片与真实环境仍为 `PARTIAL`）
- 日期：2026-11-17（2026-11-19 状态与 F1-F8 修复同步）

## 决策

1. **统一底座不另造轮子**：复用既有 `ai-gateway`（`Scheduler / AccountPool / StandardDualStickinessManager / GatewayLeasePool / transpiler / textProtocolEvents`）与 `generation-server`（SQLite 持久任务/租约/额度结算），不新建平行调度器或引入 Redis。
2. **四层模型身份与无副作用规划**：引入零副作用 `GatewayRoutePlan` 预览与 `registryRevision / catalogRevision / capabilityRevision` 派发重校验；引入 `WarmReady / WarmAvailable / StandbyReady / Busy / Cooling` 五态候选分类；指定模型只能在同 `canonicalModel` 或用户显式 `ModelFallbackPolicy` 内路由，禁止以同 `operation` 任意模型静默替代；支持原因感知虚拟模型路由（`user / continuation / retry / subagent`）与 Prompt Cache Key 对齐。
3. **五类渠道与安全隔离**：`official_api` 与 `relay_api` 支持 `direct / pooled`；`cli_backend`（需 `installed / authenticated / runtimeReady` 校验与配置 Ownership Ledger）和 `web_session`（`user_oauth_local` 禁入 managed pool，过期即冻结）在完成契约验证前强制 `direct-only`；`local` 与云端隔离。官方原生上下文窗口仅在 100% 官方候选取保守最小值时生效，中转与混合候选绝不串用。
4. **全场景协议韧性与工具安全**：采用 `Stream Peek` 识别 HTTP 200 假成功流与心跳隔离；区分传输故障、客户端取消与账号健康处罚（传输失败不扣健康），冷却按 `account + channel + model` 作用域并完整尊重厂商 `Retry-After`；Responses HTTP/WS 分流在有效亲和下保留 `previous_response_id` 与工具输出、不重插 `developer`，不支持 WS 时按 `provider + model + channelKind + capabilityRevision` 分域快速切 HTTP 并 `draining` 在途连接（不采用 30 分钟全局冷却），仅在完整终态 + usage 完整后记录真实 `final_response_id`；支持跨供应商异源 `encrypted_content` 分批自愈；工具侧落地 `length` 截断拦截、`commitIntent`、审批指纹、Schema 方言清洗与 `StageTrace`。
5. **用户触发的按需学习管线与许可证合规**：不运行后台定时监控，改为由用户告知更新后按需执行本地学习脚本（`gateway:learn` / `scripts/gateway-reference-monitor.mjs`），经 `watchPaths` 过滤噪音与先写报告后推进的**逐仓原子 CAS（方案 A）**更新 `monitor-baseline`（`research` ref 永不变）。AGPL-3.0（`CodexPlusPlus`）、CC BY-NC（`AIStudioToAPI`）、CC BY-NC-SA（`Antigravity-Manager`）与 Open WebUI 仅做 Clean-room 机制参考，零受限代码复制。

## 影响与回退

新增 `GatewayRoutePlan`、`ModelFallbackPolicy`、`TransportCapabilityTracker`、异源推理自愈器、工具安全守卫与学习脚本均为可插拔增量，保持对既有调用、存储键、系统凭据和持久 schema 的向后兼容；公开投影剔除 `credentialRef`、`baseUrl` 与敏感正文。回退可单独剥离新增扩展而保留原网关基线。真实付费 Provider、Desktop/CLI 运行时仍需单独实测验收，不因规格或离线单测而升级成熟度。
