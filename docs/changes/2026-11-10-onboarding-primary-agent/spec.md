# 首次引导选择主 Agent 规格（未来需求，未实现）

状态：PLANNED。本文只定义未来实现的契约与验收方向，不代表代码已实现、Figma 已定稿或验收通过。所有建议均为 `INFERENCE`，实施前须按 `R-DOC-01` 补 intent/spec/plan 五件套与必要 ADR。

## 1. 三层契约

| 层 | 回答的问题 | 既有权威 | 未来新增内容 |
| --- | --- | --- | --- |
| L1 主 Agent | 谁拆任务、做决策、调工具 | `docs/agent-backends.md` 优先级；`ADR-022` 每 chat 选择 | 全局默认主 Agent 指针（新增跨模块契约，需 ADR） |
| L2 Provider / 凭据 | 用哪个模型、凭什么身份 | `src/domain/configTools.ts` `configConnectionFields` | 凭据来源分层（订阅登录 / 本机 CLI 登录态 / API Key / OpenAI 或 Anthropic 兼容自定义端点） |
| L3 MCP 双向 | KK 能调什么工具 / 谁能调 KK | `src/features/mcp/mcpClient.ts`（出站）；`McpSettings.tsx`（手工确认） | 入站按客户端开关；出站与入站分栏编辑 |

## 2. 配置模型（复用，不新建）

- 连接记录沿用 `configConnectionFields`；写入路径沿用 `kk_config_propose → apply`，带版本与快照，取消走 `kk_config_rollback`。
- 引导新增最小字段：`onboardingState`（not_started / deferred / done）与 `globalDefaultMainAgentId`；两者都属跨模块契约，须写 ADR（备选方案、兼容、迁移、回滚）。
- 引导与设置读写同一 repository。禁止「引导一份配置、设置另一份状态」。
- 凭据只进系统凭据库（`com.kkstudio.provider`）或请求内存；配置只存 `credentialRef`；读取 / 回显密钥属 L3 拒绝（`R-SEC-01`）。

## 3. 引导状态机

| 步 | 决策 | 产出 | 可跳过 | 失败 / 取消语义 |
| --- | --- | --- | --- | --- |
| S0 触发判定 | 首次打开或首次登录汇流 | 读 `onboardingState` 与可用主 Agent | — | 已完成则不弹；「稍后」标 deferred，不反复弹 |
| S1 选主 Agent | 按 `agent-backends.md` 优先级探测 | `globalDefaultMainAgentId` + 选择理由 | 可 | 全部不可用只报「无可用主 Agent」+ 人工步骤，不写配置成功 |
| S2 配凭据 | 绑定凭据来源并做连接测试 | 一条连接记录（`credentialRef`） | 可 | 失败标 unhealthy 并给原因；弹框取消标 unavailable、不留半配置 |
| S3 可选 MCP | 出站 server / 入站客户端开关 | 开关意图与 MCP 配置 | 整步可跳过 | 引导只记意图，不在此写外部客户端文件 |
| S4 完成 | 汇总已选项与待补项 | `onboardingState = done` | — | 之后一律在设置里改、可重跑引导 |

## 4. 状态词表

| 状态 | 含义 | 显示要求 |
| --- | --- | --- |
| available / unavailable | 本机运行时探测结果 | 可选 / 灰显并给原因 |
| connected + verificationStatus | 凭据有效且连接测试通过 | 已登录 + 可用模型清单 |
| unhealthy | 连接测试失败 | 失败原因 + 人工替代步骤，不静默启用 |
| exhausted / cooldown | 额度耗尽 / 冷却 | 非阻塞通知，顺位下移 |
| cancelled | 弹框被取消 | 不反复弹、不留半配置 |
| unknown | 未探测或未验证 | 明确标未验证，不得显示成功 |

## 5. 设置里切换

| 问题 | 口径 | 依据 |
| --- | --- | --- |
| 全局默认 vs 当前会话 | 两者分开；新 chat 取全局默认，chat 内可覆盖 | `ADR-022` + 新增契约 |
| 是否确认 | L2 一次确认，可记住选择 | `agent-backends.md` §3.2 |
| 是否打断任务 | 不影响已发起任务；保留当前输入、不发送 | `ADR-022` |
| 是否清旧凭据 | 不清；L2 连接可并存，切换只改当前指针 | `agent-dispatch.md` `agentRegistry` |
| 是否留痕 | 切换事件留痕（谁→谁、原因、时间） | `agent-backends.md` §4 |
| 能否重跑引导 | 能；只重置 `onboardingState`，不清连接与凭据 | `INFERENCE` |

## 6. MCP 双向

| 方向 | KK 的角色 | 引导收集 | 设置编辑 | 启动时动作 |
| --- | --- | --- | --- | --- |
| 出站 | MCP client | 可选跳过 | `mcpServers` 配置 + 健康 / 授权状态 | 按配置连接；远程出站复用 `generation-server/assets.ts` 已有 SSRF 防护，不复用 `mcpClient.ts` 的字符串校验 |
| 入站 | MCP server | 客户端开关 | 同一组开关 + 显示配置 / 手工复制兜底 | 幂等写各客户端配置；按 `output/blueprint-B5-20261110/report.md` 已核对的路径与字段适配；可撤销、不静默覆盖 |

入站通用 MCP Server 尚无通用形态，属另立选题；`BACKEND-MCP-AUTO` / `TASK-CAP-001` / `mcpConfig.ts` v2 / `mcp-gateway.md` sidecar 规划均未落地，须原样保留。

## 7. 验收方向（未来实施时）

- 用例：首次打开、首次登录、跳过、稍后、取消弹框、连接失败、全部候选不可用、离线、重复提交、迟到响应、重跑引导、切主 Agent 保留输入、外部配置回滚、跨端差异（`C-QUAL-03`）。
- 门禁：`typecheck` / `lint` / `test` / `rules:check` / `ui:check` / `tokens:check`；合并前 `version` / `consistency` / `lint` / `typecheck` / `delivery:check` 全绿（`R-GATE-01`）。
- 反向验证：临时回退关键修复后确认用例确实失败，恢复后核对哈希。
- 独立审核：独立上下文审 diff（绑定 base/head SHA），P0/P1 清零，经用户批准后才合 `main`。
- 既有 8 项 Windows symlink 预存失败不得代填，不得弱化断言（`RULE-NO-FAKE-PASS`）。

## 8. 待拍板

容器层报告 §9 的 D1–D11 全部保持 `UNKNOWN`；其中 D1 是与 2026-11-10 13:39「交互流程一律不取」口径的 `CONFLICT`，未擅自修订。本规格不代替用户裁决。
