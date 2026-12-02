# 当前主线状态

- docId: PROJECT_STATE
- status: current
- updatedAt: 2026-12-01
- source: `docs/governance/task-ledger.json`
- supersededBy: null

> **实时脉搏与能力总览**：运行 `npm run dev:pulse` 查看实时 Git/锁/Pen/版本双轨状态；能力通断查 [`../architecture/KK-CONTROL-FLOW-MAP.md`](../architecture/KK-CONTROL-FLOW-MAP.md)。

| 维度 | 当前权威事实（2026-12-01 单线收敛基线） |
| --- | --- |
| 唯一主仓与单线任务 | `D:/KK Design` 常驻唯一 `main` 单线推进；台账活跃 `IN_PROGRESS` 任务全局唯一（`TASK-KVIS-PEN-CONVERGE-20261129`），禁止多 Agent 并行混写与乱拉分支。 |
| 唯一 UI 真值与索引 | [`design/kk-design.pen`](../../design/kk-design.pen)（`01–05` 画板由用户单向维护，AI 只读回读）；通过 `npm run pen:index` 纯离线导出索引、`npm run pen:check` 校验 50 项核心绑定。 |
| 双轨版本制 | **唯一开发/正式双轨**：线上基准 **`v2.1.42 正式版`**（Tag `v2.1.42`），当前唯一开发周期版本锁死为 **`v2.1.43 开发版`**（配置见 `config/platform-versions.json`）。 |
| 唯一验证入口 | Web 固定 `1421`（dev）/ `1423`（preview）；桌面开发版通过 `start-kk-studio.bat` 启动本地 `src-tauri/target/release/kk-design.exe`。 |
| 迭代工作顺序 | 严格按 **Desktop → Web → Mobile** 串行推进；默认 `FAST` 档对齐 Desktop UI 与真实按钮逻辑，完结即合回 `main`；待整批开发版验收转正后执行 `npm run version:release`。 |
