# 文档入口

现行文档的 `updatedAt`/`snapshotDate` 使用项目日历日期（`Asia/Shanghai`）；原始运行回执保留带时区的时间戳。日期门禁在 UTC CI 也按同一项目时区判断，不把本地凌晨误判为未来，不以改旧日期或关闭检查规避失败。

本文件是 KK Studio 全部工程文档的索引与冲突裁决入口。找规则先查这里，不要凭记忆猜文件位置。

当前闭环需求与五阶段顺序见[本轮需求](changes/2026-11-09-local-closure/intent.md)、[验收规格](changes/2026-11-09-local-closure/spec.md)和[推进验证](changes/2026-11-09-local-closure/verification.md)。进度仍以任务台账为准。

所有 AI 的共同规则见仓库根的 [RULES.md](../RULES.md)、[AGENTS.md](../AGENTS.md) 与 [AI_RULES.md](../AI_RULES.md)。Claude、Gemini、Copilot、Cursor 的原生入口只指向这三份，不复制规则正文。开发 Agent 的八层物理落点见 [REPO-LAYOUT](architecture/REPO-LAYOUT.md) 的「开发 Agent 八层」；产品里的 agent、skills、mcp、commands 仍留在应用源码，不搬进工具配置目录。

## 阅读顺序

新会话或任意平台 AI Agent 的极简启动序列：

1. [RULES.md](../RULES.md) — 开工铁律，禁止项优先。
2. [AGENTS.md](../AGENTS.md) — 全平台通用架构地图、唯一 `kk-design.pen` 门禁与单主线约束。
3. [AI_RULES.md](../AI_RULES.md) — 人机全自动闭环分工与事实纪律。
4. [architecture/KK-CONTROL-FLOW-MAP.md](architecture/KK-CONTROL-FLOW-MAP.md) — **产品进度与界面控制下钻图**（配合 `kk-dev-mcp` `kk_context_pack` 或 `npm run dev:context` 按需展开目标 `MODULE.md`）。
5. [governance/PROJECT_STATE.md](governance/PROJECT_STATE.md) — 当前主线基线摘要（活跃任务查 `npm run task -- list --hot`，勿直接全量加载 [`governance/task-ledger.json`](governance/task-ledger.json)）。

## 工程文档

| 文档                                                                      | 承载内容                                               |
| ------------------------------------------------------------------------- | ------------------------------------------------------ |
| [SDLC](engineering/SDLC.md)                                               | AI 自主开发、风险分级、产物链和维护                    |
| [DEVELOPMENT-WORKFLOW](engineering/DEVELOPMENT-WORKFLOW.md)               | 任务领取、需求确认、状态流转、开发笔记、验证和竞品节奏 |
| [CODING-STANDARDS](engineering/CODING-STANDARDS.md)                       | 命名、文件规模边界、模块依赖方向、错误处理、状态管理   |
| [TESTING](engineering/TESTING.md)                                         | 测试分层、Playwright 运行契约、验收轮次与证据覆盖       |
| [DEVELOPMENT](engineering/DEVELOPMENT.md)                                 | 开发环境、命令与证明范围、UI 三个运行入口              |
| [BRANCH-POLICY](engineering/BRANCH-POLICY.md)                             | 分支命名、PR、squash 合并、回滚、pre-push 防线         |
| [REVIEW](engineering/REVIEW.md)                                           | 独立审核身份、必查范围、严重度与阻断条件               |
| [PROMPTING](engineering/PROMPTING.md)                                     | 用户口语转 engineering brief                           |
| [AI-EVALS](engineering/AI-EVALS.md)                                       | 规则回归场景与实际强制层的边界                         |
| [VERSIONING](engineering/VERSIONING.md)                                   | 版本号策略                                             |
| [LAUNCHER](engineering/LAUNCHER.md)                                       | 启动器行为                                             |
| [WINDOWS-INSTALLER](engineering/WINDOWS-INSTALLER.md)                     | Windows 安装器                                         |
| [WORKTREE-LIFECYCLE](engineering/WORKTREE-LIFECYCLE.md)                   | worktree 创建、登记、回收与落点                        |
| [AUTO-MERGE](engineering/AUTO-MERGE.md)                                   | 自动合并工作流与其未启用边界                           |
| [ROLLBACK](engineering/ROLLBACK.md)                                       | 回滚触发条件与执行                                     |
| [RELEASE-CHECKLIST](engineering/RELEASE-CHECKLIST.md)                     | 桌面发布与升级验证清单、预发布体检、升级三原则         |
| [COMPETITIVE-LEARNING-POLICY](engineering/COMPETITIVE-LEARNING-POLICY.md) | 竞品学习与品类跟进方针、共识基线与持续增进机制         |

