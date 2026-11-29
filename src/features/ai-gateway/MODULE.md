# AI 网关（module: ai-gateway）

> kind/status/interface 以 config/modules.json 为准；任务：`npm run task -- list --module ai-gateway`

## 定位

OpenAI 兼容通道、账号池、共享健康/冷却/并发租约及 CurrentUser DPAPI 边界。明文仅由宿主 resolveSecret 提供。

## 对外接口

- `aiGatewayPlugin` / `aiGatewayPluginManifest` / `aiGatewayPluginFactory`，`aiGatewayCapabilitySchemas` / `aiGatewayEventSchemas` / `aiGatewaySettingsSchema`；`AiGatewayPluginEvents` / `AiGatewayPluginPorts`。
- `GatewayRuntime(scheduler, resolveSecret, storage?)`：settings/configure/status/dispatch；宿主注入同一 Scheduler。
- `Scheduler`：`dispatch`/`poll`、`previewRoutePlan()`（零副作用 + `toPublicRoutePlan` 去敏）、`expectedPlan` revision 复核（`STALE_ROUTE_PLAN`）、`fallbackPolicy` 显式降级、`transportTracker()`（分域 WS→HTTP + draining）、`revisions()`；保留原有健康/粘性/租约/账户池 API。
- `AccountPool`：新增 `peekCandidates` 与 `recordScoped429`/`isScopedCoolingDown`（`(account, channel, model)` 隔离冷却）。
- `routePlan.ts` / `protocolResilience.ts`：`buildResponsesTransportPayload`、`extractVerifiedFinalResponseId`、`ForeignReasoningSanitizer`、`ConfigOwnershipLedgerManager`、`GatewayToolSafetyGuard`、`isWithinNormalizedDataRoot`、`runReversibleStop`、`StageTrace`、`clampPromptCacheKey`。

## 依赖

Zod、domain、creation-contracts、runtime 存储契约；纯 TS 同构实现（无 `node:*` / DOM / 第三方外部依赖）；通道与凭据由宿主注入。

## 当前状态

- 2026-11-18：落地统一网关核心、无副作用 RoutePlan、WS→HTTP 分域回退、Responses 协议分流、推理清洗、工具/进程安全及 `npm run gateway:learn` 按需学习CLI（8 仓研究 ref 锁定）。
- 真实 Windows DPAPI/Tauri、真实 Provider 计费请求、CLI/Web OAuth 真实登录与安装端仍未实机验收；`FEAT-038` 与 `TASK-AI-GATEWAY-001` 保持 `PARTIAL`。

## 决策与坑

1. 换号重试、不可重试即止、首块后禁止重连。尝试集合贯穿主通道/降级/冷却等待；取消不罚健康，finally 释放本地 submit 租约。
2. 同一 Scheduler 才共享状态；跨进程须经同一宿主 HTTP 服务。不能各自新建池后声称共享。
3. 沿用 kk-studio-next:gateway-routing:v1 与排序 mode；新增 routeMode 默认 direct，旧写者保留新字段。旧 Scheduler 未配路由仍池调度。
4. pooled 文本只去校验后的 loopback URL，独立 gatewayCredentialRef；不转发上游凭证或静默直连回退。
5. quota 是本地并发槽位，vendorQuota=null；非厂商余额、非持久 job 租约。submitted 不证明异步作业生命周期接通。
6. MCP 仅健康查询/路由设置，无生成工具、无密钥参数。状态不含错误正文、URL 或请求内容。A2 保守标记插件动作为 mutating，健康执行器只读。
7. A2 settingsSchema 提供校验/目录；运行切换用 kk_gateway_routing。宿主负责装配/持久化 Port，未装配不冒充产品接通。
8. 凭据先判 secret 再判格式；DPAPI 仅 CurrentUser。冷却不因迟到成功或短提示缩短，运行态不入项目快照。
9. R-OSS：AGPL/LGPL 仅 inspired；未复制、翻译、打包源码，未增依赖/UI。

## 参考

FEAT-038、ADR-041、docs/changes/2026-11-12-ai-gateway-s1/spec.md；网关/插件/DPAPI 单测及 output/TASK-AI-GATEWAY-S1-20261111/report.md。后端任务，无 Figma/UI 改动。
