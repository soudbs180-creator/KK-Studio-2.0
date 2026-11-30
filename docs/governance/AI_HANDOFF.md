# AI 极简恢复入口

- docId: AI_HANDOFF
- status: current
- updatedAt: 2026-11-30
- source: `docs/governance/PROJECT_STATE.md`
- supersededBy: null

## 3 秒无状态恢复序列（全平台 Agent 通用）

1. **看实时脉搏**：调用 `kk-dev-mcp` 的 `kk_workspace_pulse`（或运行 `npm run dev:pulse`），确认主仓 `D:/KK Design` 在干净 `main` 且 `pen:check` 正常。
2. **拿切片上下文**：针对用户当前口语需求，调用 `kk_context_pack`（或 `npm run dev:context -- <关键词或FEAT-ID>`），一次获取目标功能通断、归属模块 `MODULE.md`、公开 TS 接口与 `design/kk-design.pen` 节点映射。
3. **单主线快跑闭环**：
   - **唯一设计源**：只读写 `D:/KK Design/design/kk-design.pen`（写前跑 `npm run pen:backup`），严禁新建第二个 `.pen` 文件或查阅历史 Figma；
   - **唯一桌面入口**：`%LocalAppData%\Programs\KK Design\kk-studio.exe`（严禁启动 `.tmp/` 历史隔离包）；
   - **UI + 功能同批对齐**：默认按 `FAST` 档先把 Desktop 界面与按钮背后的真实业务逻辑跑通自测，通过 `npm run verify:fast` 后直接合回 `main` 并清理临时工作树。