> 本表必须完整覆盖 `docs/engineering/` 下的全部 `.md`。新增工程文档必须同步本表，`npm run index:check` 会校验。

## 架构文档

本轮完整整顿范围见[四文档需求覆盖与验收总清单](changes/2026-10-28-modularity-p0/four-document-coverage.md)，来源指纹与逐章索引见[四份原文记录](changes/2026-10-28-modularity-p0/four-document-sources.json)。最近五项仅为优先批次，不能代表全部P/STD/ORG范围。

模块化整顿的现行规则见[MODULARITY](architecture/MODULARITY.md)，技术决定见[ADR-026](architecture/adr/ADR-047-modular-capability-architecture.md)与[ADR-027](architecture/adr/ADR-027-architecture-ratchet-and-dependency-cruiser.md)。当前P0实施与未整合边界见[交付验证](changes/2026-10-28-modularity-p0/verification.md)。

Zod 运行时安全副本升级见 [ADR-034](architecture/adr/ADR-034-zod-security-runtime-upgrade.md) 及 [安全验证](changes/2026-10-28-zod-security/verification.md)。

`architecture/`：运行时架构、数据存储与数据分级。

| 文档                                                                            | 承载内容                                    |
| ------------------------------------------------------------------------------- | ------------------------------------------- |
| [REPO-LAYOUT](architecture/REPO-LAYOUT.md)                                      | 目录、参考、vendor与文档生命周期规则        |
| [DEPRECATIONS](architecture/DEPRECATIONS.md)                                    | 弃用/兼容登记与移除证据入口                 |
| [ARCHITECTURE](architecture/ARCHITECTURE.md)                                    | 进程模型、模块依赖、数据流                  |
| [KK-CONTROL-FLOW-MAP](architecture/KK-CONTROL-FLOW-MAP.md)                      | 界面控制与能力下钻图；进度快照随 features:write 刷新 |
| [DATA-STORAGE](architecture/DATA-STORAGE.md)                                    | 存储 schema、生命周期、迁移                 |
| [DATA-CLASSIFICATION](architecture/DATA-CLASSIFICATION.md)                      | 数据分级与处理约束                          |
| [AIG-SWARM-RELAY-ARCHITECTURE](architecture/AIG-SWARM-RELAY-ARCHITECTURE.md)   | AIG 蜂群自驱接力与正交分轨协同架构规范      |
| [UNIVERSAL-EXTERNAL-APP-BRIDGE](architecture/UNIVERSAL-EXTERNAL-APP-BRIDGE.md) | 外部成熟专业软件侧车与微型 MCP 架构规范    |
| [SUPER-AGI-TERMINAL-HARDWARE-ADAPTATION](architecture/SUPER-AGI-TERMINAL-HARDWARE-ADAPTATION.md) | 超级 AGI 终端与本地模型硬件动态调优架构规范 |
| [GENERATION-PLATFORM](architecture/GENERATION-PLATFORM.md)                      | 生成平台接入                                |
| [LEGACY-MIGRATION](architecture/LEGACY-MIGRATION.md)                            | 旧工程能力 keep/migrate/rebuild/reject 清单 |
| `architecture/adr/`                                                             | 架构决策记录                                |
| [ADR-025](architecture/adr/ADR-025-mobile-12ai-originals-and-video-recovery.md) | Mobile 12ai 原件与视频查询恢复              |
| [ADR-026](architecture/adr/ADR-026-desktop-provider-network.md) | 桌面模型 API 出站线路 |

## UI 文档

唯一设计真值文件为 [`design/kk-design.pen`](../design/kk-design.pen)（严禁新增额外 `.pen` 文件，由 `npm run pen:check` 拦截并自动校验 134 项 Pen 变量与 `tokens.css` 同步）。历史 [`scripts/figma-audit/`](reference/figma-audit.md) 仅保留迁移溯源；命令入口见 [DEVELOPMENT](engineering/DEVELOPMENT.md)。

