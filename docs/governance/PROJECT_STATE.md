# 当前主线状态

- docId: PROJECT_STATE
- status: current
- updatedAt: 2026-11-23
- source: `docs/governance/task-ledger.json`
- supersededBy: null

> **能力进度总览（给人/Agent 一眼看通断）**：[`../architecture/KK-CONTROL-FLOW-MAP.md`](../architecture/KK-CONTROL-FLOW-MAP.md)（`KK-CONTROL-FLOW-MAP`；快照随 `npm run features:write` 刷新）。

| 项目 | 当前事实 |
| --- | --- |
| 正式工程 | D:/KK Design 的 Git 主库。承接分支和协调账本均登记在主仓的 .worktrees。 |
| 版本 | 桌面候选 2.1.89，日用 2.1.88。正式发布与安装验收依赖真实工件回执。 |
| 当前任务 | 处理主线迁移、任务快照、首启和设置浮框。见[本次验证](../changes/2026-11-22-release-2189-consolidation/verification.md)。 |
| 旧工作树 | 旧目录仍有未提交改动。具体状态以本次工作区清册与 Git 为准。 |

**唯一工程仓库（2026-11-22 纠正）**：产品名 **KK Design**；canonical checkout 为 `D:/KK Design`（`main` / `origin/main`）。过渡路径 `D:/KK Design` 已退役并隔离至 `D:/KK Design/.tmp/`（若存在），禁止再作日常开发或启动源。下文历史快照中的 `canonicalRepository: D:/KK Design` 仅保留原时点，不覆盖本条。

**日常最新（2026-11-22 已晋升）**：已安装包 **KK Design 2.1.88**（`%LocalAppData%\Programs\KK Design\kk-studio.exe`，SHA256 `49B68581…B40A30`，mtime 2026-11-22 21:44+08）。由用户「保证最新」授权从 FULL-PRODUCT 工作树晋升；旧 2.1.81 已备份 quarantine。工程 `main` 源码声明约 2.1.43，**不得**再冒充日常。详见 [AI_HANDOFF](AI_HANDOFF.md)。

当前整盘收口任务 TASK-WHOLE-V1-20261121（IN_PROGRESS / NOT_VERIFIED）：目标为 Desktop 整包跑通、主路径 UI 过关并钉基线，之后按保基线→收新能力→抬基线迭代。能力地图与算进/不算进见[整包地图](../changes/2026-11-21-whole-product-v1/scope-map.md)；范围与终验见[规格](../changes/2026-11-21-whole-product-v1/spec.md)；用户走查单见[walkthrough](../changes/2026-11-21-whole-product-v1/walkthrough.md)；迭代规矩见[iteration-rules](../changes/2026-11-21-whole-product-v1/iteration-rules.md)。FEAT-001/014 已计入且勿重做；PROTOTYPE（视频/账号/积分等）与 Mobile/Web 整包不进 V1 完成标准。61 条旁路开放任务已在账本 `nextAction` 标明 V1 搁置，解冻条件为用户终验钉基线或明确解冻。整包产品完成仍待用户 Desktop 走查；模块历史 PASS 与浏览器 preview 走查不代填 Desktop 终验。**唯一日常 Desktop 入口**：`C:\Users\Administrator\AppData\Local\Programs\KK Design\kk-studio.exe`（**2.1.88**，SHA256 `49B68581…B40A30`）；旧包已 quarantine。P0 进展见 [blockers-queue](../changes/2026-11-21-whole-product-v1/blockers-queue.md)。

桌面模型出站候选 2.1.43 在 TASK-KKD-DESKTOP-PROXY-20261121 独立工作树实现（V1 收口期搁置旁路）。范围与运行证据见[桌面模型代理验证](../changes/2026-11-21-desktop-provider-proxy/verification.md)。

**模型网关 / 本地商店（2026-11-22）**：`TASK-MODEL-GW-20261122` / FEAT-040 / [ADR-027](../architecture/adr/ADR-048-model-gateway-and-local-store.md) 已落地契约与最小实现（商店预设、fitTier、替换删旧策略、供应商池路由、FastVideo mock 适配）；状态 PARTIAL。Native 大文件安装与 FastVideo 实机出片 NOT VERIFIED。禁止嵌入 Codex++（AGPL）。见[变更包](../changes/2026-11-22-model-gateway-store/verification.md)。

