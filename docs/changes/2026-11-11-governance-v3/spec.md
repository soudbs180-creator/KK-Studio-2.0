# 需求：治理 v3（一表·一卡·一规则）+ 插件化底座

- 父任务：`TASK-GOV-V3-20261111`（治理） / `TASK-PLUGIN-KERNEL-20261111`（底座，第二阶段）
- 状态：ACCEPTED（用户 2026-11-11 09:34 授权由 AI 拍板）
- 落库位置：`docs/changes/2026-11-11-governance-v3/spec.md`

## 0. 已拍板的决定（不再讨论）

| # | 决定 | 理由 |
| --- | --- | --- |
| D1 | 全项目只保留**三件套**：规则卡 `RULES.md`、任务表、模块卡 `MODULE.md`。其他清单、看板、收件箱、认领表、memlog 全部退役归档（不删原文） | 载体越多越会分叉；三件套各管一件事 |
| D2 | 任务表**只有一个物理副本**，放在专用工作树 `D:/kk-studio/.worktrees/TASK-COORD-LEDGER`（孤儿分支 `coord/ledger`），只能用 `kk-task` 脚本写，每次写入自动 commit。代码分支**禁止**修改任务表；仓库里的 `docs/governance/task-ledger.json` 变成只读快照 | 根治"69 个 memlog / 26 个台账版本"；任务表永不产生合并冲突，也不受主 checkout 冻结影响 |
| D3 | **模块卡就是功能的独立记忆**：每个模块一张 `MODULE.md`，跟代码放在一起、随分支走、合并时一起更新。只写"当前状态 + 长期有效的决策与坑"，历史一律进任务流水 | 读一个功能只需读一张卡；重构分支的记忆不会污染主线 |
| D4 | **模块锁**：同一模块同一时间只允许一个写入任务；改底座或契约属于 kernel 任务，全局串行 | 多 Agent 并行按模块切分，冲突从源头消失 |
| D5 | 架构采用**插件化的模块化单体**：底座 + 插件，同进程、通过注册中心装载、按 manifest 契约可替换；第三方插件的运行时隔离留到 PermissionPort（ADR-028 P5）之后。修订 ADR-026 中"否决插件框架"的表述 | 兼得"想换就换"和"不重复造运行时" |
| D6 | 插件 manifest 是**唯一能力声明**，由底座自动投影成 UI 入口、设置项、事件图和 MCP 工具，不允许手写第二份清单（延续 ADR-028） | AI 通过 MCP 理解项目、建立关系、改设置、生成节点，全部来自同一份声明 |

## 1. 目标与非目标

**目标**
1. 任何 Agent 开工只需读 ≤ 3 个文件（规则卡 + 模块卡 + 任务行），合计 ≤ 15KB。
2. 从任意工作树查询任务，结果完全一致；两个 Agent 抢同一模块，第二个必然失败。
3. 项目再大也不膨胀：所有治理文件有体积预算，并由门禁强制；已关闭的任务自动归档。
4. 底座 + 插件：任何插件可整体替换或重构，不改其他插件；插件之间的联动只经过底座。

**非目标**
- 本需求不改任何产品 UI 视觉、存储 key 或用户数据。
- 第一阶段（G 系列）不改 `src/` 产品代码。
- 不删除任何历史文件、分支、工作树。

## 2. 三件套定义

### 2.1 规则卡 `RULES.md`（唯一必读规则）

- 体积 ≤ 5000 字节（现有门禁）。保留全部现有 `RULE-*` ID，新增 3 条：
  - `RULE-ONE-LEDGER`：任务状态只在任务表；不得自建清单、看板、backlog；需要分步就写任务的 `steps`。
  - `RULE-MODULE-LOCK`：先 `claim` 再写代码；一模块一写者；kernel 任务串行。
  - `RULE-PLUGIN-BOUNDARY`：插件只能依赖底座契约、事件和能力注册，禁止插件之间互相 import。
