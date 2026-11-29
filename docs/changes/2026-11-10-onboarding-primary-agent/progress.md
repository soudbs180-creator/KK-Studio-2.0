# 进展记录：契约与逻辑层（2026-11-11）

状态：本阶段 `DONE`（限用户 2026-11-11 01:14 授权的「先做契约与逻辑层」范围）。**账本任务 `TASK-ONBOARD-PRIMARY-AGENT-20261110` 仍为 TODO / unallocated / NOT_VERIFIED**，`NOT_IMPLEMENTED` 的 UI 与运行时接线保持不变。本文件是追加记录，不改写 `intent.md` / `spec.md` / `roadmap.md` 的 PLANNED 头部（C-FACT-03）。

## 1. 本轮实际落地

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `src/domain/onboardingState.ts` | 新增 | 状态机、两入口汇流、配置 schema、连接展示态投影、MCP 入站开关意图、摘要 |
| `tests/unit/onboardingState.test.ts` | 新增 | 23 条单测，覆盖六态、取消/失败/重跑、密钥拒绝、幂等、不可变 |
| `docs/architecture/adr/ADR-038-first-run-onboarding-agent-contract.md` | 新增 | PROPOSED：方案比较、依赖方向、凭据边界、迁移与验收条件 |
| `decisions.md` | 新增 | D1–D11 默认建议稿；D1 保留 `CONFLICT` 双轨 |
| `external-evidence.md` | 新增 | pen.dev（`KW08`）与 OpenPencil guided setup（`KW09`）的机制归纳与决策映射 |
| `output/onboarding-dispatch-20261111/dispatch-cards.md` | 新增 | 5 张待派单卡（UNALLOCATED，尚未派单） |
| `docs/05-references/research/open-pencil-kk-studio-comparison-2026-11-10.md` | 追加补遗 | 2026-11-11 guided setup 观察，原 §1–§7 不改写 |
| `docs/reference/competitor/INDEX.md` / `COMPETITOR_CONCLUSIONS.md` | 追加 | OpenPencil 收录与 `KW09` |

## 2. 关键设计取舍

- **不新建第二套连接表**：连接记录仍由 `src/domain/providerConnections.ts` 与 `kk_config_*` 权威持有；新模块只存 `selectedConnectionId` 引用。
- **状态词表是投影，不是新状态源**：`deriveOnboardingConnectionView` 从既有 `connectionState` + `verificationStatus` + 探测结果派生八态；`verificationStatus !== verified` 或没有成功的连接测试时一律 `unknown`，**不得显示配置成功**。
- **冷却到期 ≠ 验证通过**：`isConnectionReady` 只解除调度阻断，仍需新的 `testOk: true` 才能显示 `connected`（首轮单测第 12 条因此修正，见 §3）。
- **取消/失败不产生半配置**：`cancel` 与 `connection_failed` 为 no-op，不推进状态、不递增 `revision`。
- **重跑不清凭据**：`done + rerun → in_progress`，`selectedConnectionId` 与 `inboundMcpClientIds` 原样保留。
- **默认无主 Agent、MCP 入站默认全关**：初始值 `globalDefaultMainAgentId: "none"`，避免未探测就宣称已配置；入站开关默认空数组，避免启动时改写外部客户端文件。
- **纯领域层**：只依赖同层 `configTools.ts` / `providerConnections.ts` 与 `zod`，无 React / Tauri / IO（`R-ARCH-02`）；`assertOnboardingConfigSafe` 复用既有密钥守卫。

## 3. 门禁与反向验证

| 检查 | 结果 |
| --- | --- |
| `npm run typecheck` | EXIT=0 |
| `tests/unit/onboardingState.test.ts` | 23 tests / **23 pass** / 0 fail |
| 反向验证 | 临时把「必须重新探测才能显示成功」回退成旧行为 → 1 条如预期失败；恢复后 23/23 通过，`onboardingState.ts` SHA256 与修复版一致 |
| `npx eslint` 定向两个新文件 | EXIT=0 |
| `check-governance.mjs` | EXIT=0（234 tasks / 0 violations；Architecture R1–R8 全 0） |
| `check-markdown.mjs` | EXIT=0（166 active files / 0 violations） |
| `index:check` | EXIT=0 |
| `rules:check` | **EXIT=1，1 条预存违规**：`AGENTS.md` 12053 bytes 超 12000 预算；本轮未碰该文件，按 PRE-EXISTING FAILURE 保留 |

