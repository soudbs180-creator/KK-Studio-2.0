# 当前进度

## 2026-11-23 桌面 2.1.89 承接

解决承接分支的 15 处主线冲突，恢复协调账本并重新生成主仓快照。设置浮框和软件更新页已按当前 Pen 原稿调整，隔离桌面候选实点已覆盖首启、API 草稿返回和旧公开版本的更新比较。全量交付证据和签名安装仍待通过，日用版保持 2.1.88。见[验收记录](changes/2026-11-22-release-2189-consolidation/verification.md)。

## 2026-11-21 桌面模型请求线路

桌面候选新增跟随系统、强制直连和手动代理，原生模型检测、文本与生图使用共享策略。验证和已知边界见[本次记录](changes/2026-11-21-desktop-provider-proxy/verification.md)。

## 2026-10-19 统一2.1.42：公开下载资产名修复（IN_PROGRESS / NOT_VERIFIED）

2026-11-17，6B 验收证据契约已在隔离 Git 仓复跑。新增包检查可判定用例、必需类型和提交历史，实机与界面验收保留原始证据。当前候选与独审见协调台账。[验证试点](changes/2026-11-17-acceptance-evidence-contract/verification.md)

## 2026-11-11 基线合流（R2 + 治理 v3 切换 C + 插件底座 A1 + 存量 WIP 清尾）

- 已将整合候选 `R2`（`699ebcad`）、治理 v3（`feat/TASK-GOV-V3-20261111` @ `7059737d`，经 G6 三轮独立审查 `P0=0/P1=0/P2=0`）与插件内核 `A1`（`feat/TASK-PLUGIN-KERNEL-A1-20261111` @ `5dbf7812`，`Antigravity` 独立审查 `REVIEW_PASS` 并已 `close` 释放 `kernel` 全局锁）整合合入 `main`。
- 已完成治理切换 `C`：全量 33 个模块注册在 `config/modules.json` 并在模块根目录配齐 `MODULE.md`；协作唯一事实源切入 `TASK-COORD-LEDGER`（`npm run task`），仓库内 `docs/governance/task-ledger.json` / `TASK_LEDGER.md` / `BOARD.md` 由 `snapshot --into .` 同步生成。
- 已将主仓 57 项在途存量无损分类收口合入 `main`（`d8668d2b` / `bdc8b22e`）：包含 `PH1.2` API Key 弹窗与恢复、`Onboarding` 状态契约与 `ADR-038`、`FeatureFlags` 双轨构建注入（`VITE_KK_FF_*` + `__KK_FF_BUILD_ENV__`）、Rust `chat_migration_value` 原草稿防覆盖修复及伴随测试、`feat-045`–`feat-051` 功能登记与 4 份 `TODO` 需求包、以及 `figma-component-map.json` 更新，同时完整备份留存于 `D:/kk-studio/output/baseline-settle-20261111/`。

2026-11-09 UI 对齐：按 Figma `ZiadpErDoFweCjG3uHjkM3` / `47:184` 收设置页控件，并修正审核报告里已核对的首页、侧栏、项目库和画布底栏差异。证据见 [本次验证](changes/2026-11-09-figma-ui-align/verification.md)。模型名、侧栏分组功能按钮、手机设置整页和第 21/22 条未改。

2026-11-07 全面治理：Cursor 接管 `TASK-SYNC-LOCAL-MAIN-20261106`，收口审查分支 dirty、清虚假的 test:fast 脚本名、过本地 typecheck/lint/format/ui/tokens/unit。PR #83 仍未合；旧 `4990025b` Hosted verify 曾因 Prettier 失败，本轮推送后以新 SHA 为准。UI-004/真实扣费/侧车/独审仍 PARTIAL。事实查[状态](governance/PROJECT_STATE.md)与[门禁修复](changes/2026-11-06-ci-gate-repair/verification.md)。

2026-11-06 UI-004：按用户要求全部经MCP、先Figma后本地。本批已修正设计字体/首页封面/品牌资源，26定向生产浏览器通过，Desktop2.1.66重建且源码指纹稳定（EXE659e1eb4141f）。当前仍PARTIAL；全页六态/像素、最新整套verify、Native窗口、独审与发布未完成，原数据读取保护保留。审查分支上 verify、delivery、installer 的失败正在按[门禁修复](changes/2026-11-06-ci-gate-repair/verification.md)处理，远端重跑通过前不能合并。当前事实查[状态](governance/PROJECT_STATE.md)，逐轮回执查[UI验证](changes/2026-11-05-figma-local-sync/verification.md)。

2026-11-05第二阶段：main@752f7dbd基础上补齐B1–B5及A1–A3，health 0 blocking、版本0 warning、E2E312/312；完整verify/当前Desktop/独立审查以[本次验证](changes/2026-11-05-step2-deep-water/verification.md)为准。保持外部模型与正式发布的未验边界。

## 先前候选记录（非当前工作树状态）

2026-11-05，六支柱接线任务进行中，当前 `codex/TASK-E2E-WIRING-20261104`、HEAD `6719c6d1` + dirty，候选 Desktop/Web `2.1.65`，尚未合流。

