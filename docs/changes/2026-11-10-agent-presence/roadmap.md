# Agent 多光标发展路线

状态：PLANNED。当前只收录需求、边界和验收方向，不代表代码已实现。

## Wave 0：设计与契约

- 在 Figma 中确定光标形状、名字标签、状态点、Agent 列表、隐藏/显示入口和 Follow 入口。
- 建立 `AgentProfile`、`AgentPresence`、presence 生命周期和世界坐标契约。
- 将 presence 与 `ProjectCanvas`、历史、导出、EventBus 明确隔离。

出口：Figma 回读通过，规格稳定，账本任务可分配。

## Wave 1：本地虚拟光标

- 新增 presence store 和 `CanvasPresenceLayer`。
- 使用现有 Agent 状态广播驱动名字、角色、步骤和状态。
- 使用固定或 Agent 操作产生的世界坐标锚点验证多光标显示。
- 增加单元测试和浏览器 DOM/缩放回归。

出口：单页面至少 4 个 Agent 光标稳定显示，且不影响现有画布手势。

## Wave 2：同机多标签 presence

- 在现有 SSE session 中增加 `/canvas/presence`。
- 加入 scope 过滤、心跳、断线清理、节流和消息校验。
- 增加多标签页浏览器回归；不把本机服务宣称为跨设备协作。

出口：同一 project/canvas 的多标签能互见，跨 scope 不泄漏。

## Wave 3：跨设备协作房间

- 单独建设 hosted room service。
- 增加认证、ACL、roomId、重连、成员事件和限流。
- presence 稳定后再评估画布编辑同步和 CRDT。

出口：独立的远程运行证据、权限证据和冲突策略通过后，才进入跨设备交付。

## 后续派单拆分建议

1. `AGENT-PRESENCE-DESIGN`：Figma 组件与交互契约。
2. `AGENT-PRESENCE-LOCAL`：本地 store、覆盖层和测试。
3. `AGENT-PRESENCE-SSE`：同机 SSE transport、TTL 和多标签回归。
4. `AGENT-PRESENCE-ROOM`：跨设备服务和权限，前置任务完成后再立项。

