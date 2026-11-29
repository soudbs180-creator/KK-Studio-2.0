# 外部系统适配层（module: integrations）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module integrations`

## 定位（≤3 行）

外部系统适配边界。把供应商、ComfyUI、浏览器运行时、原生 CLI 与模型发现适配成统一的 `GenerationProviderAdapter` / 凭据保险库 / 连接存储，供上层按 Port 消费。

## 对外接口（index.ts 导出的核心符号与职责）

无根级 `index.ts`；按子目录/文件导入。

- `browser/index.ts`：`nativeBrowserRuntime`、`inspectEgoLite`、`openEgoLite`、`createNativeBrowserBackend(options?)`。
- `generation/providerAdapterFactory.ts`：`createGenerationAdapter`；`providerAdapter.ts`：`GenerationRequest`、`ProviderAdapterError`（`status` / `failureClass` / `retryable` / `retryAfterSeconds`）。
- `generation/`：`LocalComfyUiAdapter` + `extractComfyUiOutputs`（localComfyUiAdapter.ts）、`geminiApiAdapter.ts`、`openAiImageAdapter.ts`、`twelveAiTaskAdapter.ts`、`jobClient.ts`、`mediaSupport.ts`。
- `providers/`：`credentialVault.ts`（`credentialId` / `saveApiKey` / `loadApiKey` / `hasApiKey` / `deleteApiKey` / `setSessionApiKey`）、`providerStore.ts`（`PROVIDER_CONNECTIONS_STORAGE_KEY`、`normalizeProviderConnection`、`loadProviderConnectionsDurable`、`readProviderConnections`）、`connectionCoordination.ts`、`modelCatalogRepository.ts`。
- 根级：`modelProvider.ts`（`checkModelProvider`）、`providerModelDiscovery.ts`（`discoverProviderModels`）、`nativeCli.ts`（`cliToolSchema` = codex/gemini/codebuddy、`inspectCli`、`beginCli`）。

## 依赖（仅列消费的契约、Port、事件或能力）

消费 `src/domain/providerConnections.ts` 的 `ProviderConnection` / `CapabilityManifest`、`packages/creation-contracts` 的 `CreationAttachment` / `ImageCapabilitySpec`。R3 禁止 `src/integrations/` → `src/features/` 或 `src/components/`。网络、Tauri 与 Node 能力由具体适配器持有。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- 2026-11-05 `6c598d1e`：Figma 图标对齐；`752f7dbd`：P0–P4 production wiring。
- 2026-11-03 `dab33a05`：ComfyUI 工作流参数与生产图片编辑接通。
- FEAT-004 ComfyUI 本地出图链 REAL；FEAT-009 对话与模型聊天 PARTIAL。
- 凭据保险库与 `src/features/creation/providerCredentials.ts` 是并行实现，改动需双向核对。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. R3 是硬边界：integrations 不得 import features / components，只能依赖 domain + contracts。
2. ComfyUI workflow JSON 必须由工作流编辑器显式提供，禁止从 prompt 推断。
3. `ProviderAdapterError` 保留 status 与重试元数据，但不得保留响应体，防凭据/隐私泄漏。
4. 失败分类固定 9 类；`cancelled` 与 `invalid_request` 不可重试，其余按 `retryAfterSeconds` 处理。
5. 配置只存 `credentialRef`，明文由 vault 持有，绝不进入日志、错误或序列化 job row。
6. `PROVIDER_CONNECTIONS_STORAGE_KEY` 是持久连接唯一注册处，改 key 会丢失用户连接。
7. 探测失败须如实记录，不得沿用上次成功状态宣称已连接；未重探测一律 `unknown`。
8. ADR-021：Native 是本机完整仓库唯一写入权威，Web 适配器不得越权写。
9. `nativeCli` 工具枚举固定 codex/gemini/codebuddy；新增后端须同步更新探测与登录命令。
10. 无自有 Figma 节点；UI 侧入口遵循 `docs/FIGMA-SYNC.md` 的单向真值链。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-004-comfyui.md`、`feat-009-conversation.md`；ADR-018 / ADR-021 / ADR-026 / ADR-027 / ADR-030 / ADR-033；`config/architecture-rules.cjs`（R3）。纯适配层，无 Figma 节点。
