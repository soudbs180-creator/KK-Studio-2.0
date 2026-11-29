# Generation Gateway / Worker（module: generation-server）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module generation-server`

## 定位（≤3 行）

独立持久后端（`npm run gateway -- <config.json>`）：HTTP API、任务仓库、持久 Worker、私有素材存储、供应商适配与 webhook。进程生命周期、HTTP 请求生命周期与供应商生命周期彼此独立，无直接产品 UI。

## 对外接口（index.ts 导出的核心符号与职责）

- HTTP：`createGenerationServer` / `tokenAuthenticator`（http.ts）、类型 `Principal { ownerId, admin? }`。
- 存储：`GenerationRepository`（repository.ts）、`PrivateAssetStore`（assets.ts）、`schema.sql`。
- Worker：`PersistentGenerationWorker`（worker.ts，`start` / `runOnce` / `unhealthy`）。
- 供应商与 webhook：`createHostAdapter` / `HostProviderError`、`receiveWebhook` + `WebhookEvent`。
- 契约与校验：`inputSchema`（zod strict）、`rejectSecrets`/`PlatformError`/`terminal`；类型 `JobInput`/`OutputStatus`/`GenerationJob`/`JobRow`/`JobAttempt`/`CreditReservation`/`CreditSettlement`/`ProviderRequestLog`/`OutputRow`/`ConnectionRow`/`Claim`/`ArchivedAsset`/`PublicJob`。

## 依赖（仅列消费的契约、Port、事件或能力）

`src/integrations/generation/providerAdapter.ts`（`GenerationProviderAdapter` / `ProviderAdapterError`）、`src/domain/providerConnections.ts`（`ProviderConnection`）；复用 `src/features/ai-gateway` 的 `parseChatRequest` / `runChatCompletion` / `toOpenAiError` / `newCompletionId` / `extractNormalized` / `ChatDeps`；`node:http` / `node:crypto` 由本独立服务持有。

## 当前状态（≤5 行，结合 feat 卡片与近期变更）

- FEAT-024「Generation Gateway/Worker 持久后端」PARTIAL：暴露 `/health`、`/v1/jobs`、`/v1/assets`、管理员接口与 webhook，配置见 `config/generation-gateway.example.json`。
- 2026-11-07 `04278bfb`：架构违规归零；2026-10-29 `972adc01`（TASK-MOD-P4）：收敛公开导入、加入默认关闭的 P5 权限候选。
- FEAT-018 积分/额度与 FEAT-038 模型网关仍 PROTOTYPE；真实 Hosted / 签名 / 用户验收未接。
- 无直接 UI；桌面/Web 前端不经此服务即可本地创作（ADR-008 本地优先）。

## 决策与坑（≤10 条，提炼长期有效的设计约束）

1. 进程、HTTP 请求、供应商三者生命周期独立（worker.ts 文件头）；Worker 崩溃不得丢已认领任务。
2. 应用访问令牌与供应商凭据是两类东西；服务端只存令牌哈希，凭据只以 `credentialRef` 引用。
3. `inputSchema` 为 zod `.strict()`：拒绝未知字段；prompt ≤ 4000、requestedOutputs 1–100、attachments ≤ 10 且 `dataUrl` ≤ 14MB。
4. 所有入参必须过 `rejectSecrets`，防止 api_key / token 等进入 job row 或日志。
5. `idempotencyKey` 与 `Claim` 保证并发认领幂等；重试不得重复扣费或重复提交付费工作。
6. `privacyMode` 固定 `local_only` / `byok_local` / `platform_backed`，不得新增隐式默认值。
7. `OutputStatus` 8 态含 `dead_letter`；终态由 `terminal()` 统一判定，禁止在各处手写状态判断。
8. `CreditReservation` / `CreditSettlement` 是预估与结算两条记录，不得把 reservation 当实际扣费。
9. 适配器错误只保留 status 与重试元数据、不保留响应体；`ProviderAdapterError.failureClass` 决定重试。
10. P5 权限候选默认关闭；PARTIAL / PROTOTYPE 不得因契约测试通过而升级。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-024-gateway.md`、`feat-018`、`feat-038`；ADR-008/011/014/031；`GENERATION-PLATFORM.md`；`generation-gateway.example.json`；`types.ts`/`http.ts`/`worker.ts`。后端无 Figma 节点。
