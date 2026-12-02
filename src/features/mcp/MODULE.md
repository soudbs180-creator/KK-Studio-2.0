# MCP 客户端与插件投影（module: mcp）

> kind/status/interface 以 config/modules.json 为准；任务：`npm run task -- list --module mcp`

## 定位

出站 HTTP/stdio 配置契约；从 A1 PluginHost、模块表和同源动作表派生入站 MCP、自省与插件设置。

## 对外接口

- 客户端/stdio：`McpHttpClient`、`McpServerRegistry`、`parseMcpEndpoint`、`filterMcpToolsForModel`、`mcpServerSchema`、`MCP_SERVERS_STORAGE_KEY`、`mcpStdioServerSchema`、`mcpServerConfigV2Schema`、`isAllowedStdioCommand`、`validateStdioEnv`。
- 投影/设置：`createMcpPluginProjection`、`McpPluginProjection`（注入 PluginHost、UnifiedActionRegistry、能力 context）、`createPluginSettingsPort`、`MCP_PLUGIN_SETTINGS_KEY`、`parseProjectedCatalog`。
- 出站/入站：`parseSecureOutboundEndpoint`、`resolveSecureOutboundEndpoint`、`mcpOutboundEndpointSchema`、`isPublicUnicastAddress`、`INBOUND_MCP_TARGETS`、`inboundMcpEntrySchema`、`createInboundConfigEngine`（apply/restore/uninstall/inspect）；DNS 与文件 IO 均注入 Port。

## 依赖

capabilities/providers/models 仅经 index.ts；动作表经 Port 注入；creation-contracts；domain/configTools；Zod；config/modules.json 及其 MODULE.md。Node 复用既有 MCP SDK 与 HTTP/SSE。新模块零 `node:*`、零跨切片私有 import。

## 当前状态

- 出站 Streamable HTTP 支持 2026-07-28 发现与 2025-11-25、2025-06-18 握手。通知、工具请求与断开均沿用该次协商版本。
- M2：REST/stdio 会话隔离、画布 CAS、七类 Profile，见 FEAT-012。

- A2：自省、动作热投影、配置 Port、认证目录同步及 SDK list_changed 已实现。
- 2026-11-12 ONBOARD-MCP：出站 URL/传输/SSRF 收口与入站写入引擎（契约+单测）已实现；零 UI、零真实 home 读写，未批准合流。入站覆盖 Claude Code、Codex CLI、CodeBuddy Enterprise 的用户级与项目级配置。
- 定向测试覆盖热替换/卸载、故障、设置确认/撤销及真实 stdio/HTTP/SSE 往返；门禁见任务报告。

## 决策与坑

1. manifest/UnifiedActionRegistry 是唯一动作源，订阅更新目录；调用回 A1 隔离执行，不重试已受理。
2. Node 自省源码/模块表/接口摘要由脚本生成；未装载 NOT_LOADED，未知版本 null；describe 只收 moduleId。
3. 插件 draft `{plugins:{"plugin.id":设置}}`；沿用 kk_config_* 锁/版本/写前快照/uncertain 回执，apply/rollback 须宿主确认；只存 credentialRef，原始输入/结果不入日志。
4. 设置键 `kk-studio.plugin-settings.v1` 与 MODULE/协调表、`~/.kk-memory` 隔离；旧 Provider/快照兼容，回退不删设置。
5. 目录按项目/chat/epoch 与 turn 客户端隔离，过期 scope 拒绝、断线撤回；仅三个只读自省工具可回退本地摘要。
6. 浏览器不 spawn；HTTP 强制 HTTPS（loopback 例外）；stdio 命令/env 过白名单；停止等待不伪造撤销；同进程异常边界不是第三方沙箱。
7. 字符串 URL 校验不能代替 SSRF：收口用与 assets.ts 同源的保守全局单播策略 + 注入 DNS resolver 返回可 pin 地址；远程默认拒绝 loopback/内网后缀，本机需显式 opt-in。
8. 入站用文本级定点 upsert，保留注释/尾逗号/其它 server 字节；同名条目仅等于本次渲染值或快照上次写入值才可更新，否则拒绝覆盖；删末位成员须删前驱逗号（残留会使严格 JSON 报 SyntaxError）。写前快照按字节还原，失败回滚。Claude Code 有 url 须显式 `type`；Codex 未列 SSE 故拒绝；凭据形态拒写。
9. 引擎不计算 home：根目录与快照路径由调用方注入；单测仅用 mkdtemp 临时目录，禁止碰真实 `%USERPROFILE%`。

## 参考

feat-012/032；ADR-039/040；`output/blueprint-B5-20261110/report.md`；`output/ONBOARD-MCP/report.md`；`tests/unit/mcp{OutboundEndpoint,InboundConfigWriter}.test.ts`。无 UI 修改。
