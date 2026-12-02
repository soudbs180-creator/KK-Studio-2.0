> parent: TASK-FEAT-047-20261109

# Agent 调度注册表与预算门（FEAT-047）

- 状态：PROTOTYPE
- 领域：intelligence
- 最近更新：2026-11-09
- 关联任务：TASK-FEAT-047-20261109

## 用户可见入口

- 无独立 UI 入口；以 `src/features/agent-dispatch/` 的模块导出供 Agent 主链路调用。
- 说明文档 `docs/agent-dispatch.md` 自述「正在落地建设中」，不是用户可见功能页。

## 代码位置

- 前端：`src/features/agent-dispatch/agentRegistry.ts`、`dispatcher.ts`、`quotaSignals.ts`、`budgetGate.ts`、`dispatchTypes.ts`
- 桌面 Rust：无
- 服务端：无
- 数据/存储：纯内存逻辑，无持久化、无网络调用。

## 测试与证据

- 单测：`tests/unit/dispatcher.test.ts`
- 盘点依据：容器级只读报告 `output/feature-map-20261109/feature-map.md`「账本与代码不一致」B 节。
- 无生产接线后的运行证据，不登记 runtimeEvidence。

## 当前能力

- 表驱动的子 Agent 注册表、调度器、额度信号归一与预算门四个逻辑模块已实现，类型定义齐全。
- 调度器有单元测试覆盖。

## 差距与后端化

- 五个模块为纯逻辑、零网络，生产代码中零引用；`docs/agent-dispatch.md` 自述仍在落地建设中，按 PROTOTYPE 登记。
- 「UI 已显示但后端未接」：不适用（无 UI）。「已实现但未验证」：与真实额度来源、主 Agent 优先级、失败/取消/重试语义的联动均未验证。
- 变成 REAL 还缺：接入 Agent 主链路、真实额度信号来源、并发与重试边界验证、Web/Desktop 同态运行证据与 DONE/PASS 任务。
- 外部依赖与阻断条件：主 Agent 后端优先级与调度说明书仍为 PLANNED（盘点 F30）。

## 变更记录

- 2026-11-09：按账本与代码不一致盘点 B 节补登，四个调度模块合并登记为一条 PROTOTYPE。
