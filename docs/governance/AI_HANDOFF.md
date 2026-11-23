# AI恢复入口

- docId: AI_HANDOFF
- status: current
- updatedAt: 2026-11-23
- source: `docs/governance/PROJECT_STATE.md`
- supersededBy: null

## 当前恢复入口（2026-11-23）

从 `D:/KK Design` 读取 Git，使用 `.worktrees/TASK-KKD-RELEASE-2189` 和 `.worktrees/TASK-COORD-LEDGER`。先核对最新主线与承接分支，随后读取[本次验证](../changes/2026-11-22-release-2189-consolidation/verification.md)。先完成历史验收缺口核对和签名安装验证，再切换日用版。旧工作树的未提交变更仍须单独核对与保全。以下为历史记录。

2026-11-09 历史恢复记录：先读[当前闭环需求](../changes/2026-11-09-local-closure/intent.md)、[验证](../changes/2026-11-09-local-closure/verification.md)和[审查](../changes/2026-11-09-local-closure/review.md)。主 checkout 为 cc222004 加未提交候选；恢复目标格式保护、迁移 origins 保留及 body-parser/qs 安全锁修复已经组合本地验证。verify-02 退出 0，像素因缺基线跳过；当前安装包另从隔离快照核验，不沿用旧安装收据。先核对源码指纹与 worktree，保留既有改动，不把本地内容审查当作正式 SHA 审批或主线合入。

## 唯一源码仓与产品名（强制）

- **产品名**：KK Design
- **唯一工程仓库**：`D:/KK Design`（跟踪 `origin/main`）
- **禁止**：把 `D:/kk-studio/KK-Studio-2.0`（或任何过渡 quarantine 副本）当作最新仓、日常 checkout 或启动源码根
- 过渡仓若已隔离：`D:/KK-Studio-transition-quarantine-20261122/`（只读恢复，禁止开发）

## 「最新」定义（强制，防再开旧版）

| 用途 | 权威 | 当前钉死值 |
| --- | --- | --- |
| 日常 Desktop 产品 | 已安装包 | `%LocalAppData%\Programs\KK Design\kk-studio.exe` · ProductName **KK Design** · FileVersion **2.1.88** · mtime **2026-11-22 21:44:12+08** · SHA256 `49B68581F5ABB835EE7CDC60C82285AE5CD552DE83F691AB474E559138B40A30` |
| 工程源码 | `D:/KK Design` `main` | 与 `origin/main` 对齐；源码声明 Desktop 约 2.1.43，**低于**日常 2.1.88 |
| 过渡仓 | 退役 | `D:/KK-Studio-transition-quarantine-20261122/` 只读，禁止启动 |

**硬规则**：走查、验收、帮用户点 UI，一律只用上述日常安装包。不得用 `.tmp` 候选、过渡仓、旧 2.1.81 备份、或其他 worktree `target/release` 冒充「最新」。

**晋升记录（2026-11-22）**：用户要求保证最新后，已将 FULL-PRODUCT 工作树验收过的 **2.1.88** 写入日常安装目录；旧 2.1.81 EXE 备份在 `D:/KK Design/.tmp/quarantine-old-desktop-20261122-214658/pre-promote-2.1.81-*`。

## Desktop 唯一日常入口（强制）

- **只许**：桌面「KK Design」→ `C:\Users\Administrator\AppData\Local\Programs\KK Design\kk-studio.exe`（**2.1.88**；SHA256 `49B68581F5ABB835EE7CDC60C82285AE5CD552DE83F691AB474E559138B40A30`）
- **禁止启动**：`.tmp/whole-v1-desktop/`、`%LocalAppData%\KK Studio\kk-studio.exe`、sandbox/`target/release` 历史副本、任何 quarantine 内旧 EXE（含已备份的 2.1.81）、过渡仓产物
- 旧误用包已隔离：`D:/KK Design/.tmp/quarantine-old-desktop-20261122-214658/`；Agent **不得**再打开旧 UI / 旧候选包

## 当前恢复入口：Desktop 整包 V1（2026-11-21；入口已于 2026-11-22 纠正）