[UI_INDEX.md](UI_INDEX.md) 是 **本地 UI 规范导航入口**，登记 `design/kk-design.pen` 六大顶层画板（`00`–`05`）、规范映射与同步流程。UI 修改遵循 [AGENTS.md](../AGENTS.md) 与 [FIGMA-SYNC.md](FIGMA-SYNC.md) 的设计先行规则。该索引的 §1 表是完整映射，新增 UI 文档须同步它。各文件分工：

| 文档                              | 承载内容                                               |
| --------------------------------- | ------------------------------------------------------ |
| [DESIGN.md](../DESIGN.md)         | Figma 派生概览、专项规则导航与当前 CSS 生成 token 投影 |
| [FIGMA-SYNC](FIGMA-SYNC.md)       | Figma 同步管线、机械可逆命名与组件三层 Token 化规范    |
| [UI_RULES](UI_RULES.md)           | 零件规则、交互约束、复用约束                           |
| [UI_ARCHETYPES](UI_ARCHETYPES.md) | 五种页面类型与选型                                     |
| [DESIGN_TOKENS](DESIGN_TOKENS.md) | token 数值索引                                         |
| [DESIGN-SYSTEM](DESIGN-SYSTEM.md) | 颜色与基础组件                                         |
| [UI_SPEC](UI_SPEC.md)             | UI 运行与验证规范                                      |
| [FRONTEND-SPEC](FRONTEND-SPEC.md) | 前端工程基线：技术栈、弹窗、供应商连接                 |

`UI-STANDARDS.md` 与 `UI-ALIGNMENT.md` 已合并，保留为重定向存根，**不承载现行规则，也不要更新它们**；二者同样登记在 `UI_INDEX.md` §1.3。历史正文在 `archive/ui-history/`。

## 治理文档

`governance/`：项目级当前状态、规范索引、任务账本、已知问题和 AI 交接。不重复 feature change evidence。

| 文档                                                         | 承载内容                                                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| [task-ledger.json](governance/task-ledger.json)              | **任务状态唯一事实源**                                                                    |
| [TASK_LEDGER.md](governance/TASK_LEDGER.md)                  | 账本生成视图，由 `npm run governance:write` 产出，不手改                                  |
| [TASK_STATUS](governance/TASK_STATUS.md)                     | 任务状态日期快照（current 路由；带 docId/updatedAt/source/status/supersededBy，不改状态） |
| [PROJECT_STATE.md](governance/PROJECT_STATE.md)              | 当前项目事实                                                                              |
| [AI_HANDOFF.md](governance/AI_HANDOFF.md)                    | AI 最短恢复入口（current 路由；历史证据回到 dated change package）                        |
| [PROJECT_GOALS](governance/PROJECT_GOALS.md)                 | 项目目标                                                                                  |
| [SPEC_BASELINE](governance/SPEC_BASELINE.md)                 | 各类状态的唯一来源映射                                                                    |
| [AUTHORITY_MAP](governance/AUTHORITY_MAP.md)                 | 领域事实归属；冲突顺序以本文件「权威优先级与冲突裁决」为准，JSON `precedence` 只作投影    |
| [KNOWN_ISSUES](governance/KNOWN_ISSUES.md)                   | 已知问题清单                                                                              |
| [WORKSPACE_MAP](governance/WORKSPACE_MAP.md)                 | 本机审计路径分布（非跨设备契约）                                                          |
| [RETENTION_MANIFEST](governance/RETENTION_MANIFEST.md)       | 保留意图声明（不授权删除或移动）                                                          |
| [MARKDOWN_AUDIT](governance/MARKDOWN_AUDIT.md)               | Markdown 链接审计与历史勘误索引                                                           |
| [UNIFIED-PROJECT-RULES](governance/UNIFIED-PROJECT-RULES.md) | 跨主题统一规则、目录/命名、编码流程、冲突裁决与规则变更机制                               |

> 本表必须完整覆盖 `docs/engineering/`、`docs/architecture/`、`docs/governance/` 下的全部 `.md`。`npm run index:check` 会校验覆盖率、ADR 编号唯一性与单一 ADR 目录。

