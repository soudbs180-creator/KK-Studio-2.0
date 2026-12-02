# Spec：插件底座契约与加载器

- Task ID：TASK-PLUGIN-KERNEL-A1-20261111。
- 决策：[ADR-039](../../architecture/adr/ADR-039-plugin-modular-monolith.md)。

## 验收

1. 新 manifest 声明 id/title/version/kind/provides/requires/events/uiSlots/settingsSchema/mcpTools/storageNamespace；Zod 4.6.7 校验，公开出口可消费，旧包协议兼容。
2. registerPlugin 自动校验 Host/Port 契约版本、声明事件与资源身份冲突；不兼容/缺 Port 禁用，不执行工厂；工厂错误降级并清理。
3. typed publish/subscribe 校验声明与 payload；每个订阅独立快照，同步/异步异常不影响其他插件。
4. replacePlugin 候选就绪前旧实例仍可用；成功后新实例接管、旧上下文失效；失败保留旧实例；已执行任务不重试。
5. 插槽只从 manifest 投影至已有 SlotRegistry；单次切换，无关插件不重新挂载；设置/MCP 同样只从声明读取，MCP 复用能力分发。
6. unregisterPlugin 清理回调/订阅/贡献，不删除用户数据。初始化、executor、事件与 renderer 异常有故障注入测试。
7. 用户指定 typecheck/lint/test/rules/governance 门禁及项目 UI/token 检查真实执行，更新 MODULE 后提交审核。

## 约束与非目标

Port version 表示 creation-contracts 实现版本；contractRange 默认 ^1.0.0，插件自己的 version 单独版本化。业务插件保持调用者依赖的稳定 ID/Schema 才能无感替换。settings/MCP JSON Schema 是声明，值由既有 parser/Port 验证。

初始化允许读 Port/订阅/登记清理，禁止发布事件/能力；没有交易式撤销任意插件全局副作用的承诺。只装配可信同进程插件，不隔离死循环、全局变量或进程终止。第三方沙箱、真实平台启动和业务插件迁移不属于 A1 证明范围。
