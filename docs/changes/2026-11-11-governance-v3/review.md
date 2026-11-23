# 治理 v3 G6 独立 SHA 审查

- 任务：`TASK-GOV-V3-G6-REVIEW-20261111`。
- 日期：2026-11-11（Asia/Shanghai）。
- 精确 base：`a60e15b01c0539b150888be152a05cb15691c7c6`。
- 精确 head：`0255b09d16726e84e7adac4749abfd2365c5608a`。
- 工作树：`D:/kk-studio/.worktrees/TASK-GOV-V3-20261111`；分支：`feat/TASK-GOV-V3-20261111`。
- 审查者：本次新会话 Codex，独立于 G0–G5 实现上下文；另由只读子上下文 `g6_cli_review`、`g6_gates_review` 分别从真实 diff 复核 CLI 与门禁。按 Ponytail Review 核对调用者、状态流和失败路径，没有修改实现或冒用 GitHub 人工审批。
- 规则版本：该 head 的 `RULES.md`、`AGENTS.md`、`AI_RULES.md`、本包 `intent/spec/plan`、`docs/engineering/REVIEW.md`，以及当前用户的 G6 派单。
- **结论：CHANGES REQUIRED；P0=0、P1=3、P2=4，均未修复。** 本结论针对已提交实现；本次 verification/review 文档为未提交交付材料。head 一旦变化必须重新审查。

本变更把开发协作收敛到协调任务表、模块卡与规则入口，不改产品功能。当前 lint、typecheck、27 项指定单测及规定的 A–D 演练都通过，但扩展对抗证明存在可绕过独立审查、静默漏历史快照和漏拦台账改写的关键路径，不能批准切流。

## 必须修复：P1

### G6-CLI-01：close 绕过独立审查并写出 PASS

- 位置：`scripts/governance/kk-task.mjs:596`（`handleClose`）；现有 `tests/unit/kkTaskCli.test.ts` 的 kernel 用例直接关闭未提交任务，没有覆盖拒绝路径。
- 真实触发：隔离副本中 new → claim Agent-A → submit Agent-A → review --pass Agent-A，最后一步按预期退出 1；紧接 `close --agent Agent-A` 却退出 0，状态 DONE、verificationResult PASS、lock null，且没有任何 REVIEW_PASS 流水。
- 影响：自审拒绝后仍能制造已通过状态并释放模块锁。`reviewedBy` 也未绑定最近一次提交及通过结果，曾执行失败审查的人仍可能满足关闭身份条件。
- 最小修复：关闭前要求当前提交存在、同一提交已获非提交人的 REVIEW_PASS，并拒绝陈旧/失败/未审提交；补未提交关闭、自审后关闭、失败审查后关闭及重新提交使旧审核失效的回归。
- 负责人：G2 / 治理整合人；状态 OPEN；阻断治理 v3 切流与合并。证据：`drills-abc.json` 的 C 与 G6-CLI-01，原始输出在完整报告。

### G6-CLI-02：损坏归档被 doctor 与 snapshot 静默跳过

- 位置：`scripts/governance/kk-task.mjs:330`（`loadSnapshotTasks`，第 342 行直接跳过非数组归档）及 `:402`（doctor 只检查活跃账本）。
- 真实触发：复制协调目录，在副本把 `archive/2026-09.json` 的 48 条数组包装成 `{tasks:[...]}`；doctor 退出 0，向临时目录 snapshot 也退出 0，任务总数由 313 降至 265，48 条历史任务遗漏。源归档与真实协调表没有改动。
- 影响：结构损坏会被误报健康，整合可拿到缺历史的成功快照，违反损坏应显式失败的契约。未证明真实历史已丢失；本次仅在清理掉的副本复现。
- 最小修复：归档结构不符立即失败，doctor 也校验参与快照的所有归档；补“坏归档不能生成成功快照”的测试。
- 负责人：G2；状态 OPEN；阻断切流。证据：`drills-abc.json` 的 G6-CLI-02（含遗漏 ID 全集）。本次 snapshot 的目标仅为 `.tmp` fixture，未执行真实切流快照。

### G6-GATE-03：merge 提交绕过防手改台账保护