- 必须包含"标准工作流"（见 2.5）。
- `AGENTS.md` ≤ 4000 字节，只做技术边界索引（`R-*`、`D-*` ID 保留，细节下沉到参考手册）；`AI_RULES.md` ≤ 3000 字节；`CLAUDE.md`、`GEMINI.md`、`.cursor/rules/project.mdc`、容器层 `AGENTS.md`/`RULES.md` 都只保留"去读 RULES.md"加最少必要差异。
- 能被脚本检查的规则，必须挪进门禁，并从文字里删掉。

### 2.2 任务表 v3

**位置**：`D:/kk-studio/.worktrees/TASK-COORD-LEDGER/`
```
ledger.json          # 只放未关闭任务 + 最近 30 天关闭的任务
archive/YYYY-MM.json # 更早关闭的任务
BOARD.md             # 生成：活跃任务一屏总表（≤ 40 行，超出显示 "+N"）
```
路径配置：`config/coord.json` 的 `{ "path": ... }`，可用环境变量 `KK_COORD_DIR` 覆盖。

**字段**：保留现有全部字段（保证现有治理脚本兼容），新增：

| 字段 | 说明 |
| --- | --- |
| `module` | 模块 ID，必须存在于 `config/modules.json`；纯治理任务用 `governance` |
| `kind` | `feature` / `fix` / `refactor` / `ui-sync` / `kernel` / `governance` / `research` |
| `steps[]` | `{ text, done }`，替代一切自建清单 |
| `log[]` | `{ at, agent, action, note, evidence?, sha? }`；action ∈ `CREATE CLAIM PROGRESS HANDOFF BLOCK SUBMIT REVIEW_PASS REVIEW_FAIL CLOSE RELEASE`；note ≤ 200 字。**这就是协作记忆** |
| `lock` | `{ agent, worktree, branch, since }` 或 null |
| `handoffTo` | 交接对象 Agent 名或 null |

状态沿用现有枚举：`TODO IN_PROGRESS PARTIAL BLOCKED REVIEW DONE OBSOLETE`。

**CLI**：`npm run task -- <命令>`（`scripts/governance/kk-task.mjs`）

| 命令 | 作用 |
| --- | --- |
| `list [--module] [--status] [--agent]` | 查询 |
| `show <id>` | 看单个任务（含流水） |
| `new --module --kind --title --goal --accept` | 写需求 = 建任务 |
| `claim <id> --agent --worktree --branch` | 认领并加模块锁；模块已被其他活跃任务锁住则失败；kernel 任务要求全局无其他 kernel 锁 |
| `step <id> add/done` | 维护步骤 |
| `log <id> --agent --note [--evidence] [--sha]` | 写流水 |
| `handoff <id> --to --note` | 交接（保留锁，换持有人） |
| `block <id> --note` / `release <id>` | 阻断 / 释放锁 |
| `submit <id> --evidence --sha` | 提交审核 → REVIEW |
| `review <id> --pass/--fail --agent --note` | 审核人不得是最后提交人 |
| `close <id>` | 合并获批后关闭 → DONE，释放锁 |
| `board` / `archive` / `doctor` | 生成总表 / 归档 / 校验 |
| `snapshot --into <worktree>` | 把权威副本复制进仓库 `docs/governance/task-ledger.json`，只在整合时使用 |

**可靠性要求**：独占锁文件 + 超时重试；临时文件 + rename 原子写入；每次写入在 coord 工作树自动 `git commit`（`task(<id>): <action> by <agent>`）；`doctor` 能发现并报告损坏，不得静默修复。

### 2.3 模块注册表与模块卡

`config/modules.json`（机器字段的唯一来源）：
```json
{ "id": "canvas", "kind": "plugin", "paths": ["src/features/canvas"], "featureIds": ["FEAT-0xx"],
  "card": "src/features/canvas/MODULE.md", "status": "ACTIVE", "interface": "stable" }
```
- `kind`：`kernel` / `plugin`；`status`：`STABLE ACTIVE REFACTORING FROZEN DEPRECATED`；`interface`：`stable` / `changing`。
- 每个文件路径最多属于一个模块；`governance` 是保留的虚拟模块。

