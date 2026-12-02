# 统一网关核心与全场景融合实施规格

parent: TASK-AI-GATEWAY-001

- 日期：2026-11-17（2026-11-19 离线落地并完成独立复验缺陷清零）
- 状态：`PARTIAL`（`ai-gateway` 与 `models` 已由 `Antigravity` 认领并完成离线核心落地，待独立复审通过及真实 Provider / `generation-server` / `agent` / `providers` / `app-shell` 跨切片接线）
- 工作树：`D:/kk-studio/.worktrees/TASK-AI-GATEWAY-001-unified-core`
- 分支：`feat/TASK-AI-GATEWAY-001-unified-core`
- 基线：`a92178f0f07343a2be441850080ff36d630b596a`（`7D` 已合入 `main`，并同步新版 `D:/KK Design`）

## 1. 目标与三态能力边界

本规格在 KK 既有两套互补底座（`src/features/ai-gateway` 文本/短请求调度与 `src/features/generation-server` SQLite 持久任务/租约/结算）之上，联合 `src/features/models`、`src/features/providers`、`src/features/agent` 与 `src-tauri/src`，收敛出适应全场景的统一网关；**严禁新建平行 Scheduler、平行 AccountPool、Redis 或第二套持久任务系统。**

### 1.1 能力三态严格划分（严禁混淆）

1. **已存在的代码能力（FACT）**：
   - `ai-gateway`：已有 `ChannelRegistry`、`Scheduler`（direct/pooled、优先级分档、跨主通道/降级/冷却共享 `attempt.tried`、不可重试即止、首块后禁重试、取消不扣健康、finally 释放租约）、`AccountPool`、`CircuitBreaker`、`StandardDualStickinessManager`（滑动主缓存 + 固定上限不续期 fallback）、`GatewayLeasePool`、`errors.ts`（11 类分类、厂商 `cooldownMs` 不截断）、`transpiler/`（OpenAI ↔ Anthropic 请求/响应/流式互转）、`textProtocolEvents.ts`（Responses 序列号与 Anthropic 块闭环校验）。
   - `generation-server`：已有 `schema.sql`、`repository.ts`、`worker.ts`、`provider.ts`（SQLite `BEGIN IMMEDIATE`、幂等防重、先落库并 `credit_reservations(held)` 再回 202、持久 `lease_token` 与 30s 心跳、已知 `provider_job_id` 只轮询、同步未知进 `manual_review`、401/403 连接隔离、私有资产归档）。
   - `agent / providers / src-tauri`：已有 `agentLoop.ts`（`maxSteps` / `cost_limit` / `parked` 检查点）、`configAgent.ts`（`propose/diff/apply/rollback`）、`cli_runtime.rs`、`agent_runtime.rs`（`OwnedJob` + `desktop-owner.lock`）、`task_host_text.rs`（中断草稿与 `unknown` 终态）、`task_host_provider.rs`（Anthropic 分页防环）。
2. **仅设计规格（DESIGN ONLY · 尚未编码）**：
   - `docs/changes/2026-11-17-agent-infrastructure-research/` 研究报告与本交付包 `spec.md / plan.md / ADR-046`（产品源码改动为 0）。
3. **待编码实现的能力（TO IMPLEMENT · 本规格核心范围）**：
   - 下文 §2–§9 定义的全部 P0 / P1 / P2 能力。

### 1.2 允许修改范围（解锁认领后）

- 允许：`src/domain/{modelRoutingPolicy,modelContextWindow,gatewayTranslate,textProtocolEvents,foreignReasoningSanitizer,providerConnections,modelChannels}.ts`、`src/features/ai-gateway/**`、`src/features/models/{capabilityAggregation,index}.ts`、`src/integrations/providers/modelCatalogRepository.ts`、`src/features/providers/{configAgent,providerTargetRenderers}.ts`、`src/features/agent/{agentToolRuntime,toolRegistry,preInvocation,desktopAgentLifecycle}.ts`、`src/features/generation-server/{http,schema.sql,repository}.ts`、`src-tauri/src/{agent_runtime,cli_runtime,storage_paths}.rs`、`config/gateway-reference-sources.json`、`scripts/gateway-reference-monitor.mjs`、`package.json`、`tests/unit/**`、`MODULE.md`、`FEAT-038`、`ADR-046`。
- 排除：Redis/分布式代理；自动将上游 diff 合入产品；反检测、设备指纹伪造、验证码绕过或封禁规避；复制 AGPL-3.0 / CC BY-NC / CC BY-NC-SA / Open WebUI 受限代码；未经真实凭证验收即升级 `FEAT-038` 为 `REAL`。

