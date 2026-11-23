# 代码驱动设计排版与自动合成未来需求

- 状态：PLANNED / TODO
- 记录日期：2026-11-10
- 外部参考：`D:/kk-studio/docs/05-references/research/open-pencil-kk-studio-comparison-2026-11-10.md`

## 用户目标

用户希望通过代码描述画面排版，先生成不带文案的底图，再由 Agent 生成或接收文案，将文案按版式约束自动放入，最终生成图片并自动添加回 KK Studio 画布。后续还会持续接入模板、素材、模型、审查和导出能力。

## 适配判断

Open-Pencil 与 KK Studio 都有画布、节点、布局和 Agent 操作，但领域核心不同：

- Open-Pencil 是可编辑设计文档和场景图引擎，强项是代码化场景、自动布局、组件/变量、渲染导出和 MCP。
- KK Studio 是生成任务画布，强项是图片/视频/音频生成、Provider、任务状态、素材归档和 Agent 工作流。

结论：采用 Open-Pencil 的场景图、设计 JSX、自动布局和导出思想，优先通过隔离适配层或 headless worker 接入；保留 KK Studio 当前 React 画布和 `ProjectCanvas`。暂不把 Open-Pencil Vue SDK、`.fig`/Kiwi 存储或整套协作引擎直接替换进主应用。

## 目标范围

- 代码驱动的设计模板和可复用版式。
- 图片槽位、文案槽位、Logo/品牌槽位和安全区约束。
- 无文案底图生成、文案生成、自动排版、最终渲染和画布回写。
- 结果与模板、输入素材、文案、模型和渲染器之间的来源链。
- 面向 Agent 的受限设计工具，而不是一次性生成不可解释的整张图片。

## 非目标

- 立即替换现有 KK 画布。
- 一次性引入 Open-Pencil 全部依赖、Vue SDK、CanvasKit、Yoga、Yjs 和 Cloud。
- 把最终 PNG 当作唯一事实，丢失可编辑模板和输入来源。

