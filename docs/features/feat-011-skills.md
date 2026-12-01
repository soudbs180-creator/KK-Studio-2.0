# 本地技能 Skills（FEAT-011）

- 状态：REAL
- 领域：intelligence
- 最近更新：2026-12-01
- 关联任务：TASK-CAP-001、TASK-DS-002

## 用户可见入口

- 侧栏技能页（SkillsPage）、技能编辑器（SkillEditor）、技能集合（SkillCollection）、输入框技能选择、设置 › 技能。

## 代码位置

- `src/features/skills/skillRegistry.ts`：模板、CRUD、prompt 触发，localStorage 持久化
- UI：`src/components/SkillsPage.tsx`、`SkillEditor.tsx`、`SkillCollection.tsx`、`SkillRecordCard.tsx`、`SkillPageControls.tsx`、`src/components/settings/SkillsSettings.tsx`
- 接线：App、StartComposer、StartPage、ConversationPanel 等

## 测试与证据

- 单测：`tests/unit/skillRegistry.test.ts`
- 证据：`docs/changes/2026-09-21-local-capabilities/`

## 当前能力

- 本地技能模板、新建/编辑/删除、prompt 触发真实可用。

## 差距与后端化

- 联网目录、官方安装、下载统计显示为“本地演示 Prototype”。
- 技能与 MCP 自动编排的结合属于 FEAT-012/BACKEND-MCP-AUTO。

## 变更记录

- 2026-09-21：创建卡片，状态 PARTIAL。

- 2026-09-22（TASK-DS-002）：目录和设置控件按Design System 1.1迁移；新增 `tests/browser/design-system-pages.spec.ts`，Web与实际Tauri证据见 `docs/changes/2026-09-22-design-system-pages/verification.md`。桌面重启已验证偏好和本地Skill记录保留；本证据不覆盖Provider/GPU或任务宿主恢复，功能状态保持PARTIAL。

本轮入口分类：侧栏「扩展」→ Skill，MCP 与协作伙伴并列；创建/导入/编辑/启停/应用职责保持本地操作，见[分类修复](../changes/2026-10-13-capability-ui/spec.md)。

2026-10-29 skills公开入口进行中；[TASK-MOD-P4-SKILLS验证](../changes/2026-10-29-p4-skills/verification.md)。既有产品成熟度不因架构重构自动升级。

- 2026-12-01：本地技能按声明的 Web 和 Desktop 两端验收。导入 SKILL.md 后启停、编辑、导出的文本与应用到草稿的文本一致。Web 刷新、隔离 Desktop 重启后均保留草稿。项目写入成功后才显示已应用。联网市场与第三方服务仍单列。[验收记录](../changes/2026-11-29-kvis-pen-converge/verification.md)