## 2. 八大开源项目王牌能力融合矩阵

| 开源仓库（研究 SHA · 许可） | 精选王牌能力（剔除 KK 已有重复项） | 适应的复杂场景 | KK 落点 | 优先级 |
| :--- | :--- | :--- | :--- | :--- |
| **CodexPlusPlus**<br/>`7abbcf27..d85f3118` / `7bfcf7ef`<br/>(AGPL-3.0 · Clean-room) | 1. Responses HTTP/WS 分流（真实 `previous_response_id`、原样配对工具输出、不重插 `developer`）<br/>2. WS→HTTP 分域回退与 `draining`<br/>3. 验证终态后记录真实 `final_response_id`<br/>4. 官方原生上下文窗口隔离<br/>5. 异源加密推理/压缩块自愈（`foreign_reasoning`）<br/>6. 配置 Ownership Ledger + 断开预览<br/>7. CLI/Desktop 多开数据根隔离 | 官方/中转混用、WS 降级、跨供应商切换会话 400 自愈、外接 CLI 不误删用户配置、Windows 多开防误杀 | `gatewayTranslate.ts`、`scheduler.ts`、`modelContextWindow.ts`、`foreignReasoningSanitizer.ts`、`configAgent.ts`、`storage_paths.rs` | P0/P1/P2 |
| **Antigravity-Manager**<br/>`9b82fb7e`<br/>(CC BY-NC-SA · Clean-room) | 8. 首包预读（`Stream Peek`）识别 HTTP 200 假成功包与心跳隔离<br/>9. 全阶段耗时追踪（`StageTrace`，`finally` 保证）与 Thinking 变体校准 | 劣质中转假 200 限流/欠费流仍可换号；慢请求/用户取消黑盒排障；思考预算 vs 等级校准 | `chatStream.ts`、`scheduler.ts`、`modelCatalogRepository.ts` | P0/P1 |
| **AIStudio2API**<br/>`87284879`<br/>(MIT) | 10. 候选五态温度分类（`WarmReady/WarmAvailable/StandbyReady/Busy/Cooling`）与 `account+channel+model` 分域冷却 | 高并发多账号池平滑调度、区分 429 冷却与 503 暂忙并输出最早恢复时刻 | `accountPool.ts`、`cooldownQueue.ts`、`scheduler.ts` | P0/P1 |
| **pi**<br/>`4afe78de`<br/>(MIT) | 11. 原因感知虚拟模型路由（`user/continuation/retry/subagent`）+ Prompt Cache Key 对齐 + `length` 截断拦截 + Durable `commitIntent` | 多步骤工具续跑缓存亲和、崩溃恢复不重放非幂等工具、截断 JSON 不误触发工具 | `modelRoutingPolicy.ts`、`capabilityAggregation.ts`、`agentToolRuntime.ts` | P0/P1 |
| **AIstudioProxyAPI**<br/>`044c3db4`<br/>(Apache-2.0) | 12. Native/Emulated 工具执行模式单请求锁定与 MCP Schema 方言清洗 | 异构模型不支持原生 `tools` 或拒绝特定 JSON Schema 关键字时自动适配 | `gatewayTranslate.ts`、`agentToolRuntime.ts` | P1 |
| **open-webui**<br/>`b0e6098e`<br/>(Open WebUI · Clean-room) | 13. 精确调用审批指纹 + 同参数连续 2 次失败熔断 + 大工具集本地 BM25/CJK 按需检索 | 高危操作防参数漂移绕过、防死循环刷额度、百个 MCP 工具按需注入省 Token | `preInvocation.ts`、`toolRegistry.ts` | P1 |
| **MCP-SuperAssistant**<br/>`d1c905a5`<br/>(MIT) | 14. Schema-Aware 校验错误回传自愈 + 工具显式启停迁移保留 | 模型传错工具参数有界自修正；插件刷新升级不覆盖用户显式禁用的工具 | `agentToolRuntime.ts`、`toolRegistry.ts` | P1 |
| **AIStudioToAPI**<br/>`aa95e779`<br/>(CC BY-NC · Clean-room) | 15. `requestId + attemptId + accountRef` 三重关联与旧事件丢弃 + 连接排空 `draining` | 换号重试或断连恢复时，旧连接迟到流片段绝不污染新尝试 | `scheduler.ts`、`worker.ts` | P0/P1 |

