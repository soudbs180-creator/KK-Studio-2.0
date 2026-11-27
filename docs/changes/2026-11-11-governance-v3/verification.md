# 治理 v3 验证清单

- [x] G0：基于 R2 `a60e15b01c0539b150888be152a05cb15691c7c6` 建立隔离工作树 `D:/kk-studio/.worktrees/TASK-GOV-V3-20261111`（分支 `feat/TASK-GOV-V3-20261111`），落盘 `intent.md` / `spec.md` / `plan.md` / `verification.md` 与 `config/modules.json` 骨架。
- [x] G1：`npm run rules:check` 与 `npm run markdown:check` 全绿，`RULES.md` + `AGENTS.md` + `AI_RULES.md` 合计 ≤ 12000 字节（11,168B）。
- [x] G2：`kkTaskCli.test.ts`（7/7）全绿，`TASK-COORD-LEDGER` 跑通 `import`、`doctor`、`board`（`BOARD.md` ≤ 40 行），`snapshot` 合并活跃+归档任务且复用 `renderLedger`。
- [x] G3a / G3b：`config/modules.json` 覆盖全部 6 个 kernel 模块与 27 个 feature 插件模块，33 张 `MODULE.md` 在 LF 与 CRLF 下均 ≤ 4000 字节。
- [x] G4：21 份 `docs/superpowers/plans/*.md` 全部具备 `parent` 头且已登记 `legacy-document-index.json`；活跃任务补齐 19 个模块映射；旧记忆/收件箱通道退役并将 `ai-memory.mjs` 转发至 `kk-task`。
- [x] G5：`governanceV3Gates.test.ts` 正反用例全绿，`npm run governance:check`（306 tasks, 0 violations）通过。
- [x] G6：G1–G5 合流后双 Agent 并发抢锁、自审拦截、孤儿清单拦截演练通过，独立 SHA 审查零 P0/P1（第 3 轮独立复核于 `15068825` 确认 P0=0、P1=0、P2=0，见下）。

## G6 独立复核（2026-11-11）

- 任务：`TASK-GOV-V3-G6-REVIEW-20261111`；工作树与分支沿用 G0，未重复合流 G1–G5。
- 审查范围：`a60e15b01c0539b150888be152a05cb15691c7c6..0255b09d16726e84e7adac4749abfd2365c5608a`。
- 结论：**CHANGES REQUIRED**。指定门禁与 A–D 演练已执行；独审发现 3 项 P1，G6 验收框保持未完成，禁止据此切流。
- 完整原始输出、命令、时间、退出码和复现脚本：`D:/kk-studio/output/gov-v3-g6-20261111/report.md`；独审详见 [review.md](review.md)。本轮仅新增/更新这两份文档，未修改实现。

### 门禁真实结果

- `npm run lint`：退出 0；ESLint、rules、governance、markdown、index、snapshot 等全部执行。rules 为 40 IDs / 0 violations，governance 为 306 tasks / 0 violations。code-health 输出 17 blocking / 2 allowed，但当前配置为 advisory，不能表述为零发现；未修改配置或基线。
- `npm run typecheck`：退出 0。
- 指定 `kkTaskCli`、`governanceV3Gates`、`rulesAndTokenGovernance`、`repoLayoutRules`、`agentRadarMailbox` 五组单测：27 通过、0 失败、0 跳过，退出 0。
- `node scripts/check-delivery.mjs --base a60e15b01c0539b150888be152a05cb15691c7c6 --head HEAD --branch feat/TASK-GOV-V3-20261111`：退出 1，当前已提交 HEAD 有 5 violations。`review.md` 只补到工作区，尚未提交，所以精确 HEAD 检查仍会报告缺少 review 的两项。
- **review.md 进入后续提交后剩余切流项**：更新 `docs/PROGRESS.md`；由整合人在批准切流时执行 `npm run task -- snapshot --into .` 并形成 `[ledger-snapshot]` 提交。快照必须包含绑定本分支与本包 `verification.md` 证据的已更新任务，否则 changed-task binding 仍失败。本轮未执行真实切流快照，也未改这些文件。

