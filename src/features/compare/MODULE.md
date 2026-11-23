# 画布图片对比（module: compare）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module compare`

## 定位（≤3 行）

画布图片并排对比的选择状态与 Provider。把 `CanvasCollectionItem` 收敛成可对比图片，维护 2–4 张选择集，并向 UI 暴露 `useImageCompare`。

## 对外接口（index.ts 导出的核心符号与职责）

- `ImageCompareProvider`（默认导出，`ImageCompareProvider.tsx`）与 `useImageCompare`：对比上下文与选择状态 hook。
- `compareImage(item)`：把单个 `CanvasCollectionItem` 转成 `CompareImage | null`；`reconcileCompareSelection(ids, items)`；`toggleCompareSelection(...)`。
- 类型 `CompareImage`：`id`、`title`、`src`、`source`（`local` / `demo` / `provider`）、`model?`。

## 依赖（仅列消费的契约、Port、事件或能力）

`src/domain/canvasItems.ts` 的 `CanvasCollectionItem` 类型（含 `kind` / `plugin` / `generationStatus` / `result` / `preview` / `model`）；UI 侧由 `src/components/compare/ImageCompareDialog.tsx` 与 `src/components/Canvas.tsx` 消费。不消费网络、凭据或其它 feature 实现。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- FEAT-036「画布图片对比」PARTIAL：`TASK-COMPARE-001` / `002` 已 DONE，`UI-004` 仍待用户最终视觉确认。
- 2026-11-07 `04278bfb`：R1–R8 架构违规归零；2026-10-28 `af4c4e2e`：格式门禁恢复。
- Web/Desktop 共享前端，分别做过浏览器 preview 与 Tauri release 操作验收；移动端仅窄屏适配，原生运行未验收。
- 2–4 张并排，恰好 2 张可用滑块查看。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. `compareImage` 必须拒绝非 `image`、带 `plugin`、`generationStatus` 为 `pending` / `error` 的项；无 `src` 返回 null。
2. `src` 优先 `result.src`，回落 `preview`；`model` 只在 `source === "provider"` 时暴露，避免把本地图误标成模型产物。
3. `reconcileCompareSelection` 去重、过滤无效项、截断到最多 4 张；上限是硬约束，不得在 UI 层另设一套。
4. 选择集是运行态，禁止写进项目快照；重开项目按当前画布项重新 reconcile。
5. 滑块模式只在恰好 2 张时可用，这是业务规则不是 UI 偏好。
6. `demo` / `provider` 来源必须如实标注，不得把演示素材当成真实生成结果展示。
7. R2 禁止 `src/features/` → `src/components/`；Provider 可被组件消费，但不可反向 import 组件。
8. 视觉数值只来自 `--kk-*` Token；D-SYNC-01 禁止直抄 Figma 数值或改完 CSS 回填 Figma。
9. PARTIAL 状态不得因单测通过而升级；移动端原生运行与用户视觉确认仍是缺口。
10. 无自有 Figma 节点；对比弹窗视觉遵循 `docs/FIGMA-SYNC.md` 单向真值链。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-036-image-compare.md`；ADR-015 / ADR-017 / ADR-030；`src/features/compare/imageCompare.ts`；`docs/FIGMA-SYNC.md`（D-SYNC-01）。Figma 权威文件：`https://www.figma.com/design/ZiadpErDoFweCjG3uHjkM3/KK-Studio?node-id=91-2`（本模块无自有节点）。
