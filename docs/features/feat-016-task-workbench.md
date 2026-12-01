# 任务工作台与审批（FEAT-016）

- 状态：PARTIAL
- 领域：system
- 最近更新：2026-10-08
- 关联任务：T4、T5、UI-003、TASK-UI-006、TASK-ORCH-002、TASK-TASKSTATE-001

## 用户可见入口

- 任务工作台（TaskWorkbench：Content/Review/Export/Plan）、任务执行审批（TaskExecutionApproval）、画布任务面板（TaskPanel/Popover）、批次矩阵（BatchMatrix）。
- Windows 桌面：画布任务按钮 → `j1zGwg` 小窗 → 点击任务卡在画布内打开 `plYPI`，查看所选批次和输出详情，右侧对话可继续输入。
- 从工作台重试整批或单项时，继续显示发起重试的任务及其输出。

## 代码位置

- `src/components/TaskWorkbench*.tsx`、`TaskExecutionApproval.tsx`、`BatchMatrix.tsx`、`CommentRegion.tsx`
- 队列：`src/features/creation/generationQueue.ts`
- 画布任务：`src/components/canvas/TaskPanel.tsx`、`TaskPanelPopover.tsx`

## 测试与证据

- 浏览器：`task-workbench`、`task-intent`
- Pen `Zbjui/l9BMu`：桌面完整工作台为 1480 × 792，标题栏 52 高。窄窗仍由视口限制，关闭后焦点返回画布任务入口。
- 单测：`generationQueue`、`deliveryPolicy`

## 当前能力

- 真实任务状态、批次进度、审批门禁、取消与重试；画布任务面板显示真实任务（演示任务明确标注）。

## 差距与后端化

- Planner、Compositor/Exporter 外部导出、外部分享为 Prototype。
- 未取得供应商报价时显示未知；任何估算都必须带明确口径，真实成本以平台计费为准（FEAT-018）。

## 变更记录

- 2026-09-21：创建卡片，状态 PARTIAL。

- 2026-09-22：TASK-UI-006修复折叠、HUD背景与弹层生命周期；关联 `tests/browser/ui-interactions.spec.ts`、`ui-interaction-matrix.spec.ts`，验收见 `docs/changes/2026-09-22-ui-interactions/verification.md`。不升级外部服务或分组持久化能力状态。

- 2026-10-08：阶段计划视图与plan/result审批接入；未知报价统一显示，原生异常回执与unknown输出阻断普通重试。完整浏览器388/388（无重试）通过，外部执行/报价/导出仍保留PARTIAL或Prototype；见[本轮验证](../changes/2026-10-03-incomplete-tasks/verification.md)。
