# 竞品学习与品类跟进方针

- 制定：2026-10-26。依据： [`docs/changes/2026-10-26-ai-drama-canvas-research/`](../changes/2026-10-26-ai-drama-canvas-research/) 研究包（AI 短剧/视频创作工作台品类，7 仓库 + 生态）。
- 定位：本文件是 [`DEVELOPMENT-WORKFLOW.md`](DEVELOPMENT-WORKFLOW.md) 第 8 节"竞品迭代节奏"的品类化展开，规定 KK-Studio **如何从竞品学习功能与优点、如何转化为本地交付、如何持续增进**。它不改变既有治理权威顺序，也不替代功能卡与任务账本。

## 1. 第一原则：学"共识模式"，不学"单点功能"

单点功能（某个按钮、某个面板）可以随时抄走；共识模式（多数收敛的架构选择）决定产品五年不返工。学习动作按此排序：

1. **共识模式优先对齐**：品类里 ≥3 家独立收敛的做法，直接作为 KK 的设计输入，争论"要不要做"没有意义，只讨论"怎么适配 KK 架构"。
2. **单点亮点按差距评估**：只有 1 家有的做法，先问"它解决了什么 KK 真实存在的痛点"，再决定是否实验；不为对称而做。
3. **KK 已有 REAL 能力不推倒**：对齐模式不等于重写；FEAT-001 画布已 REAL，演进路线是"换底座/加适配层"，不是"废弃重来"。

## 2. 共识基线（2026-10-26 快照）与 KK 对齐状态

| # | 共识模式 | 品类证据 | KK 状态 | 动作 |
|---|---|---|---|---|
| C1 | 无限画布是唯一交互范式（节点+连线+参考关系） | 7/7 | FEAT-001 REAL | 保持；补参考关系语义 |
| C2 | Agent 经 MCP 操作画布（MCP 服务端侧） | 5/7 有显式 MCP/agent 宿主 | FEAT-012 仅客户端 | **优先补**：画布与功能工具化输出为 MCP tools（FEAT-030 契约扩展） |
| C3 | Skills 作为方法载体（版本/锁定/回退） | 4/7 + 独立内容品类 | FEAT-011 PARTIAL | 半对齐：补 skills-lock 式版本锁定与回退 |
| C4 | 插件系统 + 脚手架生成器 | 4/7 | features/plugins PARTIAL | 半对齐：先契约后脚手架 |
| C5 | BYOK + OpenAI 兼容 + 多供应商 + 中转站适配 | 7/7 | FEAT-002/032 同向 | 保持；评估"自定义调用脚本"能力 |
| C6 | 本地优先 / 数据自持 | 3/7 显式 + 其余可自部署 | 本地数据策略已定 | 保持 |
| C7 | 持久任务编排（队列/重试/进度） | Waoowaoo Temporal；影策队列重试 | FEAT-024 PARTIAL | **优先补**（见 §4 L2） |
| C8 | 线性阶段流程 + 人工介入点 | 火宝 4 Agent 分工 + 每步可改 | creation 流程已有阶段 | 半对齐：显式化"每阶段人工确认点" |
| C9 | React 19 + Vite 7/8 + TS 新代次栈 | 前端收敛 | React 18.3 + Vite 7 | 随主版本升级窗口处理，不单独立项 |
| C10 | AGENTS.md 驱动 AI 协作开发 | 7/7 | KK 已有完整体系 | **KK 输出而非输入**：可对外输出经验 |

## 3. KK 的差异化立足点（不跟随清单）

以下为竞品缺失或弱项，是 KK 的护城河，**不因竞品压力而降级或让路**：

- **治理体系**：AGENTS/AI_RULES/ADR/task-ledger/十道门禁。竞品 7 家中无同类（最接近的是 Waoowaoo 的架构门禁脚本）。
- **三端同态战略**：Desktop→Web→Mobile 顺序与双端切换同态证据验收。竞品最多到"五端并行无治理"（Toonflow）。
- **平台层**：账号、云同步、积分/额度（FEAT-017/018/019）。纯开源竞品均无；这是 KK 与"玩具级工作台"的分界线。
- **MCP 双向**：入站（外部 Agent 客户端接入）+ 出站（KK 连接外部 MCP）双链路。竞品只有单侧。
- **记忆契约**：`docs/MEMORY-CONTRACT.md` 产品层用户记忆。竞品无对应物。

