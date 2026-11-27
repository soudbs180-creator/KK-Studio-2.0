# Wave O 验证与按钮矩阵

## 已验证 PASS

| 入口/范围 | 证据 | 结论 |
|---|---|---|
| Canvas 添加、拖动、连线、删除/撤销、菜单 Escape、手机命中 | `canvas-actions.spec.ts` + `canvas-menu-reachability.spec.ts` | **31/31 PASS**；按钮有真实状态变化，Escape 可回焦，删除可撤销。 |
| Project Library / Sidebar 删除、取消、恢复、键盘、迟到保存 | `project-lifecycle.spec.ts` | **7/7 PASS**；390×480/844、1920 均覆盖，删除/恢复持久化与跨入口一致。 |
| Settings 扩展分类、320/390/1920 命中 | `settings-tabs-reachability.spec.ts` | **3/3 PASS**；分类按钮可见、可命中。 |
| Agent 连接恢复与执行过程 | `agent-connection-recovery.spec.ts` 6 项、`agent-execution.spec.ts` 1 项 | **7/7 PASS**；连接/断开/恢复/审批禁用与执行折叠状态有 DOM 变化。 |

## Stale 契约失败

| 入口/范围 | 证据 | 分类 |
|---|---|---|
| 首页创建/保存/重开相关 24 项批次 | `creation-flow.spec.ts`、`home-loading-draft.spec.ts`、`project-lifecycle.spec.ts`、设置导航组合 | **17 PASS / 7 FAIL**。5 个 `creation-flow` 用例在 `接口地址` 不可见处失败；2 个 `settings-navigation` 用例在 5 渠道 tablist/Provider 字段处失败。属于旧 Provider 测试契约，未判产品按钮 bug。 |
| Canvas local-history 运行中撤销/重做 | `canvas-local-history-boundaries.spec.ts` | **4 FAIL**（390/1920 × success/cancelled），均在 `mediaHelpers.ts:16` 填 Provider `接口地址` 前阻塞，非撤销/重做按钮根因。 |
| Task Workbench Planner/Export | `task-workbench.spec.ts`、`stage-workbench.spec.ts` | Planner/Export 默认关闭与旧浏览器契约冲突；本轮 stage suite 在 Provider 配置前置超时，未升级为产品 bug。显式 harness 与 Provider 结论见 Wave N/J。 |

## Figma/平台阻塞

- 当前 Figma 04 (`2:47`) 提供桌面画布工具栏、侧栏项目库/扩展/设置、任务入口、保存状态、资源与帮助槽位；上述结构与已通过 Canvas/Project 证据一致。
- 当前 Figma 05 (`91:11`) 的手机页面说明明确写着“手机与小平板不提供画布入口”。因此旧 `canvas-screen-composer.spec.ts` 对 390/320 的 `image-composer`、`自适应 · 1K · 最小` 控件期待属于设计/产品契约冲突；没有授权补移动 Canvas 控件。
- Import/Export、真实 Provider、Desktop Native、Hosted、签名、真机及干净机仍需外部环境或独立收据，标为 **BLOCKED/NOT VERIFIED**，不以本地 fixture 代填。

## 关键入口清单

- 首页：创建、模型、添加图片、扩展 Skill、保存草稿；本地输入/附件保留通过，Provider 配置相关旧断言 stale。
- 项目库：打开、删除、取消、恢复、分组与迟到保存；7/7 PASS。
- 设置五渠道：扩展分类 3/3 PASS；Provider 5 渠道 tablist 和字段旧断言 stale，当前可用渠道/渐进披露按现行设计保留。
- 创建/保存/重开：草稿、附件、数量和项目切换有通过证据；真实 Provider 任务链被 Provider 字段前置阻断。
- 画布：添加节点、连线、菜单、导航、背景、删除/撤销与键盘焦点 31/31 PASS；移动 Canvas 旧入口受 Figma 05 冲突阻断。
- Task Workbench：队列/审批/Plan/Export 的默认 flag 与旧契约不一致；Provider 配置未完成，状态 PARTIAL。
- Agent：连接、恢复、断开、审批禁用、执行折叠 7/7 PASS；真实 CLI/Hosted 未验。
- 导入/导出：蓝图、项目包、资产导出/恢复需单独 receipt；本轮未把静态入口当作真实外部完成。
- 删除/恢复：Project/Canvas 本地按钮和键盘路径通过；外部备份、安装恢复未验。
- 视口：Canvas 已覆盖 320/390/768/1440/1920 的按钮命中；Figma 05 对手机画布入口的约束仍为 BLOCKED 决策项。

## 2026-11-27 现场验收补证

源码 `9976efc480a336e9d9b44021adbe205155f43c97`，生产 Edge 运行 `c0dab42e-134f-492e-b939-14f6a27b7822` 中对应原审计九组规格共 46 项通过，零重试。原记录的旧设置前置失败与外部导入、Hosted、签名和真机边界保留。报告 SHA-256 为 `05f770541b8e70dbbd4d2f47454780e5aa2c15854aa3ad4b84f924408f559939`。

[本轮场景与附件](acceptance/round-1.json)。
