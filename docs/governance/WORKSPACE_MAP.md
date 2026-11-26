# 工作区地图

更新于 2026-11-25。本机唯一工程入口为 `D:/KK Design`。

| 用途 | 入口 |
| --- | --- |
| 主仓、代码与设计 | `D:/KK Design`。以 [AGENTS.md](../../AGENTS.md) 和[仓库布局](../architecture/REPO-LAYOUT.md)为准。 |
| 任务工作树 | `D:/KK Design/.worktrees/<TASK-ID>`。先查 [工作树生命周期](../engineering/WORKTREE-LIFECYCLE.md)与 Git 当前登记。 |
| 实时任务台账 | `D:/KK Design/.worktrees/TASK-COORD-LEDGER/BOARD.md`。从主仓运行 `npm run task` 更新台账。 |
| 本地运行时数据 | `D:/KK Design/user-data/` 是项目约定的数据落点。具体启动实例以[存储约定](../architecture/DATA-STORAGE.md)与实际配置为准。 |
| 日常 Windows 入口 | 桌面和开始菜单的「KK Design」。当前安装位于 `%LOCALAPPDATA%/Programs/KK Design/`。[启动与分享](../engineering/LAUNCHER.md) |
| 参考资料与正式验证记录 | `docs/reference/` 和 `docs/changes/`。 |
| 临时产物 | 主仓下的 `.tmp/output/`。隔离测试把产物写入其实际 checkout 的 `.tmp/`。 |

台账旧记录和有日期的证据可能保留当时的绝对路径。查看当前状态时使用上表、`git worktree list --porcelain` 和[项目状态](PROJECT_STATE.md)。