## 4. 学习 Backlog（按优先级；均为候选，须走正常任务流）

> 以下不是批准清单。每项进入账本后按 SDLC 执行；静态研究不等于可交付。L0–L3 的工程化展开（Wave 划分、验收、依赖、风险）见 [`docs/changes/2026-10-26-kk-optimization-roadmap/roadmap.md`](../changes/2026-10-26-kk-optimization-roadmap/roadmap.md)（DRAFT，待批准）。

| 优先级 | 动作 | 对应 FEAT/领域 | 来源依据 | 备注 |
|---|---|---|---|---|
| L0 | ComfyUI 出图链接线：补 Tauri invoke 桥，接入 submitImageCommand→executeTask，逐任务取消/重启恢复 | FEAT-004/005 | 二开生态最热需求（huobao-drama-comfyui 等 6+ 二开）；代码已写未接 | 现成活，缺口明确，最高性价比 |
| L1 | 画布底座引入评估：tldraw SDK（商业授权）vs Excalidraw（开源）vs leafer，50 个自研文件降为适配层 | FEAT-001 | C1 共识 + 影策/BeefTV/ComfyArt 均用库 | 需许可与迁移风险评估；ALE 灰度替换 |
| L1 | MCP 服务端侧：画布操作与生成能力输出为 MCP tools | FEAT-012/030 | C2 共识；无限画布 canvas-agent 模式 | 与出站 MCP 客户端共用契约层 |
| L2 | Skills 版本管理：安装锁定（skills-lock 式）、版本回退、私人改写 | FEAT-011 | C3 共识；BeefTV 市场设计 | 先契约后市场 |
| L2 | 持久任务编排：评估 Temporal 式 durable workflow 或轻量替代（journal + 恢复） | FEAT-024 | Waoowaoo 实践 | 与现有 reservation/health/journal 衔接，不引入双轨 |
| L2 | Agent 三段式：规划→执行→回读检查产物 | FEAT-030 | BeefTV 25 节点实例模式 | 适配现有编排契约 |
| L3 | 插件脚手架 + 包市场 | features/plugins | C4 共识；Toonflow 四 scaffold | 契约稳定后再工业化 |
| L3 | 线性流程人工介入点显式化 | creation | C8；火宝模式 | UI 层改进 |
| L3 | 3D 导演台预演（three/fiber） | 画布增强 | 影策/Toonflow/Pi-Paper 均有 | 依赖 L1 底座决策 |
| L3 | 电商垂直场景验证（Canvex 模式） | 新 feature 候选 | 用户业务背景 | 需用户确认场景优先级 |
| L2 | 首次引导选主 Agent：引导与设置共用配置源、三层契约分离、状态词表与 MCP 双向开关 | onboarding / agent / mcp | `KW08` pen.dev 静态观察（2026-11-10） | 已收录为 `TASK-ONBOARD-PRIMARY-AGENT-20261110`（TODO / unallocated，只收录不实现）；须先裁决 D1-D11 与 Figma 定稿 |
| L1 | 统一能力与连接契约中枢：把分散的连接状态语义、能力声明、动作/完成契约、外部接入声明与配置入口收敛为单一事实源 | onboarding / mcp / runtime / canvas | `KW10` 2026-11-11 只读盘点 + 三份机制输入归纳 | 已收录为 `TASK-UNIFIED-CAPABILITY-CONTRACT-20261111`（TODO / unallocated / NOT_VERIFIED，只收录不实现）；须先裁决 9 项待确认零散点，不替代三条 11-10 任务 |

## 5. 持续增进机制

### 5.1 节奏（挂接 DEVELOPMENT-WORKFLOW.md 第 8 节）

