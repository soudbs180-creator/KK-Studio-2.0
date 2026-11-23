# ADR-040：同源 MCP 插件投影与设置扩展

- 状态：PROPOSED（A2 实现提交独立审查，未批准合流）
- 日期 / 任务 / Owner：2026-11-11 / TASK-PLUGIN-MCP-PROJECTION-A2-20261111 / Codex
- 来源：[ADR-039](ADR-039-plugin-modular-monolith.md)、[A2 规格](../../changes/2026-11-11-plugin-mcp-projection-a2/spec.md)。

## 决定

从 A1 PluginHost 的公开列表与变更订阅，把 manifest.mcpTools 投影到 UnifiedActionRegistry。UI、节点、模板动作所有者与内外 Agent 共享同一 handler；工具调用回底座隔离执行，不另建插件运行时。关系图从 provides/requires/events/uses 派生。

模块表与 MODULE.md 接口摘要从 config/modules.json 生成 Node 构建投影。三个只读自省工具在一个共享文件声明，浏览器和 Node 使用同一实现；无宿主时明确 NOT_LOADED/版本未知，不推断插件已运行。

Plugin settings 用可选 ConfigPluginSettingsPort 扩展既有 kk_config_* 管线，不改变旧 Provider draft。插件 draft 单独提交，按当前 manifest schema 验证，只持 credentialRef。apply/rollback 必须宿主确认，之后重新检查版本及 schema；写前保存原配置快照，失败保持 uncertain 与恢复快照。旧 Provider host 与旧快照继续兼容。

MCP 进程从已认证的 HTTP 长轮询接收宿主派生目录，目录按连接 scope 与当前 turn 目标隔离。替换、降级、卸载、模板动作变化和断线都更新目录并发 tools/list_changed。开发自省从不访问产品用户记忆。

## 兼容与回退

新增公开 API 和 Port 均可选，现有 AgentBridge、Provider 配置调用与产品 UI 不变。移除 mcpProjection 注入可停止插件投影；设置元数据保留在独立 namespace，回退不删除用户数据。停止目录连接会撤回动态工具，仍保留只读模块自省。

基线 A1 尚无 App 级装配，A2 提供可接入宿主的完整路径；后续业务插件迁移由其模块任务承接。进程级沙箱、远端执行权限、付费准入不由本次同进程异常边界代替。