- 位置：`scripts/governance/check-modules-and-lists.mjs:94`（`inspectCommitHistoryGuard`，`rev-list --no-merges`）。
- 真实触发：独立 Git fixture 在 merge 提交自身引入 `docs/governance/task-ledger.json` 改动，提交消息没有 `[ledger-snapshot]`，工作区 clean；门禁的历史枚举漏掉该提交，`checkModulesAndLists(..., {baseSha})` 返回空问题数组。
- 影响：常见合流路径可以引入未经 snapshot 授权的仓库台账改写；单测只覆盖普通提交，未覆盖 merge 自身引入改动。
- 最小修复：检查 merge 自身引入的台账改动，保留对合法整合快照的授权条件，增加 merge 负向回归。
- 负责人：G5；状态 OPEN；阻断切流。证据：`gates-independent-reproductions.json` 及合法任务记录的追加复现（见完整报告）；不应把补进度文档和真实 snapshot 当成该缺陷的修复。

## P2 与迁移偏差

### G6-GATE-01：孤儿清单扫描漏掉输出目录

- 位置：`scripts/governance/check-modules-and-lists.mjs:364`。
- 真实触发：fixture 中无 parent 的 `output/new-backlog.md` 与 `.tmp/board/new-board.md` 同时存在，`checkOrphanLists` 返回 `[]`；D 只证明 docs/plans 路径有效。
- 影响/处理：spec §3 要求的输出和临时清单仍可分叉。G5 应补齐扫描入口与负向测试并保留历史豁免。状态 OPEN；本次不作为独立 P1，但属于未满足验收，需修复或由需求方明确调整范围。

### G6-GATE-02：父子模块路径重叠漏检

- 位置：`scripts/governance/check-modules-and-lists.mjs:200`。
- 真实触发：两个模块分别登记 `src/features/demo`、`src/features/demo/nested`，`checkModules` 返回 `[]`。
- 影响/处理：同一文件可同时属于两个不同模块锁，后续嵌套注册时可能出现重叠写入；当前 33 模块未发现实际父子重叠。G5 应按目录边界检查父子包含，覆盖两种注册顺序。状态 OPEN；需修复或正式登记有界后续任务，不代签验收通过。

### G6-CLI-03：写入任务不自动刷新开工看板

- 位置：`scripts/governance/kk-task.mjs:234` 与 `:612`；读入口 `scripts/governance/ai-memory.mjs:49`。
- 真实触发：显式生成 BOARD 后 new/claim，BOARD 内容哈希完全不变；显式 board 后哈希才改变。看板超过 34 行时会折叠，因此复核使用内容哈希，不用末尾新任务是否可见来判断。
- 影响/处理：ai-memory 开工入口可能读到旧状态；list/claim 仍读取真实账本，已验证互斥有效。G2 应在成功写入时同步生成看板，或让读入口实时生成；补刷新回归。状态 OPEN，P2。

### G6-HISTORY-01：一条历史消息 ID 没有原样保留

- 位置：`docs/governance/ai-memory/inbox/messages.json:22`。
- 事实：第二条旧消息 ID 从 `MSG-20261107052559-antigravity` 改成 `MSG-20261107052559-antigravity-2`。消息正文与其他原字段保留，另加 archived 标记；这可能用于消除原重复 ID，但当前文件没有另存原 ID。
- 影响/处理：不能无条件确认“所有历史原文/字段原样保留”。G4 应保留原字段或完整原始归档并记录映射；不把“未删除历史文件”扩大成“历史字段从未改写”。状态 OPEN，P2；按本次历史保留要求需修复或明确接受该偏差。

## 验证、范围与交付边界

