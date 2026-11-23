# 配置代理工具 kk_config_*（FEAT-048）

- 状态：PARTIAL
- 领域：platform
- 最近更新：2026-11-09
- 关联任务：TASK-FEAT-048-20261109

## 用户可见入口

- Agent 侧的配置代理工具族 `kk_config_*`（7 个工具名）。
- 设置 → 模型接入相关的配置项读写与连通测试；无独立工具管理页。

## 代码位置

- 领域：`src/domain/configTools.ts`
- 前端：`src/features/providers/configAgent.ts`、`src/features/providers/configAgentRuntime.ts`
- Vendor Agent：`vendor/canvas-agent/src/config/tools.ts`
- 桌面 Rust：无
- 数据/存储：本地配置 CRUD，具体存储沿用现有配置机制。

## 测试与证据

- 单测：`tests/unit/configToolsTransport.test.ts`
- 盘点依据：容器级只读报告 `output/feature-map-20261109/feature-map.md`「账本与代码不一致」B 节。
- 无 Web/Desktop 同态运行证据，不评 REAL。

## 当前能力

- 7 个 `kk_config_*` 工具名与本地配置 CRUD / 连通测试已落地，传输层有单测覆盖。
- 工具在 vendor Agent 侧有对应实现文件。

## 差距与后端化

- 口径不一致：11-09 `config-doc-20261109` 把 `kk_config_*` 标为「推测设计/待实现」，与已落地代码不符；本条按代码实情登记，文档勘误属后续任务。
- 已实现但未验证：宿主完整接入范围、真实 Provider 凭据联调、失败/取消/重复提交语义、Desktop 实机。
- 变成 REAL 还缺：宿主接线验收、Web/Desktop 同态运行证据与 DONE/PASS 任务。
- 外部依赖与阻断条件：真实 Provider 凭据与网络环境，不得以合成凭据验证冒充真实联调。

## 变更记录

- 2026-11-09：按账本与代码不一致盘点 B 节补登，状态 PARTIAL。
