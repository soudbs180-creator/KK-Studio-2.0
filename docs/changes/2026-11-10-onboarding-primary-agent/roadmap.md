# 首次引导选择主 Agent 发展路线

状态：PLANNED。当前只收录需求、边界、验收方向和后续派单拆分，不代表代码已实现。账本任务 `TASK-ONBOARD-PRIMARY-AGENT-20261110` 保持 TODO / unallocated / NOT_VERIFIED。

## Wave 0：设计与契约

- Figma 定稿引导与设置的组件、状态和六态；登记 fileKey / nodeId / 读取时间（`D-SYNC-03`）。
- 裁决容器层报告 §9 的 D1–D11，尤其是 D1 竞品取用口径 `CONFLICT`。
- 为「全局默认主 Agent」跨模块契约写 ADR（备选方案、兼容、迁移、回滚）。
- 按 `R-DOC-01` 补 M/L 级 intent / spec / plan 五件套，不提前写 UI 代码。

出口：Figma 回读通过、ADR 批准、D1–D11 有明确结论、账本任务可分配。

## Wave 1：引导与设置同源

- 建立 `onboardingState` 与单一配置 repository，复用 `configConnectionFields` 和 `kk_config_*` 事务。
- 实现 S0–S4：首次打开与首次登录汇流、可跳过 / 稍后、取消不留半配置、全部不可用不写成功。
- 设置里补齐切换、补配、重跑引导；切换走 L2 确认、保留输入、事件留痕、不清凭据。
- 状态词表落地，未验证不得显示成功。

出口：Desktop 两条触发路径 + 跳过 / 取消 / 失败 / 全部不可用 / 离线 / 重复提交回归通过；引导与设置读写同一份状态；无裸写 UI 值。

## Wave 2：MCP 双向

- 出站与入站分栏；引导只记开关意图。
- 启动时按客户端幂等写配置，提供一键撤销与手工复制兜底；不静默覆盖用户既有文件。
- 远程出站复用既有 SSRF 防护；凭据只走系统凭据库与 `credentialRef`。
- 关联双向 MCP 硬化主线与 `output/blueprint-B5-20261110/report.md` 的客户端字段核对结果。

出口：按已核对字段表逐客户端适配并有回归证据；失败可回滚；未落地的 `BACKEND-MCP-AUTO` / `TASK-CAP-001` / `mcpConfig.ts` v2 / sidecar 规划原样保留。

## Wave 3：跨端与真实 Provider

- 按 `R-REPO-03` 的 Desktop → Web → Mobile 顺序推进，保持免登录本地使用（`R-SEC-02`）。
- 接真实 Provider、额度 / 冷却 / 健康状态，并把分析结论转成可运行证据。
- 只有本地实现 + 适用运行验证 + 交付门禁才能升级功能真实度；静态研究不代填。

出口：双端同态运行证据、真实 Provider 验收与用户验收完成；不因本路线自动升级 42 项功能真实度。

## 后续派单拆分建议

1. `ONBOARD-DESIGN`：Figma 组件与交互契约、D1–D11 裁决、全局默认主 Agent ADR。
2. `ONBOARD-CONFIG`：domain schema / repository 与 `kk_config_*` 事务接线、状态词表、单一数据源。
3. `ONBOARD-FLOW`：引导 S0–S4 与设置切换 / 补配 / 重跑，六态、取消、离线、重复提交回归。
4. `ONBOARD-MCP`：出站 / 入站分栏、客户端配置幂等写入、撤销与回归。
5. `ONBOARD-CROSSPLATFORM`：Web / Mobile 同态与真实 Provider 验收，前置 Wave 完成后再立项。

派单时沿用既有规则：先在 `task-ledger.json` 认领并登记 owner / branch / worktree / base SHA，再按 `output/dispatch-board-20261109/board.md` 的能力与额度排序分配，`docs/governance/TASK_LEDGER.md` 由 `npm run governance:write` 生成、严禁手改。

## 配套文件与本轮进展（2026-11-11 追加）

- [`decisions.md`](decisions.md)：D1–D11 默认建议稿（D1 保留 `CONFLICT` 双轨）。
- [`external-evidence.md`](external-evidence.md)：pen.dev `KW08` 与 OpenPencil guided setup `KW09` 的机制归纳。
- [`progress.md`](progress.md)：契约层落地清单、门禁与反向验证、剩余 `BLOCKED`。
- `output/onboarding-dispatch-20261111/dispatch-cards.md`：5 张 `UNALLOCATED` 待派单卡。
- `docs/architecture/adr/ADR-038-first-run-onboarding-agent-contract.md`：PROPOSED 架构决定。
- 本路线仍为 PLANNED；账本任务仍 TODO / unallocated / NOT_VERIFIED，Figma 未定稿前 UI 保持 BLOCKED。
