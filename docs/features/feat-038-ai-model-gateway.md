# 多平台 AI 模型网关（FEAT-038）

- 状态：PARTIAL
- 领域：backend
- 最近更新：2026-11-22
- 关联任务：TASK-AI-GATEWAY-001、TASK-LOCAL-GUARDS-20261018、TASK-GATEWAY-STREAM-20261018、TASK-MODEL-GW-20261122

## 2026-10-18 本地凭据状态修复

LayeredCredentialStore只在持久写成功后发布缓存；迟到读取和每层删除结算均核对状态变化，避免轮换/撤销后旧值回流。新增合成凭据失败与并发回归，结果见[本轮验证](../changes/2026-10-18-local-guards/verification.md)。当前该类仅在单测构造，不把纯内存验证当作真实系统凭据、DPAPI或Provider联调；功能仍为PROTOTYPE，父任务继续PARTIAL。

## 用户可见入口

- 无独立网关管理页。`/v1/models`、`/v1/chat/completions` 仅在 `createGenerationServer({ chat })` 注入依赖时挂载，未注入时返回 404，既有部署行为不变。
- 豆包在 `ModelPickerMenu` 中**仍为置灰**：调度层可用了，但未接真实上游凭证，按「点了就报错」原则不解锁。
- **BYOK 官方通道已就绪（P1，浏览器直连，与网关通道分离）**：设置 → 模型供应商 → 预置「豆包（火山方舟）」一键填入 `https://ark.cn-beijing.volces.com/api/v3`；填 Key 后可选择 `doubao-seedream-*`，真实方舟出图仍待用户 Key 实测（NOT VERIFIED）。

## 代码位置

- `src/features/ai-gateway/errors.ts`：11 类统一 errorClass 与分类规则
- `src/features/ai-gateway/credentials.ts`：凭证存储（端口注入，零 IO）
- `src/features/ai-gateway/channels/adapter.ts`：四方法适配器契约
- `src/features/ai-gateway/channels/registry.ts`：通道注册表与内存模型索引
- `src/features/ai-gateway/channels/doubao.ts`：火山方舟适配器
- `src/features/ai-gateway/scheduler.ts`：调度层（分档降级、冷却、粘性会话）
- `src/features/ai-gateway/chat.ts`：OpenAI 兼容端点逻辑
- `src/features/generation-server/http.ts`：`/v1/models`、`/v1/chat/completions` 路由挂载点
- `src/features/agent/agentImages.ts`、`src/features/agent/agentHost.ts`：Codex 图片 `effectiveModel` 与资产归档
- `src/features/models/modelMenuEntries.ts`、`src/features/models/modelPresentation.ts`：图片模型精确 ID 展示
- `src/domain/modelProvider.ts`：豆包（火山方舟）BYOK 预置
- `src/features/creation/model.ts`：doubao 文本与 Seedream 图片能力判定
- `src/components/settings/ProviderProfileFields.tsx`：预置选择器
- 方案与交付包：[`docs/changes/2026-10-09-doubao-integration/spec.md`](../changes/2026-10-09-doubao-integration/spec.md)
- P1 官方通道交付包：[`docs/changes/2026-10-10-doubao-official-channel/spec.md`](../changes/2026-10-10-doubao-official-channel/spec.md)
- 多平台能力闭环交付包：[`docs/changes/2026-10-10-kk-model-capability/spec.md`](../changes/2026-10-10-kk-model-capability/spec.md)

## 测试与证据

- 网关与 provenance 定向回归 69 项全绿，覆盖 Ark 文本、图片兼容性、SSE、`/v1/models`、模型菜单、画布模型标签和 Codex 图片归档
- P1 官方通道定向：`tests/unit/modelProvider.test.ts`(3) 与 `creation.test.ts` doubao 判定(1)，设置页预置浏览器冒烟(1)
- 连跑 3 轮零抖动（调度器测试注入固定 `random` 与 `now`）
- `tsc --noEmit` exit 0；`eslint` exit 0
- 当前回归验证：`node --test tests/unit/*.test.ts tests/deploy/*.test.mjs` 共 911 项，903 通过、0 失败、8 跳过

## 当前能力

