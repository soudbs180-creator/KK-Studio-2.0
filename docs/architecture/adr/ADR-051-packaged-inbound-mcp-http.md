# ADR-051 随包入站 MCP HTTP

- 状态：ACCEPTED
- 任务：TASK-UNIFIED-CAPABILITY-CONTRACT-20261111

## 决定

随包 Agent 在现有 loopback 监听端口提供 `POST /mcp`。用官方 SDK 的无会话 Streamable HTTP 接收请求。外部客户端使用已授权项目会话颁发的 `inspect` 工具授权作为 Bearer，每次请求都核对存活状态和作用域。已有工具分派会复查授权和工具范围。入口拒绝浏览器 Origin、非预期 Host 和普通 Agent Token，也不从 URL 读取凭据。

桌面扩展设置通过已有的绑定连接颁发当前项目与聊天的临时只读授权。授权保存在 Agent 进程内，10 分钟后失效；撤销、重新配对和断开工作区连接都使原授权失效。托管的 Codex CLI 配置只写本机 URL 和 `bearer_token_env_var = "KK_DESIGN_MCP_TOKEN"`，由启动方传递进程环境变量。设置中的值默认隐藏。已有可信宿主从 `toolProfile=inspect` 的项目 SSE 获取授权的方式继续可用。

## 兼容与回退

沿用原有作用域和检查工具。无需数据迁移。回退此挂载即可移除 HTTP 入口，旧的入站客户端文件与 stdout 协议无需改写。