- `npm run lint` 退出 0；code-health 的 17 blocking / 2 allowed 处于既有 advisory 模式，报告保留原始输出，不称为零发现。`typecheck` 退出 0；指定五组单测 27/27，零跳过。
- A：两个已登记工作树 canvas list stdout/stderr 完全一致。B：串行拒绝及额外 3 轮同时启动的竞争均只有一方获得 canvas 锁。C：同提交人 review --pass 被拒。D：临时孤儿文件使检查失败，删除后恢复 306 tasks / 0 violations。所有 B/C 与扩展 fixture 显式隔离 KK_COORD_DIR，排除 `.git`，禁用副本 Git 写入并清理。
- 相对指定 base，`src/` 32 项全为已注册的新 MODULE.md；没有产品功能代码改动。33 模块为 6 kernel + 27 plugin；RULES + 任一卡最大 LF 8,251B / CRLF 8,325B，均 ≤ 9,000B。
- 分支差异无删除文件，21 份旧 plans 原文完整保留为文件后缀；历史消息 ID 的例外已列明。主仓、冻结候选与真实协调表的前后指纹及联接/临时文件清理结果见输出报告。
- 指定完整 base 的 check-delivery 在已提交 HEAD 退出 1 / 5 violations。新 review 只在工作区，未提交。**review.md 补齐入提交后剩余切流项为 `docs/PROGRESS.md` + `npm run task -- snapshot --into .` 的 `[ledger-snapshot]` 提交**；快照必须携带与本分支、本包 verification 绑定的更新任务，才能同时消除 changed-task binding。
- 本任务没有获得切流授权，未修改 PROGRESS/真实快照/真实协调任务记录，未 commit、push 或合并。按 spec §5.2，阶段交接写到输出报告，由整合人统一回写 memlog；不触碰主仓或冻结树。
- GitHub/Hosted CI、人工审批、UI/产品验收、正式发布均未在本次执行；与本次纯治理审查分开记录。未执行完整产品 `npm run verify`、故障断电恢复、慢 Git 超过锁超时等注入测试。

完整证据：`D:/kk-studio/output/gov-v3-g6-20261111/report.md`。P1 修复后须对新精确 SHA 重跑相关门禁与对抗，再提请老大批准；当前 review 不授予切流或主线合入许可。

## G6-R2 整改后独立 SHA 复核（2026-11-11）

- 任务：`TASK-GOV-V3-G6-REVIEW-R2-20261111`。
- 精确 base：`a60e15b01c0539b150888be152a05cb15691c7c6`；精确 head：`008e48ace23cb50d75bc6bd03ee68c8b0ebc6ede`。
- 工作树/分支：`D:/kk-studio/.worktrees/TASK-GOV-V3-20261111` / `feat/TASK-GOV-V3-20261111`；开工 clean，未参与本次修复实现的新 Codex 会话独立审查。
- 规则版本：该 head 的入口规则、本包 intent/spec/plan、`docs/engineering/REVIEW.md`，以及本轮用户派单。只读子上下文 `r2_standards`、`r2_spec`（gpt-6.1-sol / high）分别审查规范与需求；下述缺陷均由主审在隔离目录实际复现。
- **本轮结论：CHANGES REQUIRED；P0=0、P1=3、P2=3，均 OPEN。不得声明“准予进入切流批准流程”。** 原七项指定复现路径均符合整改预期，但损坏归档的完整性契约仍有遗漏，扩展对抗还检出持久化与活锁风险。
- 本节追加首轮记录之后；首轮结论继续绑定 `0255b09d`，不改写旧证据。本轮文档是对已提交 `008e48ac` 的未提交审查材料，HEAD 变化后必须重新审查。

### 原七项整改复验

| 原 finding | 本轮实测 | 结论边界 |
| --- | --- | --- |
| G6-CLI-01 | 未提交/未审、自审被拒后、失败审后、重交使旧审失效后，close 全部退出 1；拒绝前后 ledger/BOARD 哈希不变；最新提交获独审后 close 成功 | 指定攻击路径关闭 |
| G6-CLI-02 | 月归档包装为对象或写坏 JSON 后，doctor/snapshot 均退出 1；既有目标两份文件哈希不变，空目标没有生成快照 | 外层损坏路径关闭；内部记录损坏仍是下述 P1，整体仅部分关闭 |
| G6-GATE-03 | 独立 Git 仓中 merge 本身直接改台账、无标记时被拒；合法 `[ledger-snapshot]` 分支合并零问题 | 指定攻击路径关闭 |
| G6-GATE-01 | 隔离仓内 output、嵌套 output 与 .tmp/board 的无 parent 清单均被检出；补 parent 后零问题 | 仓内路径关闭；容器实际落点另列 P2 |
| G6-GATE-02 | 父/子目录两种登记顺序均报重叠，demo 与 demo-extra 兄弟前缀零误报 | 关闭 |
| G6-CLI-03 | new 将陈旧 BOARD 重建，claim 再次改变 BOARD 哈希，全程不调用 board；保持 40 行 | 关闭 |
| G6-HISTORY-01 | 第二条 originalId 等于 base 中原 ID；原消息其他字段逐项一致 | 关闭；去重 id 与 originalId 映射并存 |