- 通道抽象：新增平台是配置变更而非代码变更（四方法契约：submit/poll/probe/normalizeError）
- 失败分类：按信号优先级而非状态码分类。Ark 用同一个 400 同时表示「参数非法」与「内容审核拒绝」，只有响应体能区分
- 调度：分优先级档位降级、厂商冷却提示优先于本地退避、粘性会话、连续失败隔离
- 凭证：配置只存引用，明文由 vault 持有；适配器仅通过 `resolveSecret()` 闭包取用
- BYOK 预置：设置页仅填充供应商名称和 OpenAI 兼容 base URL，模型 ID 由用户测试连接后选择；不新增凭据存储路径。
- 文本：`chat` operation 使用独立 `kind:"text"` 结果，Ark 调用官方 `/chat/completions`；`stream:true` 经可选delta回调实际增量发送；stop后继续读usage与DONE才成功，取消向上游传播，首段后不重试。当前source176本地生产HTTP合成上游及完整verify/独审通过，真实服务验收边界见[验证](../changes/2026-10-18-gateway-stream/verification.md)
- 图片：API 图片菜单主文案显示完整模型 ID；Codex 上游未返回图片型号时显示“图片模型未报告”，并把执行器作为次级来源
- 模型发现：`/v1/models` 只投影启用通道的模型、提供方和能力，过滤 disabled/quarantined，不返回 baseUrl、credentialRef 或 vendor endpoint mapping

## 三条不可违背约束

1. 客户端永不接触厂商 Endpoint ID 与凭证
2. 凭证只存一处，配置里只有 `credential_ref`
3. `capabilityManifest` 能力声明必须如实

## 重试铁律

- 流式请求一旦已发出首个 chunk，禁止任何重试（会产生重复内容）
- 不可重试错误直接中止整个 dispatch：内容审核/参数非法描述的是请求本身，换号只会重复被拒并累积风控信号

## 差距与后端化（Wave 3）

- **未接真实上游**：CurrentUser DPAPI 命令契约和密钥剥离已有受控单测；测试注入进程替身，不调用本机 DPAPI。真实 PowerShell/Tauri 执行、真实凭证联调和 Desktop 运行态仍未验证，父任务保持 `PARTIAL`、功能仍 `PROTOTYPE`
- 调度层为纯内存状态，未接 generation-server 的 lease / dead-letter 持久化仓储
- 未接 sub2api-client（传 `session_id` header；注意 Nginx 需 `underscores_in_headers on;`）
- `stream:true` 的本地增量生产链已实施并定向验证，真实供应商/代理部署仍未联调；可选callback未接默认Web直连或Desktop RustTaskHost，不据此解锁UI或提升成熟度
- 异步通道走 `/v1/jobs`，chat 端点遇 `submitted` 返回 409
- 2026-11-22：供应商池路由原语与 `Scheduler.resolveCandidates`（`provider/model`、`group/*`）见 FEAT-040 / ADR-027；仍不嵌入 Codex++（AGPL）

## 已知陷阱（重建时踩过）

- `DispatchOutcome` 必须用 `type` 别名而非 `interface`：interface 会展平 `SubmitResult` 联合类型，`kind` 与 `assetBase64` 全部消失
- 调度器 `poll()` 必须经 `credentialRefFor()` 取凭证；误传 `channelId` 会让每次轮询都 `AUTH_INVALID`
- `LayeredCredentialStore` 的 read/delete 不可用 `??` / `||` 短路，否则另一层残留副本会在下次读取时复活
- 厂商 `cooldownMs` 不得被本地 `maxCooldownMs` 截断，否则 6 小时额度耗尽会变 30 分钟后重试
- `x.repeat(200)` 这类无分隔长串应判为 secret 而非 malformed，顺序反了会藏起「把密钥写进配置」的真问题

## 变更记录

