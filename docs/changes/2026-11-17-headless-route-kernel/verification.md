parent: TASK-CROSSPLATFORM-ROUTE-SINGLE-SOURCE-20261117

# 7D 验证

- `tests/unit/routeRegistry.test.ts` 对照 Desktop/Web 的实际装配、Mobile 的 Expo 文件与链接归属，包含漏登记和多登记反例。开关测试对照登记、调用位置及环境覆盖。
- `tests/unit/headlessApp.test.ts` 通过 MCP SDK 和 UnifiedActionRegistry 调用同一无头宿主。断言包括拒批零派发、团队依赖和审批回执、限流后收敛、记忆审阅及旧指纹拒绝、拆层落盘、宫格切片谱系、参考图工作流、修订持久化及作用域切换后工具撤回。
- 集成测试使用本地 HTTP 文本模型夹具和注入式栅格及拆层端口。命令退出码、构建信息和精确提交参见本轮提交到协调任务表的外置收据。

## 2026-11-27 现场验收补证

生产宿主源码 `9976efc480a336e9d9b44021adbe205155f43c97`，以独立 Node 进程执行实际 MCP SDK 调用和本机 HTTP。栅格端口受控。四项 Route Registry 定向检查通过，并用同源码组装的两端生产 Web 复验。运行日志 SHA-256 为 `62ac2fe9b17866e40ad7dabd6407830ef11b42ac97ccce730bf9a2e94c626a6d`。

[本轮场景与附件](acceptance/round-1.json)。
