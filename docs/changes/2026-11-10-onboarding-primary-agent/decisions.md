# D1–D11 决策默认稿（建议，不是用户裁决）

状态：`PROPOSED`。用户 2026-11-11 授权「先做契约与逻辑层」，但**没有授权替他裁决产品方向**。本文件把 11 项从 `UNKNOWN` 收敛成一套可直接开工的默认建议，用户可逐条改；**D1 保留 `CONFLICT` 双轨，不擅自修订口径**。契约层实现已按这些默认值落地于 `src/domain/onboardingState.ts` / `ADR-038`，若用户改某条，只需调整对应常量与单测，不会波及连接与凭据来源。

| # | 决策点 | 默认建议 | 理由 / 依据 | 改动影响 |
| --- | --- | --- | --- | --- |
| D1 | 竞品取用口径 | **不裁决**。方案 A 沿用 13:39 口径（交互流程一律不取）；方案 B 修订为「不取视觉/页面结构/点击路径，可取产品机制」 | 与 13:39 用户原话冲突；本报告 §1 已标 `CONFLICT` | 仅影响 `INDEX.md` 与方针表述，不影响代码 |
| D2 | 主 Agent 候选清单 | 沿用 `agent-backends.md` 优先级（codex → workbuddy-acp → antigravity-acp → openai-compat → local-openai-compat → none） | `mainAgentIdSchema`；OpenPencil 也按「本机已装且受支持」列举，并区分过时 adapter | 改 `mainAgentIdSchema` 与单测 |
| D3 | 引导步数 | S0 判定 / S1 选主 Agent / S2 配凭据 / S3 可选 MCP / S4 完成；MCP 整步可跳过 | 两家外部案例都是四段式 | 改 `onboardingStateSchema` 迁移表 |
| D4 | 是否可跳过 | 可跳过（skip → done）、可稍后（defer → deferred，不反复弹） | pen.dev「不连也能继续」；`evaluateOnboardingGate` | 改 `TRANSITIONS` |
| D5 | 无可用主 Agent | 允许进入产品，但如实报「无可用主 Agent」，**不写配置成功** | `agent-backends.md` §3.2；`canReportConfigurationSuccess` 要求 `verifiedConnections > 0` 且 `globalDefaultMainAgentId !== "none"` | 改 `summarizeOnboarding` |
| D6 | 全局默认 vs 每 chat | 新增全局默认主 Agent（ADR-038），每 chat 仍按 `ADR-022` 覆盖；切换属 L2 需确认 | 两层级分开，`selectedGlobalMainAgent` 为纯赋值，确认在 UI 层 | 需补 ADR 若改 |
| D7 | MCP 入站默认开关 | **默认全关**（`INITIAL_ONBOARDING_CONFIG.inboundMcpClientIds = []`），由用户显式启用 | OpenPencil 需用户主动装 `@open-pencil/mcp`；避免启动时改写外部客户端文件（`C-AUTO-02` 第 3 条） | 改 `INITIAL_ONBOARDING_CONFIG` |
| D8 | 是否可重跑引导 | 可；`done + rerun → in_progress`，只重置状态，不清 `selectedConnectionId` / `inboundMcpClientIds` | guided setup 就在设置里 | 改 `applyOnboardingTransition` |
| D9 | 首次登录 vs 首次打开 | 汇流到同一 `onboardingState`，两个 trigger 只保留可追溯来源 | `evaluateOnboardingGate` 两 trigger 判定一致 | 改 gate |
| D10 | 移动端 | 后置（Desktop → Web → Mobile） | `R-REPO-03`；OpenPencil coding agents 仅 Desktop | 无（Wave 3） |
| D11 | 是否新开台账任务 | 已复用既有 `TASK-ONBOARD-PRIMARY-AGENT-20261110`；**不再新建** | 用户 16:43 收录时已建；`DEVELOPMENT-WORKFLOW.md` 禁重复建卡 | 无 |

## 仍未解决 / 需要用户拍板

- **D1 是硬阻断**：它决定「本次取用引导机制」是否要写进正式竞品取用规范。在用户裁决前，`INDEX.md` 保留 `CONFLICT` 标注，方针文件不改。
- **Figma 未定稿**：Wave 0 出口未达成，引导 UI 与设置页接线仍 `BLOCKED`（`D-SYNC-03`）。本默认稿不构成 UI 开工授权。
- **真实 Provider / 额度 / 健康**：`PROJECT_STATE.md` 明写未完成；契约层的 `deriveOnboardingConnectionView` 只做投影，不发起任何探测或付费调用。

## 旁证

- `KW08` pen.dev 6 屏静态观察；`KW09` OpenPencil guided setup 文档观察。逐条映射见 [`external-evidence.md`](external-evidence.md)。
