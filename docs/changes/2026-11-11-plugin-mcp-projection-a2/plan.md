parent: TASK-PLUGIN-MCP-PROJECTION-A2-20261111

# 实现边界

派单已确定实现方向：在 A1 与现有 ToolRegistry 上增加投影，沿用 Provider 配置管线和 Node MCP/HTTP/SSE 通道。具体步骤和状态唯一记录在 TASK-COORD-LEDGER，不在此复制任务清单。

改动覆盖 mcp 的公开 API、agent registry/host/connection/API、configTools 与 providers 配置 Port、vendor MCP/session/HTTP、同步脚本、定向单测和配套说明。原生 worktree 工具不支持派单要求的精确路径，按用户指定路径通过 git worktree 建立隔离分支。Node 与根依赖复用现有 node_modules junction，不修改锁文件或新增依赖。

先保留红灯与基线收据，再实现和补齐真实 SDK 传输断言；全量验证后提交精确 SHA，submit 后等待独立审查与老大批准。
