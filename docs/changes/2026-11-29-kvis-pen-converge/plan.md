parent: TASK-KVIS-PEN-CONVERGE-20261129

# 实施步骤

1. 在协调台账登记并认领 `TASK-KVIS-PEN-CONVERGE-20261129` 内核锁，从 `e5db3417` 切出唯一收敛分支并归并散落工作树的无冲突修复提交。
2. 通过 Pencil MCP 实时回读 `D:\KK Design\design\kk-design.pen` 的 `BdD4P`、`P48e8K`、`n0yZ6`、`BWhZT` 与 `05` KVIS 节点，同步本地组件与 Token 样式。
3. 实现 `src/domain/visualSkillCatalog.ts` 与 `src/domain/visualSkillOperators.ts`，接入 `visualDirectionPlanning.ts` 与 `kk.visual-intelligence` 插件清单。
4. 运行全量 lint、typecheck、单测、E2E、Playwright 浏览器回归与桌面构建，更新主目录检出与本机 `kk-studio.exe` 安装版，并生成不可变工作树回收审计计划。
