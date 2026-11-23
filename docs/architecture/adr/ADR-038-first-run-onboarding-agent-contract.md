# ADR-038：首次引导的主 Agent 与配置契约

- 状态：PROPOSED
- 日期 / Task ID / Owner：2026-11-11 / `TASK-ONBOARD-PRIMARY-AGENT-20261110` / unallocated
- Intent / Spec / Plan：[`intent.md`](../../changes/2026-11-10-onboarding-primary-agent/intent.md)、[`spec.md`](../../changes/2026-11-10-onboarding-primary-agent/spec.md)、[`roadmap.md`](../../changes/2026-11-10-onboarding-primary-agent/roadmap.md)
- 决策依据与授权范围：用户 2026-11-11 01:14 授权「先做契约与逻辑层」；**产品方向 D1–D11 与 Figma 界面设计未获批准**，本 ADR 只覆盖纯领域契约，不覆盖 UI、不覆盖口径修订。
- 替代/被替代的 ADR：无；与 `ADR-022`（每 chat 主 Agent 选择、新聊天默认 Codex、切换保留输入）互补，不覆盖其语义。

## 背景和约束

- **FACT**：`docs/agent-backends.md` 定义 L1 主 Agent 优先级与 L2 切换确认；`ADR-022` 定义每 chat 的主 Agent 归属；`src/domain/configTools.ts` 定义连接字段白名单与 `kk_config_*` 事务；`src/domain/providerConnections.ts` 已有 `connectionStateSchema`（active/degraded/cooldown/quarantined/disabled）、`providerVerificationStatusSchema`（unverified/verified）与 `isConnectionReady`。
- **FACT**：pen.dev（`KW08`）与 OpenPencil guided setup（`KW09`）都采用「选 Agent → 凭据 → 连通检查 → 设置里可重跑」的分层状态；OpenPencil 明确「不发消息确认 session 能到达 MCP tools」「凭据留在 Agent 侧」「coding agents 仅 Desktop」。
- **约束**：`R-ARCH-02` 要求 `src/domain/` 纯领域层，禁止依赖 React / Tauri / IO；`R-SEC-01` 凭据零明文落盘；`D-SYNC-01` / `D-SYNC-03` Figma 唯一真值，UI 未定稿时对应修改标 BLOCKED。
- **CONFLICT**：D1（13:39「交互流程一律不取」vs 首次引导机制）未裁决，本 ADR 不修订口径。
- **UNKNOWN**：全局默认主 Agent 是否需要跨 chat 覆盖策略的独立 ADR；MCP 入站客户端配置字段在部分客户端仍有待核实项（B5 报告）。

## 方案比较

| 方案 | 优点 | 代价/风险 | 与现有架构的匹配 | 不选原因 |
| --- | --- | --- | --- | --- |
| 现状/最小改变：不新增契约，直接写 UI | 最快 | 引导与设置必然出现两份状态；无法表达取消、未验证、额度耗尽 | 低 | 违反单一数据源与 `R-FACT-01` 事实纪律 |
| 新建一套 onboarding 专属连接表 | 独立、好画界面 | 与 `configConnectionFields` / `providerConnections` 双轨，凭据与状态漂移 | 低 | `RULE-NO-REINVENT`；破坏单一配置源 |
| **纯领域契约 + 状态投影（采用）** | 不碰 UI/IO；复用既有 schema 与事务；可单测覆盖失败/取消/重试 | 需要在后续 Wave 1 做 runtime 与设置接线 | 高：`src/domain/` 纯函数 + Zod，与现有领域层同构 | — |

## 决定

