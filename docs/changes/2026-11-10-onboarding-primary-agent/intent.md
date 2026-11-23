# 首次引导选择主 Agent 未来需求

- 状态：PLANNED / TODO
- 记录日期：2026-11-10
- 来源：用户提供 6 张 pen.dev 引导与设置截图，认可「首次登录或首次打开时先选主 Agent、再配置，之后可在设置里切换」的思路。用户明确 UI 仍在设计中，要求先把需求想清楚并收录，后面直接派单。

## 目标

让 KK Studio 在首次进入时，用一条引导确定「主 Agent 是谁 → 它凭什么工作 → 谁能通过 MCP 接进来」，并把同一份配置搬到设置里，使后续可随时切换、补配、重跑引导。引导是精简决策视图，设置是完整编辑视图，两者共用单一数据源。

## 当前事实

- `docs/agent-backends.md`：主 Agent 优先级（Codex → WorkBuddy/CodeBuddy → Antigravity → OpenAI 兼容 → 本机 Ollama）；切换属 L2 需确认一次；取消不留半配置；全部不可用不写成功。
- `docs/architecture/adr/ADR-022-project-chats-and-v3-migration.md`：每 chat 保存主 Agent 选择与允许模型 ID；新聊天默认 Codex；切换保留输入、不发送。
- `src/domain/configTools.ts`：`configConnectionFields` 已有 provider / credentialRef / model / protocol / authMode / capabilities / state / verificationStatus 等字段；`kk_config_get / propose / apply / rollback`、`kk_credential_request`、`kk_connection_test`、`kk_capability_status` 已有事务契约。
- `src/components/settings/AgentConnectionSettings.tsx`、`ModelAccessSettings.tsx`、`ConversationChannelSelector.tsx`：设置与会话选择器的现存落点。
- `docs/governance/task-ledger.json`：`TASK-PROV-BYOK-001`（TODO，scope 含「后续产品化 onboarding…当前只登记任务，不实现」）与 `TASK-AGENT-001`（PARTIAL）均为开放任务。
- `docs/governance/PROJECT_STATE.md`：真实 Provider / 全窗口 / 真机 / 发布未完成；42 项功能真实度不升级。
- 容器层 `docs/05-references/competitive/pen-dev-onboarding-primary-agent-2026-11-10.md`：6 屏竞品机制拆解、现状对齐、状态机与 11 项待拍板决策。

## 核心决定

1. 三层必须分清：L1 主 Agent（运行时 / 会话编排）、L2 Provider 凭据、L3 MCP 双向。pen.dev 的「Agent 工具」更接近 L2，不可直接对译成 KK 的主 Agent 选择。
2. 引导与设置共用单一配置源，复用 `configTools.ts` schema 与 `kk_config_*` 事务，不新建第二套配置模型。
3. 首次打开与首次登录汇流到同一个 `onboardingState` 判定；引导不阻塞进入产品，每步可跳过、可稍后。
4. 状态词表弃用布尔 `connected`，覆盖 available / unavailable / connected+verification / unhealthy / exhausted / cooldown / cancelled / unknown；未验证不得显示成功。
5. 切换语义：全局默认与每 chat 选择分开，L2 确认一次，保留输入不发送，不影响进行中任务，凭据不连带删除，事件留痕；可重跑引导但不清凭据。
6. MCP 按出站 / 入站分栏；引导只收集开关意图，启动时幂等写各客户端配置，可撤销、不静默覆盖。
7. 凭据只走系统凭据库与 `credentialRef`（`R-SEC-01`）；复用本机 CLI 登录态不等于读取或回显明文 token。
8. Figma 未定稿前不写任何引导界面代码（`D-SYNC-01` / `RULE-NO-RAW-UI`）。

## 非目标

- 本需求不实现产品代码、不写引导 UI、不改 Figma、不引入新 Provider 或新依赖。
- 本需求不替代、不关闭、不改动 `TASK-PROV-BYOK-001` 与 `TASK-AGENT-001` 的状态；两条既有任务原样保留。
- 本需求不把静态竞品观察或设计分析当作功能通过，不升级任何功能真实度。
- 本需求不裁决 2026-11-10 13:39 竞品取用口径与本次「首次引导机制」之间的 `CONFLICT`（D1），等用户拍板。

## 设计依据

竞品机制拆解、现状对齐表、状态机、切换语义、MCP 双向、8 条红线、11 项待拍板（D1–D11）与落地检查点见容器层象限 2 报告 `D:/kk-studio/docs/05-references/competitive/pen-dev-onboarding-primary-agent-2026-11-10.md`；交付收据 `D:/kk-studio/output/onboarding-primary-agent-20261110/report.md`。取用边界：只取能力边界、数据流、接口契约与产品机制，不取视觉、页面结构与点击路径。

## 挂接

- 账本任务：`TASK-ONBOARD-PRIMARY-AGENT-20261110`（TODO / unallocated / NOT_VERIFIED）。
- 竞品入口：`docs/reference/competitor/INDEX.md`、`COMPETITOR_CONCLUSIONS.md`（KW08）、`docs/engineering/COMPETITIVE-LEARNING-POLICY.md` §4 学习 Backlog。
- 思维链：`docs/governance/ai-memory/memlog.md`（本次收录留痕）。
