parent: TASK-UNIFIED-CAPABILITY-CONTRACT-20261111

# 历史验证出处

补录状态为 NOT RUN。原意图和路线将本项登记为 PLANNED。未取得可独立回放的实现交付。 原任务状态与原口径分别见协调台账和 [roadmap.md](./roadmap.md)。本次核对的是文档出处，功能现场验收仍待原件或新的运行回合。

源文档来自导入提交 `23f34a12df6dcdb2118cb15001ed0223ce6cf1fe`，Git blob 为 `d890418a8b98ede91e9f113e53bfcdf4e727e15b`。

## 2026-11-28 实现缺口复核

检查历史验收分支 `e8401b83` 和主仓现行源码 `91f6e873`。原文档阶段为 PLANNED。旧 [收录记录](../../governance/ai-memory/memlog.md) 有历史任务 ID，现行协调 CLI 未查到该 ID。现有工作按各子域的实际实现核对。

| 规格 | 实现观察和缺口 |
| --- | --- |
| 连接状态与 L1/L2/L3 | [引导投影](../../../src/domain/onboardingState.ts)、[Provider 运行态](../../../src/domain/providerConnections.ts) 和 [网关通道](../../../src/features/ai-gateway/channels/registry.ts) 分别有状态。还缺可供这些入口共同读取的权威多值状态与映射。 |
| 能力声明 | [能力注册表](../../../src/features/capabilities/capabilityRegistry.ts) 分发实现，Provider 有自身能力清单。还缺跨连接、模型、MCP 的三值声明和只收窄规则。 |
| 动作与完成 | [配置工具](../../../src/features/providers/configAgentRuntime.ts) 部分写入已有版本检查，[Agent 会话](../../../vendor/canvas-agent/src/canvas/session.ts) 已管理 requestId。还缺覆盖引导、设置与 Agent/MCP 动作的同一信封、乐观锁和完成判据。 |
| 接入对象与配置 | [MCP 入站配置](../../../src/features/mcp/mcpInboundConfigWriter.ts) 与外部桥已各有路径。还缺共同的入站/出站接入对象视图，以及引导和设置共同消费的权威配置来源。 |

下一次产品验收需要以同一配置和同一次写入，在引导、设置、画布和 Agent/MCP 核验状态、能力边界与最终回执。当前只有静态勘察，现场轮次待补。

## 2026-11-28 领域实现续行

独立工作树提交 19017c3d。已用共享领域实现投影八种连接状态，保留既有引导接口。另实现三值能力声明的单向收窄，新增 PROPOSED ADR-049。含引导与存储的 40 项单测、类型、定向 lint 和 ADR 索引通过。共享动作回执、设置与 MCP 等入口消费同一事实源仍待接线。原任务编号已恢复到现行协调台账。
