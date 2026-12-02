# ADR-039：插件化模块化单体

- 状态：ACCEPTED（A1 内核；具体业务插件迁移与产品接线另行验收）
- 日期 / 任务 / Owner：2026-11-11 / TASK-PLUGIN-KERNEL-A1-20261111 / Codex
- 来源：[ADR-047](ADR-047-modular-capability-architecture.md)、[ADR-028](ADR-028-capability-manifest-projections.md)、[本次规格](../../changes/2026-11-11-plugin-kernel-a1/spec.md)。

## 决定与修订

明确修订 ADR-026「完整插件框架/微内核会重复运行时」的笼统否决：采用**同进程、零重复运行时、契约强隔离、可整体热替换**的插件化模块化单体。该修订替代其对插件框架的限制，保留依赖反转与单一任务/资产/Provider 实现；不改写历史 ADR 的当时结论。

底座持有 PluginHost、版本化 Port、类型化事件总线、CapabilityRegistry 与既有 SlotRegistry。插件工厂只依赖底座契约，通过 manifest 声明 provides、requires、events、uiSlots、settingsSchema、mcpTools、storageNamespace。插件间只允许事件或能力分发，不允许直接 import 对方，即使对方存在 index.ts。底座装配在模块公开出口进行；capabilities 保持 R5，仅导入本切片与契约包，extensions 从公开出口消费宿主投影。

选择复用当前 CapabilityRegistry 与 UI 插槽，不新增队列、存储、Provider、React、MCP 服务或另一份能力清单。插件迁移顺序由后续任务决定，A1 不自动迁移画布、聊天、浏览器、图像编辑或 ComfyUI，不改变 UI 视觉、功能入口和用户存储。

## 契约与版本

creation-contracts 升至兼容 minor 1.6.0，沿用 Zod 4.6.7 与现有 semver。`kernelPluginManifestSchema` 校验新声明，`KernelPluginManifest` 为其精确类型。`PluginManifest` 是新旧声明兼容联合；用 `kind` 区分，旧安装包消费者迁为精确 `PluginPackageManifest`。旧 `pluginManifestSchema` / JSON Schema / 权限与完整性验证不变，旧包仍可赋给 PluginManifest。

新增 `contractRange` 默认 `^1.0.0`，明确区分插件自己的 version 与契约版本。宿主版本和每个必需 Port 的 version 均须满足此范围；Port version 指其实现的 creation-contracts 契约版本。声明提供的能力继续校验 adapter.compat。缺失 Port、版本不匹配、未知事件、namespace/工具/能力冲突在执行工厂前 DISABLED；无效声明也不执行工厂。

设置与工具 Schema 为可序列化的 JSON Schema 声明，支持递归 properties/$defs/items/组合及扩展关键字，不执行远程 $ref。实际参数仍交能力输入 parser，设置存取交已有设置 Port；这里不另造 JSON Schema 执行器。MCP 工具只能引用本插件 provides，底座从同一声明分发，不新增权限或绕过能力校验。

## 生命周期、事件与失败

registerPlugin 自动准备并激活；工厂抛错或缺处理器 → DEGRADED，并清理已登记的 onCleanup。事件名与 payload 由宿主注入的类型/Zod parser 定义；插件只能发布/订阅自己声明的事件。订阅在 INITIALIZING 阶段可登记，激活后才接收事件；初始化期间不得发布事件或派发能力。每个接收者获得独立 payload 快照；同步/异步回调异常仅降级该接收插件，其他订阅继续。

replacePlugin 串行准备候选，期间旧实例继续提供能力和事件。候选所有校验成功后同步切换注册表与活动实例；UI 通过 connectPluginSlots 单次替换该插件贡献。准备失败返回候选 DEGRADED/DISABLED，旧实例与其订阅保持 ACTIVE。切换后旧上下文失效，旧清理异常不回滚新实例；已派发任务不重试、不重新计费，正在执行的旧调用允许返回。插件 dispose 不得删除共享资产或擅自取消已提交任务。

unregisterPlugin 移除声明、分发与订阅，调用清理而不删除存储。能力或插槽回调异常 → DEGRADED，撤下该插件贡献；依赖它的能力会明确不可用，独立插件继续运行。对外错误只返回稳定原因码，避免回显插件异常中的凭据。热替换以插件身份为边界，不承诺任意不兼容能力/事件变更对调用者透明；现有调用者需要的 ID/Schema 应保持兼容。

## 边界、备选与回退

同进程错误边界能隔离已管理回调的异常，**不是安全沙箱**，不能隔离无限循环、进程终止、任意直接全局副作用。仅装配可信内置插件；第三方执行边界继续遵循 [ADR-031](ADR-031-plugin-permissions-and-sandbox.md) / PermissionPort，不能用本 ADR 声称第三方已安全隔离。

独立进程微内核会新增运行时和跨进程状态，拒绝在 A1 实施；只用静态切片则没有完整声明、清理与替换边界。回退为撤销 A1 新出口/宿主与插槽桥，恢复契约包及 Mobile file-lock 版本。无用户数据迁移，无存储 key 改动。单测证明内核装配，不代表业务插件已迁移或真实 Desktop/Provider 已验收。
