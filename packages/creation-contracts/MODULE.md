# 创作契约包（module: contracts）
> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module contracts`

## 定位（≤3 行）
平台无关纯 TS 契约包（creation-contracts 1.6.0）。承载持久任务、草稿、附件、输出、成本回执、图片编辑、供应商能力、资产身份与内核/旧包插件 manifest 的事实类型；`index.ts` 是唯一公开出口。

## 对外接口（index.ts 导出的核心符号与职责）
- `CREATION_CONTRACTS_VERSION`（contractVersion.ts）：`1.6.0`，供 manifest 兼容性判定。
- `kernelPluginManifest.ts`：`kernelPluginManifestSchema` / `KernelPluginManifest` / `PortId` / `EventId` / `SlotRegistration` / `McpToolDeclaration` / `PluginJsonSchema`。
- `pluginManifest.ts`：`PluginPackageManifest`（旧包协议）与 `PluginManifest`（兼容联合）；原 `BusinessCapabilityManifest`、`capability.ts`、`providerRouting.ts`、`pluginRpcContract.ts`、`wire.ts` 保留。
- `creation.ts` / `identity.ts` / `imageEdit.ts` / `taskState.ts` / `taskRecovery.ts` / `media.ts` / `storageFormat.ts` / `assetLineage.ts` / `imageCapability.ts` / `ports.ts`（`TaskPort`/`AssetPort`/`ProviderPort`）/ `securityText.ts`。
- KVIS 视觉契约：`visualDna.ts` / `productIdentity.ts` / `visualSkill.ts` / `visualPlan.ts` / `visualReview.ts`（6 层基因、产品身份与参考图 6 角色隔离、20 维设计计划、双轨视觉审核）。

## 依赖（仅列消费的契约、Port、事件或能力）
仅 Zod 4.6.7、semver 7.8.5 与 @types/semver；ES2022、`types=[]`、`skipLibCheck=true`。不依赖 `src/`、DOM、Node、React、Tauri。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）
- KVIS 视觉方案支持限预算方向比选及六种参考用途的限定要点，隔离试稿固定产品版次。
- 2026-11-11 `5dbf7812`（A1）：契约升 1.6.0，新增内核 `KernelPluginManifest` 与 `Mobile` file-lock 同步；旧包消费者收窄为 `PluginPackageManifest`。
- 2026-11-05 `752f7dbd`：P0–P4 接线完成；FEAT-006/007/031 PARTIAL，Mobile 经本地 file 依赖消费。

## 决策与坑（≤10 条，提炼长期有效的设计约束）
1. 契约只描述事实；队列、存储、凭据、HTTPS、字节/哈希校验全由 adapter 负责。
2. R6 禁止本包→`src/`、React/Tauri、Node 核心模块；`index.ts` 为唯一公开出口，禁手写第二份清单（ADR-028/D6）。
3. `canRetryTask` 拒 submitted/unknown；`retryableOutputIndices` 排除已成功与 unknown 槽位；`recoverInterruptedTask` 与 `markArchiveFailuresUnknown` 不重发付费请求。
4. 凭据只用 `credentialRef` + `containsCredentialText` 拦截；旧安装包 Schema 不接受新内核声明，调用者须匹配 Schema，不跳过旧权限/完整性验证。
5. 默认归一化只作用于新声明；plugin `version` 与 `contractRange`（默认 `^1.0.0`）各自独立；JSON Schema 不执行远程 `$ref`。
6. 严格 ES2022+`skipLibCheck=false` 命中 4 处 Zod URL 声明，不受支持。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）
`docs/features/feat-006-video-generation.md`、`feat-007-audio-generation.md`、`feat-031-unified-task-state.md`；ADR-026/028/030/032/036/039；`docs/changes/2026-11-11-plugin-kernel-a1/spec.md`。纯逻辑层，无 Figma 节点。
