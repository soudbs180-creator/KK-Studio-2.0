# ADR-049 共享连接状态与能力声明

- 状态 PROPOSED
- 日期 2026-11-28
- 任务 `TASK-UNIFIED-CAPABILITY-CONTRACT-20261111`
- 依据 [原规格](../../changes/2026-11-11-unified-capability-contract/spec.md) 与 [ADR-038](ADR-038-first-run-onboarding-agent-contract.md)

## 决定

`providerConnections` 和既有 `kk_config_*` 事务持有连接事实与配置。共享领域模块从当前连接记录和探测结果推导八种就绪状态。首次引导沿用原有导入名称并使用同一实现。只有健康探测成功且连接已经验证，才显示已连接。额度耗尽、冷却、取消和未知各有明确状态。

模型或调用端的声明按 `unsupported < unknown < supported` 约束已有能力。声明缺省从未知开始。下游未声明时继承上游，显式声明只能维持或降低支持级别。Provider、网关和 MCP 的现有执行器保持各自的操作边界。

## 兼容与回退

引导、Provider 活跃状态、已存凭据引用和按聊天选择主 Agent 使用原数据格式。共享模块只读，回退本阶段可恢复原导出位置，无需数据迁移。

后续动作契约通过现有配置事务和 Agent 会话复用稳定 requestId、版本乐观锁及终态回执。入站和出站消费方分别接线，以同一次操作核对设置、引导、画布和 Agent/MCP。现阶段验证领域投影和既有引导行为，跨入口验收、入站默认策略及模型参数范围仍待确认。