### A–D 与扩展对抗

- [x] A：治理整合树与 G5 工作树分别执行 `npm run task -- list --module canvas`，stdout 都是 14,345 字节，SHA-256 都为 `bd9fe668b8e4f50aef19e9e4b36eb9fb3d7fea0140975467b51cc501f0140e1c`，stderr 均为空，退出码均为 0。
- [x] B：先复制真实协调目录到容器 `.tmp/`，排除有真实 gitdir 指针的 `.git`，设置 `KK_COORD_DIR` 和 `KK_COORD_NO_GIT=1`。Agent-A claim 成功，Agent-B claim 同模块另一个任务以 1 拒绝；拒绝未改账本。额外 3 轮同时启动的双进程竞争均仅一方成功，另一方退出 1。
- [x] C：同样使用立即清理的独立副本，Agent-A submit 后执行同名 `review --pass`，退出 1，报 `submitter cannot review their own task`，拒绝未改账本。
- [x] D：在本任务树临时创建无 parent 的 `docs/superpowers/plans/_tmp-orphan-test.md`，治理检查退出 1 / 1 violation；finally 删除后复验退出 0 / 0 violations。
- 扩展复现发现：C 被拒后同一 Agent 仍可 `close`，直接变成 DONE/PASS 并解锁；归档改为非数组后 `doctor` 与临时快照仍退出 0，快照从 313 条降为 265 条；merge 提交可绕过防手改台账门禁。另有看板不刷新、孤儿扫描漏目录、模块父子目录重叠漏检，详见独审。
- 首轮扩展看板断言未考虑 34 行折叠而失败；原记录保留在 `drills-abc-attempt-1.*`，改用看板内容哈希复核后扩展演练完整完成。该失败未计为产品失败，也未隐去。

### 范围与保留纪律

- base/head 的 80 文件差异中，`src/` 32 项全部是新增且已注册的 `MODULE.md`，零产品功能源码变化；模块总数 33（6 kernel、27 plugin）。
- `RULES.md` 加任一卡最大 LF 8,251B / CRLF 8,325B，均小于 9,000B。
- 没有删除历史文件；21 份旧 plan 原文完整保留为文件后缀。历史字段并非全部原样保留：inbox 第二条消息 ID 被追加 `-2`，消息正文保留；该偏差单列于 review，不能无条件签字“所有历史原文未变”。
- 主仓、冻结 R2、真实协调目录的前后 HEAD/status/diff/文件内容与 mtime 指纹对照见报告；禁止用既有 dirty 状态冒充本轮改动。依赖联接仅供检查读取，退出前移除；所有隔离副本及 D 临时文件均清理。
- 按本包 spec §5.2 的过渡约定，交接留在输出报告，由整合人统一回写 memlog；本轮不触碰主仓，也不把模拟锁或日志写入真实协调表。未 commit、push、切流或合入主线。

## G6 发现整改复核记录（2026-11-11）

针对 `0255b09d` 独立审查（提交 `0a09fc21` 留档）检出的 3 项 P1 与 4 项 P2，已在 `feat/TASK-GOV-V3-20261111` 全部完成代码与测试整改（待独立 Codex 会话对新 HEAD SHA 执行 G6 第 2 轮复核后勾选完成）：

- **P1 整改**：
  - `G6-CLI-01`（[kk-task.mjs](../../../scripts/governance/kk-task.mjs)）：`handleSubmit` 清空旧 `reviewedBy`；`handleClose` 强制要求存在当前 `SUBMIT` 记录且其后存在非提交人执行的独立 `REVIEW_PASS`（且无后续 `REVIEW_FAIL`），仅当前锁持有人或当次 `REVIEW_PASS` 审核人可关闭任务；更新 `kernel` 测试路径并新增负向/正向单测（未提交、自审、失败审、重交后旧审失效）。
  - `G6-CLI-02`（[kk-task.mjs](../../../scripts/governance/kk-task.mjs)）：抽离 `readArchiveArray` 严格校验 `archive/*.json` 与 `archive/logs/*.json` 必须为 JSON 数组（销毁 `{ tasks }` / `{ logs }` 静默降级分支），`doctor` 全量校验证实归档记录与归档日志，`loadSnapshotTasks` 遇损坏归档立即失败；新增损坏归档使 `doctor`/`snapshot` 失败且不产出截断快照的单测。
  - `G6-GATE-03`（[check-modules-and-lists.mjs](../../../scripts/governance/check-modules-and-lists.mjs)）：`inspectCommitHistoryGuard` 移除 `--no-merges` 并在 `findUnexplainedLedgerMerge` 检查引入 `docs/governance/task-ledger.json` 差异的合并提交；新增“脏 merge 直接改台账被拦截 + 合法 `[ledger-snapshot]` 分支合入放行”单测。
