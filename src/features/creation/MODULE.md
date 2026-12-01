# 创作生成与任务宿主（module: creation）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module creation`

## 定位

最大功能切片：生成任务提交与原生任务宿主、快照/聊天迁移、素材归档、供应商连接与凭据、成本回执、统一任务态。

## 对外接口

首页 CSV 需求表由 `prepareRequirementInput` 读取原件，文件卡保留来源，图片单独提交。

- 任务宿主：`submitNativeTask` / `cancelNativeTask` / `getNativeTask` / `reconcileNativeTasks` / `usesNativeTaskHost`、`executeNativeFlow`。
- 提交：`prepareImageTask` / `appendImageTask` / `validateImageTaskInput`、`generateImage(s)`、`generateText` / `textTaskResult`、`requestAudioGeneration`、`canStartQueueItem` / `selectConnection`。
- 批量队列：`buildBatchQueueItems` / `summarizeBatchQueue` / `runBoundedBatchQueue`（clamp 1-4 并发、429 冷却、Abort 取消、qualityTier/gridIndex）。
- 快照：`CreationSnapshot` / `CreationTask` 等类型（model.ts）、`normalizeCreationSnapshot` / `persistCreationSnapshot`、`decodeSnapshot` / `validateSnapshotV3` / `rejectSecrets`、`migrateSnapshotToV3`、`encodeSnapshotAssets` / `hydrateSnapshotAssets`。
- 任务态与成本：`unifiedTaskStatuses` / `taskStateRank` / `applyTaskCostReceipt` / `estimateTaskCostUsd`、`recoverInterruptedTasks` / `canRetryTask`。
- 连接凭据：`providerRegistry.ts`（`PROVIDER_CONNECTIONS_STORAGE_KEY`、`addProviderConnection`、`markProviderConnection*`）、`providerSubmission.ts`（`reserveProviderSubmission`、`assertSubmissionConnection`）、`providerCredentials.ts`（`saveApiKey` / `loadApiKey`）、`withProviderStoreLock`。
- 素材与 hooks：`storeGeneratedAsset` / `loadStoredAsset`、`useCreationStorage` / `useTaskExecution` / `useImageCommandSubmission`；`useSpeechInput` 自 `../speech/index.ts` 再导出。

## 依赖

`packages/creation-contracts`（media / taskState / taskRecovery）；`src/domain/providerConnections.ts` / `creationTypes.ts`；`src/integrations/providers/` 与 Tauri `task_host*`；`src/features/speech` / `image-edit` / `capabilities`。R2 禁止 → `src/components/`。

## 当前状态

- Web 批次共享连接冷却，分段回写；成本回执入任务流（拒冲突报价）。
- FEAT-031 九态 PARTIAL；UI-10 本版：`j1zGwg`+`TaskStatusGroup`（`ts_grp_e`/`comp_tstat_1`）+`YOARo`/`Zbjui`，冒烟 `task-status-group.spec.ts`。
- FEAT-002/003/015/016 多为 PARTIAL，FEAT-014 REAL；快照 v3 与旧聊天 READ_ONLY 边界已固定。

## 决策与坑

1. 统一任务态 9 态（queued/running/unknown/partial/succeeded/failed/cancelled/offline/interrupted），幂等键共用；`unknown` 须核对受理，禁止重复提交。
2. `TaskCostReceipt` 的 `kind: estimate | actual`、`source: provider | fixture`；fixture 不投影成账单，估算非实际扣费。
3. `rejectSecrets` 是快照/导入硬红线；凭据只存 `credentialRef`。
4. ADR-022：快照 v3 不可降级；旧聊天资料 READ_ONLY，渠道权威冲突须显式阻断。
5. 归档失败保留原任务，不自动重发付费工作；恢复不重发已受理请求。
6. `withProviderStoreLock` 保护并发写；连接状态须经 `markProviderConnection*`。
7. 同端点不同账号沿固定 `providerConnectionId` 核对 endpoint / credentialRef；缺 ID 只接受唯一完整绑定。
8. `PROVIDER_CONNECTIONS_STORAGE_KEY` / `CREATION_STORAGE_KEY` 是既有数据，改名等于丢数据。
9. PROTOTYPE / PARTIAL 不得因单测通过升级；真实 Provider 与用户验收另列。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-002-image-generation.md`、`feat-014-assets.md`、`feat-015-projects.md`、`feat-031-unified-task-state.md`；ADR-016 / 017 / 020 / 021 / 022 / 032 / 036 / 037；`docs/changes/2026-10-17-audit-repair/`。无自有 Figma 节点；UI 视觉遵循 `docs/FIGMA-SYNC.md`。
