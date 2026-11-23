# 画布增强能力（module: canvas）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module canvas`

## 定位（≤3 行）

画布纯契约和适配器。渲染器在 `src/components/canvas`，状态真值在 `src/domain/canvas*`。

## 对外接口（index.ts 导出的核心符号与职责）

- `FloorplanCanvasAdapter` + 类型 `FloorplanNode`（floorplanAdapter.ts，zod strict 校验、children ≤ 500）。
- `exportCanvasImage(state)`（exportCanvas.ts，不执行 HTML，按真实素材绘制）；`bindDirectorBridge`、`autoLayoutCanvas`。
- `computeCanvasRenderVisibility`：按 CSS 视口裁剪渲染 ID，保留未知边界和活跃交互。
- 文件与体积：`MAX_FLOORPLAN_BYTES`、`serializeFloorplanFile`（floorplanFile.ts）。
- 历史：`clampHistoryLimit`、`truncateCanvasHistoryPast`、`getEffectiveLimit`、`useCanvasHistory`。
- 蓝图健康：自 `src/domain/blueprintHealth.ts` 再导出 `visibleModules`、`toggleModule`、`moduleCopy`、`blueprintHealth`、`askTheMap` 及类型。
- S2：`layeredSceneGraphSchema` / `LayeredSceneGraph` 及图层/画板 schema 与类型；`normalizeLayeredSceneGraph` / `serializeLayeredSceneGraph` 严格校验与确定性导出。
- 拆层：`ImageDecompositionPort`、`imageDecompositionRequestSchema` / `imageDecompositionResultSchema` 及类型；`requireImageDecompositionPort` / `decomposeImageWithPort`；`validateReferenceTextOverlay` 校验 W2 文案交接。

## 依赖（仅列消费的契约、Port、事件或能力）

既有 domain 画布契约与 `blueprintHealth`；creation 公开 `loadStoredAsset`、image-edit 公开 `decodeImage`；MIT Dagre / Zod。S2 仅依赖 Zod，无 DOM、IO、推理引擎或其它插件导入。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- FEAT-043 PARTIAL。净底图可编辑文案与图形，支持场景 JSON、合成 PNG 和项目恢复。现有 BiRefNet 写回前景与背景。
- `canvasPlugin` 注册 `canvas.decompose-image`，调用注入的拆层 Port。`mergeImageDecomposition` 合并已归档的图层。生产宿主装配待接。
- 工具栏共享图标字阶。窄屏归档测试通过。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. 不另建历史、选择集或项目存储；跨插件只能走底座，不能导入其它插件私有实现。
2. 图片导出禁执行 HTML、禁占位素材；缩放上限 1、总边界 4096；floorplan strict 且 ≤500 节点。
3. 数字引用绑定真实素材身份；视觉值来自 Token 并遵循 Figma 同步门禁。
4. 许可：S2 原创代码 SPDX MIT；仅核对本地 basketikun/infinite-canvas 与 Toonflow 当前 MIT LICENSE，未复制外部实现，禁止 AGPL。
5. S2 v1 是可交换 DTO。画布图片可选的 `layeredImage` 保存原图 ID、画板及拆分回执；旧快照无需迁移。
6. 图层数组从后到前，唯一 Background 在首位；Mask 指向之前的 Background/Vector。Frame 为容器内 [0,1] 矩形；画板为整数设计单位 ≤32768，字体同单位、行高/字距用 em。
7. 每板 ≤500 层、全图 ≤2000 层/64 板，身份唯一、嵌套 strict；工作流仅存外部 workflow/node/port 身份与可选本板 layerId。
8. Port 每次调用注入，缺失必错；校验请求、源图身份/尺寸、文字层数及回复，传播错误/取消。输出 Background + SubjectForeground 栅格引用及 EditableText；不解码、不伪造、不验证像素内容。
9. W2 校验 editable_text_layer/S2/禁止烤字及足量可见品牌文字；不推断文案/布局，不宣称视觉验收。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-043-advanced-canvas.md`、`feat-001-canvas-workbench.md`；ADR-015 / ADR-026 / ADR-030；`docs/FIGMA-SYNC.md`（D-SYNC-01）；Figma 权威文件：`https://www.figma.com/design/ZiadpErDoFweCjG3uHjkM3/KK-Studio?node-id=91-2`。