### P1：必须修复

1. **G6-CLI-02（R2 扩展复现，PARTIAL/OPEN）：合法数组内部损坏仍生成截断快照。** `scripts/governance/kk-task.mjs:346`、`:353`、`:718`。只校验归档外层数组，snapshot 没有使用 doctor 的记录级校验；把副本 `archive/2026-09.json` 第一条 T0 改为 `{}`、null 或重复 ID，doctor 均退出 1，snapshot 却退出 0、313 → 312 条，T0 消失。违反 spec §2.2 和 REVIEW 的“失败不能变空数据或假成功”。应在任何目标写入前校验全部参与快照的任务，损坏或冲突显式失败。负责人：G2/整合人；阻断 G6、切流和主线合入。证据：`drills.json` 的 `G6-R2-CLI-01-inner-corruption-observation`；这不是实际历史丢失声明，真实 coord 未改。
2. **G6-R2-CLI-02（新增，OPEN）：所谓原子替换失败会删掉权威原件。** `scripts/governance/kk-task.mjs:33`（文本同类 `:46`）。在隔离副本对 ledger 的两次 rename 注入 EPERM；第一次错误进入 rm 原件的 fallback，第二次仍失败，命令抛错后 ledger.json 不存在，只剩临时文件。违反 spec §2.2 原子写及 REVIEW.md:51 失败不破坏原件的要求；即使 coord Git 可以人工恢复，也不能把原件删除当原子替换。应保持旧文件直到安全替换成功，并增加故障回归。负责人：G2；阻断 G6、切流和主线合入。证据：`drills.json` 的 `G6-R2-CLI-02-atomic-write-fault`；这是确定性文件系统故障注入，未声称正常磁盘已发生损坏。
3. **G6-R2-CLI-03（新增，OPEN）：超时删除仍存活写者的锁，成功写入随后丢失。** `scripts/governance/kk-task.mjs:94`、`:106`。第一个真实子进程持锁且暂停在 rename 前；确认 PID 活着，将副本锁 mtime 人工老化 31 秒，模拟慢 Git/磁盘或进程暂停。第二个 CLI 删除该锁并成功 new B；恢复第一个进程后，其缓存账本覆盖 B。两进程均成功退出而 B 消失，说明普通三轮抢锁通过不覆盖长临界区。应核对持有人活性/锁所有权，只回收已死亡持有者的锁且只释放自己的锁。负责人：G2；违反 spec §2.2 独占锁及 REVIEW.md:51；阻断 G6、切流和主线合入。证据：`drills.json` 的同名 live-lock case。未对真实锁修改时间，也未假称实际等候了 31 秒。

### P2：需求与健康检查缺口

1. **G6-R2-GATE-01（新增，OPEN）：实际容器 output/.tmp 落点不在扫描范围。** `scripts/governance/check-modules-and-lists.mjs:434`、`:435` 只拼接仓库 root；实际调用者 `scripts/check-governance.mjs:12`、`:189` 传 cwd。按 AGENTS 的 R-ARCH-04 与 spec §5.2，产物在容器 `D:/kk-studio/output/`；镜像该结构的隔离 fixture 中，容器 output 与 .tmp/board 的孤儿清单检查结果仍为 `[]`。仓内原负例确已修复，不把它报告为失败；应补齐实际工作区路径解析与隔离回归。负责人：G5。
2. **G6-R2-CLI-04（新增，OPEN）：kernel 模块可自报普通 kind 绕过全局串行。** `scripts/governance/kk-task.mjs:516`、`:518`、`:406` 只看任务 kind，不看模块注册表。副本 new contracts/fix 与 canvas/fix 后，两 Agent 均 claim 成功且 doctor 退出 0；config 中 contracts.kind 明明为 kernel。违反 spec D4 与 §2.3 的机器真值；应把模块分类纳入串行判断或拒绝不一致任务。负责人：G2。
3. **G6-R2-BRIDGE-01（新增，OPEN）：兼容记忆入口把坏账本当空流水/健康。** `scripts/governance/ai-memory.mjs:29`、`:32`、`:35`、`:129`。副本 ledger 写坏 JSON 或包装为对象，read 均退出 0 并显示暂无流水；check/verify 均退出 0 且明确输出 PASS。违反 REVIEW.md:20 的失败不能变空/假成功。应复用严格校验并非零退出。负责人：G4/G2。