`PROJECT_STATE.md` 与 `AI_HANDOFF.md` 使用稳定 `docId` 和 `updatedAt`。`PROJECT_STATE.md` 承载当前事实，`AI_HANDOFF.md` 只承载恢复入口；历史 change package 不参与当前路由。旧入口必须写 `status: superseded` 与 `supersededBy`，同一 `docId` 不得出现两份 `current`。

## 其他目录

本轮既有按钮续修入口：[TASK-223 intent](changes/2026-10-14-action-usability-223/intent.md)、[spec](changes/2026-10-14-action-usability-223/spec.md)、[plan](changes/2026-10-14-action-usability-223/plan.md)、[verification](changes/2026-10-14-action-usability-223/verification.md)、[review](changes/2026-10-14-action-usability-223/review.md)。任务状态仍回读账本，索引不新增验收结论。

| 目录           | 职责                                                                                                            |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| `changes/`     | 一次可审计的交付包：`intent` / `spec` / `plan` / `verification` / `review`                                      |
| `features/`    | 功能卡与注册表看板，功能状态的唯一来源                                                                          |
| `templates/`   | 交付包与功能卡模板                                                                                              |
| `reference/`   | Figma、截图与外部参考索引                                                                                       |
| `evidence/`    | 已审历史证据保留；新运行日志/截图/报告先放容器 output/<task>/，只把经审阅的最小摘要或稳定回归夹具纳入仓库       |
| `archive/`     | 只读历史材料，不作为当前状态                                                                                    |
| `superpowers/` | 历史技能沉淀与过程稿（与 `archive/` 分工：`archive/` 存被取代的文档，`superpowers/` 存技能/计划过程稿），均只读 |

## 顶层文档

`docs/` 顶层只允许索引类与规范族入口。现存两份共享记忆文档不在上表各目录内，在此登记：

| 文档                                      | 承载内容                                                 |
| ----------------------------------------- | -------------------------------------------------------- |
| [MEMORY-CONTRACT](MEMORY-CONTRACT.md)     | 共享记忆契约：本机 Agent 的文件读写契约（产品功能规格）  |
| [MEMORY-GOVERNANCE](MEMORY-GOVERNANCE.md) | 记忆运维检查表：MEMORY-CONTRACT 的审计入口，不替换契约   |
| [PROGRESS](PROGRESS.md)                   | 里程碑流水，只记录已发生的变更并引用证据，不替代任务状态 |
| [agent-backends](agent-backends.md)       | 主 Agent 后端选择说明：第一期多后端优先级与就绪条件判定，阐明 dsh-superagent 现阶段不嵌入原因与薄兜底策略 |
| [agent-dispatch](agent-dispatch.md)       | 面向用户的 Agent 调度分工说明：阐明主 Agent 只规划、子 Agent 动手干活与额度轮转机制 |

## 容器层与产物区（仓库外，无版本管理）

| 位置                              | 职责                                                                               | 入口                                        |
| --------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------- |
| `D:/KK Design/`（容器）           | 非 git 仓库；worktree 唯一合法落点 `.worktrees/`                                   | 容器上手：`D:/KK Design/README.md`          |
| `D:/KK Design/docs/`              | 容器级文档：竞品/审计/方案/架构参考/API 契约（**不承载现行规范**）                 | 容器文档索引：`D:/KK Design/docs/README.md` |
| `D:/KK Design/.tmp/output/`            | 任务运行输出、交付物与恢复包；恢复原件按 receipt/hash 保护，任务状态仍回读仓库账本 | 任务输出入口与收据                          |

旧容器路径 `.verification/`、`.workbuddy/memory/` 已不作为现行入口：验证证据归容器 `output/`，共享思维与历史记忆归档见下方「本地记忆机制」。

## 源码、数据与文档的落点

