# 当前主线状态

- docId: PROJECT_STATE
- status: current
- updatedAt: 2026-11-30
- source: `docs/governance/task-ledger.json`
- supersededBy: null

> **实时脉搏与能力总览**：运行 `npm run dev:pulse` 查看实时 Git/锁/Pen/桌面版状态；能力通断查 [`../architecture/KK-CONTROL-FLOW-MAP.md`](../architecture/KK-CONTROL-FLOW-MAP.md)。

| 维度 | 当前权威事实（2026-11-30 收敛基线） |
| --- | --- |
| 唯一主仓与分支 | `D:/KK Design` 常驻干净 `main` 主干；35 个历史工作树已安全回收，62 条历史分支已归档至 `refs/archive/2026-11-30/*`。 |
| 唯一 UI 真值 | [`design/kk-design.pen`](../../design/kk-design.pen)（6 大顶层画板 `00`–`05`、134 项变量），与 [`src/styles/tokens.css`](../../src/styles/tokens.css) 经 `npm run pen:check` 100% 同步。 |
| 桌面日常入口 | `%LocalAppData%\Programs\KK Design\kk-studio.exe`（KK Design `2.1.89`，配置见 `config/platform-versions.json`）。 |
| 研发底座与记忆 | 四维契约分块影子索引（`npm run dev:index`）+ 研发控制面 MCP（`kk-dev-mcp`）已启用；开发记忆无状态优先（仅认 `main`、`kk-design.pen`、`KK-CONTROL-FLOW-MAP`、`MODULE.md` 与热任务表 `npm run task -- list --hot`）。 |
| 迭代工作模式 | 日常默认 `FAST` 档（Desktop UI + 真实按钮逻辑同批对齐，`verify:fast` 全绿即刻合回 `main`）；模块定型后执行 `SEAL` 封板精修。 |