`MODULE.md` 模板（≤ 4000 字节）：
```markdown
# <模块名>（module: <id>）
> kind · status · interface 以 config/modules.json 为准；进行中任务：npm run task -- list --module <id>
## 定位（≤3 行）
## 对外接口（index.ts / manifest 要点 + 链接）
## 依赖（只列底座端口、事件、能力）
## 当前状态（≤5 行，每行带日期 + 任务 ID）
## 决策与坑（≤10 条，每条一行；过时就删，历史在任务流水）
## 参考（Figma 节点、ADR、feat 卡片）
```
卡里**不写**进行中任务列表（防过期），统一查任务表。

### 2.4 上下文分层（给 Agent 减负）

| 层 | 内容 | 何时读 |
| --- | --- | --- |
| L0 | `RULES.md` | 每次必读 |
| L1 | 目标模块的 `MODULE.md` + 自己的任务行 | 每次必读 |
| L2 | `DESIGN.md`、`FIGMA-SYNC.md`、`UNIFIED-PROJECT-RULES.md`、ADR 等 | 只在模块卡链接指向、且确实相关时读 |

重构期间：模块状态设为 `REFACTORING`，`interface` 标明是否会变。其他 Agent 只依赖主线上的接口，不读别人重构分支的内部实现。

### 2.5 标准工作流 = 协作协议

```
读 RULES.md → task list / task new → task claim（加锁）→ 读 MODULE.md
→ 自己的 worktree 干活，过程中 task log / step done
→ 更新 MODULE.md「当前状态」→ task submit（证据 + SHA）
→ 他人 task review → 老大批准合并 → task close（解锁）
```
- 交接：`task handoff`。卡住：`task block`。问题和需要谁回答也写进 `log`（note 里 `@Agent`）。不再使用 inbox、active-work、派工板。
- 派单提示词只需要写：任务 ID + "按 RULES.md 工作"。

## 3. 规模化预算（门禁强制）

| 对象 | 上限 |
| --- | --- |
| `RULES.md` / `AGENTS.md` / `AI_RULES.md` | 5000 / 4000 / 3000 字节 |
| 兼容入口文件 | 1000 字节（现有） |
| 每张 `MODULE.md` | 4000 字节 |
| `ledger.json` | 只放活跃 + 30 天内关闭；超过 300KB 时门禁报警 |
| 单任务 `log` | > 50 条时，旧条目折叠进归档 |
| `BOARD.md` | ≤ 40 行 |
| 新增清单类文件 | 门禁扫描 `docs/superpowers/plans`、`output/**`、`.tmp/board` 中的 `*backlog* *board* *dispatch* *todo* *checklist*`；没有 `parent: TASK-ID` 首行即失败 |

## 4. 插件化底座（第二阶段，R2 合入后开工）

1. **底座**：`packages/creation-contracts`（契约）、`src/domain`、`src/features/capabilities`（能力注册）、事件总线、StoragePort、任务队列、设置、权限、`src/features/extensions/slotRegistry`（UI 插槽）、MCP 出口。目标目录 `src/kernel/` 只在迁移时逐步形成，不一次性搬家。
2. **插件**：canvas、chat（对话/agent 会话）、browser、image-edit、comfyui、agent 后端、provider 等。目标目录 `src/plugins/<id>/`：
   ```
   plugin.manifest.ts  # PluginManifest（zod 校验，扩展 ADR-028 BusinessCapabilityManifest）
   index.ts            # 唯一出口
   MODULE.md
   ```
