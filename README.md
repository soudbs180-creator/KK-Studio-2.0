# KK Design

KK Design 是独立的 Windows 创作工作台，基于 KK Design `a92178f0` 的已提交源码开发。画布编辑、任务、供应商和 Agent 在 KK 内运行。桌面应用标识是 `com.kkdesign.app`，默认用户数据目录是 `%APPDATA%\kk-design`。

## 从 MiniMax 继续工作

1. 在 KK 桌面首页展开「继续已有 MiniMax 项目」。选择发现的工作区，或手动选择工程目录或导出的 ZIP。
2. 核对对象、连线、对话数量和兼容提示，再选择「在 KK 中继续」。同一来源发生变化时，可以继续原来的 KK 副本，也可以另开新版。
3. 图片、视频、音频从原目录按内容摘要读取。移动目录后，在「重新定位共享素材」里选择新位置。来源是清理后可能消失的缓存时，可把原件保存到自己的稳定目录。当前单个可归档媒体上限为 100 MiB。
4. 已发现的 ComfyUI 权重按文件名显示。在 KK 画布的 ComfyUI 工作流中启动相应运行器并选择权重。模型列表的文件大小和运行器路径检查，分别说明磁盘内容和安装情况。
5. 在项目设置的「另存 MiniMax 交换工程」中另存 ZIP，或选择「将画布原件写入共享目录」。同一内容再次发布会复用，遇到内容不同的同名文件会提示冲突。

MiniMax Design 4.0.15 首次接收 V3 交换包时，使用「文件 → 导入项目」。直接用左侧「打开本地项目」选择同时含有新旧画布的未登记目录，可能显示旧画布。工程登记后，两款软件可以轮流编辑同一目录。在原版创作页的「… → 关闭项目」释放文件后，从 KK 首页打开该工程，按 `Ctrl+S` 原位保存，再从原版侧栏重开同一创作页。

交换 ZIP 支持基础图片、文字文稿、节点位置和连线。KK 使用独立工程记录保存日常编辑。云任务、专用编辑状态、复杂分组和完整版本历史的互通范围需要分别验证。项目设置中的 KK 原生工程包支持完整 KK 项目的备份和恢复。

## 复用与升级

KK 决定工作区布局、圆角、快捷键、项目保存、账号网关、Agent 调度和费用确认。按一个完整操作对照上游，例如在对话里得到图片，把它拖回已有画布对象，再重新打开工程。验收内容包括原对象标识、位置、堆叠顺序、分组和连线。

编辑能力优先接已有公开接口或可分发组件。KK 的界面发起动作，模块把结果写回 KK 原来的对象。接新的剪辑器、模型或工作流时沿用相同入口。外部运行时单独记录来源、版本、许可和最低兼容条件；使用另一产品的生成工具前要核实实际由哪个供应商执行和计费。

对上游升级，先比较工具签名、工程样本和界面行为。取得可分发的新版本后，在隔离测试中重放现有场景；兼容的变更随 KK 整包发给用户，未通过的模块继续使用上次验证的版本。依赖本机外部服务的功能还取决于用户安装的服务版本。开放的 MCP 工具目录只描述接口，商业客户端的白标或随包分发需另行确认授权。

## 工程目录

| 目录 | 维护内容 |
| --- | --- |
| `src/app`、`src/components`、`src/styles` | 桌面入口、画布、对话及共享设计 Token |
| `src/features/projects`、`src-tauri/src/minimax_*.rs` | 工作区发现、目录及 ZIP 适配、项目接续和另存 |
| `src/domain`、`src/features/creation` | 画布对象、版本引用、项目和素材归档 |
| `src/features/ai-gateway`、`src/features/generation-server` | KK 供应商路由、账号和任务执行 |
| `src/features/comfyui`、`src-tauri/src/comfy_runtime.rs` | 本地运行器、模型和工作流 |
| `packages`、`vendor` | 共享契约、Agent、插件和代理的固定集成快照 |
| `tests/desktop`、`tests/unit`、`src-tauri/tests` | 桌面接续、模型、兼容和回归验证 |

独立修改功能后随整包发布。各 `vendor/canvas-*/UPSTREAM.md` 记录来源、许可证、已知版本和本地适配。上游提交无法确认的条目保留该状态。升级时先对比相关模块，再测试 KK 的快捷键、网关和已有工程。可用 `node scripts/compatibility/diff-minimax-renderer.mjs --snapshot <app.asar>` 将安装版本的渲染索引输出到工程外，再用 `node scripts/compatibility/diff-minimax-renderer.mjs <旧索引.json> <app.asar>` 比较新版本的变化。

本机 MiniMax 服务运行时，开发端可从 Node 使用 KK 的 MCP 客户端连接 `http://127.0.0.1:18810/mcp`。研发可用 `node scripts/compatibility/diff-minimax-mcp.mjs --snapshot` 保存当前工具契约，升级后用 `--compare <旧快照.json>` 列出新增、移除、入参/出参及工具说明的变化。检测只读取工具目录。4.0.15 的本机服务拒绝 KK WebView 来源的跨域预检，桌面面板接入需要原生客户端。涉及账号、模型调用与费用的功能仍由 KK 的网关单独验收。

## 构建和验证

使用 Node.js 24、Rust、MSVC C++ 生成工具及 WebView2。可在工作副本构建，将安装依赖、Rust 缓存、运行包和测试输出放在源目录以外。

```powershell
npm ci
npm run build
npm run client:build:agent
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run ui:check
npm run test:gateway
```

`tests/desktop/minimax-reopen.mjs <exe绝对路径>` 在临时 KK 数据目录中从首页打开本机已登记的 MiniMax 工程，编辑并重启核对。`KK_DESIGN_VERIFY_AGENT=1` 同时核验随包 Agent 的实际启动和健康状态。`tests/desktop/minimax-local-model.py` 使用已安装的 ComfyUI 和权重运行本地诊断。

使用自定义 MiniMax 配置目录时，可在启动 KK 前将环境变量 `KK_MINIMAX_DATA_DIR` 设为包含 `hub-config.json` 的绝对目录。KK 从该目录发现最近工程与本地对话。
