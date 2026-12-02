# ComfyUI 本地出图（module: comfyui）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module comfyui`

## 定位

ComfyUI 工作流本地管理、参数编辑、执行队列与产物交付。支持本机服务或 KK 托管启动，JSON 分 API/UI 双态，产物经 AssetPort 归档。

## 对外接口

- 参数与 UI：`workflowParameters` / `updateWorkflowParameter`、`ComfyWorkflowParameters` / `ComfyWorkflowConnection`（默认导出组件）、`readEditorSnapshot`、`useComfyEditorBridge`。
- 产物与交付：`workflowOutputs` / `workflowFailures` / `createWorkflowDelivery` / `workflowOutputId`；类型 `WorkflowOutput` / `WorkflowDelivery`。
- 运行时：`nativeComfyRuntime` / `scopeComfyRuntime`（`ComfyRuntimePort` / `ComfyProcessStatus`）、`normalizeComfyEndpoint` / `DEFAULT_COMFY_ENDPOINT`、`watchWorkflow`、`parseComfyUiProgressMessage`。
- 队列与校验：`queueSavedWorkflow` / `validateExecutableWorkflow` / `isWorkflowRejection` / `assertSafeWorkflowPayload`；`useLocalWorkflows`。
- 工作流库：`workflowRecordSchema`/`parseComfyWorkflow`/`createStarterWorkflow`/`readLocalWorkflows`/`writeLocalWorkflows`/`createImportedWorkflow`/`workflowToJson`（`ComfyWorkflow`/`WorkflowRecord`/`WorkflowParseResult`）。
- 拆层 Port：`createComfyImageDecompositionPort`（结构兼容 `ImageDecompositionPort`，不反向依赖 `canvas`）。

## 依赖

`src/domain/comfyWorkflow.ts`；`ComfyRuntimePort` 与 `src/integrations/generation/`；`localStorage`（`kk-studio.comfyui.workflows.v1`）；AssetPort。

## 当前状态

- 2026-11-16：工作流卡可从本机目录组装文生图模板，仅唯一 Checkpoint 自动填入。
- 2026-11-12：`createComfyImageDecompositionPort` 通过模拟运行时的取消、超时、凭据与边界单测。
- 2026-11-03 `dab33a05`：工作流参数与生产图片编辑（TASK-COMFY-IMAGE-20261103）。
- 2026-10-30 `eb77229b` / 10-29 `c0ff91c5`：跳过非图产物；恢复旧任务并保留删除意图。
- FEAT-004 本地出图链、FEAT-005 工作流库均为 **REAL**（项目内少数 REAL 功能）。
- 受理不明时保留原任务，不自动重发；重开项目可恢复产物与连线。

## 决策与坑

1. `assertSafeWorkflowPayload` 强制 256KB 上限并拒绝 `api_key` / `password` / `token` / `client_secret` / `authorization` 字段与 `sk-` 模式；导入也拒绝凭据。
2. UI JSON 含 widgets / 连线 / 布局，须先在原生编辑器同步转换；`needsConversion` 的工作流不可直接执行。
3. 工作流 JSON 只能来自编辑器显式提供，禁止从 prompt 推断（见 `integrations/generation/providerAdapter.ts`）。
4. `validateExecutableWorkflow` 拒绝空工作流与超限负载；保存失败必须保留原记录，不得覆盖。
5. 每张工作流卡片保存独立快照，不依赖全局库恢复；新建模板须含完整 SD15 连线。
6. 只归档图片产物，跳过混合输出中的非图片项；归档失败保留原任务，不自动重发付费工作。
7. 受理状态 `unknown` 必须核对，不能重复提交；取消请求不等于供应商已取消。
8. ADR-033：本机托管与双态画布卡片的边界固定，端点归一化只经 `normalizeComfyEndpoint`。
9. REAL 判定以 FEAT-004 / 005 的 `runtimeEvidence` 为范围，外部真实模型效果另由 VERIFY 任务承接。
10. 无自有 Figma 节点；节点/属性面板视觉遵循 `docs/FIGMA-SYNC.md` 单向真值链。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-004-comfyui.md`、`feat-005-comfyui-workflows.md`、`feat-035-image-mask-editing.md`；ADR-032 / ADR-033 / ADR-036；`docs/changes/2026-11-03-comfy-production/`；`src/features/comfyui/queueWorkflow.ts`。Figma 权威文件：`https://www.figma.com/design/ZiadpErDoFweCjG3uHjkM3/KK-Studio?node-id=91-2`（本模块无自有节点）。