- **采用的方案**：新增 `src/domain/onboardingState.ts`，只拥有引导特有状态；连接记录仍由 `providerConnections` / `kk_config_*` 权威持有，本模块只保存 `selectedConnectionId` 引用与 `inboundMcpClientIds` 开关意图。
- **模块职责与依赖方向**：`onboardingState.ts` → 同层 `configTools.ts`（复用 `assertConfigPayloadSafe` 密钥守卫）、`providerConnections.ts`（复用 `isConnectionReady` 与类型）、`zod`；**不反向依赖** `features/` / `components/` / Tauri / Node IO。
- **公共接口**：
  - 状态机 `transitionOnboarding(state, event)`；`cancel` / `connection_failed` 不推进、不产生半配置。
  - 两入口汇流 `evaluateOnboardingGate(state, trigger)`：first_open 与 first_login 同一判定，`in_progress` 续跑、`done` 不弹。
  - 展示态 `deriveOnboardingConnectionView(probe)`：由既有 `connectionState` + `verificationStatus` + 探测结果**投影**出 available / unavailable / connected / unhealthy / exhausted / cooldown / cancelled / unknown；未 `verified` 一律 `unknown`，绝不显示成功。
  - 单一配置 `onboardingConfigSchema`（strict）：`revision` 乐观锁、`state`、`globalDefaultMainAgentId`、`selectedConnectionId` 可选、`inboundMcpClientIds`、`updatedAt` 可选。初始值为 `none`（未探测不宣称已配置）。
  - `applyOnboardingTransition` / `selectGlobalMainAgent` / `setInboundMcpIntent` 均为纯函数、返回新对象；`rerun` 只重置状态，**不清凭据、连接与 MCP 意图**。
- **数据/权限/凭据边界**：配置里不出现密钥、token、URL query；`assertOnboardingConfigSafe` 先过 `assertConfigPayloadSafe` 再过 strict schema；凭据只由系统凭据库的 `credentialRef` 表示（L2）；切换主 Agent 属 L2 确认，UI 层负责，领域层不做权限判断。
- **Desktop/Web/Mobile 差异**：领域层不判平台；OpenPencil 证据表明本机 Agent 仅在 Desktop 可启动，平台能力声明留给 Wave 3 与 `R-SEC-02` 免登录本地使用。
- **不在本决定范围内**：任何 TSX/CSS/Figma 组件、runtime 持久化实现、设置页接线、真实 Provider 探测与计费、MCP 客户端配置写入、跨端同态证据。
- **AI 自主技术判断与需用户决定的产品事项**：以上均为技术契约判断；D1–D11（尤其 D1 口径、D2 候选清单、D7 入站默认开关、D10 移动端）仍为 `UNKNOWN`，须用户拍板后才能进入 UI 与派单。

## 迁移、恢复与退出

- **分阶段兼容**：本 ADR 只增不改，无既有数据迁移；`INITIAL_ONBOARDING_CONFIG` 作为缺省，读不到配置时按「未开始」处理。
- **并发/失败/取消/离线/重启**：`revision` 单调递增用于乐观锁；`cancel` 与 `connection_failed` 为 no-op；未完成状态 `in_progress` 重启后续跑；离线不影响状态机。
- **备份/回滚**：纯函数无副作用，回滚即丢弃新配置对象；真正落盘后沿用 `kk_config_propose/apply/rollback` 的无密钥快照。
- **退役/导出**：`onboardingConfigSchema.strict()` 保证导出包不含凭据；若未来移除，只需删本模块与其引用，连接与凭据不受影响。

## 验证和接受条件

- **测试**：`tests/unit/onboardingState.test.ts` 覆盖状态机、两入口汇流、跳过/稍后/取消/连接失败/重跑、状态投影八态、未验证不得成功、密钥与未知字段拒绝、MCP 开关幂等与撤销、revision 不可变。
- **运行态**：本 ADR 阶段 `NOT_VERIFIED`；无 UI、无真实 Provider、无跨端证据。ACCEPTED 需用户批准 D1–D11、Figma 定稿、完成 Wave 1 接线与全量门禁。
- **独立 review 与 source SHA**：未执行（本阶段为 PROPOSED）。
- **遗留风险 / 账本任务**：`TASK-ONBOARD-PRIMARY-AGENT-20261110` 保持 TODO / unallocated / NOT_VERIFIED；`TASK-PROV-BYOK-001`、`TASK-AGENT-001` 状态原样保留。

ACCEPTED 不等于实现或发布已完成。已接受决定如需改变，新增 ADR 并标注替代关系；纠错追加勘误，不抹去历史。