## 3. 五类渠道统一模型与安全边界

统一逻辑渠道枚举 `LogicalChannelKind`：

| 逻辑渠道 | 底层映射 | 初期路由权限 | 认证与凭据约束 | 运行期硬边界 |
| :--- | :--- | :--- | :--- | :--- |
| `official_api` | `managed_api` / `user_byok` + `channel="official"` | `direct` / `pooled` | 官方 API Key / 官方 OAuth，仅存 `credentialRef` | 遵守官方速率头；100% 官方候选时可启用官方原生上下文窗口 |
| `relay_api` | `managed_api` / `user_byok` + `channel="relay"` | `direct` / `pooled` | 独立中转 Key（`credentialRef`） | 保留 `resolvedProviderModel` 与 `capabilitySource="relay_declared"`；未知额度固定 `unknown`；禁用官方大窗口 |
| `cli_backend` | `channel="cli"`（Codex/Gemini/CodeBuddy） | **第一阶段 `direct-only`** | 复用本机已登录 CLI，绝不导出其明文 token | 固定可执行文件与参数模板，禁任意 shell；调度前核验 `installed && authenticated==="verified" && runtimeReady`；外部配置走 Ownership Ledger + Disconnect Preview |
| `web_session` | `user_oauth_local` / `channel="oauth"` | **第一阶段 `direct-only`**（禁入 `managed pool`） | 优先官方 OAuth；必要会话凭据仅进系统凭据库 | 仅限用户主动授权且条款允许；单会话并发硬限 1；401/需验证即冻结并请求用户介入；严禁反检测/指纹伪造/验证码绕过 |
| `local` | `local_comfyui` / loopback 服务 | `direct` / 本地受控 `pooled` | 仅 loopback 允许 `authMode="none"` | 与云端账号池物理隔离，不与公网渠道混排 fallback |

## 4. 四层模型身份、原因感知虚拟模型路由与显式 `ModelFallbackPolicy`

```ts
export type CapabilitySource =
  | "user_declared"
  | "official_catalog"
  | "relay_declared"
  | "provider_discovered"
  | "static_fallback";

export type ModelRouteReason =
  | "user"
  | "continuation"
  | "retry"
  | "subagent"
  | "direct";

export interface ModelFallbackPolicy {
  readonly id: string;
  readonly allowedModels: readonly string[];
  readonly allowCrossChannelKind?: boolean; // 默认 false
}

export interface AutoRoutingResolution {
  readonly requestedModel?: string;
  readonly canonicalModel?: string;
  readonly resolvedProviderModel?: string;
  readonly isVirtualModel?: boolean;
  readonly routeReason?: ModelRouteReason;
  readonly capabilitySource: CapabilitySource;
  readonly catalogRevision: number;
  readonly capabilityRevision: number;
  readonly fallbackPolicyId?: string;
  readonly reason?: "NO_CAPABLE_CHANNEL";
}
```

规则：

1. 指定模型 `A` 时，仅查询同一 `canonicalModel` 的合格候选；无候选时仅按传入 `fallbackPolicy.allowedModels` 顺序降级，默认禁止跨隐私级别及隐式跨 `cli_backend / web_session / local` 互切。
2. **严禁**将指定模型无候选扩大为“所有声明相同 operation 的通道”或取通道第一个模型冒充 `A`（同步约束 `resolveAutoRoutingChannel` 与 `liveAccounts.ts` `textRoutePlan`）。无候选时返回结构化 `NO_CAPABLE_CHANNEL`（`submit = 0`）。
3. 虚拟模型（如 `"auto"`）需保留 `requestedModel: "auto"`，并根据 `routeReason` 路由至物理模型：当 `reason === "continuation"` 且上一轮物理模型仍健康时优先保持原物理模型并生成一致的 Prompt Cache Key；发送给 Adapter 时 `resolvedProviderModel` 必须为具体厂商模型。

## 5. 无副作用 `GatewayRoutePlan` 与候选五态分类

> 保留 `src/domain/gatewayCooldown.ts` 既有的 `RoutePlan` 接口不变，统一网关计划命名为 `GatewayRoutePlan`。