- 2026-10-09：创建卡片。P0 凭证存取 + P1 调度层 + `/v1/chat/completions` 端点建成。
- 2026-10-10：补充真实 HTTP 路由的鉴权、幂等键和未注入依赖的 404 门禁测试；定向测试 49 项全绿，状态仍为 PROTOTYPE（未接真实上游，不可标 DONE）。
- 2026-10-10（P1 官方通道）：新增豆包（火山方舟）BYOK 预置、doubao 文本/Seedream 图片能力判定、设置页浏览器冒烟和对应交付包；状态仍为 PROTOTYPE，真实方舟联调未完成。
- 2026-10-10（能力闭环增量）：通道增加 `chat` operation 与文本结果联合类型；Ark 接入官方文本端点；网关提供安全 `/v1/models` 和兼容 SSE；图片选择器、Codex 图片归档和资产 provenance 传递 `effectiveModel`，缺失时显示“图片模型未报告”。

- 2026-10-18（增量流子项）：实际本地HTTP首段barrier/取消/真实write(false)/drain、异常终结与usage/私密错误边界定向通过；Web2.1.41候选、Desktop40待重建，父Gateway仍PARTIAL/本卡PROTOTYPE。

- 2026-10-18（source176最终有界验收）：174定向、完整Node2055/Agent204/Edge854首试、精确源码双轴/截止P2复验及当前官方Desktop40与默认资料保护通过；Web41，Native Canvas专项另按合成协议边界。旧阶段待验/拒收保留历史，本卡仍PROTOTYPE、父Gateway PARTIAL。main.ts/defaultUI/RustTaskHost未注入，无DPAPI/真实Provider/Hosted/持久chat计费去重证明。

2026-10-28 P3源码解耦候选：TASK-MOD-P3D，完整R4降至0，业务任务/原件/记忆隐私/凭据与旧存储身份保持；未证明原生、真实外部服务或main已更新，功能成熟度不据此升级。[验证TASK-MOD-P3D](../changes/2026-10-28-p3d-creation-models/verification.md)。

2026-10-29 models公开入口进行中；[TASK-MOD-P4-MODELS验证](../changes/2026-10-29-p4-models/verification.md)。既有产品成熟度不因架构重构自动升级。

## 2026-11-09 账本勘误

状态由 PROTOTYPE 修正为 PARTIAL。A 节代码证据：`src/features/ai-gateway/` 下有真实 `scheduler.ts` / `chat.ts` / `accountPool.ts` / `channels/`，`GatewayConsole.tsx` 真 import 网关 API；账本自己写「未接真实上游与 DPAPI」，属于缺一部分而非只有界面/假数据。按 `docs/features/README.md` 四档定义应记 PARTIAL。

状态修正不代表完成：真实上游联调、CurrentUser DPAPI 运行态、持久 lease/dead-letter、sub2api-client 接线仍未验，父任务继续 PARTIAL。上方多处「功能仍为 PROTOTYPE」「本卡仍 PROTOTYPE」为当时结论，按历史证据不可篡改原则保留原样，本段为最新口径。

## 2026-11-12 S1 共享网关增量

TASK-AI-GATEWAY-S1-20261111 基于 main@4ef08dd2 纯净演进自有网关。direct/pooled 模式共用宿主 Scheduler 的健康、单调冷却、账号粘性及本地并发租约；尝试集合跨主通道/降级/等待，同号不重试，首块后不重连，不可重试即止。新增 aiGatewayPlugin，经 A1/A2 投影无密钥设置、只读健康与路由切换。没有改 UI/browser/mcp，也没有默认 App 级装配。

真实 powershell.exe 的 CurrentUser DPAPI 已以随机合成凭据和内存密文仓验证往返、篡改拒绝与错误脱敏；未读取用户凭据库。此证据不包括跨用户/跨机器、Tauri 系统凭据库、真实付费 Provider 或 Desktop 验收。租约仅约束本进程 submit，厂商余额未知；持久异步 job lease/dead-letter/sub2api 仍在父任务边界。TASK-AI-GATEWAY-001 与 FEAT-038 保持 PARTIAL。

规格及 R-OSS 三项筛查见 [S1 契约](../changes/2026-11-12-ai-gateway-s1/spec.md)，兼容/回退见 [ADR-041](../architecture/adr/ADR-041-ai-gateway-shared-pool.md)。检索 CodexPlusPlus(AGPL-3.0)/sub2api(LGPL-3.0) 仅 inspired，未复制、翻译、打包源码；静态研究 runtime_verified=false，未新增依赖。完整验证结果以协调表 submit 的精确 SHA 和外部任务报告为准。
