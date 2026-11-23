# 模型目录、能力解析与本地硬件调度（module: models）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module models`

## 定位

统一管理模型目录与用户偏好、全局模型去重与能力聚合、图像能力边界解析、延迟探测缓存、本地硬件分级调度及桌面本地模型安装包桥接。

## 对外接口

- 聚合与去重：`aggregateCapabilityEntries`、`classifyCapability`、`resolveAutoRoutingChannel`（显式模型禁止静默换模型，`fallbackPolicy`、`routeReason`、`NO_CAPABLE_CHANNEL`、`promptCacheKey` 64 字钳位）、`deduplicateRelayEntries`、`aggregateGlobalModelCapabilities`。
- 窗口与思考变体：`resolveEffectiveContextWindow`（显式配置 > 100% 官方保守最小 > 中转/静态隔离）、`resolveThinkingVariant`、`parseModelWindow`、`calculateAutoCompactWatermark`。
- 目录与偏好：`readModelCatalogs`、`saveModelCatalog`、`parseCatalogModels`、`readCatalogPreferences`、`useModelCatalogPreferences`、`modelFamilies`、`searchModels`、`resolvePickerPins`。
- 图像能力与硬件调度：`resolveImageModelCapabilities`、`useImageModelCapabilities`、`probeEndpoint`、`useModelProbeMetric`、`detectLocalHardware`、`evaluateHardwareTier`、`scheduleAdaptiveExecution`、`createLocalModelInstallationBridge`、`LocalComfyConnection`。

## 依赖

- 底座：`src/domain/{imageModelCapabilities,imageReferences,localModelInstallation,localModelPackages,localModelRecommendations,modelChannels,modelContextWindow,modelSelection,providerConnections,providerProtocol,canvasItems}`、`src/runtime/modelCapabilityUpdates.ts`。
- 外部适配与兄弟切片：`src/integrations/{generation/mediaSupport,providers/*}`、`../ai-gateway/index.ts`、`../comfyui/index.ts`、`@tauri-apps/api/core`、`react`。

## 当前状态

- 2026-10-28：承载 FEAT-003/009/022/032/038 模型目录、图片能力与硬件调度层；核心能力为 `PARTIAL`（Gateway 为 `PROTOTYPE`）。
- 2026-11-11：模块卡初始化；桌面本地大模型实际下载与真实推理仍未完成产品验收（ADR-023）。
- 2026-11-16：同步已批准的 Pencil 选模状态，保留渠道、型号与连接身份。手机目录刷新失败时保留缓存，桌面当前型号与键盘焦点独立。

- 模型目录高级区使用既有账号级编辑器保存手工能力声明。手工写入按完整绑定核对已保存连接或旧目录，避免连接草稿覆盖原账号的模型声明。

## 决策与坑

- 导入零副作用：`localHardware.ts` 与 `localModelInstallation.ts` 严禁在模块加载时自动探测硬件、扫描磁盘或下载/启动模型，必须由用户显式触发。
- 安装目录单源安全：遵循 ADR-023，Native 拒绝前端传入任意 URL、hash 或可执行路径；未在受控目录授权下 Web 端明确报错不可用。
- 能力三态严谨性：参考图与任务数上限可留空表示未知，严禁在未知时伪造支持或放行超限参考图。
- 探测隔离：延迟探测缓存带 TTL（`PROBE_CACHE_TTL_MS`）与超时保护，不可把探测结果当作长期连接就绪凭证。
- 兼容门面：`modelCatalogWindow.ts` 为弃用重导出门面（指向 `domain/modelContextWindow.ts`），新代码直接消费 domain 或统一公开入口。

## 参考

- 功能卡：`docs/features/feat-003-image-parameters.md`、`feat-022-settings.md`、`feat-038-ai-model-gateway.md`
- 架构决策：`docs/architecture/adr/ADR-009-image-model-capabilities.md`、`ADR-023-local-model-installation-and-owned-runtime.md`