```ts
export type CandidateReadinessTier =
  | "warm_ready"
  | "warm_available"
  | "standby_ready"
  | "busy"
  | "cooling";

export type CandidateExclusionReason =
  | "CHANNEL_DISABLED"
  | "STATE_QUARANTINED"
  | "IN_COOLDOWN"
  | "CIRCUIT_OPEN"
  | "LEASE_BUSY"
  | "MODEL_UNMAPPED"
  | "OPERATION_UNSUPPORTED"
  | "DIRECT_ONLY_CHANNEL"
  | "PRIVACY_MISMATCH"
  | "RUNTIME_NOT_READY"
  | "TRANSPORT_UNSUPPORTED";

export interface GatewayRoutePlan {
  readonly schemaVersion: 1;
  readonly planId: string;
  readonly registryRevision: number;
  readonly catalogRevision: number;
  readonly capabilityRevision: number;
  readonly requestedModel: string;
  readonly operation: "generate" | "edit" | "chat";
  readonly routeMode: "direct" | "pooled";
  readonly directChannelId?: string;
  readonly fallbackPolicyId?: string;
  readonly routeDecision: {
    readonly selectedChannelId: string | null;
    readonly selectedTransport?: "http" | "websocket" | "cli_stdio" | "local_http";
    readonly readinessTier?: CandidateReadinessTier;
    readonly reason: string;
    readonly earliestRecoveryMs?: number;
    readonly allCoolingOrBusy?: "rate_limited" | "account_busy" | "none";
  };
  readonly candidates: ReadonlyArray<{
    readonly channelId: string;
    readonly channelKind: LogicalChannelKind;
    readonly canonicalModel: string;
    readonly resolvedProviderModel: string;
    readonly capabilitySource: CapabilitySource;
    readonly readinessTier: CandidateReadinessTier;
    readonly transport: "http" | "websocket" | "cli_stdio" | "local_http";
    readonly priority: number;
    readonly weight: number;
    readonly credentialRef?: string; // 公开投影时剔除
  }>;
  readonly excluded: ReadonlyArray<{
    readonly channelId: string;
    readonly reason: CandidateExclusionReason;
    readonly retryAfterMs?: number;
  }>;
}
```

规则：

1. `ChannelRegistry` 每次 `replace()` 递增 `registryRevision`（初值 1），同步追踪 `catalogRevision` 与 `capabilityRevision`。
2. `previewRoutePlan()` 为纯读取函数：**绝不**推进 rotation cursor、weight、随机数、sticky、lease、quota、`lastUsedAt` 或健康状态。
3. `dispatch()` 接收可选 `routePlan` 时，获取租约前必须校验 `registryRevision / catalogRevision / capabilityRevision / requestedModel / operation / routeMode / directChannelId`；任一不一致即抛出 `STALE_ROUTE_PLAN`（`submit = 0`）。
4. `GatewayRoutePlan` 公开投影禁止包含 `baseUrl`、`credentialRef`、秘密、请求正文或上游错误原文。

## 6. 调度、首包预读、健康解耦、双层租约与真实终态

1. **首包预读（Stream Peek）与失败阶段划分**：区分 `pre_connect`、`pre_first_byte`、`pre_first_meaningful_event`、`mid_stream`、`post_submit_uncertain`。`HTTP 200` 响应头或 SSE 心跳（`: ping` / 注释行）**不重置**首包超时，也**不**置为 `streamStarted = true`；若首帧即 JSON 错误包或流在无任何有效业务 delta 前异常关闭，仍可在未触发副作用前切换其他合格候选。
2. **决策三分离与 Scoped Cooldown**：将 `canFailover`、`shouldPenalizeAccount`、`cooldownScope("account_global" | "account_channel_model" | "transport_domain")` 解耦：
   - 传输能力失败（如 WS 握手 426）和客户端 `AbortSignal` 取消：**`shouldPenalizeAccount = false`**，不扣 `healthScore`、不计失败次数、不消耗账号轮换；
   - 单模型 429 冷却按 `account + channel + model` 作用域记录，**完整尊重厂商 `Retry-After`**（不被 30 分钟本地上限截断）；
   - 401/403/invalid_scope/project_disabled 触发整个连接/账号 `quarantined`；
   - `healthScore` 仅作同档位合格候选间软排序，绝不覆盖认证、配额、冷却或隐私硬条件；`vendorQuota` 未知时明确为 `"unknown"`（兼容旧字段 `null`）。