首轮单测曾出现 1 条失败（`cooldown` 到期期望 `connected`）。根因是测试期望把「冷却到期」当成「已重新验证」，与 `providerConnections.ts` 的 `isConnectionReady` 注释及「未验证不得显示成功」冲突。处理方式为**收紧实现 + 修正期望 + 增加一条新断言**，不是弱化断言：现在到期后必须 `testOk: true` 才显示 `connected`，否则 `unknown`。

## 4. 仍未完成（保持原边界）

- Figma 未定稿 → 引导界面与设置页接线仍 `BLOCKED`（`D-SYNC-01` / `D-SYNC-03`），本轮**未写任何 TSX / CSS / Token**。
- D1–D11 仍是建议稿，D1 `CONFLICT` 未裁决；`ADR-038` 保持 PROPOSED。
- 未做 runtime 持久化、设置页接线、真实 Provider 探测、MCP 客户端配置写入、跨端同态。
- `TASK-PROV-BYOK-001`、`TASK-AGENT-001`、`TASK-DESIGN-COMPOSER-20261110` 状态原样保留；42 项功能真实度不升级。
- 无 commit / push / merge / 分支 / worktree；未跑全量 `npm run verify` / `npm test` / `lint`（纯新增领域层，且 `rules:check` 有预存失败）。

审核通过后由老大批准再合回主线。

---

## 追加：运行时持久化层（2026-11-11 01:37「继续」）

用户 01:37 指示「继续」，据此推进 `ONBOARD-CONFIG` 的技术部分（仍不碰 UI / Figma）。

| 文件 | 动作 | 内容 |
| --- | --- | --- |
| `src/runtime/storage-contract.ts` | 追加 1 行 | 在既有 `BROWSER_STORAGE_KEYS` 注册 `onboarding: "kk-studio-next:onboarding:v1"`，不另造存储键 |
| `src/runtime/onboardingStore.ts` | 新增 | repository：read / write / rollback / reset / subscribe；`revision` 乐观锁、写前无密钥快照、损坏原文保留到 `:corrupt`、存储失败不丢状态、损坏回退不删证据 |
| `tests/unit/onboardingStore.test.ts` | 新增 | 14 条：往返、并发冲突、密钥与未知字段拒绝、损坏保留、存储抛错、订阅隔离、回滚单调 revision、重启续跑、rerun 端到端、落盘无凭据字段 |
| `.tmp/board/ONBOARD-*.txt` | 新增 5 个 | 5 张派单卡就位，`UNALLOCATED`，未认领、未登记 owner / branch / worktree |

设计要点：domain 层保持纯函数，IO 与订阅只在 runtime 层；`write` 失败一律返回 `code + 有效配置`，调用方不得假定写入成功；`rollback` 用 `current.revision + 1` 保持乐观锁单调；损坏数据按 `C-FACT-03` 保留而非删除。

### 门禁

| 检查 | 结果 |
| --- | --- |
| `npm run typecheck` | EXIT=0 |
| 两个定向单测（domain 23 + runtime 14） | **37 tests / 37 pass / 0 fail** |
| 反向验证 | 临时把乐观锁判定改为恒 false → `optimistic lock` 1 条如预期失败；恢复后 37/37，`onboardingStore.ts` SHA256 `068D767F…EC0` 与修复版一致 |
| 定向 `eslint`（5 个文件） | EXIT=0 |
| `check-markdown` / `index:check` | EXIT=0 |
| `check-governance` | 首次 EXIT=1「Stale task view / 235 tasks」；核查为**并发竞态**：另一 Agent 01:40:21 新增 `TASK-UNIFIED-CAPABILITY-CONTRACT-20261111`，01:40:39 已自行同步生成视图；**重跑 EXIT=0**（235 tasks / 0 violations，R1–R8 全 0）。本轮未改台账与视图 |
| `rules:check` | 仍为预存 `AGENTS.md` 12053 > 12000，未碰 |

### 剩余边界

逻辑层到此为止：**没有接线到 App / 设置页，没有 UI，没有真实 Provider 探测，没有写外部 MCP 客户端配置**。这些要么需要 Figma 定稿（`D-SYNC-03`），要么需要用户裁决 D1–D11 与正式派单。账本任务仍 TODO / unallocated / NOT_VERIFIED；`TASK-UNIFIED-CAPABILITY-CONTRACT-20261111` 等并发任务原样保留。无 commit / push / merge。