TASK-CANVAS-RELEASE-20261018保持IN_PROGRESS/NOT_VERIFIED，三端仍为同次尚未tag的2.1.42。下载资产名修复4c313633d88f4e2203292540ef7c83f77ae699af/tree f84dc69d0f80c1039bd5d6a2400142cf27747c63的源码独审和完整本机verify PASS；Hosted push quality39167031850实际FAIL（838 tests/840 attempts：836 passed、1 failed、1 flaky；Node1953 PASS/19 skip、Agent204 PASS/2 skip，Design/Rust/Native未执行），PR/Windows/Mobile各按自身真实收据核对。本机PASS不代填Hosted。独立IDB受控对照证明原visible-only物理点击缺少enabled前提：disabled且命中时只产生pointerdown/up，释放读取后原folder count断言仍FAIL；先等enabled后同坐标一次click/count1/expanded/scroll0 PASS。这只证明机制，云端点击瞬间状态及两个首试缺按钮30s原因仍UNKNOWN，首试无snapshot/trace/errors。现仅在tests/browser/sidebar-rail-interaction.spec.ts的createFolderOnce visible后加一行toBeEnabled；既有sidebar4+settings3在workers1/retries0定向7/7 PASS。原产品、settings、storage guard、timeout/retry及其余断言不变。修改后精确新HEAD完整verify、独审/Delivery/Hosted和正常PR合并仍待，正式tag/包/默认安装/Release/Web及独立手机Web生产仍未完成。 原公开下载阻断诊断9370ef63及RED/GREEN1/1保留，公开资产用点名、本地NSIS/receipt仍为空格名；PR78正常合入的0cc3b4ed116d71062244e3097285a2b532de8f97/tree4c238f54f6aa688f95128936ada89ec675f2f26c仅为历史中间main，其CI自然完成、不取消不重跑，最终source须后续正常merge及新main验证。原41正式FAIL/artifact0、e7/c341失败、d965候选首FAIL/409诊断与tests-only四轮预检、e43两flaky及35push一flaky/UNKNOWN有界决定保持原义；cold/seed39、项目配置、凭据和存储身份不变。 先读[当前资产名修复](../changes/2026-10-19-release-asset-name/intent.md)与[验证](../changes/2026-10-19-release-asset-name/verification.md)。

[本次验证](../changes/2026-11-05-step2-deep-water/verification.md) · [审查](../changes/2026-11-05-step2-deep-water/review.md) · [上一阶段历史验证](../changes/2026-11-04-e2e-wiring/verification.md) · [台账](task-ledger.json)

2026-11-09 当前推进见[需求与顺序](../changes/2026-11-09-local-closure/intent.md)、[组合候选验证](../changes/2026-11-09-local-closure/verification.md)和[内容审查](../changes/2026-11-09-local-closure/review.md)。初始 222 条任务语义不改，新增一条 PARTIAL 总任务后共 223 条；42 项功能真实度不升级。外部 Provider、VPS 与旧站退役按用户要求后置，未因旧阻塞记录年代久而自动解除。

## 2026-11-06 主线与台账续验

- FACT：远端origin/main为9b1038a7；PR #83 HEAD4990025b、OPEN、无冲突但checks不全绿；main相对origin/main为220/0，三个本地分支均无仅存本地提交。GitHub reviews/threads为空，不代表独立审查通过。
- FACT：10个开放PR、89个远端分支已逐项建包含关系。#81 HEAD70a66bae完整包含于#83；#80/#58/#52/#50/#49/#47/#45/#44各有2/12/7/1/6/3/4/7个非祖先提交。不得重复合#81或删除其余独有历史；非祖先与patch不等价不直接证明全部源码缺失。
- FACT：222项静态审计，121 DONE、77 PARTIAL、16 TODO、3 BLOCKED、2 IN_PROGRESS、3 OBSOLETE；1134引用/770证据文件均存在，状态不批量升降。已更正Gateway/DPAPI流、独立Mobile、H3/宽图后继验收与旧P2路由，全部历史失败保留。
- FACT：B1–B4及主要六支柱生产链已有；B5抽查复用共享组件，原控件全集/A2与A3独立编号映射未存。历史verify-4完整通过后verify-5仍有失败，均不覆盖当前候选。硬件调度/DelegationPipeline/externalBridge只有helper或离线契约，不能冒充新增生产接线；不在收口任务扩展功能。
- 下一优先级：当前整合候选完整Verify、当前Desktop来源与Native运行、04设置/05手机同状态验收、正式SHA独审及Hosted复验。像素、真实Provider与产品验收按各自缺口保留，不以门禁退出码代填。