上述 P2 未被伪造为已登记的真实协调任务，也未获得需求豁免；整合人应统一派单修复，本轮不越权修实现。

### 实测、范围与交付

- 完整 lint 退出 0；rules 40 IDs/0、governance 306 tasks/0；code-health 17 blocking/2 allowed 是既有 advisory，repo-layout 保留 35 项基线，不称零发现。typecheck 退出 0；指定五组单测 33/33，通过、零失败、零跳过。真实 doctor 退出 0、238 条活跃任务，保留 `ledger.json exceeds 300KB` 警告。
- 精确 HEAD 的 delivery 退出 1、81 files/3 violations，恰为 changed-task binding、docs/PROGRESS.md、authoritative task ledger。三项仍待批准后的切流步骤解决，没有临时修改真实 coord/PROGRESS 或伪造快照。
- A：整合树与 G5 树的 canvas list 输出一致，14,260B，SHA-256 `f38b546c7acd1a5a41f5ab6cfcfa16c2e8eef8e9e43458fa6ab8a4cb8f2e9c28`；B：串行和三轮同时抢锁均只有一方成功；C：自审及后续 close 均拒；D：隔离孤儿 plan 失败、补 parent 后恢复。
- 17 组独立演练/检查断言完成，0 harness 断言失败。初次脚本因 Windows ESM 路径格式启动失败，日志 `harness-attempt-1.log` 保留；修正的仅为外部演练脚本，不是实现代码或测试断言。
- base/head 共 81 文件；src 的 32 项均为新增 MODULE.md，零产品代码改动。33 模块（6 kernel/27 plugin）；RULES + MODULE 最大 LF 8,251B、CRLF 8,325B，全部 ≤ 9,000B；21 份旧 plan 原文后缀及消息原字段保留，无文件删除。
- B/C、归档与持久化注入均复制真实 coord 到容器 .tmp，排除 .git/.lock，并设置 `KK_COORD_DIR`、`KK_COORD_NO_GIT=1`；副本已清理。主仓、冻结候选、真实 coord 的 HEAD/status/diff/内容/mtime 前后相同，收据见报告。
- 指定 mailbox 单测会写本任务树 inbox 后在 finally 恢复；内容哈希不变、mtime 改变，如实记录。没有向外部通信服务发送消息。
- 强制交接按用户本轮提供的根级 AGENTS 完工回写豁免，仅追加本任务树 memlog；v3 的 ai-memory write 会转发真实 coord，故不运行该写入口，也不触碰主仓 memlog。其余仅改本包两份文档；未 stage、commit、push、合并或切流。依赖联接检查结束后移除，最终状态/清理收据归入完整报告。

完整结论、精确命令、时间、退出码、全部对抗输出及最终保护核对：`D:/kk-studio/output/gov-v3-g6-round2-20261111/report.md`。修复后由新的独立会话复核新 SHA；只有 P0/P1 清零并满足验收后才可提请切流批准。

## G6-R3 整改后独立 SHA 复核（2026-11-11）

- 任务：`TASK-GOV-V3-G6-REVIEW-R3-20261111`。
- 精确 base：`a60e15b01c0539b150888be152a05cb15691c7c6`；精确 head：`15068825c537ab91d74dda2ee9a55707d19afb1a`。
- 工作树/分支：`D:/kk-studio/.worktrees/TASK-GOV-V3-20261111` / `feat/TASK-GOV-V3-20261111`；开工 clean，未参与 `15068825` 修复实现的独立会话从真实 diff 与规则重新审查。
- 规则版本：该 head 的 `RULES.md`、`AGENTS.md`、`AI_RULES.md`、本包 intent/spec/plan、`docs/engineering/REVIEW.md` 及本轮派单。下述结论均由主审在隔离副本或受控注入下实际复现。
- **本轮结论：PASSED；P0=0、P1=0、P2=0。R2 全部 6 项 OPEN 均关闭。正式声明“准予进入切流批准流程”，提请老大批准执行 C（切流）。** 本节追加于 R1/R2 记录之后，首轮结论继续绑定 `0255b09d`、R2 绑定 `008e48ac`，旧证据不改写。