- **每周短观察（30 分钟量级）**：GitHub topic 扫描（`ai-video`、`infinite-canvas`、`short-drama`、`ai-agents`）+ 已跟踪仓库 release/star 增速。
- **每两周路线复盘**：对照 §4 Backlog 与 §2 基线表，更新对齐状态；输出记入 `docs/reference/competitor/` 或对应 change package。
- **触发式研究**：竞品发布重大版本、品类出现新共识模式、或 KK 功能卡出现"竞品已有而 KK 缺"的差距时，随时开研究包。

### 5.2 入库标准（沿用 INDEX.md，不另立）

新材料必须能回答：研究了哪个外部对象、何时、什么模式、留下什么证据、静态/运行/账号/费用边界。关键词命中不自动入库。

### 5.3 学习→落地闭环

```
竞品观察/研究 → 回写 COMPETITOR_CONCLUSIONS.md（结论+边界）
            → 差距映射到 FEAT 卡/账本任务（L0-L3 排序）
            → SDLC 正常流程（spec/plan/门禁/REAL 证据）
            → 合并后更新 §2 基线表对齐状态
```

- 转化率纳入每周任务整理的观察指标（与 DEVELOPMENT-WORKFLOW.md 第 8 节现有指标合并）。
- **禁止**：静态比较、截图或竞品未运行的材料提升 KK 完成度；只有本地实现 + 适用运行验证 + 交付门禁才能关闭候选。

### 5.4 证据与合规纪律

- 一切竞品功能描述默认 `runtime_verified=false`；文章案例、star 数、自述制作记录均为项目自述，引用时标注。
- **许可评估前置**：tldraw 为商业授权（捆绑需 license，无 key 显示 badge）；BeefTV 新内容为 Source Available；引入任何竞品资产前必须过许可评估，禁止直接复制源码/CSS/提示词。
- 不复制竞品服务端假设、模型池或计费逻辑；只复用可公开验证的契约与模式。
- **许可归属与隔离引入统一走 §7 的 R-OSS 门**：静态研究只作设计输入；是否允许引入源码、以何种 `integrationType` 引入、以及署名记录，一律以 [`config/oss-attributions.json`](../../config/oss-attributions.json) 与 `npm run governance:check` 的裁决为准。

## 6. 本方针的维护

- 每次路线复盘检查 §2 基线表是否需修订（新共识出现时新增行，标注日期与证据）。
- 每完成一个 L 级动作，在表格"KK 状态"列更新并注明关联任务/功能卡。
- 本文件与 `docs/reference/competitor/INDEX.md`、`COMPETITOR_CONCLUSIONS.md` 同步更新，保持单一事实源。
- 每次新增或撤回开源参考，同步更新 [`config/oss-attributions.json`](../../config/oss-attributions.json)；台账是**署名/许可台账**，不是任务清单，不替代 `task-ledger.json`（`RULE-ONE-LEDGER`）。

## 7. R-OSS 高星开源择优门与许可归属硬门禁（2026-11-11）

> 任务 `TASK-OSS-GOVERNANCE-RULE-20261111`。本节是 [`RULES.md`](../../RULES.md) `RULE-NO-REINVENT` / `R-ARCH-03` 的可执行展开，不改变既有治理权威顺序，不替代功能卡与任务账本，也不改写 §1–§6 的既有结论。**规则优先：未过本节门禁的实现不得进入合并流程。**

### 7.1 前置检索门（功能升级 / 性能优化的起手式）

**任何功能升级或性能优化动手实现之前，必须先检索领域内高星开源方案，或容器层象限 1 `D:/kk-studio/references/` 下的指定项目。** 无检索留痕的实现一律视为重复造轮子，按 `RULE-NO-REINVENT` 退回。