[主线续验与完整包含表](../changes/2026-11-06-ci-gate-repair/verification.md)。

## UI-004 当前同步状态（2026-11-06）

- FACT：旧main@3d7cc573+UI dirty是历史证据时点；原UI源码已包含于4990025b审查起点，当前本轮在审查分支追加04网络和05设置的Figma同步增量。Desktop/Web源码2.1.66，Mobile2.1.44。
- 当前约束：全部通过MCP；有问题先修当前Figma并回读，再同步本地。Figma已正确的设计保留，禁止改设计迁就旧实现。
- FACT：本批修正真实设计字体未加载、三张封面重复和旧Logo；先在Figma修正关闭尺寸说明冲突。真实CDP确认Source Han Sans CN VF已loaded，三封面来自当前Figma，源原图与dist一致。
- FACT：26项定向生产浏览器、typecheck/ui:check/rules:check/build通过；官方Desktop2.1.66重建、EXE659e1eb4141f、inputf2d7addff220，来源指纹稳定、依赖无漂移。首轮构建因并发修改被护栏拒绝，失败和失配收据保留。
- 边界：本批通过不代表全部页面和功能完成；42项功能登记保持REAL7/PARTIAL31/PROTOTYPE3/PLANNED1，未升级真实度。旧verify24的959通过绑定旧来源；当前字体修改后的整套verify、全页六态/像素、Native窗口、独审和正式发布尚未验收。
- FACT：本轮已回读当前Figma04（2:47）、05（91:11）、桌面通用设置47:184及独立手机设置770:97841的高保真上下文/截图，session d00ae207-49e9-4b40-a696-d3e169ec9228；MCP可读不等于已完成像素或六态验收。
- BLOCKED：原127入口IndexedDB旧Agent线程及备份Google会话无法通过完整迁移校验，原件未清空或覆盖；当前读取保护保留。独立任务详情完整设计来源继续由agent追踪。

[UI当前验证与逐轮证据](../changes/2026-11-05-figma-local-sync/verification.md)。

2026-11-07补记：Mobile源码typecheck/435单测、组合Web44浏览器零重试通过；当前320/390两主题设置及按下态有真实截图/DOM，不能代填全页/六态/字体/像素或真机。Rust429通过/1既有忽略、fmt与client:check通过。原始Token泄漏和冻结hash失败已按来源修复并保留日志。Verify05已为2742单元通过/20跳过、205 Agent通过/2跳过、963浏览器通过/1跳过、设计9/9、插件PASS；当前EXE SHA `476FFF2B...CE82`，Native taskhost 11/11。该中间快照时正式SHA独审、Hosted、安装器/已安装版本仍未完成，后续结果见下方；全窗口/真机与用户验收仍未完成。

2026-11-07补记：正式只读 SHA 交叉审查快照绑定本地/远端/PR83 head `eb7863a96354ceda3af3bf08bf8154ffeedd7491` 与 tree `f8a831df4ca4e510bc47261e9c6dc31595d93b66`，审查时工作树 clean、diff-check 0；凭证为 `output/mainline-governance-20261106/sha-independent-review-20261107.json`。Hosted windows-release #22 与 git-guards #174 成功，quality #543/#544 均因 verify exit 1 失败；PR 未合并。当前 SHA 本地安装器收据、真实隔离 lifecycle 和 `client:installed:verify` 均通过：4532 文件，Desktop/Web 2.1.66、Mobile 2.1.44，installer SHA `4d9a4f24...445591b`；卸载后隔离注册状态为空。签名、干净 WebView2 VM、真实 Provider、全窗口/真机和正式发布仍未验收。
