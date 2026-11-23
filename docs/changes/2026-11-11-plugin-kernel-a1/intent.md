# Intent：插件化底座 A1

- Task ID：TASK-PLUGIN-KERNEL-A1-20261111；日期：2026-11-11；Owner：Codex。
- 来源与授权：本次用户派单，指定 manifest、Host、ADR-039、单测、MODULE 与 task submit。
- 分支：feat/TASK-PLUGIN-KERNEL-A1-20261111；工作树：D:/kk-studio/.worktrees/TASK-PLUGIN-KERNEL-A1-20261111。
- Base：a45547e6e9fef45ec75a0ebce162ceaf215d6e04；主 checkout dirty 改动未复制、未覆盖。
- 状态：A1 实施与门禁完成，待独立审核；任务状态以独立 coord/ledger 为准。

## 目标与范围

提供可声明、可替换、能隔离受管回调错误的插件内核，保留单一任务/资产/Provider 运行时。代码触点为契约包/公开出口、capabilities 宿主、extensions 插槽投影、pluginHost 单测。旧包消费者仅收窄类型名；minor 版本与 Mobile file-lock 同步；对应 MODULE 与 ADR 随代码交付。为使用户指定的 MODULE 文档通过旧目录门禁，复用现有治理候选方案，仅在模块注册表登记本次三个模块并放行其精确 card 路径，附带目录回归用例。

不迁移各业务模块，不改变产品 UI、存储或第三方权限，不引入依赖。验收与失败边界见 [spec](spec.md)，步骤见 [plan](plan.md)，结果见 [verification](verification.md)。

## 基线与认领

基线 typecheck/lint 退出 0。当前主仓无 task npm script；复用 G2 CLI 候选与 G3A 模块索引，从 output 中临时 npm 路由执行 task new/claim，权威台账已认领 capabilities/kernel 锁。未合并治理候选、未写旧任务快照；原命令缺失及绕行在报告记录。任务 submit 使用同一路由。