| 内容                 | 唯一落点与边界                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------- |
| Desktop/Web 共享源码 | src/ 的现有 domain、features、components、runtime、styles；就近组织，按职责拆分                   |
| Desktop 原生壳       | src-tauri/；IPC、文件和凭据能力不搬进浏览器领域层                                                 |
| Native Mobile        | 独立 mobile/ 工程，入口见[架构](architecture/ARCHITECTURE.md)；响应式 Web 窄屏不等同于原生验收 |
| 静态设计与 demo      | public/design/figma、public/fixtures/demo；保留版本化来源，不把真实生成原件混入 fixtures          |
| 构建与依赖缓存       | dist、node_modules、target、vendor 构建输出默认留在产物区；已版本化宿主 schema 仍按其输入契约审阅 |
| 用户项目、原件和凭据 | 原数据根与系统凭据库；仓库、文档、测试报告不保存秘密或生产用户快照                                |
| 当前规则与状态       | 本索引路由到主题唯一承载文件；功能看注册表，任务看账本，生成视图不手改                            |
| 任务证据与恢复       | output/<task>/ 保留运行模式、SHA、hash、恢复清单；历史证据不重写成新 PASS                         |

新规则改对应承载文件和索引，不另建“统一规范副本”；交付包只记录本任务的意图、约束、实际变更与证据，不复制整套规范。历史目录和用户资料的删除/移动是独立授权与恢复流程。

## 权威优先级与冲突裁决

同一问题存在多份说法时，按以下顺序裁决，**上位覆盖下位**：

1. **当前用户意图** — 决定产品目标。任何文档都不能与之对抗。
2. **[`RULES.md`](../RULES.md) 与 [`AGENTS.md`](../AGENTS.md)** — 全部 AI 的开工铁律与最高技术/UI/安全边界入口。
3. **[`AI_RULES.md`](../AI_RULES.md)** — 协作分工、事实纪律、交付要求。
4. **专项规范** — 本文件索引表中的 engineering / architecture / UI / governance 文档，各自领域内唯一来源。
5. **`src/` 实际代码与运行证据** — 说明当前实际怎样。

裁决细则：

- **代码与规范冲突**时，不能默认以代码为准。先判断是实现缺陷还是规范过时，写明依据，并同步修正对应一侧。历史错误保留原貌，用追加勘误处理。
- **同层级文档冲突**时，以本文件的承载内容划分为准：一份文档只承载一类事实。若两份文档出现同类条目，说明归属划分有误，需删除其中一处并补链接，不允许两处都留。
- **汇总文档不新增事实**。`TASK_LEDGER.md`、`docs/README.md`、看板等派生视图只能从来源生成或索引，不手工维护第二份内容。
- **历史材料不参与裁决**。`archive/` 与已合并存根只用于追溯。
- **当前文档按稳定身份更新**。任务使用稳定 `taskId`，文档使用稳定 `docId`；更新时修改 `updated`/`updatedAt` 和来源，不因日期新建第二条 current。旧版本保留历史含义并通过 `supersededBy` 指向新入口；文件名、目录名和 mtime 不能单独决定最新版本。
- 规则变更必须同步「门禁映射」：`docs/engineering/CODING-STANDARDS.md` 的门禁表列出了每条规则对应的可执行检查，新增或放宽门禁时同表更新。

## 文档与代码同步

| 改动类型                       | 必须同步                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------- |
| 新增/移除功能                  | `features/features.registry.json` + `features/feat-*.md`，跑 `npm run features:write` |
| 数据结构、存储、协议、依赖变化 | `architecture/adr/` 新增 ADR                                                          |
| 门禁脚本变化                   | `engineering/CODING-STANDARDS.md` 门禁表                                              |
| 测试命令或配置变化             | `engineering/TESTING.md` 对应章节                                                     |
| 任务状态变化                   | `governance/task-ledger.json`，再跑 `npm run governance:write`                        |
| UI 令牌或组件契约变化          | `UI_INDEX.md` 指向的唯一承载文件                                                      |

