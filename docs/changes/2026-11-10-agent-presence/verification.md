parent: TASK-AGENT-PRESENCE-20261110

# 历史验证出处

补录状态为 NOT RUN。当前台账为 TODO，源码勘察和需求路线已有记录。 原任务状态与原口径分别见协调台账和 [roadmap.md](./roadmap.md)。本次核对的是文档出处，功能现场验收仍待原件或新的运行回合。

源文档来自导入提交 `23f34a12df6dcdb2118cb15001ed0223ce6cf1fe`，Git blob 为 `db1dbd897da8240180626b8c7b353b4f377c42e4`。

## 2026-11-28 实现缺口复核

检查历史验收分支 `e8401b83` 和主仓现行源码 `91f6e873`。现有画布可接收 [Agent 操作](../../../src/features/agent/agentTypes.ts)，[CanvasSession](../../../vendor/canvas-agent/src/canvas/session.ts) 已有聊天作用域和项目身份校验，可用于后续接线。

- **数据与渲染**。未找到原规格中的 `AgentPresence`、`presenceStore`、`CanvasPresenceLayer` 或等价的多 Agent 光标挂载。缺独立的瞬态记录、世界坐标投影和不截获指针的只读覆盖层。
- **实时作用域**。现有 SSE 可转发工具与会话事件。缺 presence 专用事件、项目/画布过滤、心跳超时和离开回收。
- **验收**。接通后仍需同屏观察四个不同标识的光标，验证缩放、缩窗、拖拽、关闭、超时和跨项目多标签隔离，并检查快照、撤销和导出是否排除瞬态数据。原任务为 TODO，现场轮次待补。