3. **PluginManifest 字段**：`id version kind provides[] requires[](端口) events{publishes,subscribes} uiSlots[] settingsSchema mcpTools[] permissions[] storageNamespace`。
4. **联动方式只有三种**：能力调用（请求/响应）、类型化事件（发布/订阅）、UI 插槽。插件崩溃时由底座隔离（错误边界 + 自动停用），不影响其他插件。设置和存储按插件 ID 分命名空间，存储 key 保持兼容。
5. **MCP 投影**（复用现有 MCP 实现，不另建第二个服务）：
   - `kk.project.describe`
   - `kk.modules.list` / `kk.modules.describe` / `kk.modules.graph`（由 provides/requires/events 自动生成关系图）
   - `kk.settings.get` / `propose` / `apply` / `rollback`（复用 `kk_config_*`，写操作沿用"先提议、再确认"）
   - 插件声明的工具，如 `kk.canvas.createNode`、`kk.workflow.build`
   - 开发端（写代码的 AI）只读模块卡和任务表，与产品端 MCP 分开，延续"两套记忆隔离"。
6. **可替换性验收**：用桩插件替换 browser 插件后，应用正常启动，其他插件测试全过，改动只出现在插件目录内。

## 5. 迁移与切换

1. G 系列在隔离工作树中并行开发，期间**不修改**现有冻结树，也不改 R2 的收口文件。
2. 过渡期内，各任务把完工记忆写进 `D:/kk-studio/output/gov-v3-<任务>-20261111/report.md`，由整合人统一写一条 memlog；任务表在过渡期由整合人代为更新。
3. **切换日**（R2 合入主线且 G6 审查通过后）：导入现有台账 → coord 工作树 → 执行一次 `snapshot` → 冻结旧载体（memlog、inbox、active-work、TASK_STATUS、派工板，全部写上 superseded 头）→ 新规则生效。
4. 回退：coord 工作树保留完整 git 历史；仓库快照随时可以重新导入。

## 6. 验收标准

- [ ] 新 Agent 开工必读 ≤ 3 个文件、≤ 15KB。
- [ ] 两个工作树并发 `claim` 同一模块，一个成功、一个失败；`list` 结果在任意工作树一致。
- [ ] 代码分支修改 `docs/governance/task-ledger.json` 被门禁拒绝（`snapshot` 提交除外）。
- [ ] 所有模块都有 `MODULE.md`，且符合模板和体积预算；`config/modules.json` 覆盖所有 `src/features/*`。
- [ ] 孤儿清单检查结果为 0；各体积预算门禁生效。
- [ ] `governance:check`、`rules:check`、`markdown:check`、`index:check` 全部通过。
- [ ] 第二阶段：browser 可替换性契约测试通过；MCP `kk.modules.graph` 与 manifest 一致。

## 7. 任务拆分

| ID | 内容 | 建议 Agent | 依赖 |
| --- | --- | --- | --- |
| G0 | 落需求包、登记任务、开治理分支 | Antigravity | — |
| G1 | 规则压缩 | Cursor | G0 |
| G2 | 任务表 v3 + `kk-task` CLI + coord 工作树 | Codex | G0 |
| G3a / G3b | 模块注册表 + 模块卡（两个分片） | WorkBuddy / Antigravity | G0 |
| G4 | 旧清单与记忆迁移、旧载体退役 | WorkBuddy | G2、G3 |
| G5 | 门禁（锁、预算、孤儿清单、快照保护） | Cursor | G1、G2、G3 |
| G-INT | 合并 G1–G5 到治理分支 | Antigravity | G1–G5 |
| G6 | 独立审查 + 双 Agent 演练 | Codex（新会话） | G-INT |
| C | 切换日 | Antigravity（需老大批准） | R2 合入、G6 通过 |
| A1 | ADR-039 + PluginManifest + 加载器 | Codex | C |
| A2 | MCP 投影 | Codex | A1 |
| A3 | browser 试点插件化 | Cursor | A1 |
| A4 | 可替换性契约测试 | WorkBuddy | A1、A3 |
| A5+ | 其余模块逐个插件化（用通用模板） | 按难度 | A4 |
