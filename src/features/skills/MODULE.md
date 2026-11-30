# 本地技能注册与指令模板（module: skills）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module skills`

## 定位

提供本地技能（Skill）的清单 Schema 校验、导入/导出序列化、CRUD 持久存储（localStorage）、指令长度与密钥安全检查以及内置模板引导。

## 对外接口

- 注册表与校验（`skillRegistry.ts`）：`SkillRegistry`、`createSkillRegistry`、`parseSkillManifest`、`validateSkillManifest`、`parseSkillImport`、`serializeSkill`、`applySkillInstructions`、`searchSkillRecords`、`SKILL_REGISTRY_STORAGE_KEY`、`SKILL_RECORDS_STORAGE_KEY`、`SKILLS_CHANGED_EVENT`、`MAX_SKILL_PROMPT_LENGTH`。
- 模板引导（`templateSkills.ts`）：`ensureTemplates`。

## 依赖

- 底座：`packages/creation-contracts`、`zod`。
- 无兄弟 feature 或 UI 框架依赖。

## 当前状态

- 2026-11-30：扩展页改用当前Pen KYIPR锚点，共享页壳、分类命中与搜索尺寸同步项目库；卡片内容及其余状态仍待完整核验。

- 2026-10-13：FEAT-011 处于 `PARTIAL`；本地技能模板、编辑器、CRUD 与 prompt 触发已通过验证，联网技能目录/官方安装/下载统计仍为 `Prototype`。
- 2026-11-11：模块卡初始化。

## 决策与坑

- 指令防泄漏与长度门禁：`skillRegistry.ts` 限制指令 ≤ 12,000 字符并用 `containsSecret` 拦截疑似密钥内容，导入与保存不可绕过该 Zod 校验。
- 真实能力与原型边界：联网安装、下载次数统计目前明确标记为本地演示 `Prototype`，禁止伪装成真实远程技能商店。
- 跨模块联动边界：技能在对话/MCP 自动编排中的触发需经公开事件 `SKILLS_CHANGED_EVENT` 或能力注册表，不直接反向导入 `ConversationPanel` 或 `mcp`。

## 参考

- 功能卡：`docs/features/feat-011-skills.md`
- UI 消费方：`src/components/SkillsPage.tsx`、`src/components/SkillEditor.tsx`、`src/components/settings/SkillsSettings.tsx`
