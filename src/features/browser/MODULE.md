# 浏览器后端（module: browser）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module browser`

## 定位（≤3 行）

浏览器后端的标准插件化样板（治理 v3 A3）。三个 re-export 是单向兼容外观，真值在 `src/domain/browser*`；`plugin.manifest.ts` 是唯一内核清单，`browserPreferences.ts` 为本模块自有实现。

## 对外接口（index.ts 导出的核心符号与职责）

- 兼容外观：`browserTypes.ts`→`domain/browserContracts.ts`、`browserBackend.ts`→`domain/browserSession.ts`、`browserProviders.ts`→`domain/browserProviderCatalog.ts`（均 `@deprecated`，保留一个发布周期）。
- `browserPreferences.ts`：`BROWSER_PROVIDER_STORAGE_KEY`（`kk-browser-provider`）、`BrowserPreferenceStorage` 与内存回退。
- `plugin.manifest.ts`：`browserPlugin`（manifest + factory）、`browserPluginManifest` / `browserPluginFactory`，生命周期封装 `registerBrowserPlugin` / `unregisterBrowserPlugin` / `replaceBrowserPlugin`，以及 `browserCapabilitySchemas`。

## 插件契约（ADR-039）

- 内核 id `kk.browser`（identifier 语法要求分段，裸 `browser` 无法通过 schema）；`storageNamespace` 同值。
- 能力：`browser.provider`（偏好读写，写后发布事件）、`browser.session`（经运行时 Port 建状态机，返回 JSON 状态）。
- 宿主 Port：`browser.runtime`（`BrowserRuntime`，由 app 层接 `nativeBrowserRuntime`）。
- 事件：发布 `browser.provider-changed`，无订阅；无 UI 插槽（设置页由 app 层组装）。
- `settingsSchema` 投影 provider 枚举；MCP 工具 `kk_browser_select_provider`、`kk_browser_create_session` 各投影一个能力。

## 依赖（仅列消费的契约、Port、事件或能力）

类型仅经 `../capabilities/index.ts` 公开出口；运行时依赖 `src/domain/browser*`、`zod` 与 `packages/creation-contracts`。零跨插件私有导入；真实运行时由 `src/integrations/browser/` 提供，本目录不直接 import。

## 当前状态（≤5 行）

- 2026-11-11 A3：新增 `plugin.manifest.ts`，接入 A1 PluginManifest，UI/DOM/外部行为不变。
- 2026-10-29 `972adc01`：收敛公开导入并加入默认关闭的 P5 权限候选。
- FEAT-009 对话 PARTIAL；本模块无独立 feat 卡片，能力 card 引用 feat-009。
- A4 将以桩插件按同 id 替换，验证应用正常启动且其它插件测试全过。

## 决策与坑（≤10 条）

1. 兼容外观单向：domain 是唯一真值，禁止 domain 反向 import 本目录；`@deprecated` 文件保留一个发布周期。
2. 内核 id 必须分段，逻辑名 `browser` 落为 `kk.browser`；改名即破坏 storage 命名与 MCP 投影。
3. 插件工厂只依赖底座契约：类型走 capabilities 公开出口，运行时走 `browser.runtime` Port，禁止 import 其它 feature 私有文件。
4. R2 禁止 feature→component；浏览器 UI 只能经 app 层组装，故 `uiSlots` 为空。
5. `kk-browser-provider` 是既有偏好键，改名等于丢设置；`localStorage` 异常时保留内存回退。
6. manifest 是唯一能力声明，禁止手写第二份浏览器能力清单（ADR-028 / D6）。
7. 写偏好后发布 `browser.provider-changed`；事件须在 manifest 声明且宿主提供 parser，否则注册即 DISABLED。
8. P5 权限候选默认关闭；启用第三方浏览器能力前须过 ADR-031 / PermissionPort。
9. 替换为桩插件后其它插件测试须全过，改动只允许出现在插件目录内（A3/A4 硬验收）。
10. 无自有 Figma 节点；设置页视觉遵循 `docs/FIGMA-SYNC.md` 单向真值链。

## 参考

`docs/features/feat-009-conversation.md`；ADR-028 / ADR-030 / ADR-031 / ADR-039；`docs/changes/2026-11-11-governance-v3/spec.md` §4/§6/§7；`config/architecture-rules.cjs`（R2）。
