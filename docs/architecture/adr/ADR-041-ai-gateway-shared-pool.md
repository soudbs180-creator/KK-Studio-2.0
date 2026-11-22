parent: TASK-AI-GATEWAY-S1-20261111

# ADR-041：AI 网关共享运行态与路由兼容

- 状态：S1 实现候选，待独立审查
- 日期：2026-11-12

## 决策

保留既有 gatewayRouting 存储键与排序 mode；添加可选 routeMode、并发及 loopback 网关元数据。旧 Scheduler 调用语义兼容；显式 direct 固定通道，pooled 换号。单一宿主 Scheduler 持有冷却、账号健康、并发租约和粘性，不在插件重新构造实例。通过 gateway.runtime Port 注入 Scheduler/resolveSecret，能力与 MCP 投影复用 A1/A2，零跨切片私有 import。

## 影响与回退

偏好只序列化已知无密钥字段；旧读者忽略新增字段，回退不删除原存储或密文。运行态不持久化，重启归零；异步 submitted 不代表 job 生命周期已结算。MCP 不接收凭证，状态仅公开安全引用和数值。撤销插件只移除投影及订阅，不重置共享健康，不中断宿主其它请求。真实 Provider/Desktop 与跨用户 DPAPI 隔离仍待父任务验收。
