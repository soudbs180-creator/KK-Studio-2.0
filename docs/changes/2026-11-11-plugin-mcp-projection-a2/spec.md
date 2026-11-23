parent: TASK-PLUGIN-MCP-PROJECTION-A2-20261111

# A2 投影契约

## 单一来源

`createMcpPluginProjection({host, actions, context})` 仅使用 capabilities/index.ts 的公开类型与宿主方法。动作注册表经结构化 Port 注入，避免 mcp→agent 反向依赖与类型依赖环。PluginHost.list()/subscribe() 派生 ACTIVE 插件的 manifest.mcpTools；每个工具调用经 UnifiedActionRegistry 的原安全/超时管线，再回到 PluginHost.runMcpTool()，不复制 executor。插件声明的非 object 输入以 `{input: 原参数}` 包装，保证 MCP 参数对象契约。

按钮、节点与工作流模板的所有者通过同一个 UnifiedActionRegistry.registerTool()/replaceActions(owner, tools) 发布或替换动作；MCP 订阅该表，不另建清单。A2 不迁移现有产品 UI/ComfyUI 业务实现，不跨插件直接导入工作流实现。

## 只读自省

kk_modules_list / kk_modules_describe / kk_modules_graph 的声明和实现唯一位于 mcpModuleIntrospection.ts。模块来自 config/modules.json；运行状态来自 PluginHost。配置 ACTIVE 与运行态分开，未装载为 NOT_LOADED，未知版本为 null。describe 仅按已登记 moduleId 读取 MODULE.md 的公开接口段，拒绝任意文件路径；graph 从 provides/requires/events/uses 派生能力、Port、事件有向边。节点 ID 按 module/capability/port/event 分类加前缀，sourceId 保留原声明 ID，避免合法同名实体合并；模块节点保留运行态。

Node 构建脚本从同一源码生成自省实现、模块表与 MODULE.md 接口摘要；无网页时可独立自省，有宿主目录时转回宿主取得实时插件信息。生成文件不手改，不读取用户目录、开发 memlog、task ledger 内容或 `~/.kk-memory`。

## 设置与凭证

沿用 kk_config_get/propose/apply/rollback。独立插件 draft 为 `{plugins:{"plugin.id":设置}}`，不与 Provider draft 混写；manifest.settingsSchema 经已安装 Zod 校验，未给出的插件保留。ConfigPluginSettingsPort 注入既有配置宿主，沿用串行锁、expectedVersion、写前快照、uncertain 写入回执与撤销。无此 Port 时插件修改失败关闭。

插件设置只存无密钥元数据和 credentialRef，独立键 `kk-studio.plugin-settings.v1`；不读写产品记忆。插件设置 apply/rollback 均须宿主确认，版本指纹包含 schema，确认后重新检查实时版本与最新 schema，取消或过期不写。旧 Provider 客户端及未携带插件字段的旧快照保持兼容。跨存储写失败保留恢复快照并返回 uncertain，不宣称原子成功。

## 实时传输与隔离

AgentHost 可注入 mcpProjection，AgentConnection 在已认证、带项目/chat/epoch 的连接上推送派生目录。CanvasSession 按活跃/turn 绑定客户端保存目录，拒绝过期 scope，断线撤回。Node MCP 的已认证目录长轮询在变化时立即返回；SDK register/remove 与显式 list_changed 在不重启进程的情况下同步工具。配置和动态调用参数/结果均不进入原始值日志。

基线没有 App 级 PluginHost 装配（A1 亦明确后续迁移），因此本任务提供可注入的实接线，不另建空宿主或第二套任务/Provider 运行时。只信任同进程插件，故障边界可隔离异常，不能防进程终止或无限循环。

## R-OSS 检索与筛查（2026-11-11）

关键词：MCP dynamic tools、list_changed、plugin manifest projection、settings schema。先检索指定本地 references/infinite-canvas-basketikun 与既有 vendor/canvas-agent，再核对已安装 SDK 1.30.0 的 server/mcp 实现与类型；均为静态检索，runtime_verified=false。

| 候选与来源 | star 快照 | S1 / S2 / S3 | 结论 |
| --- | --- | --- | --- |
| [basketikun/infinite-canvas](https://github.com/basketikun/infinite-canvas)；本地 LICENSE 与 origin 已核对 | 本地无可信计数，UNKNOWN；使用指定 references 通道 | FACT MIT；FACT 已有 typed MCP/HTTP/SSE 适配，静态；UI 不适用 | 扩展既有 vendor 接线，禁止复制 UI；不重引整包 |
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)；已安装 package.json/LICENSE、server/mcp.js/.d.ts | 未联网拉取，UNKNOWN；既有依赖复用 | FACT MIT / Anthropic；FACT registerTool/remove/sendToolListChanged 稳定公开 API，已有类型；UI 不适用 | 复用既有 1.30.0，不新增依赖、不复制 SDK 源码 |
| 另建 MCP Server / 自写 JSON Schema 引擎 | 不适用 | 与现有 SDK、Zod 和单一清单契约重复 | 淘汰，使用既有 SDK 与 Zod.fromJSONSchema |

署名同步 config/oss-attributions.json；governance:check 验证许可门。本表不把静态参考或合成插件测试当作真实客户端/模型验收。
