# 多供应商配置代理与多目标渲染（module: providers）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module providers`

## 定位

承载供应商配置的安全导入导出、Codex/Claude/OpenAI 多目标配置渲染，以及具备提议/应用/回滚/凭证事件请求能力的 `ConfigToolHost`。

## 对外接口

- 配置工具宿主（`configAgent.ts`、`configAgentRuntime.ts`）：`createConfigToolHost`、`ConfigPluginSettingsPort`、`diffConfig`、`createBrowserConfigToolHost`、`requestConfigCredential`、`CONFIG_CREDENTIAL_EVENT`、`CONFIG_CHANGED_EVENT`、`CONFIG_SNAPSHOTS_KEY`。
- 便携导入导出（`providerConfigIO.ts`）：`providerConfigSchema`、`exportProviderConfig`、`parseProviderConfig`、`mergeProviderConnections`、`parseCcSwitchDeeplink`、`importSeedConnections`。
- 多目标渲染（`providerTargetRenderers.ts`）：`assertNoSecrets`、`connectionFingerprint`、`renderCodexTarget`、`renderClaudeTarget`、`renderOpenAiEnvTarget`、`renderAllTargets`、`serializeCodexToml`、`serializeClaudeSettings`。

## 依赖

- 底座与领域：`src/domain/{configTools,providerConnections,providerProtocol}`。
- 适配器与兄弟切片：`src/integrations/{modelProvider,providers/*}`、`../capabilities/index.ts`、`../comfyui/index.ts`、`@tauri-apps/api/core`、`zod`。

可选 `plugins` Port 按 manifest schema 扩展 kk_config_*；插件 apply/rollback 经宿主确认、版本复查及原快照管线。旧 Provider 调用兼容（ADR-040）。

## 当前状态

- 2026-10-17：FEAT-032 处于 `PARTIAL`；多协议渲染、CC-Switch deeplink 解析、连接防替代与凭据锁（`withProviderStoreLock`）已落库。
- 2026-11-11：模块卡初始化；即将为后续「首次引导 + MCP 设置管线（`kk_config_propose/apply/rollback`）」提供统一配置读写底座。

## 决策与坑

- 密钥零明文铁律（最高红线）：`providerConfigIO.ts` 与 `providerTargetRenderers.ts` 仅透传不透明的 `credentialRef`，序列化前强制运行 `assertNoSecrets` 扫描；密钥必须通过 `requestConfigCredential` 与系统凭据库处理。
- 身份防误合并：`connectionFingerprint` 不得仅按同 URL 合并或覆盖不同账号身份，必须保留独立 `connectionId`。
- 写配置两段确认：`createConfigToolHost` 保持 propose → diff → apply → rollback 契约与快照栈，严禁绕过 `assertConfigPayloadSafe` 直接改写配置。
- 渲染层无副作用：`providerTargetRenderers.ts` 为纯函数无 I/O，真实写入 Codex/Claude 目录仅由显式 CLI 或桌面托管路径执行。

## 参考

- 功能卡：`docs/features/feat-032-provider-connectivity.md`
- 架构决策：`docs/architecture/adr/ADR-018-provider-protocol-and-cli-execution.md`
