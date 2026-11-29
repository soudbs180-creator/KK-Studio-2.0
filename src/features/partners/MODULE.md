# 协作伙伴角色定义（module: partners）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module partners`

## 定位

定义多阶段创作编排中的人类协作伙伴角色（策划、提示词、参考、审核等）元数据与指令模板，并提供设置/扩展页的角色展示组件。

## 对外接口

- 角色数据与指令（`partnerRoleData.ts`）：`PARTNER_ROLES`、`partnerInstructions`、`PartnerRole` 类型。
- 展示组件（`PartnerRoles.tsx`）：`PartnerRoles` 默认导出组件。

## 依赖

- 底座：`src/domain/agentWorkflow.ts`（`AgentRole` 类型）。
- UI 框架：`react`。

## 当前状态

- 2026-11-05：隶属 FEAT-030（`PARTIAL`），已接入 `SkillsPage.tsx` 与 `ExtensionsSettings.tsx`。
- 2026-11-11：模块独立记忆卡初始化，内部仅 3 个文件，边界清晰稳定。

## 决策与坑

- 角色与执行者解耦：注释明确规定 `PartnerRole` 只描述任务职责与交付物，严禁在角色定义内硬编码具体模型、供应商或账号。
- 严禁反向耦合组件：遵循模块化边界，切勿在本模块内直接引入 `src/components/` 页面组件或具体执行队列。

## 参考

- 功能卡：`docs/features/feat-030-agent-orchestration.md`
- 消费方：`src/components/SkillsPage.tsx`、`src/components/settings/ExtensionsSettings.tsx`
