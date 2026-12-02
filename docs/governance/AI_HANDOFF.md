# AI 极简恢复入口

- docId: AI_HANDOFF
- status: current
- updatedAt: 2026-12-01
- source: `docs/governance/PROJECT_STATE.md`
- supersededBy: null

## 3 秒无状态恢复序列（全平台 Agent 通用）

1. **看实时脉搏**：调用 `kk-dev-mcp` 的 `kk_workspace_pulse`（或运行 `npm run dev:pulse`），确认主仓 `D:/KK Design` 在 `main`、`versionChannel: "dev"`（`v2.1.43 开发版`）、`penSync.ok: true` 且 `hotTasks` 仅 1 条。
2. **拿切片上下文**：针对当前单线队列节点，调用 `kk_context_pack`（或 `npm run dev:context -- <关键词或FEAT-ID>`），一次获取功能通断、归属模块 `MODULE.md`、公开 TS 接口与 `design/kk-design.pen` 节点映射。
3. **单线串行闭环**：
   - **Pen 单向只读**：只读回读 `D:/KK Design/design/kk-design.pen`，使用 `npm run pen:index` 更新索引、`npm run pen:check` 核验变量，严禁反向保存抢写 `.pen`；
   - **唯一验证入口**：Web 固定 `1421` / `1423`，桌面开发版走 `start-kk-studio.bat`（严禁私开临时端口或沿用 `.tmp/` 历史包）；
   - **双轨版本禁私改**：当前开发周期固定展示 `v2.1.43 开发版`（对应 `v2.1.42 正式版`），严禁擅自递增版本号；通过 `npm run verify:fast` 与 `npm run ui:check` 后合入 `main`。
