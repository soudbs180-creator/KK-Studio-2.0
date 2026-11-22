# 斜杠命令注册表（module: commands）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module commands`

## 定位（≤3 行）

输入框斜杠命令的注册与执行契约。`SlashCommandRegistry` 维护命令表，内置命令集由 `BUILTIN_SLASH_COMMANDS` / `defaultSlashRegistry` 提供；本模块只管注册与分发，不直接改 UI 状态。

## 对外接口（index.ts 导出的核心符号与职责）

- `SlashCommandRegistry`（slashCommandRegistry.ts）：`register` / `unregister` / `get` 等 Map 操作，构造时接受初始命令数组。
- `BUILTIN_SLASH_COMMANDS`：内置命令清单；`defaultSlashRegistry`：预置单例注册表。
- 类型 `SlashCommand`：`id`、`slash`（如 `/image`）、`name`、`aliases`、`description`、`icon?`、`category?`（`generation` / `editing` / `model` / `preset` / `utility`）、`execute(ctx, args?)`。
- 类型 `SlashCommandContext`：`prompt` / `setPrompt` / `openModal?` / `openDrawer?` / `setStatus?` / `projectId?`。

## 依赖（仅列消费的契约、Port、事件或能力）

无外部 import（纯注册表 + 类型）。上下文回调由 `src/components/composer/` 注入：`composerKeyHandlers.ts`、`ComposerSlashMenu.tsx`、`TokenizedComposerInput.tsx`。命令要改动页面状态只能通过 `SlashCommandContext` 的回调，不得直接 import 组件或 store。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- 桌面命令支持本地剪辑、语音与 PPTX 预览。输入框注入原生执行函数，注册表只负责选择和分派。

- 2026-10-17 `e437e0b9`（TASK-AUDIT-REPAIR-20261017）：保护数据与执行边界。
- 2026-10-26 `e0a549ad`：随 composer / 四象限设置一起落地；2026-10-28 `af4c4e2e`：格式门禁恢复。
- 关联 FEAT-009「对话与模型聊天」PARTIAL（语义关联：命令服务于对话输入框，registry 无独立 feat 卡片）。
- 目录仅 `index.ts` + `slashCommandRegistry.ts`，是薄注册层。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. R2 禁止 `src/features/` → `src/components/`；命令实现不得 import composer 组件，只能消费注入的 `SlashCommandContext`。
2. 注册表是唯一命令清单；禁止在组件里另写一份 `/image` 之类的分支（ADR-028 单一声明原则）。
3. `execute` 可为同步或 Promise；调用方须处理 reject，不得静默吞掉失败。
4. `aliases` 重复或未命中要有确定性行为，注册时按 `id` 覆盖，不要依赖插入顺序。
5. 打开弹窗/抽屉/设置状态只能经 `openModal` / `openDrawer` / `setStatus`，不能直接改 DOM 或全局 store。
6. `projectId?` 可缺省，命令实现必须容忍无项目上下文（开始页输入场景）。
7. 命令不应携带凭据或把密钥写进 `args`；配置写操作走 `kk_config_propose/apply/rollback`。
8. 新增命令须同步 `BUILTIN_SLASH_COMMANDS` 与单测；插件声明的命令由底座投影，不手写第二份清单。
9. `defaultSlashRegistry` 是模块单例，跨测试可能残留，测试须显式清理/新建实例。
10. 无自有 Figma 节点；输入/菜单视觉遵循 `docs/FIGMA-SYNC.md` 的 D-SYNC-01 单向链。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-009-conversation.md`；ADR-028 / ADR-030；`docs/changes/2026-10-17-audit-repair/spec.md`；`config/architecture-rules.cjs`（R2）。Figma 权威文件：`https://www.figma.com/design/ZiadpErDoFweCjG3uHjkM3/KK-Studio?node-id=91-2`（本模块无自有节点）。