- 阶段 2（已完成并合流）：打通 ComfyUI 工作流动态参数（正反提示词、Seed、步数、尺寸、采样器、模型）在画布节点与属性面板的双向同步，接入原生编辑器桥接回写，全面开启局部重绘、扩图、高清修复、图层拆分四项生产入口，`FEAT-004/005/040/041/042` 升级为 `REAL`。
- 阶段 1（已完成并合流）：精简治理入口并归档历史；19 个已实现历史任务收口；修复触屏连线菜单点击、底栏尺寸与长模型名称换行。
- 当前局部门禁：verify-3曾全套通过（2650单测、931浏览器通过）；记忆后端续作2652单测/20跳过，作用域UI定向12/12，最新StrictMode与关闭提炼修复37/37；整套复验进行中。Rust424通过/1忽略。阶段2的2494单测与Tauri验收属于历史候选。
- 阶段 3 实施中：四模态统一真实提交，删除本地假生成分支，Veo 异步回执恢复与 speech 归档已接原生宿主；严格参数/参考校验、取消 unknown、迟到结果围栏与原件校验已实现。全量门禁、独立复审和 Desktop 验收完成后本地合流，再推进阶段 4。
- 六支柱：记忆范围管理已沿Figma03→04/05接到实际设置入口，读取/提炼/删除/清空/重置分域，含迟到与卸载围栏；控件/网关/扩展/Agent已有生产调用。聊天回滚、授权执行、34项画布操作/Floorplan、分镜/光学/切镜与harness纯生产转出已落地，最新整套门禁和当前Desktop待验。
- [六支柱当前验证](changes/2026-11-04-e2e-wiring/verification.md)与[独立预审](changes/2026-11-04-e2e-wiring/review.md)记录具体边界；阶段3两项P1已关闭、独立136/136。最新完整verify、当前Desktop、真实付费服务和合流未完成。

[阶段 2 验收](changes/2026-11-03-comfy-production/verification.md) · [阶段 1 验收](changes/2026-11-03-mainline-reset/verification.md) · [台账](governance/task-ledger.json) · [历史](archive/PROGRESS_20261103.md)

2026-11-05续作：P1–P3生产接线与harness清零已实现，e2e312/312、单元2684通过/20跳过、定向浏览器102+2通过；独立预审2P1/4P2修复后等待正式SHA复核。最新完整verify17、当前Desktop构建、PR/CI/main与工作树回收未完成，详见交付验证记录。

## 2026-11-10 收口冻结与 R2 整合候选

已冻结所有 dirty/冲突参与工作树；实时发现的 50 个未匹配工作树已登记到 `docs/governance/unregistered-worktrees-20261110.json` 与任务台账。唯一整合暂存候选为 `integration/TASK-INTEGRATION-CANDIDATE-R2-20261110 @ a45547e6`，当前仍 NOT_VERIFIED，待并行门禁、Hosted 与独立 SHA 审查。

## 2026-11-10 R2 UI runtime lane

R2 `015ec097` 的 UI/token/type/lint/build 门禁通过；04/05 定向浏览器 23 项中 19 通过、4 失败，失败证据保留在 `docs/changes/2026-11-10-ui-runtime-r2/verification.md`，未修改产品代码或弱化断言。

## 2026-11-10 R2 UI contract fix

已将首页 composer 的过时 652×156 断言对齐当前 Figma/本地任务证据的 652×158；单一定向用例通过。Provider 渐进披露和 4 渠道契约仍独立开放。

## 2026-11-10 R2 Provider/channel test contract

高级字段显式展开、OAuth 隐藏后的四渠道断言已对齐当前 Figma；focused Playwright 3/3通过，未修改产品代码。

## 2026-11-10 Parallel B Figma/UI matrix

当前 R2 04/05/mobile 定向浏览器23/23通过；UI/token/type/build通过。Figma六态、像素基线、Native、全窗口、真机仍为 PARTIAL/BLOCKED/NOT_VERIFIED。

## 2026-11-11 并行收口派单

已派发 A/B/C 三轨并完成 B/C 的 bounded 合入；A 轨保留格式/桌面 blocker。R2 当前仍需完整 verify、Hosted、独立 SHA 审查后才可申请合 main。

## 2026-11-11 Next Wave G UI matrix

R2 `2b3fe0ab`：settings/Figma 定向23/23、conversation rewind1/1通过；项目移动垃圾箱、canvas mobile恢复提示、Task Workbench旧Provider/Plan契约保留阻断；像素、六态、Native、真机未验证。

## 2026-11-11 Wave I canvas mobile

恢复提示空白区域不再拦截项目卡片/画布点击；按钮仍可操作。390/320剩余参数控件缺失另立响应式画布问题。

## 2026-11-11 UI blocker waves

Wave H fixed the narrow project trash hitbox; Wave I removed recovery notice pointer interception while preserving its actions; Wave J confirmed Planner/Export are default-off and browser expectations are stale.

## 2026-11-11 Wave N flags and Canvas

Added an explicit `test:ui:task-workbench` runner that builds with Planner/Export Vite flags while preserving production defaults. Planner focused contract passes; Export remains blocked by the stale Provider field contract. Canvas 390/320 still lacks the `自适应 · 1K · 最小` control, and current Figma 05 (`91:11`) says mobile/small tablet has no canvas entry, so no Canvas UI or test change was made. See [Wave N verification](changes/2026-11-11-wave-n-flags-canvas/verification.md).

## 2026-11-11 Wave O button audit

Final R2 `bcc5e87d` read-only button audit: Canvas core 31/31, project lifecycle 7/7, settings tabs 3/3, Agent recovery/execution 7/7 passed. Home/project/settings batch was 17/24 with seven stale Provider field/channel failures; Canvas history had four same Provider precondition failures. Current Figma 05 says mobile/small tablet has no canvas entry. See [Wave O verification](changes/2026-11-11-wave-o-buttons/verification.md).

## 2026-11-23 桌面 2.1.89 承接候选

主线历史在独立工作区承接，协调账本快照已通过治理检查。按 Pen 核对首启、画布设置浮框和软件更新页。桌面签名安装及全部交付门禁仍在验收。见[本次验证](changes/2026-11-22-release-2189-consolidation/verification.md)。