3. **三重身份关联与双层租约隔离**：每次物理尝试携带 `requestId + attemptId + accountRef` 并丢弃过期 attempt 迟到事件；`ai-gateway` 的 `GatewayLeasePool` 仅管本进程短请求 Submit 并发，SQLite `generation_outputs.lease_token` 专管持久作业，互不混用。
4. **真实终态（Truthful Outcome）**：`outcome` 严格取 `"succeeded" | "failed" | "cancelled" | "unknown" | "manual_review"`；禁止伪造正常终态。

## 7. CodexPlusPlus 增量（`7abbcf27..d85f3118` + `7bfcf7ef`）专项契约

（严格 Clean-room 独立实现，不复制任何 AGPL-3.0 源码）：

1. **P0 · Responses HTTP 与 WebSocket 分流**：HTTP 使用完整对话历史；WS 续接当且仅当命中同连接/同通道/同账号/同模型的有效 `previous_response_id` 时保留 `previous_response_id`，原样传递配对的 `function_call_output`（不转成助手文本、不误判为孤立输出），且不重复插入 `developer` 指令；扩展 `textProtocolEvents.ts` 允许合法工具输出配对。
2. **P0 · WS→HTTP 分域回退与连接 Draining**：上游拒绝 WS 升级（如第三方 Responses 中转不支持 WS）时，立即按 `provider + model + channelKind + capabilityRevision` 分域记录 `domain_ws_unsupported`（**严禁**采用上游 30 分钟进程级全局冷却）；当前连接进入 `draining`（停收新请求，已有 in-flight 响应正常收尾后关闭）；本次及后续同域请求直接切 HTTP，不再耗尽 WS 重试预算；明确区分“单请求仅限 HTTP（`request_http_only`）”与“该路由域不支持 WS（`domain_ws_unsupported`）”。
3. **P0 · 真实 `final_response_id` 与终态日志**：仅当流达到完整成功终态（`response.completed` / `[DONE]`）、文本完整匹配、`usage` 完整且已送达下游后，才记录上游返回的真实 `final_response_id`；异常/中断/截断不得写成成功或写 `final_response_id`；本地 `chatcmpl-*` / `requestId` 严禁冒充上游 `response_id`。
4. **P1 · 官方模型原生上下文窗口与 Thinking 档位校准**：用户显式配置（含 `model[1M]`）优先级最高；其次仅当候选集合 100% 为官方渠道时读取官方原生窗口目录（多官方候选取 `Math.min` 保守最小值，标记 `official_catalog`）；含任一中转或混合候选时绝不套用官方原生窗口；同时支持思考变体档位校准，不把 `thinking_budget == 0` 误判为不支持思考。
5. **P1 · 跨供应商异源加密推理/压缩块自愈（`foreign_reasoning`）**：捕获上游拒收异源 `encrypted_content` 或明文 `reasoning.content` 的 400/流错误后，先剥离 `reasoning` 加密项重试，仍失败再剥离 `compaction` 并写明 `foreign_compaction_dropped` 诊断记录（最多 2 次重试，按 `scopeKey + contentDigest` 缓存 24h）。
6. **P2 · CLI/Desktop 进程监督与多开数据根隔离**：`desktopAgentLifecycle.stop()` 失败时回滚至停止前 `automatic` 与连接状态；Rust 端按规范化用户数据根目录区分主实例与多开实例，使用组件级包含检查拒绝盘符根（如 `D:\`）与同名前缀兄弟目录（`D:\data` vs `D:\data-2`）误判；对经 Junction/软链迁移的数据根锚点做 `canonicalize`（锚点以下仍拒软链）；严禁按可执行文件名批量杀进程。

## 8. 工具与 MCP 安全全家桶 + 用户触发按需学习管线

1. **工具执行安全与 `StageTrace`**：`finish_reason === "length"` 截断的工具调用强制拒绝；工具执行前先落盘 `commitIntent`，非幂等工具中断标 `outcome: "unknown"` 禁止自动重放；审批绑定 `callId + toolRevision + argsSha256 + workspace + target` 指纹；同参数连续失败 2 次自动抑制；支持按目标方言（OpenAI/Anthropic/Gemini）清洗 Schema 并附带 `expectedSchemaSnippet` 供校验错误有界自愈；`StageTrace` 通过 `finally` 记录每段耗时。
2. **用户触发的按需学习管线（`gateway:learn`，无后台定时轮询）**：
   - 不启用后台定时轮询任务；由用户告知上游更新时手动运行，支持 `--repo <id>` 单仓或全仓检查、`--check`（仅出报告）与 `--advance`（先写报告后推进基线）。
   - `config/gateway-reference-sources.json` 登记 8 个仓库的 URL、本地 bare 存档、`expectedResearchSha`、`monitorRef`（`refs/heads/monitor-baseline`）、许可证、clean-room 策略与 `watchPaths` 信噪比过滤白名单。
   - 执行前强校验 `refs/heads/research === expectedResearchSha`（`research` ref 永不改变）；获取上游 HEAD diff（含 old/new SHA、提交链接、`name-status`、许可证变更信号、过滤噪音并跳过 KK 已有能力重复项），以临时文件 + rename 原子写入 JSON/Markdown 报告至 `D:/kk-studio/output/gateway-learning/`。
   - **方案 A（逐仓原子 CAS）**：报告成功写入后，仅对成功完成分析的仓库以旧 SHA 为预期原子推进 `refs/heads/monitor-baseline`；报告写入失败时所有仓库不动；部分仓库拉取失败时失败仓库 `monitor-baseline` 原地不动。上游更新仅生成 P0/P1/P2 候选，绝不自动改产品代码。

## 9. 15 项必先失败测试矩阵（T1–T15）与回退

1. **T1**：请求 `A` 仅 `B` 可用 → 返回 `NO_CAPABLE_CHANNEL` 且 `submit=0`。
2. **T2**：`A` 无候选、`fallbackPolicy` 允许 `C`（不允许 `B`）→ 只选 `C` 并记录四层模型身份与 `fallbackPolicyId`。
3. **T3**：连续调用 `previewRoutePlan()` 10 次 → `registryRevision`、cursor、random、weight、sticky、`lastUsedAt`、lease、quota、health 全不变。
4. **T4**：`preview` 后 `replace()` registry，再 `dispatch` 旧计划 → 拒绝 `STALE_ROUTE_PLAN` 且 `submit=0`。
5. **T5**：WS 续接保留 `previous_response_id`、原样配对 `function_call_output`、不重插 `developer`；HTTP 发完整历史。
6. **T6**：某中转路由域 WS 426 时该域连接 `draining`（在途流正常完成）、请求立即切 HTTP 且后续同域直走 HTTP，其他域 WS 不受影响。
7. **T7**：传输失败（WS 426）与用户取消不扣账号健康分、不计失败次数、不消耗账号轮换；429 尊重长 `Retry-After` 且按 `(account, channel, model)` 作用域隔离。
8. **T8**：流中断/缺 usage/未完结不记录 `final_response_id`；本地 `chatcmpl-*` 不冒充上游 `response_id`。
9. **T9**：官方原生窗口仅对 100% 官方候选生效（多官方取最小），中转/混合绝不套用，用户显式优先。
10. **T10**：学习管线报告写入失败 → 所有仓库 `monitor-baseline` 不变，`research` 不变。
11. **T11**：部分仓库 fetch 失败（方案 A）→ 仅成功且已落盘报告的仓库推进 `monitor-baseline`，失败仓库基线不动。
12. **T12**：HTTP 200 + `: ping` 心跳 + JSON 429 错误包（`Stream Peek`）→ `streamStarted=false`，自动无感切号成功。
13. **T13**：跨供应商异源 `encrypted_content` 400 → 自动剥离 `reasoning` 重试成功并记忆 24h，二步剥离 `compaction` 必记诊断原因。
14. **T14**：`finish_reason="length"` 截断工具拦截、审批后改参 1 字节重审、非幂等工具中断零自动重放、连续 2 次同参失败抑制。
15. **T15**：`desktopAgentLifecycle.stop()` 失败恢复原 `automatic` 状态；Rust 数据根包含检查拒绝盘符根与同名前缀兄弟目录、跳过多开实例目录、支持 Junction 根锚点。

- **回退**：新增 `GatewayRoutePlan`、`fallbackPolicy`、`TransportCapabilityTracker`、sanitizer、工具拦截器与学习脚本均保持可插拔/可选，回退不影响既有本地存储键、系统凭据或研究存档。
