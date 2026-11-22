# 提示词库与结构化引用编译器（module: prompts）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module prompts`

## 定位

提供第三方提示词来源拉取/缓存/搜索服务（PromptLibrary），以及 Composer 中 `@` 编号参考项令牌（`[Ref_N]`）的解析、对账与结构化提示词编译。

## 对外接口

- 提示词库（`promptLibrary.ts`）：`createPromptSource`、`createPromptLibrary`、`promptLibrary`、`DEFAULT_PROMPT_SOURCES`、`PROMPT_CACHE_TTL_MS`、`ALL_PROMPTS_OPTION`、`formatPromptDate`。
- 引用与编译（`composerReferences.ts`、`structuredPromptCompiler.ts`）：`composerReferenceTokens`、`reconcileComposerReferences`、`CANONICAL_MENTION_REGEX`、`LOOSE_MENTION_REGEX`、`SLOT_CONSTRAINTS`、`serializeMentionToken`、`extractMentionTokens`、`compileStructuredPrompt`。

## 依赖

- 底座与领域：`packages/creation-contracts`、`src/domain/{canvasItems,promptMentions}`。
- 无外部 UI 或 sibling feature 依赖（纯逻辑与网络源适配）。

## 当前状态

- 2026-11-05：FEAT-029 处于 `PARTIAL`；提示词源缓存、预览与应用草稿，以及 FEAT-043 编号引用联动（`compileStructuredPrompt`）已落地。
- 2026-11-11：模块独立记忆卡初始化；真实远端目录 CORS 验收与账号同步提示词库仍待后端排期。

## 决策与坑

- 只填充草稿不自动执行：应用提示词或解析引用仅回填输入框草稿，绝不自动触发模型生成或向外部提示词源发送用户项目数据。
- 引用槽位硬约束：`SLOT_CONSTRAINTS` 与 `reconcileComposerReferences` 保证删除/移动画布引用后提示词令牌同步对账，避免出现悬空 `[Ref_N]`。
- 正则双轨分离：严格区别 `CANONICAL_MENTION_REGEX` 与宽松匹配 `LOOSE_MENTION_REGEX`，序列化必须输出规范令牌格式。
- 外部源非受信：第三方提示词 URL 拉取内容视为非受信文本，注意防注入与 CORS 失败降级（保留缓存）。

## 参考

- 功能卡：`docs/features/feat-029-prompt-library.md`、`docs/features/feat-043-advanced-canvas.md`
- 消费方：`src/components/PromptLibraryPanel.tsx`、`src/components/composer/TokenizedComposerInput.tsx`