文档改动同样受门禁约束：`npm run markdown:check` 校验相对链接（跨仓库链接会失败，跨仓库引用写纯文本路径）；`npm run index:check` 校验本索引覆盖率、顶层文档覆盖率、ADR 编号唯一性与单一 ADR 目录；`npm run snapshot:check` 校验任务快照的日期、数据源和非权威声明；`npm run doc:commands:check` 校验文档中 `npm run` 脚本真实存在；`npm run delivery:check` 校验交付包完整性及[验收证据契约](engineering/TESTING.md#验收证据契约)。

`snapshot:check` 始终严格校验仓库内快照、当前治理入口与 current 唯一性，不依赖 checkout 的父目录。需要同时审计仓库外的容器快照时显式设置 `KK_CONTAINER_ROOT`；配置后文档缺失或头部无效均失败，空路径也失败。未配置时输出 `Container snapshots: not configured`，不代表仓库外文档已验收。

## 本地记忆机制

本地记忆是 **AI 客户端的上下文辅助机制**，不是产品功能、不是数据存储、不参与运行时，也不能作为事实来源。它的唯一作用是让 AI 在跨会话时快速恢复工作上下文。

入口分工：

| 层           | 位置                                                                                             | 内容                         | 更新规则                                           |
| ------------ | ------------------------------------------------------------------------------------------------ | ---------------------------- | -------------------------------------------------- |
| 项目共享交接 | [memlog.md](governance/ai-memory/memlog.md) 与同目录分领域记录 | 实际进展、决策与跨会话交接 | 通过 `scripts/governance/ai-memory.mjs` 追加留痕 |
| 历史记忆归档 | [ai-memory/archive/](governance/ai-memory/archive/) | 原 WorkBuddy 高价值历史记录 | 只读追溯，不覆盖当前工程规范 |
| 用户个人记忆 | AI 客户端的用户级记忆目录（各客户端不同） | 用户跨项目偏好与本机环境事实 | 只在用户明确要求长期记住时写入 |
| 任务账本     | 仓库内 `docs/governance/task-ledger.json`                                                        | 任务状态                     | 走门禁 `npm run governance:check`                  |

作用边界（重要）：

- 项目共享交接与历史归档位于主仓 `docs/governance/ai-memory/`，随 Git 版本管理；客户端个人记忆由各工具自行管理，不能假定会随仓库同步。
- 因此本地记忆不能替代仓库内文档。任何需要团队共享、需要跨设备、需要长期权威的内容，必须写进仓库文档。
- 本地记忆与仓库文档冲突时，**一律以仓库文档为准**。
- 记忆内容不构成授权。用户说过的话若只存在记忆里而仓库无记录，执行前仍需确认。

## 仓库外的工作区结构

`D:\KK Design\` 是容器目录，不是 git 仓库。真正的仓库根是 `D:\KK Design`。容器级结构规范见纯文本路径 `D:\KK Design\docs\REPO-STRUCTURE.md`，快速上手见 `D:\KK Design\README.md`。

worktree 落点：`D:\KK Design\.worktrees\TASK-ID-slug`。依赖准备与共享目录边界见[工作树生命周期](engineering/WORKTREE-LIFECYCLE.md)和[分支规则](engineering/BRANCH-POLICY.md)，不把主仓依赖联接作为所有任务的必选步骤。

P1纯契约与单一清单投影的草案见[ADR-028](architecture/adr/ADR-028-capability-manifest-projections.md)；[P1规格与映射](changes/2026-10-28-capability-contract/spec.md)区分声明候选、运行接线及未验收边界。

P3a–e依赖反转与兼容方案见[ADR-029](architecture/adr/ADR-029-feature-cycle-decoupling.md)；静态无环不代表主线或原生验收完成。

公开切片与宿主端口见[ADR-030](architecture/adr/ADR-030-public-feature-entries.md)。

插件权限与实验隔离见[ADR-031](architecture/adr/ADR-031-plugin-permissions-and-sandbox.md)。

独立图片能力与三端资产溯源见[ADR-032](architecture/adr/ADR-032-independent-image-capabilities-and-lineage.md)。

ComfyUI双态画布卡片与本机托管见[ADR-033](architecture/adr/ADR-033-comfy-canvas-runtime.md)。

确定性作用域记忆 V2 与兼容投影见 [ADR-035](architecture/adr/ADR-035-scoped-memory-v2.md)。

真实多模态持久任务契约见 [ADR-036](architecture/adr/ADR-036-durable-multimodal-generation.md)；[阶段3实施包](changes/2026-11-04-multimodal/verification.md) 保留源树的历史证据，当前整合验收见[六支柱接线](changes/2026-11-04-e2e-wiring/verification.md)。

- [深水区创作契约与兼容恢复](architecture/adr/ADR-037-deep-water-creative-contracts.md)

项目创作模式与资产评价的持久化边界见 [ADR-056](architecture/adr/ADR-056-creative-project-context.md)。