先读 [intent](../changes/2026-11-21-whole-product-v1/intent.md)、[scope-map](../changes/2026-11-21-whole-product-v1/scope-map.md)、[spec](../changes/2026-11-21-whole-product-v1/spec.md)、[plan](../changes/2026-11-21-whole-product-v1/plan.md)、[walkthrough](../changes/2026-11-21-whole-product-v1/walkthrough.md)、[verification](../changes/2026-11-21-whole-product-v1/verification.md)、[blockers-queue](../changes/2026-11-21-whole-product-v1/blockers-queue.md)。账本任务 TASK-WHOLE-V1-20261121。收口期不新开 Mobile/发布/规则旁路。P0-1/P0-6 已落地；浏览器 P0-7 UI 抽查（去赘字/压密度/行距/矮屏）已过；fixture 文本/图片已 PASS。**下一步唯一完成门禁**：用户用**上述唯一日常安装包**按 walkthrough 做真实文本/图片 + 重开，通过后钉基线并启用 [iteration-rules](../changes/2026-11-21-whole-product-v1/iteration-rules.md)。未走查不得宣称整包完成。`.tmp` 候选包已作废，不得再作终验入口。

## 模型网关 / 本地商店（2026-11-22，PARTIAL）

- 任务：`TASK-MODEL-GW-20261122` · FEAT-040 · [ADR-027](../architecture/adr/ADR-048-model-gateway-and-local-store.md)
- 变更包：[2026-11-22-model-gateway-store](../changes/2026-11-22-model-gateway-store/intent.md)
- 已有：商店预设/fitTier/替换策略、路由原语、FastVideo mock 适配；**无** AGPL Codex++ 嵌入
- 未验：Native 大文件安装、FastVideo 实机出片

## 桌面模型出站候选（V1 搁置旁路）

TASK-KKD-DESKTOP-PROXY-20261121 从[验证](../changes/2026-11-21-desktop-provider-proxy/verification.md)恢复；当前 nextAction 为 V1 搁置，除非用户解冻。

## 历史恢复入口：统一42公开下载资产名修复（2026-10-19）

续验：隔离产品快照 df597194 / tree b71d9d22 已通过正式独立只读 SHA 审查与新安装包收据校验；TaskHost 11/11、后补当前契约脚本的官方 BAT 38/38（3 次启动）通过。系统存在既有 2.1.42 安装，登记/EXE/快捷方式已核对未改，未跑 NSIS 安装升级卸载；签名 NotSigned。测试脚本新 SHA 与产品快照分开绑定，前三/四轮测试失败原件不删除。后续仍先做存储契约与安全来源缺口，不跳到无权限的真实计费/生产或新增功能。

1. 先核对实时HEAD/dirty/远端和唯一worktree。当前复用`chore/sync-local-main-20261106`，origin/main仍为`9b1038a7`，PR #83尚未合。读取[主线续验](../changes/2026-11-06-ci-gate-repair/verification.md)、[当前状态](PROJECT_STATE.md)、[任务台账](task-ledger.json)。禁止擅自合并/删树/删分支/reset/clean/force；允许推审查分支重跑检查。
2. 不重开旧接线分支，不重复做P2。PR #81 已包含于 #83；其余开放PR各有独有历史，保留。
3. 222个任务状态保留；证据存在不等于已验收。外部桥/调度器/Delegation 的 helper 不能冒充生产接线。

4. UI-004 仍 PARTIAL：先读[UI验证](../changes/2026-11-05-figma-local-sync/verification.md)与当前 Figma。无基线不写像素 PASS。原 127 旧会话原件与读取保护禁止清空或覆盖。

5. 2026-11-07 全面治理：本地 typecheck/lint/format/ui/tokens/unit 通过；虚假的 test:fast 脚本名 命令已清；active-work 由 Cursor 接管 `TASK-SYNC-LOCAL-MAIN-20261106`。目标是把 dirty 推上审查分支，让 PR #83 Hosted `verify` 重跑。旧 `4990025b` 的 Prettier 失败不能当作当前结论。

6. 未完成边界：Hosted quality 的 verify 已失败，需修复根因后重跑；真实 Provider/扣费、侧车、全页六态/像素、合并 main仍未完成。
- 2026-11-07续验：正式 SHA 只读凭证已写入 `output/mainline-governance-20261106/sha-independent-review-20261107.json`，本地/远端/PR83 head 为 `eb7863a96354ceda3af3bf08bf8154ffeedd7491`、tree `f8a831df4ca4e510bc47261e9c6dc31595d93b66`；windows-release #22、git-guards #174 成功，quality #543/#544 均因 verify exit 1 失败。当前 SHA 的安装器收据、真实隔离 lifecycle 与 `client:installed:verify` 已通过 4532 文件，安装器 SHA `4d9a4f24...445591b`；不要把旧 `4990025b` 收据或旧 Hosted 结果套到当前版本。
