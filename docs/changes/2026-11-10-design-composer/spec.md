# 代码驱动设计排版与自动合成规格

## 推荐的三层模型

### 1. DesignTemplate

持久化的可编辑版式，包含画布尺寸、设计 Token、图层树、图片槽位、文案槽位、布局约束和导出目标。模板可以由代码/JSX、Agent 工具或人工编辑产生。

### 2. CompositionRun

一次执行记录，保存模板版本、输入素材、生成任务、文案、版式决策、审查结果、渲染器版本和失败状态。它属于任务链，不直接污染项目画布历史。

### 3. RenderedAsset

最终 PNG/WebP/SVG 或其他目标资产，保存稳定 `assetId`、尺寸、比例、来源链和所属 `compositionRunId`。完成后通过现有创建链自动生成一个图片节点回写画布。

## 最小数据契约

```ts
interface DesignTemplate {
  id: string;
  version: number;
  width: number;
  height: number;
  nodes: DesignNode[];
  tokens: Record<string, string | number>;
  exportFormats: Array<"png" | "webp" | "svg">;
}

type DesignNode =
  | { id: string; kind: "frame"; layout: "absolute" | "row" | "column"; children: string[] }
  | { id: string; kind: "image-slot"; slot: string; fit: "cover" | "contain" }
  | { id: string; kind: "text-slot"; slot: string; maxLines: number; overflow: "shrink" | "clip" | "reject" }
  | { id: string; kind: "shape"; role: string };

interface CompositionRun {
  id: string;
  templateId: string;
  imageSlots: Record<string, string>;
  textSlots: Record<string, string>;
  baseImageAssetId?: string;
  renderedAssetId?: string;
  status: "planned" | "generating" | "layouting" | "rendering" | "ready" | "failed";
}
```

## 用户目标流程

1. Agent 选择模板和尺寸，解析图片槽位、文案槽位及安全区。
2. Prompt Compiler 生成明确的“无文字、无 Logo、无水印”底图提示词。
3. Generation Worker 通过现有图片生成链创建底图，并保留 `assetId`。
4. Writer/Planner 生成文案，按字符数、语言、字号和行数限制写入 `textSlots`。
5. Layout Compiler 计算自动布局；文本溢出按模板策略 shrink、clip 或 reject。
6. Reviewer 检查底图中是否出现非预期文字，以及最终构图、品牌安全区和可读性。
7. Renderer 输出最终图片，写入来源链和渲染版本。
8. Compositor Exporter 使用现有创建/持久化链自动添加图片节点，并可保留一个可编辑设计引用。

## 与当前 KK Studio 的连接点

- 扩展现有 `Canvas & Layout Compositor` Agent 角色，不新建重复角色。
- 复用 `src/features/creation` 的 Provider、任务、取消、归档和资产写回。
- 复用 `CanvasOperation` 的 `add_card`、`add_asset_attachment`、`auto_layout` 和导出能力；设计图层细节留在 `DesignTemplate`，不硬塞进 `ProjectCanvas`。
- 在 `CanvasCollectionItem` 或独立来源对象中记录 `templateId`、`compositionRunId`、输入资产和渲染器版本。
- 对 Agent 暴露窄工具面：`design_render_template`、`design_bind_slot`、`design_export`、`canvas_attach_rendered_asset`。每个工具都要有 Zod/Valibot 契约、大小限制、可撤销边界和真实失败结果。

## 采用 Open-Pencil 的部分

- `SceneGraph` 式的格式中立设计模型。
- JSX/代码声明式生成设计树。
- Yoga 类自动布局和文本/图片槽位约束。
- headless 导出和 CLI/MCP 复用同一工具定义。
- 模板、组件、变量和来源链的分层。

## 暂不采用的部分

- Vue 3 SDK 作为 KK 主 UI；当前主应用是 React 18。
- `.fig`/Kiwi 作为 KK 项目快照格式；项目现有快照和恢复契约必须保留。
- 全量 CanvasKit/Yoga/WASM 依赖直接进入首版生产包。
- Open-Pencil Cloud 或其远程协作服务。
- 先做完整多人 CRDT；先让设计渲染链单机可验证。

## 验收条件

- 同一个模板可通过代码生成至少一张无文案底图和一张最终成图。
- 最终成图中的文字全部来自 `textSlots`，底图中的非预期文字能被审查阶段标记。
- 文案过长时有确定的 shrink、clip 或 reject 结果，不发生静默溢出。
- 输出资产可回到 KK Studio 画布，并能追溯模板、素材、文案、模型和渲染器。
- 取消、失败、重试和重载不会产生孤儿任务或覆盖原始素材。
- Web/Desktop 使用同一设计契约；WASM/原生渲染证据单独记录。