### R2 六项 finding 复验

| R2 finding | R3 实测 | 结论 |
| --- | --- | --- |
| G6-CLI-02（数组内部损坏） | 归档首条 `{}`/`null`/重复 ID/残留锁，跨 2026-09 与 2026-10 共 5 变体，doctor 与 snapshot 均退出 1；既有快照两份文件与文件集不变，空目标不创建，源归档不回写 | 关闭 |
| G6-R2-CLI-02（原子替换先删原件） | 持久 EPERM/EBUSY/EACCES 注入均在退避后抛出、原件字节不变且无 `.tmp`；瞬态 EPERM 第 3 次成功；写临时文件 EIO 原件无损 | 关闭 |
| G6-R2-CLI-03（超时强拆活锁） | 35s 老化活 PID（pid 94668 确认存活）下入侵者退出 1 `locked after 20 retries`、锁 token/pid 与 ledger/BOARD 不变；死 PID（118740）与持有者死亡后可回收；finally 仅按自身 token 释放 | 关闭 |
| G6-R2-GATE-01（容器路径漏扫） | 容器 `output/**`、`.tmp/board/**` 无 parent 恰报 4 项（`container/` 前缀），pre-cutoff（2026-11-10/11-05）豁免，补 parent 清零；真实容器探针端到端拦截 | 关闭 |
| G6-R2-CLI-04（kernel --kind fix 绕串行） | contracts 模块显式 `--kind fix` 持锁后，plugin fix 被拒 `kernel lock held`；plugin 先持锁后 kernel fix 被拒 `all other locks`；手工双锁 doctor 退出 1 `kernel lock conflicts` | 关闭 |
| G6-R2-BRIDGE-01（坏账本假健康） | 坏 JSON/对象包装/`null` 下 read/check/verify 全部退出 1 且无 PASS；健康副本对照全 0 | 关闭 |

### 实测、范围与交付

- 完整 lint 退出 0：rules 40 IDs/0、governance 306 tasks/0、eslint `--max-warnings 0`、markdown 158/0、index 38/0、snapshot 3/0、doc commands 219/0；code-health 17 blocking/2 allowed 仍为 advisory，repo-layout 35 项存量基线，不称零发现。typecheck 退出 0；指定五组单测 **39/39、0 fail、0 skipped**。真实 doctor 退出 0、238 任务、0 issue，300KB 警告保留；ai-memory check 退出 0 PASS。
- 独立对抗脚本 **104 项断言全部通过、0 失败**；机器记录 `drills.json`，脚本 `D:/kk-studio/output/scripts/gov-v3-g6-round3-20261111/drills.mjs`。
- check-delivery 退出 1、82 files/3 violations，恰为 changed-task binding、`docs/PROGRESS.md`、authoritative task ledger，均为批准后的切流步骤，未提前切流或伪造。
- 范围：82 文件（44 A/38 M/**0 D**）；src 32 项全为 MODULE.md、零产品代码；33 模块（6 kernel/27 plugin）；RULES+MODULE 最大 LF 8,251B/CRLF 8,325B ≤9,000B，单卡 ≤4,000B；21 份旧 plan 保留、无删除。
- A：canvas list 归一化 14,260B、SHA-256 `f38b546c7acd1a5a41f5ab6cfcfa16c2e8eef8e9e43458fa6ab8a4cb8f2e9c28`，与 R2 逐字节相同。
- 全部写演练在容器 `.tmp` coord 副本（排除 `.git/.lock`，`KK_COORD_DIR`+`KK_COORD_NO_GIT=1`）执行后清理；主仓、冻结 R2、真实 coord 的 HEAD 与状态集合与 R2 收尾指纹一致，真实 coord 4/4 文件逐字节相同。未 stage/commit/push/merge/切流。

完整命令、时间、退出码、对抗原始输出与保护核对：`D:/kk-studio/output/gov-v3-g6-round3-20261111/report.md`。
