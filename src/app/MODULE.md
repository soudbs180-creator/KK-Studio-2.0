# 应用组装壳（module: app-shell）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module app-shell`

## 定位（≤3 行）

应用组装层（路径 `src/app`、`src/runtime`、`src/shared`），把 domain / features / integrations 的具体实现注入 UI 与运行时。包含特性开关、Port 组装、Agent 桥、应用级 hooks、日志/存储键契约与共享 UI 原语。

## 对外接口（index.ts 导出的核心符号与职责）

无统一 `index.ts`；三段路径各自按文件导入。

- `src/app/featureFlags.ts`：`FEATURE_FLAG_IDS`、`FeatureFlagId`、`featureFlagEnvKey`、`readFeatureFlagDefaults`、`isEnabled`、`listFeatureFlags`。
- `src/app/headlessApp.ts`：`createHeadlessApp` 组装六插件与 MCP。
- `src/app/taskPorts.ts`：`canvasPorts(items, flush)`、`submitPorts(homeModelConfig)`、`AppTaskCoordinationParams`。
- `src/app/` hooks：`useAppAgentBridge`、`useAppAgentState`、`useAppSettings`、`useAppSkills`、`useAppTaskCoordination`、`useActiveProjectConversation`、`useHomeModelConfig`、`useStoryboardWorkflow`。
- `src/runtime/`：`canvasCommandRuntime.tsx`（`CanvasImageCommandContext` / `useCanvasImageGeneration`）、`canvasOperationsRuntime.tsx`（`CanvasOperationsContext` / `useCanvasOperationsRuntime`）、`confirmAction`、`logger.ts`（`createLogger` / `sanitizeLogValue`）、`storage-contract.ts`（`BROWSER_STORAGE_KEYS` / `DESKTOP_DATA_DIRECTORIES` / `CREDENTIAL_SERVICE`）、`appInfo.ts`（`appVersion` / `appPlatform`）。
- `src/shared/ui/`：`Dialog.tsx` 默认导出 `Modal`、`focusDialogControl`。

## 依赖（仅列消费的契约、Port、事件或能力）

消费 `packages/creation-contracts` 的 `ModelSelection` 等类型、`src/domain` 纯类型；注入 `src/features/*`（agent / creation / models）与 `src/integrations/providers` 的具体服务；依赖 Tauri / 浏览器 localStorage 与 DOM 事件。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- U2 合流候选：参考替换回原对话，拆分回原项目。
- 2026-11-16 M1：应用壳装配六插件和 MCP 动作；本机兼容工作流启用 S2。
- FEAT-025（去演示/离线夹具）与 FEAT-044（分镜光学）均 PARTIAL。
- 2026-11-17 7D：三端共享路由与入口契约，无头宿主复用 MCP、项目修订和审批。
- KVIS 画布反推弹窗复用受控视觉操作，确认前不发送原图，模型返回后再次校验项目、原图和连接。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. App 组装层是唯一"持有具体服务"的地方；feature 只接收 Port，禁止反向 import app（ADR-030）。
2. 特性开关默认值只来自 `readFeatureFlagDefaults()`；测试须用显式 harness，不得依赖本机环境残留。
3. `BROWSER_STORAGE_KEYS` / `DESKTOP_DATA_DIRECTORIES` 是存储键唯一注册处，改 key 会破坏旧数据。
4. `CREDENTIAL_SERVICE = "com.kkstudio.provider"` 只存引用；`sanitizeLogValue` 必须用于任何可能含凭据的日志。
5. `confirmAction` 是跨端确认抽象，feature 内禁止直接 `window.confirm`。
6. R2 禁止 `src/features/` → `src/components/`；UI 组装只能在 app / components 层完成。
7. D-SYNC-01：Figma 真值单向自上而下，禁止先改 CSS/组件再回填 Figma；本层不持有视觉真值。
8. 桌面/移动差异通过 Port 注入，不在 hooks 内硬编码平台分支。
9. `canvasPorts` 组装的 assets / agent / modelCapabilities 是注入点，替换实现不得改 feature 侧调用签名。
10. `src/shared` 新增共享组件前须确认不会造成 features 反向依赖或第二份 UI 清单。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-025-demo-media.md`、`feat-044-storyboard-optics-shots.md`；ADR-008 / ADR-029 / ADR-030；`docs/FIGMA-SYNC.md`（D-SYNC-01）；`config/architecture-rules.cjs`（R2）。Figma 权威文件：`https://www.figma.com/design/ZiadpErDoFweCjG3uHjkM3/KK-Studio?node-id=91-2`（本层无自有节点）。