- **P2 整改**：
  - `G6-GATE-01`（[check-modules-and-lists.mjs](../../../scripts/governance/check-modules-and-lists.mjs)）：提取 `scanListDirectory`，按 spec §3 同时扫描仓库 `docs/`、`output/` 与 `.tmp/board/` 下的孤儿清单类文件；补充正反单测。
  - `G6-GATE-02`（[check-modules-and-lists.mjs](../../../scripts/governance/check-modules-and-lists.mjs)）：`validateModulePaths` 通过目录边界前缀检查父子包含重叠（双序均拦截，同前缀兄弟目录不误报）；补充双序与兄弟目录单测。
  - `G6-CLI-03`（[kk-task.mjs](../../../scripts/governance/kk-task.mjs)）：`mutate` 在每次原子落盘 `ledger.json` 后同步原子刷新并提交 `BOARD.md`；新增写入后看板自动刷新单测。
  - `G6-HISTORY-01`（[messages.json](../../governance/ai-memory/inbox/messages.json)）：保留去重 `id: MSG-20261107052559-antigravity-2` 的同时补记 `"originalId": "MSG-20261107052559-antigravity"` 并在 `_freezeNotice` 注明映射关系。

## G6-R2 独立实测结论（2026-11-11）

- 任务：`TASK-GOV-V3-G6-REVIEW-R2-20261111`；base：`a60e15b01c0539b150888be152a05cb15691c7c6`；head：`008e48ace23cb50d75bc6bd03ee68c8b0ebc6ede`。
- 新 Codex 会话未参与修复实现，从真实 diff/规范独立开始；`r2_standards`、`r2_spec` 分轴只读复核，主审独立运行全部对抗。实现保持只读，不改断言、配置、基线或真实任务表。
- **CHANGES REQUIRED；P0=0、P1=3、P2=3，全部 OPEN。G6 不勾选，不准予进入切流批准流程。** 上节“全部完成整改”是实现者待复核声明，本节实测取代其尚未验证的完成含义，首轮与自检记录原样保留。

### 完整门禁

| 命令 | 实测结果 | 边界 |
| --- | --- | --- |
| npm run lint | 退出 0 | rules 40 IDs/0、governance 306 tasks/0；code-health 17 blocking/2 allowed 为 advisory；repo-layout 35 项存量基线 |
| npm run typecheck | 退出 0 | tsc --noEmit |
| node --import ./tests/support/public-entry-loader.mjs --test tests/unit/kkTaskCli.test.ts tests/unit/governanceV3Gates.test.ts tests/unit/rulesAndTokenGovernance.test.ts tests/unit/repoLayoutRules.test.ts tests/unit/agentRadarMailbox.test.ts | 33 pass、0 fail、0 skipped，退出 0 | 全部指定五组，未选择性跳过 |
| npm run task -- doctor | 退出 0；238 tasks、0 issues | 仍有 ledger.json exceeds 300KB 警告 |
| node scripts/check-delivery.mjs --base a60e15b01c0539b150888be152a05cb15691c7c6 --head HEAD --branch feat/TASK-GOV-V3-20261111 | 退出 1；81 files、3 violations | changed-task binding、docs/PROGRESS.md、authoritative task ledger；均为尚未批准切流的待办 |

文档写入后的最终 lint、diff 与保护指纹另见报告；不会用工作区文档更改冒充 HEAD 已变化。没有为清除 delivery 改真实 coord、PROGRESS 或仓库快照。