- 检索范围：GitHub 领域 topic / 高星仓库（star 只是热度信号，不是通过判据）、`references/` 已收录项目、现有 `vendor/` 与 `src/integrations/` 已有适配层。
- 检索留痕写入需求包或 `spec.md`：检索日期、关键词、候选清单、star 快照、来源 URL、许可初判、淘汰理由。**静态检索一律 `runtime_verified=false`**，不得据此提升 KK 功能真实度。
- 允许"检索后确认无可复用方案"这一结论，但必须写明检索过哪些候选与淘汰理由；不得以"没找到"省略检索步骤。
- 结论先落到 §4 Backlog 或正常任务流，再进入实现；静态研究本身不产生交付物。

### 7.2 三项筛查（择优吸收前逐项通过）

| # | 筛查 | 必答判据 | 不通过时的处置 |
|---|---|---|---|
| S1 | **协议安全** | 核验 LICENSE 头与 `git remote` 来源，写出 SPDX；是否属 MIT / Apache-2.0 / BSD / ISC；是否含商业授权、Source Available 或附加署名要求；是否与 KK 交付形态（Tauri 桌面端、私有分发）冲突 | 传染性许可一律降为 `inspired`（只吸收架构、自身代码纯净实现）；商业授权需单独批准；无 LICENSE 视为不可用 |
| S2 | **代码质量** | 维护活跃度、测试与类型覆盖、依赖体积与供应链风险、与 TS 5.6 / React 18 / Tauri 2 的契约兼容、是否有可隔离的稳定 API | 淘汰或仅作算法级借鉴；禁止无依据引入重量级第三方包；优先经 Adapter 隔离 |
| S3 | **UI 主权** | 是否会把竞品 UI 组件、CSS、视觉、页面结构或点击路径带入 KK；是否绕过 Figma 唯一真值（`D-SYNC-01`）与三层 Token（`D-TOKEN-01/02`） | 一律只取契约 / 算法 / 状态机层，UI 由 KK 按 Figma 自行实现；本节任务**严禁改动 UI 组件** |

三项结论按 `FACT` / `INFERENCE` / `UNKNOWN` 标注并回写台账 `note`；任一项 `UNKNOWN` 不得进入 `vendored`。三项全过才允许进入 §7.3 的隔离引入通道；只过 S1–S2 而 S3 不适用的纯后端方案，按 S3「不适用」显式记录。

### 7.3 许可红线与三种引入类型

| `integrationType` | 含义 | 允许的许可 | 落点 |
|---|---|---|---|
| `vendored` | 原样隔离引入上游源码 | **仅** MIT / Apache-2.0 / BSD / ISC | `src/integrations/oss/<name>/`，保留原 LICENSE 与版权文本，禁止反向导入 `src/features` / `src/components`（`R3`） |
| `adapter` | 成熟库经自身适配层封装 | **仅** MIT / Apache-2.0 / BSD / ISC | `src/integrations/oss/` 或既有 adapter，同样需署名 |
| `inspired` | 只吸收架构 / 契约 / 算法，纯净实现 | 不限（AGPL/GPL/LGPL 只允许此型） | **不得**在 `src/integrations/oss/` 落任何上游源码 |

- **红线**：`AGPL-3.0` / `GPL` / `LGPL` 项目**严禁复制、翻译或打包源码**，只准吸收架构并用 KK 自身代码纯净实现（clean-room）。已核验的受限对象：`CodexPlusPlus`（AGPL-3.0）、`infinite-canvas-tigerowo`（AGPL-3.0）、`sub2api`（LGPL-3.0，`docs/features/feat-038` 只做客户端适配，本机 `D:/sub2api` 为外部独立服务）。
- 商业授权 / Source Available（如 tldraw、BeefTV 新内容）不因 star 高而放宽，须先过许可评估并单独批准（沿用 §5.4）。
- `src/integrations/oss/` 目录当前不存在，视为**零隔离引入**；一旦新增任一子目录，门禁立即生效。历史 `vendor/canvas-agent`、`vendor/canvas-proxy` 的 MIT 搬入属既有事实，不在本门禁管辖范围，迁移时才需补登记为 `vendored`。

### 7.4 统一台账（[`config/oss-attributions.json`](../../config/oss-attributions.json)）

`attributions` 与 `restrictedReferences` 中每条记录**必须**含以下七字段，缺一即门禁失败：

