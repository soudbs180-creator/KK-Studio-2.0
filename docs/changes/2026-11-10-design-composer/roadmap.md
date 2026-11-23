# 代码驱动设计排版发展路线

状态：PLANNED。当前只记录可分派的路线，不代表功能已实现。

## Wave 0：Open-Pencil 隔离验证

- 在 `references/` 或独立工具环境中验证 `SceneGraph`/设计 JSX/自动布局/PNG 导出。
- 使用一个 KK Studio 真实版式样例验证字体、比例、图片槽位和中文文案。
- 测量 WASM、依赖、冷启动和 Desktop/Web 输出差异。
- 确认 MIT 包边界，记录 CanvasKit、Yoga、Kiwi 和其他第三方许可证。

退出条件：得出“可作为 worker/adapter 接入”或“只借鉴模型、不接运行时”的明确结论。

## Wave 1：KK 原生设计契约

- 建立 `DesignTemplate`、`DesignNode`、slot binding、CompositionRun 和 RenderedAsset。
- 先支持 frame、image-slot、text-slot、shape 四类节点。
- 不接真实 Provider，使用固定图片和文案 fixture 验证布局、溢出和来源链。

退出条件：模板可稳定生成可编辑中间结果和确定性导出。

## Wave 2：真实生成与自动回写

- 接入现有 image generation 和 text generation。
- 增加无文案提示词守卫、OCR/视觉审查、文案长度校验和失败恢复。
- 渲染最终资产并通过现有创建链自动加入画布。

退出条件：一条真实本地链路完成“底图 → 文案 → 排版 → PNG → 画布节点”。

## Wave 3：Agent/MCP 工具化

- 扩展 `Canvas & Layout Compositor` 角色能力。
- 将设计工具接入现有 Agent/MCP 契约，支持 inspect、render、export、attach 和 undo。
- 让 Agent 的多个操作产生可读的 presence/状态轨迹。

退出条件：Agent 可以通过受限工具完成一次可回放、可审查的合成任务。

## Wave 4：可选 Open-Pencil 引擎升级

- 如果 Wave 0 的隔离验证通过，再决定引入 headless Open-Pencil core 或保持自有适配器。
- 组件/变量/HTML 导入、SVG/PDF/PPTX、设计协作和多光标各自独立立项。
- 任何替换现有画布的决定必须另立 ADR 和迁移/回滚方案。

## 后续派单拆分

1. `DESIGN-COMPOSER-RESEARCH-SPIKE`：隔离引擎与输出验证。
2. `DESIGN-COMPOSER-CONTRACT`：模板、slot、来源链和验收契约。
3. `DESIGN-COMPOSER-LOCAL-RENDER`：本地 fixture 渲染和导出。
4. `DESIGN-COMPOSER-GENERATION-PIPELINE`：真实底图/文案/排版/回写。
5. `DESIGN-COMPOSER-AGENT-TOOLS`：Agent/MCP 工具和回放审查。