### 原七项与 A–D

- [x] G6-CLI-01：未提交、未审、自审拒绝后、fail 后、重交后旧审失效的 close 全部退出 1；ledger/BOARD 不变；新提交独审通过后合法 close 退出 0、DONE/PASS/解锁。
- [x] G6-CLI-02 原外层坏数据路径：对象包装、损坏 JSON 均使 doctor/snapshot 退出 1；既有目标内容不变，空目标无输出。正常副本快照 313 条。
- [ ] G6-CLI-02 完整性闭合：数组第一条改为 {}、null 或重复 ID，doctor 退出 1，但 snapshot 退出 0、313 → 312，T0 被静默遗漏，仍为 P1。
- [x] G6-GATE-03：独立 Git fixture 的直接改账本 merge 被拒；合法 [ledger-snapshot] 分支 merge 放行。
- [x] G6-GATE-01 原仓内目录：output/*.md、嵌套 output、.tmp/board/*.md 的孤儿清单被拒，补 parent 后零问题。容器真实落点漏扫另列 P2。
- [x] G6-GATE-02：父子路径双序被拒，兄弟目录同前缀零误报。
- [x] G6-CLI-03：new/claim 自动刷新 BOARD，两个写入节点哈希均更新，最终 40 行。
- [x] G6-HISTORY-01：originalId 与 base 原 ID 一致；消息其余原字段逐项保留。
- [x] A：整合树/G5 树 canvas list 同为 14,260B、同 SHA-256 `f38b546c7acd1a5a41f5ab6cfcfa16c2e8eef8e9e43458fa6ab8a4cb8f2e9c28`，stderr 空、退出 0。
- [x] B：串行拒绝及三轮同时 claim 均只有一个持锁方；拒绝不改 ledger/BOARD。
- [x] C：自审拦截及自审后 close 拦截。
- [x] D：隔离临时 plan 无 parent 时报孤儿，补 parent 后恢复，不在任务树或真实 coord 制造临时假记录。

### 新增对抗发现

- **P1 G6-R2-CLI-02**：副本两次 ledger rename 注入 EPERM，fallback 删除原件，失败后 ledger.json 不存在；并非原子替换。
- **P1 G6-R2-CLI-03**：活进程持锁暂停在 rename 前，人工老化副本锁 mtime 31 秒后第二进程写入成功，恢复第一进程后第二个任务丢失。两进程均退出 0；这是受控超时条件注入，未声称实盘事故。
- **P2 G6-R2-GATE-01**：镜像实际容器/worktree 布局时，容器 output/.tmp/board 孤儿清单漏扫。
- **P2 G6-R2-CLI-04**：contracts 模块登记 kernel，但任务自报 fix 后可与 canvas/fix 同时持锁，doctor 退出 0。
- **P2 G6-R2-BRIDGE-01**：坏 JSON/对象包装 ledger 下，ai-memory read/check/verify 全部退出 0，check/verify 输出 PASS。

完整 finding 的位置、影响、最小处理建议、负责人和验收阻断见 [review.md](review.md)。17 组演练断言全部完成，0 harness 断言失败；首次外部脚本 Windows ESM 启动错误保留在 harness-attempt-1.log。

### 范围、隔离与交接

- 81 文件 base/head 差异；src 32 项均为 MODULE.md，零产品代码改动；33 模块，6 kernel/27 plugin。
- RULES + 任一卡最大 LF 8,251B/CRLF 8,325B，≤ 9,000B；21 份旧 plan 原文后缀保留，无文件删除。
- 全部写演练使用容器 .tmp 中 coord 副本、排除 .git/.lock、KK_COORD_DIR 与 KK_COORD_NO_GIT=1；目录已清理。真实 snapshot、coord、PROGRESS 均未写入。
- 主仓及两棵受保护 R2 候选与真实 coord 的 HEAD/status/diff/文件内容/mtime 前后相同，最终指纹见报告；指定 mailbox 单测只在本任务树临时写 inbox，finally 恢复内容，mtime 改变已披露。
- 用户根级 AGENTS 的强制完工回写豁免仅用于候选树 memlog 追加；不运行会转发真实 coord 的 v3 ai-memory write，不修改主仓 memlog。没有 stage、commit、push、合并或切流。
- 依赖仅临时联接主仓 node_modules，未 install/ci；结束前移除。完整产品 verify、UI、Hosted、实际断电/机器崩溃恢复及正式发布未执行，不以本轮治理门禁代签。

完整报告与逐命令原始输出：`D:/kk-studio/output/gov-v3-g6-round2-20261111/report.md`；断言脚本：`D:/kk-studio/output/scripts/gov-v3-g6-round2-20261111/`。整合人修复并提交后须重新绑定新 SHA 独审，再提请老大批准 C（切流）。

## G6-R2 发现整改后自验记录（2026-11-11）

针对 `008e48ac` 第 2 轮独立复核（提交 `80c7627c` 留档）新检出的 3 项 P1 与 3 项 P2，已在 `feat/TASK-GOV-V3-20261111` 全部完成整改与故障/边界单测（仍待独立 Codex 会话对最新 HEAD SHA 执行 G6 第 3 轮复核后才可勾选 G6）：

- **P1 整改**：
  - `G6-CLI-02`（完整性闭合，[kk-task.mjs](../../../scripts/governance/kk-task.mjs)）：提取统一校验入口 `collectCoordValidation` 供 `doctor` 与 `loadSnapshotTasks` 复用；`snapshot` 在写入目标前全量执行记录级校验（含空对象/`null`/重复 ID/未知字段/残留锁与归档日志），失败立即退出且不破坏已有快照；补全 [kkTaskCli.test.ts](../../../tests/unit/kkTaskCli.test.ts) 回归。
  - `G6-R2-CLI-02`（[kk-task.mjs](../../../scripts/governance/kk-task.mjs)）：导出并启用 `replaceFileAtomic`，严格基于临时文件写后直接重命名（瞬态 `EPERM/EACCES/EBUSY` 有限退避重试，**彻底移除先删原件的破坏性 fallback**，finally 仅清理临时文件），失败时权威原件零损；新增 `renameSync` 注入 `EPERM` 单测。
  - `G6-R2-CLI-03`（[kk-task.mjs](../../../scripts/governance/kk-task.mjs)）：`withLock` 写入 `{ pid, token, at }`，`tryReclaimStaleLock` 通过 `process.kill(pid, 0)` 探测进程活性——存活持锁者即使超过 30 秒也永不被抢删，仅对已死亡 PID 或超时损坏锁经重命名回收，且 `finally` 只释放自身 `token` 的锁；新增老化活锁保留 vs 死 PID 回收单测。
- **P2 整改**：
  - `G6-R2-GATE-01`（[check-modules-and-lists.mjs](../../../scripts/governance/check-modules-and-lists.mjs)、[legacy-document-index.json](../../governance/legacy-document-index.json)）：`resolveContainerRoot` 识别工作树或主仓的容器根目录，按 `CHANGE_CUTOFF_DATE`（`2026-11-12`）与边界正则扫描真实容器 `output/**` 与 `.tmp/board/**`（跳过历史存档与 `node_modules`/构建目录，并将存量 `.tmp/board/ph1-wb-fix-agent-dispatch.before.md` 纳入 `legacy-document-index.json`）；在 [governanceV3Gates.test.ts](../../../tests/unit/governanceV3Gates.test.ts) 新增容器布局正反单测。
  - `G6-R2-CLI-04`（[kk-task.mjs](../../../scripts/governance/kk-task.mjs)）：新增 `kernelModuleIds` 与 `isKernelTask(task, kernels)`，`handleClaim` 与 `validateLockConflicts` 统一把 `config/modules.json` 中 `kind === "kernel"` 的模块纳入全局串行互斥，阻断用普通 `--kind fix` 绕过；补全正反单测。
  - `G6-R2-BRIDGE-01`（[ai-memory.mjs](../../../scripts/governance/ai-memory.mjs)）：`loadRecentLogs` 对损坏 JSON 或非数组 `ledger.json` 显式抛错使 `read` 退出 1；`check`/`verify` 调用 `kk-task.mjs doctor` 校验完整健康，失败立即退出 1；补全回归单测。

## G6-R3 独立实测结论（2026-11-11）

- 任务：`TASK-GOV-V3-G6-REVIEW-R3-20261111`；base：`a60e15b01c0539b150888be152a05cb15691c7c6`；head：`15068825c537ab91d74dda2ee9a55707d19afb1a`。
- 未参与修复实现的独立会话从真实 diff/规则重新开始，实现保持只读，未改断言、配置、基线或真实任务表。
- **PASSED；P0=0、P1=0、P2=0。R2 六项全部关闭，G6 勾选完成，准予进入切流批准流程。** 上节“待复核声明”的完成含义由本节实测确认；R1/R2 记录原样保留。

### 完整门禁

| 命令 | 实测结果 | 边界 |
| --- | --- | --- |
| npm run lint | 退出 0 | rules 40/0、governance 306/0、eslint `--max-warnings 0`；code-health 17/2 为 advisory；repo-layout 35 项存量基线 |
| npm run typecheck | 退出 0 | tsc --noEmit |
| node --import ... --test（指定五组） | 39 pass、0 fail、0 skipped，退出 0 | 较 R2 新增 6 项故障/边界回归 |
| npm run task -- doctor | 退出 0；238 tasks、0 issues | 300KB 警告保留 |
| node ai-memory.mjs check | 退出 0；PASS | doctor 健康链校验 |
| check-delivery（base a60e15b0） | 退出 1；82 files、3 violations | 恰为切流步骤：binding、PROGRESS、authoritative ledger |

### 对抗与范围

- 独立对抗脚本 104 项断言全部通过、0 失败：归档内损（`{}`/null/重复 ID/残留锁，5 变体）doctor+snapshot 均退出 1 且快照不被改写；原子替换 EPERM/EBUSY/EACCES 原件无损无 `.tmp`，瞬态故障可恢复；35s 老化活 PID 锁不抢拆（入侵者退出 1、零写入），死 PID 与垃圾锁按规则回收，finally 仅释放自身 token；容器 output/.tmp 路径 4 项拦截、pre-cutoff 豁免且真实容器探针端到端拦截；kernel 模块 `--kind fix` 双方向强串行、手工双锁 doctor 拦截；bridge 坏 JSON/非数组/null 下 read/check/verify 全退出 1。
- 82 文件（44 A/38 M/0 D）；src 32 项全 MODULE.md、零产品代码；33 模块（6 kernel/27 plugin）；RULES+MODULE 最大 LF 8,251B/CRLF 8,325B ≤9,000B，单卡 ≤4,000B；21 份旧 plan 保留、无删除。
- A：canvas list 归一化 14,260B、SHA-256 `f38b546c7acd1a5a41f5ab6cfcfa16c2e8eef8e9e43458fa6ab8a4cb8f2e9c28`，与 R2 相同。
- 全部写演练在容器 `.tmp` coord 副本（排除 `.git/.lock`、`KK_COORD_DIR`+`KK_COORD_NO_GIT=1`）执行后清理；主仓、冻结 R2、真实 coord 的 HEAD/状态集合与 R2 收尾指纹一致，真实 coord 4/4 文件逐字节相同。未 stage/commit/push/merge/切流。

完整报告与逐命令原始输出：`D:/kk-studio/output/gov-v3-g6-round3-20261111/report.md`；对抗脚本：`D:/kk-studio/output/scripts/gov-v3-g6-round3-20261111/`。切流须待老大批准后执行，同步消除 delivery 3 项。

## 2026-11-27 现场验收补证

用协调实现 `25a1adac6e9c035457fdf1a830e09394f4d3ceba` 在隔离 Git 仓重做并发抢锁、交接及只读快照。日志 SHA-256 为 `c3e9833ad653c13db825b01263365d08732ff041393943853496cff20b7019f8`。此前 G6 的分轮意见、模板和插件替换验证在原文中分别保留。

[本轮场景与附件](acceptance/round-1.json)。