| 字段 | 约束 |
|---|---|
| `name` / `author` | 非空字符串；`name` 全局唯一，用于与 `src/integrations/oss/<dir>` 归一化匹配 |
| `repoUrl` | `https://` 起始的上游仓库地址 |
| `license` | SPDX 字符串；`vendored`/`adapter` 必须命中 `policy.allowedLicenses` |
| `integrationType` | `vendored` \| `adapter` \| `inspired` |
| `usedInModules` | 字符串数组；`vendored`/`adapter` 必须显式指向 `src/integrations/oss/<dir>`；`inspired` 可填文档 / 研究引用路径或空数组 |
| `note` | 核验来源（LICENSE 头、remote、日期）、三项筛查结论与边界声明 |

`policy` 同时存放 `allowedLicenses`、`deniedLicenses` / `deniedLicenseFamilies`、`integrationTypes`、`isolatableIntegrationTypes` 与 `vendoredRoot`，作为门禁的唯一许可事实源，禁止在脚本里另写一套白名单。

### 7.5 硬门禁接线与失败条件

- 校验实现：[`scripts/governance/oss-attributions.mjs`](../../scripts/governance/oss-attributions.mjs)（纯函数 + 独立 CLI），由 `scripts/check-governance.mjs` 聚合，**接入 `npm run governance:check`**，单测见 `tests/unit/ossAttributions.test.ts`。
- **直接失败**的条件（任一命中即 `EXIT=1`，不得通过调基线、删断言或改脚本绕过）：
  1. `src/integrations/oss/` 下任一组件目录在台账中找不到署名记录，或匹配到多条记录（歧义）；
  2. 该目录或任一 `vendored`/`adapter` 记录出现 `AGPL` / `GPL` / `LGPL` 家族许可，或出现白名单外许可；
  3. `inspired` 或 `restrictedReferences` 记录竟然在 `oss/` 落了源码；台账缺文件、JSON 损坏、七字段缺失、`repoUrl` 非 https、名称重复；
  4. `oss/` 根目录散落源码文件（必须收纳进具名组件目录并署名）。
- 门禁只读、不改产品源码；`governance:write` 只生成任务视图，不得用于放行本门禁。

### 7.6 闭环与首批已核验清单

```
检索留痕 → S1/S2/S3 三项筛查 → 台账登记（含 note 边界）
        → 正常任务流实现（纯净实现或隔离引入）
        → npm test + npm run governance:check → 合并后更新 §2 基线表与本文件
```

2026-11-11 首批写入台账的已核验记录（依据 `references/` 各仓库 LICENSE 头 + `git remote get-url origin`，**均为静态核验，非运行验证**）：

| 记录 | 归属 | 许可 | 类型 | 边界 |
|---|---|---|---|---|
| DeepSeek Harness (`dsh-superagent-prototype`) | DeepSeek Harness Team | MIT | `inspired` | 仅 Agent 编排 / 准入契约思想，`docs/agent-backends.md` 明确本期不嵌入整包 |
| `basketikun/infinite-canvas` | basketikun | MIT | `inspired` | 既有 `vendor/` MIT 搬入另属历史事实；未动 UI 组件 |
| `Toonflow-app` | HBAI-Ltd | MIT | `inspired` | 仅品类静态研究（19.4k★ 为 2026-10-26 快照），未取 UI / 页面结构 |
| `CodexPlusPlus` / `infinite-canvas-tigerowo` | BigPizzaV3 / tigerowo | AGPL-3.0 | `inspired`（受限） | 严禁复制 / 打包源码，只准架构观察 + 纯净实现 |
| `sub2api` | Wei-Shaw | LGPL-3.0 | `inspired`（受限） | 外部独立服务，只做客户端适配（`credential_ref`） |

后续每次新增参考项目，按 §7.1–§7.5 补齐检索留痕、三项筛查与台账记录；`docs/reference/competitor/INDEX.md`、`COMPETITOR_CONCLUSIONS.md` 与本节保持一致，静态研究绝不升级任何功能真实度。
