parent: TASK-KVIS-PEN-CONVERGE-20261129

## 2026-12-01 · 首页 CSV 需求表与产品图输入

- 首页可同时选择 UTF-8 CSV 和产品图片。生成请求只接收所选表格的行列文本与参考图片，项目文件卡保留 CSV 原件。需求超出首页已有的 4,000 字上限时，草稿保留，无请求发出。三个浏览器回归使用测试 Agent，核对前导零、英文引号内的逗号、草稿重开、图片请求与 CSV 字节。[浏览器回归](../../../.tmp/output/kk-design-acceptance/20261201-requirements-input/browser-final.log)
- 经正常启动器在隔离 Windows 桌面运行，界面加载的 JS 和当次构建哈希一致。用合成的 CSV 和 PNG 实际导入，等到原生快照写入再重载，两项草稿引用均恢复，从原生仓读回的原件逐字节一致。[原生回执](../../../.tmp/output/kk-design-acceptance/20261201-requirements-input/native-receipt.json) · [重开草稿](../../../.tmp/output/kk-design-acceptance/20261201-requirements-input/native-draft.png)
- 全量回归先发现四个既有文件未通过格式检查，随后发现 Windows 测试收集从四个套件错误加载了设置组件。测试数据读取已移到模型和存储契约，收集从 0 恢复到 173 个文件、1,076 个测试。Excel 工作簿、可编辑 SVG 到成品归档、实服生图与全局运行验收仍待验证。[收集结果](../../../.tmp/output/kk-design-acceptance/20261201-requirements-input/browser-list-after.log)

## 2026-12-01 · 工程基线与签名入口版本核验

- 本机 `main@c98e6d8e` 比实时 GitHub `main@1a981c14` 领先 195 个提交，远端独有 0 个。采样时 101 个已跟踪改动、5 个未跟踪文件已另存本地并逐文件复核哈希。35 个远端分支与 14 个开放 PR 已按提交和路径对照，#87 的提交已在本机历史中，#83 与 #81 均有部分不同于本机的内容。[完整基线](../../../.tmp/output/kk-design-acceptance/20261201-engineering-baseline-114052/baseline.md)
- 本机配置的开发版为 2.1.43，正式版登记为 2.1.42。远端 main 配置为 Desktop 2.1.43、Web/Mobile 2.1.42；公开可见的最新 Release 为 2.1.40，草稿状态未知。Windows 已安装程序和本地 NSIS 包均为 2.1.89。通过正式开发启动入口在隔离桌面启动，测得原生版本 2.1.43，实际加载的 JS 与本机 dist 一致。签名安装、升级及首张商业主图仍待验。[原生运行证据](../../../.tmp/output/kk-design-acceptance/20261201-engineering-baseline-114052/native-runtime.json)
- Windows 签名工作流改由操作者显式填写目标版本，继续用触发提交内的 `config/platform-versions.json` 校验。本地执行工作流的 PowerShell 前置步骤，2.1.43 与正确提交通过，旧版本、空版本及错误提交均被拒绝。此次未触发远端签名或发布。[前置校验记录](../../../.tmp/output/kk-design-acceptance/20261201-engineering-baseline-114052/signing-preflight.json)

- 首页提交回归原先在等待发送事件时挂起。保留首次失败证据后查明隔离测试缺少 `isTauri`，提交已提前结束。补入 Desktop 环境并让测试同时观察发送事件与提交返回；52 项提交回归通过。随后全量 `npm test` 共 3480 项、3460 通过、20 跳过、0 失败；`verify:fast` 通过，`ui:check` 为 0 错误、25 警告。[修复前的明确错误](../../../.tmp/output/kk-design-acceptance/20261201-engineering-baseline-114052/home-before-fixture.log) · [全量测试](../../../.tmp/output/kk-design-acceptance/20261201-engineering-baseline-114052/npm-test-after.log)
- 在同一原生开发版进入「开始创作」，本地文件输入实际只列出 PNG、JPEG、WebP、GIF。需求表直接导入仍有缺口。50 张功能卡中 22 项登记了至少一个现存的运行凭据文件，其余 28 项没有登记；尚未逐项完成当前候选的运行验收。[原生文件输入](../../../.tmp/output/kk-design-acceptance/20261201-engineering-baseline-114052/desktop-attachment-entry.json) · [功能卡回查](../../../.tmp/output/kk-design-acceptance/20261201-engineering-baseline-114052/registry-crosscheck.json)

## 2026-12-01 · 窄网页设置分类和通用详情

- 依据同主题的 `JoDyB` 和 `V5y4V`，底栏「设置」先进入分类。390×844 的设置外框为 `x12/y12`、366×744，通用设置的独立滚动区为 `x12/y68`、366×688。语言与主题为 334 宽的单列控件。
- 实测搜索、返回分类、切换主题、四种模型接入入口和 API 返回保留草稿。进行中的凭据事务使用隔离测试数据验证。正式渠道连接与完整设置状态仍待复验。设置分类保留返回工作区入口。
- 通过项已回写 Pen 00 的 FEAT-022。Web 开发版 2.1.41 在本地端口 1462，构建与保存稿均为 SHA-256 `5d9ee32f98eaabe9412d626f6afeed2380f633f30839fac7cf25b6814ab0f5ad`，构建入口 `index-DWIDapp_.js`。同一构建确认首页图片参数图标可见。 [设置分类对照](../../../.tmp/output/kk-design-acceptance/20261201-narrow-web-settings/categories-comparison.png) · [通用设置对照](../../../.tmp/output/kk-design-acceptance/20261201-narrow-web-settings/general-comparison.png) · [开发版回执](../../../.tmp/output/kk-design-acceptance/20261201-narrow-web-settings/preview-identity.json) · [浏览器回归](../../../.tmp/output/kk-design-acceptance/20261201-narrow-web-settings/combined-browser.log)

## 2026-12-01 · 窄网页首页与独立对话输入

- Pen `CkO8I` 的 `oWoKA` 独立滚动，输入 `A9HLwA` 和导航 `I8ehP` 停靠在正文外。旧 Web 开发版在 390×844 把输入放在 `x28/y132`，宽 334。当前深色同视口的输入为 `x12/y624`、366×132，正文底边 y612，四项底栏为 `x12/y768`、366×64。
- 首页在 320、390、678 宽实测正文滚动、灵感填入、模型、图片参数、更多和扩展菜单。独立对话 `p3CB8C` 在 390×844 的正文外框为 `x12/y12`、366×744，输入为 `x28/y608`、334×132，跑通快捷引导填入及返回首页。11 项定向回归通过。开发版 2.1.41 加载 `index-adrhyXFt.js`，SHA-256 `699ec88ddfa56d065ae9cf78ec17925d3ccb4553b79c46f4d77a4a1ee1aaa2c4`。 [首页对照](../../../.tmp/output/kk-design-acceptance/20261201-narrow-web-pen/comparison.png) · [对话对照](../../../.tmp/output/kk-design-acceptance/20261201-narrow-web-pen/chat-comparison.png) · [浏览器回归](../../../.tmp/output/kk-design-acceptance/20261201-narrow-web-pen/browser-final.log)
- 已回写主稿 00 的 FEAT-023「窄网页首页输入停靠已验」与 FEAT-009「窄网页对话输入与外框已验」。灵感卡样例内容、首页发送长按语音及各端全态仍待复核。主稿回读的 SHA-256 为 `fadf60c8d94885e67094dd7ce4e36582019468d1f7672795eaaef3cd408b2e00`，Pencil 重导索引为 626 个组件、51 组功能锚点。

## 2026-12-01 · 独立手机首页和新创作对照复验

- 前批开发预览留在有测试项目的 `/mobile/` 状态，且只确认了入口，漏验输入框和底栏。Pencil MCP 回读 `PVSH3/s2cFW` 空首页、`U2TkpG/D4TMQ` 新创作及它们实际引用的 `c27Fq7/Lk9QN`。两张浅色画板对应相同的输入停靠结构。 [Pen 首页](../../../.tmp/output/kk-design-acceptance/20261201-home-correction-pen/s2cFW/pencil-1.png) · [Pen 新创作](../../../.tmp/output/kk-design-acceptance/20261201-home-correction-pen/D4TMQ/pencil-1.png)
- 390×844 的同状态网页实测页头 x16/y52，输入框 x16/y572、358×152，底栏 x16/y744、高 64。首页导航宽 282，右侧圆形新建直径 64，中间间隔 12。新创作的四项导航占满 358 宽，新建仍可从左上菜单进入。底色、面板、选中态和边框通过 Mobile Token 编译校验与 Pen 同源。 [浏览器测量](../../../.tmp/output/kk-design-acceptance/20261201-home-correction-bounds.log)
- 入口、模型选择、扩展、参数切换和输入展开在复验中真实操作。点击发送仍按草稿和连接状态开关，长按语音使用隔离的浏览器识别测试，另验证上传文件原件和刷新后草稿保留。手机网页归属四个相关测试文件的 46 项回归全过，已知旧画布任务用例另列。移动端 436 项单测、静态检查和类型检查通过。 [浏览器回归](../../../.tmp/output/kk-design-acceptance/20261201-home-correction-browser-final.log)
- 00 的首页证据已更正并补新创作画板索引。Pen SHA-256 为 `792ebf88db7ce3d14c7c7052c0ff2d74dbdf721b58f862b7cbb5a8e1b5afc509`。1437 与 1438 均返回校验相同的手机构建，1438 空首页使用独立浏览器存储。 [预览资源摘要](../../../.tmp/output/kk-design-acceptance/20261201-home-correction-preview.json)

## 2026-12-01 · 04 项目与素材

| 04 画板 | 实际入口与验证 |
| --- | --- |
| 首页 `BdD4P/otRJ7/CkO8I/PVSH3` | Web 确认最近项目通过真实 ID 打开，筛选空态和 390 宽单列正常。窄窗创作扩展的父菜单与子菜单分别预留空间。手机首页通过「查看全部项目」到项目库。 |
| 项目库 `pOZYF/Qr9wD` | 同四个已保存项目在 1920、1440、1099、768、390 宽分别为 4、4、3、2、1 列，顺序与 ID 保持。窄窗打开创作，宽屏用全局搜索键盘定位并刷新复读。卡片绑定当前 Pen 母版 `opwLH`。 |
| 手机项目 `Jy3B7/F0dHRm` | 独立手机网页 390 宽项目卡 171×231，列表新建、排序、筛选与重命名入口已点通。详情用 64 高动作行，分组、消息、提案、项目包导出后预检并独立恢复、独立副本、继续创作已点通。 |
| 手机资产 `ND884` | 单行范围切换及筛选管理，空态图片导入、收藏、详情与刷新复读，另核对生成历史与创作库入口。桌面整页与详情沿用本页下方 Windows 证据。 |
| 手机创作库 `pkqQ5` | 新建、保存、详情查看、按分类筛选、导出为文件、文件预检后导入为独立条目，刷新可读。 |
| 搜索 `T678y/hj2Qz` | Web 核对空态、项目筛选与键盘定位。独立手机网页搜索框 358 宽，搜索素材后打开详情、返回保留查询，另外定位项目和创作库。 |

已用本地 Pencil MCP 写回主稿的 00（FEAT-023、015、014、029 和 UI-SEARCH），重建 625 个组件、51 组功能索引。Pen 磁盘 SHA-256 为 `64d7bca210d59bc6c1487aa40dd7bb3db4d8ce2d1ff63e5598b512c419a3d750`。Web 和手机网页使用隔离浏览器存储和测试数据。开发预览从 `main` `7852cf15` 和当前工作目录构建，1437 返回的桌面 JS、CSS 和手机 JS 已逐字节比对。侧边保留的是「项目与素材验收示例」。实体移动设备、永久删除及完整标签编辑仍待单独验证。 [网页回归](../../../.tmp/output/kk-design-acceptance/20261201-project-browser-suite-final.log) · [手机生产构建回归](../../../.tmp/output/kk-design-acceptance/20261201-project-mobile-production.log) · [预览资源摘要](../../../.tmp/output/kk-design-acceptance/20261201-project-preview-hashes.json)

首页与目录浏览器 32/32 通过，手机联合生产构建 26/27 通过。剩余回归仍在已转入单列会话的 `/mobile/canvas/:id` 查找旧的「任务列表」。桌面仓单测 3456 通过、20 跳过，独立手机客户端单测 436 通过。构建、移动端 TypeScript、`ui:check`、`verify:fast` 与版本单源检查均通过。

### 内置 Agent 与对外 MCP 同项目

- 私有 Windows 桌面启动随包 Agent，验收项目使用隔离数据目录和已登录的本机 Codex 账号。首次隔离启动缺少 Codex home 目录，补齐目录后启动成功。真实回合调用 `canvas_get_state`，在界面审批一项新增文本卡操作，再由 `canvas_apply_ops` 返回 `applied: 1`。工具回执及原生持久化中的项目 ID 与卡片 ID 一致。
- 独立 MCP SDK 通过桌面设置的临时授权接入真实 HTTP `/mcp`，用 `canvas_get_state` 取得同一项目和卡片 ID。只读目录包含画布状态、选区和快照导出。写入请求被拒绝，项目内容保持原数目。桌面撤销授权后，旧凭据请求得到 401。关闭原生程序并在新 WebView2 profile 重开同一数据目录，验证同一项目的文本卡仍在。
- 当前证据覆盖内置 Agent 写入和外部 MCP 读取、写入边界及撤销。可撤销外部写入授权、其他客户端和真实模型生成归档另行验收。原生候选 SHA-256 为 `0ed2cdd85e3fc5db71fcb5e0d2b14b3fbd8cf4e06977b641e893d09b57e117a7`。 [Windows 同项目收据](../../../.tmp/output/kk-design-acceptance/20261201-project-agent-mcp/run-1comK8/receipt.json) · [原生项目库](../../../.tmp/output/kk-design-acceptance/20261201-project-agent-mcp/run-1comK8/01-native-project-library.png)

## 2026-12-01 · 素材与资产管理整页

- 04 `GAWUg` 是完整页面，03 `j7FfuS` 是业务组件样例。移除整页的 900×696 限制。隔离 Windows 1440×1000 核对整页坐标 72/52、宽高 1356×936。列表行高 64、缩略图 40，网格封面高 144，单选详情栏宽 288、预览高 156。04 `v0mRrz` 和 05 `r17n3/cSlCm/vNMcu` 修复丢失的 03 `q4eiN` 引用和误隐藏的结果实例。00 FEAT-014 已回填，索引覆盖 625 个组件、51 组功能。Pen SHA-256 `4413bf9f4801d52b70310cc3f068b9c87e150c1f69ca768afdae87d908a206aa`。
- 从画布资源管理展开整页、返回面板及从搜索页脚进入都已实点。单击打开原件详情，切换列表／网格保留选中和查询，支持显式多选、全选当前结果、取消确认、批量移入回收站与还原。隔离 Windows 重启后核对回收站记录、批量还原及原件哈希。 [Windows 收据](../../../.tmp/output/kk-design-acceptance/20261201-assets-native-evidence/run-5iWdZM/receipt.json) · [整页](../../../.tmp/output/kk-design-acceptance/20261201-assets-native-evidence/run-5iWdZM/01-grid.png) · [原件详情](../../../.tmp/output/kk-design-acceptance/20261201-assets-native-evidence/run-5iWdZM/02-detail.png) · [Pen 选中样稿](../../../.tmp/output/kk-design-acceptance/20261201-asset-workspace-pen-final/pencil-1.png)
- 定向浏览器 12/12，包括 390 宽浅色触控、大库分页、损坏原件重试和删除确认对焦。单测 3456 通过、20 跳过、0 失败。`ui:check` 与 `verify:fast` 通过。独立手机资产页 `ND884` 和永久删除引用检查仍待完成。 [浏览器输出](../../../.tmp/output/kk-design-acceptance/20261201-assets-web.log) · [单测输出](../../../.tmp/output/kk-design-acceptance/20261201-assets-unit-final.log)
- 广跑 `audit-safety` 时，受保护历史聊天及 1920／390 的未开放聊天入口三项停在旧入口定位。资产回收用例已换到现有入口并复验，三项聊天回归留待聊天页面验收。
- 候选取自 `main` `7852cf15` 和当前工作目录。原生 SHA-256 `0ed2cdd85e3fc5db71fcb5e0d2b14b3fbd8cf4e06977b641e893d09b57e117a7`。侧边 1436 保留测试项目及选中原件，HTTP 与实际页面匹配 `index-BRXKyKlp.js` SHA-256 `6631798cc1aa3f9cadeae2ae0f970b26f1bd92e2c10ac0fd630149a2be1c3744`、`index-BTLCnB07.css` SHA-256 `8c02550966fe61c54eb917915dbbd339d9abea6d9c576afe1359fec3dd136296`。

## 2026-12-01 · 画布文件原件闭环

- 本地 Pencil MCP 先明确菜单 `qlBDZ` 支持的类型，再对照 03 `tbZIJ/xKrgi` 实现 280×160 本体、52 高选中工具栏及空态、读取、失败重试。05 `R9TARV` 和 00 FEAT-001 写回逐项实测。当前 Pen SHA-256 `650398ab3e9aba807f5f35642d5aa045dc30f6cfa3d711b994f09260f8905240`，导出索引 625 个组件、51 组功能。
- 支持 PDF 和 UTF-8 TXT、MD、CSV，上限 32 MiB。以原件哈希归档，卡片只保存文件名和引用。测试打开纯文本、错误重试、下载原件、存入项目库和保留现有 Agent 草稿。删除卡片后撤销，重开项目再次打开原件。浏览器 PDF 入口和下载已核对，PDF 阅读器实显与 Companion 实机尚待验收。
- 隔离 Windows 1440×1000 使用真实文件选择器和原生仓归档、打开及存为资产。删除再撤销，终止进程后在新 WebView2 profile 重开同一数据目录，下载的 SHA-256 与原件一致。Rust 项目包实测 PDF 导出、恢复、回读，并拒绝以生成结果写入 PDF。 [Windows 收据](../../../.tmp/output/kk-design-acceptance/20261201-canvas-file-native-evidence/run-oVcbVo/receipt.json) · [重开截图](../../../.tmp/output/kk-design-acceptance/20261201-canvas-file-native-evidence/run-oVcbVo/02-restored.png)
- 浏览器 27/27，包含 390 宽浅色、50% 缩放的文件按钮触控与原件字节。`npm test` 3456 通过、20 跳过、0 失败。`verify:fast`、`ui:check`、`local-service:test` 通过。 [浏览器回归](../../../.tmp/output/kk-design-acceptance/20261201-canvas-file-web.log) · [单测输出](../../../.tmp/output/kk-design-acceptance/20261201-canvas-file-unit-final.log)
- 构建基于本地 `main` `7852cf15` 和当前工作目录。原生 SHA-256 为 `390e10582ea7be663ef1915b412ea6f17b0f21dcac2ad9bd4b1db985fae16d1f`。开发预览 1435 实际响应与构建相符，`index-DdZ5iQBi.js` 的 SHA-256 为 `91b4d88f9100667202ebc47f08964df43e9a683310ddde9a8da5cb5a8b357048`，`index-D8IJv-FH.css` 为 `18a78be320b3943c4f43c26e9398a81abc144639be14edff8815485e21177e34`。侧边浏览器实点上传和打开测试文件，已保留选中的卡片和三个操作。

## 2026-12-01 · 手机图片编辑整页与文件节点设计

- 04 `YRto8` 的手机编辑页接入图片预览，复用 03 `ucjWp` 的工具组合和 05 的现有编辑能力。390×926 浅色、320×568 深色均验证原图和尺寸、裁剪与副本下载、重绘／增强／拆分／扩图入口、未生成结果时的对比禁用态，以及从扩图进入模型设置。原图副本字节与上传原件相同，裁剪产生独立结果。 [390 浅色](../../../.tmp/output/kk-design-acceptance/20261201-mobile-image-editor-delivery/image-edit-手机-390-从原图进入六项编辑工具并另存裁剪副本/mobile-image-editor.png) · [320 深色](../../../.tmp/output/kk-design-acceptance/20261201-mobile-image-editor-delivery/image-edit-手机-320-从原图进入六项编辑工具并另存裁剪副本/mobile-image-editor.png)
- 03 `tbZIJ/xKrgi` 描述已载入、空态、读取和失败。05 `R9TARV` 记录上传、打开、重试、移除和撤销，复用 03 状态。00 FEAT-001/035 已按 03／04／05 实际落位重索引，保存后 625 个组件、51 组功能，Pen SHA-256 `1958614f580255ce6c828b5ba5ae2039b30c9b27d0eebdf3f32096cc62128bb1`。文件功能待接。现有素材仓只接收图片、视频和音频，文件需验证原件归档、项目恢复及操作闭环。
- 10/10 定向浏览器回归通过，覆盖手机整页、手动宫格、桌面模式与 JPEG 原件预览、画布整页及窄窗。按当前用户入口双击图片更新旧回归定位，同时保留工具栏位置和 JPEG 字节断言。生产构建、`ui:check` 与 `verify:fast` 通过。 [浏览器回归](../../../.tmp/output/kk-design-acceptance/20261201-mobile-image-editor-delivery.log)
- 同一开发构建通过私有 Windows 桌面的 1440×1000 画布复验。侧边 1434 实点双击原图、手机编辑、1:1 裁剪和副本入口。真实模型执行、已有生成结果的手机对比和独立移动端尚未验收。原生程序 SHA-256 `a697bb5f5cb868c9c56560d136f19d493e3179b3fb84e158624de5de45fa3276`。HTTP `index-BTFxzJ_s.js` 为 `694e28d81be21748f3643b45aebc1e8b44729b91d38026198472199d6ef436f6`，`index-CpOwJ1xS.css` 为 `033af89c6639ecce6e8a1040f21c10458c447e19fe784a92f92c678bc72eb9ef`。基于本地 `main` `7852cf15` 和当前工作目录。 [Windows 收据](../../../.tmp/output/kk-design-acceptance/20261201-canvas-full-native-evidence/run-mnaZyG/receipt.json)

## 2026-12-01 · 04 创作工作台整页

- 本地 Pencil MCP 比对 04 `H4PEvk/RaSpm`。原生 1440×1000 复核顶栏 52、侧栏 72、协同对话 472×916、底部工具 288×52。去掉旧的画布外框，首张图片上传扩宽后保持中心，空闲节点输入 652×156 并留 12 的间隔。50% 下图片工具按卡宽收窄、可横向滚动，并避开图片正文和协同对话。使用本地验收素材组装单图和四节点三连线的工作台。 [单图](../../../.tmp/output/kk-design-acceptance/20261201-canvas-full-native-evidence/run-5takkc/01-selected-image.png) · [多节点](../../../.tmp/output/kk-design-acceptance/20261201-canvas-full-native-evidence/run-5takkc/02-connected-graph.png)
- 03 `C5yCOp/VEpGo` 对话空态保留三条创作引导。移除首屏固定调研卡和参考图表单，调研模板从 `/visual-research` 加入现有草稿。03 `A69JRv/YxbPZ` 统一本地文件、画布归档引用和按条件显示的参考图替换。已有用户设置、任务进度和失败状态按实际情况显示。
- 原生在私有 Windows 桌面和隔离数据目录实点上传、引用归档、打开替换、连线、适应视图与缩放。侧边浏览器保留 `http://127.0.0.1:1434/?preview=canvas-04` 并复核实际入口。后续截图中隔离的 Codex app-server 退出，真实 Agent 回合及 Pen 的已执行会话样稿仍待验证。 [原生收据](../../../.tmp/output/kk-design-acceptance/20261201-canvas-full-native-evidence/run-5takkc/receipt.json)
- 浏览器 22/22，覆盖整页、320／390 窄窗、短窗口滚动、媒体上传、连接、归档恢复和参考图替换。Agent 与图片服务回归使用测试端点。生产格式构建、`ui:check`、`verify:fast` 与 `version:check` 通过。 [回归输出](../../../.tmp/output/kk-design-acceptance/20261201-canvas-full-delivery-e2e.log)
- 验收开发构建取自本地 `main` 的 `7852cf15c3a0acbb63ca65873e48928f4f3817f0` 与当前工作目录。原生程序 SHA-256 `cb5701ab779cffba5d9901c60d865c80480a5080dac0df1ec4eb6af7c90287df`。实际 HTTP `index-CaJ_3eGM.js` 为 `beecbab9ab78547a754983fccb93bb5f52941c01fb6a4e726feb626bfa9f2a18`，`index-CF5o1CND.css` 为 `301786c7590742988c2a4b3b0fe6f6ff15903c8f346b1a33ddb23e5e73b07126`。
- 已更新原 Pen 00 的 FEAT-001/027 记录，原稿 SHA-256 `696425773be9fe36734e9957e66d523bf2d5be3692a15f8d066c129008069303`，624 个组件、51 组索引均按保存后回读。文件节点、手机图片编辑、其余页面族、真实 Agent 流程和正式发布继续沿计划验收。

## 2026-12-01 · 04 创作画布窄窗整页

- Pen 04 新增 `ZhsU5`（390×844），复用 03 的 `fyLo3/l6JR4/cmpf_2h/FpWkg/Lk9QN`。00 FEAT-001 从 04 索引可达，并记录 320／390 实测边界。保存后原稿 SHA-256 为 `c8e24a2394d0de8f8f1cc6cc313f2b2fd0c7f3ac8642c454d36761ab55404d3c`，624 个索引组件的内容一致。 [Pen 样板](../../../.tmp/output/kk-design-acceptance/20261201-compact-workspace-design/pencil-1.png)
- 旧构建在 320×568 与 390×844 两种尺寸均复现选中卡片被输入区遮挡，输入到底部工具栏有 84 px 空隙。改后两种尺寸选中与 50% 缩放时卡片和输入同屏，输入区距工具栏 16 px，底部导航在工具栏下方。320 短窗输入区内部可滚动。专用按钮触屏操作以及从导航切换对话后草稿保留均通过。
- 31 项浏览器定向回归通过，覆盖默认工作台、桌面卡片跟随、窄窗布局、上传、图片工具栏及长短屏导航。侧边浏览器绑定同一开发预览 1434。在新 URL 的文档里复核实际脚本，390 及 320 实测未遮挡、间距 16；从对话回原测试项目确认草稿保留。 [浏览器截图](../../../.tmp/output/kk-design-acceptance/20261201-compact-workspace-final/)
- 1434 实际开发构建入口为 `index-myavZRB-.js`，SHA-256 `41e3f06ce5dbe98aef80bb79ab01ff3da6094ab1fa9841cccafb65353b59df26`，CSS `index-ujeR9WqC.css` 为 `74e6c05e945691ba8b70da3552352e87428e4aef5c39b847f73709cf54a88040`。生产格式构建、`pen:check`、`ui:check`、`verify:fast` 通过。原生整页、实体触控、文件节点和原位图片编辑另验。


## 2026-12-01 · 04 创作画布桌面输入定位

- 原稿通过本地 Pencil MCP 复核 04 `H4PEvk/RaSpm` 及 03 `cmpf_1/cmpf_2h`。桌面输入宽 652，和所选卡片水平居中，正常下方间隔 12。旧构建回归实测中心偏差 327、垂直间隔 386。桌面复用屏幕层输入框，按卡片视觉边界定位。输入框内容溢出时在剩余空间内滚动，320／390 宽保留窄屏可操作区。
- 1440×1000 折叠导航的 Web 对照中实际拖动卡片，50／100／200% 缩放时面板仍为 652、文字区高 80。切到窄窗再切回，原节点草稿保留。1280×720 的短窗口用例验证间隔 12、避开底栏、内容可滚动。侧边浏览器实测同一测试项目刷新后重读草稿，100% 与 50% 间隔均为 12，卡片宽从 320 变为 160。
- 原稿写入仅修改 00 FEAT-001 的运行边界文字。保存后的实际文件 SHA-256 为 `ade04592cc8a6605f170475277b3d7308b55a0854821f244cc889819b792e9d0`。保存同时纳入编辑器已有差异，已保留写前原稿备份。重新读取的 624 项组件和 51 组功能索引内容不变，04 两张目标原稿截图保存前后哈希一致。当前仍待验原生整页同态、窄窗样板、文件节点、原位编辑及其他页面族。
- 浏览器回归 22/22，包含图像与视频上传热区、窄屏工具栏操作及多节点连线。生产格式构建、定向 ESLint、`ui:check`、`verify:fast` 与 `version:check` 通过。 [原稿截图](../../../.tmp/output/kk-design-acceptance/20261201-workspace-source/) · [浏览器证据](../../../.tmp/output/kk-design-acceptance/20261201-workspace-development-verified/)
- 1434 开发构建绑定本地 `main` 基线 `7852cf15` 和当时的工作目录改动。实际 HTTP 入口 JS `index-CzhhEkOC.js` 指纹为 `e117ee58bc707f6f9553bcfe04802ee15c477052cf1080118ec8b93b4e135360`，CSS `index-ujeR9WqC.css` 为 `74e6c05e945691ba8b70da3552352e87428e4aef5c39b847f73709cf54a88040`。
- 正式版与开发版规则已更新。远端最高可见标签为 `v2.1.42`，本地既有 Windows 安装记录是 2.1.89 构建，当前 Web 构建元数据是 2.1.86。正式发布记录尚需核对，版本元数据待其确认后按计划统一顺延。


## 2026-12-01 · 浏览器逐页复核与画布窄窗修复

侧边浏览器先用 1423 重现旧构建，入口资源 `index-DJAqQYF3.js`。新版从同一主线工作区构建到独立目录，在 1433 使用独立浏览器站点数据。当前候选资源 `index-Dk7xml52.js`（SHA-256 `bd29e0a06f461fa402b40ab15cc0eecc6c554918c9b99caad4c39b236b354825`）与 `index-B4sWKl_W.css`（SHA-256 `ff62e4b2bacf578f338f9e901478dc630fff3f8ae5ef30bdbf8f52246e45636f`）均用 HTTP 响应复核。完整 Pen 基线见上一节，当前编辑器 03 的上传按钮为 40 高，01 约定移动触控热区至少 44。

| 范围 | 浏览器所见 | 仍待验收 |
| --- | --- | --- |
| 创作画布 | 从项目库创建测试项目、新建图片卡、显示上传，能返回首页再进同项目。 | 04 的默认与多节点场景逐项对图，补窄窗完整布局、文件节点及手机图片编辑。 |
| 对话与会话 | 打开记录并看到单会话；新建对话说明当前多会话隔离待接。 | 多会话隔离、引用与附件全态、真实 Agent 修改后重读。 |
| 项目与素材 | 首页、精选技能、本地与共享项目、回收站、搜索命中实际项目。搜索页脚与画布工具栏都能打开资产管理；可切网格、资产与垃圾箱。 | 全量组件尺寸及实际详情、多选、导出和恢复链路。 |
| 任务与执行 | 从画布摘要进入任务工作台，逐项点击 Queue、Prompt、Generate、Review、Plan。 | 真实任务、审批、错误、取消、恢复及产物归档。 |
| 设置与连接 | 首次连接 API 和 CLI 可达；已点通 11 个设置栏目及模型接入的 API、CLI、本地模型和账号授权。 | 浏览器明确提示 OAuth 自动回调待接，本地安装需桌面。真实 API、CLI 与模型执行分开验。 |
| 扩展与能力 | 技能、模板、插件、MCP 和协作伙伴均可达。 | 实际授权及执行、安装与故障状态、KVIS 算子与交付。 |

- 窄窗用例由旧构建 5/13 提升至候选 13/13。共享上传槽保持 Pen 的 40 设计单位，粗指针用独立 44 px 屏幕命中区。320/390、50% 缩放下从扩展区实际触屏打开文件选择并上传。深浅色用真实触屏手势横滑图片工具栏，验证画布位置不动、更多与预览可用且原图位置保留。[窄窗截图与证据](../../../.tmp/output/kk-design-acceptance/20261201-narrow-audit-retest/)
- `verify:fast`、`ui:check`、定向 ESLint、隔离前端构建通过。侧边候选复走六组入口，是页面可达性证据。04 整页视觉与真实业务状态仍按计划逐项验收。
- MCP 审查确认外部产品 HTTP 当前仅提供可撤销的项目只读授权。内置 Agent 可用工具由现有宿主分派。定向工具、配置和协议测试 56/56，Agent 后端 218 通过、2 跳过。当前候选的真实外部 Agent 写入、模型调用和安装版验证仍待执行。


## 2026-12-01 · 目标重排与首批原稿核验

执行顺序见 [plan.md](plan.md)。基线代码为 main `7852cf15c3a0acbb63ca65873e48928f4f3817f0`，本地 Web 1423 的 `index-DJAqQYF3.js` SHA-256 为 `9c6e42827ba7c6eaee5f815800817696b901ee5ae9e67c2b3654615ec7e7a3fe`。此次 Pen 已保存未提交，SHA-256 为 `ee7ee4eab7eb8c13856aac65a6ba254d5a7e1cf31780f8aac25b21bcd7efd76f`。

- Pencil MCP 复读 00 六条主线及 04 实际分组。功能索引 51 组、153 行，保留原组件清单及顺序。素材详情母版 `j7FfuS` 归到 03「资产浏览、选择与管理」。04 `v0mRrz` 内由实例 `J56W7W` 承接。05 的原引用仍指同一组件。00 FEAT-014 两条索引已同步，04 展位改前改后渲染截图哈希一致。[04 归位前](../../../.tmp/output/kk-design-acceptance/20261201-asset-source-before/pencil-1.png) · [04 归位后](../../../.tmp/output/kk-design-acceptance/20261201-asset-source-after/pencil-1.png)
- 搜索结果列表母版 `oeZK7` 归到 03「查询结果组件」。04 `T678y` 由 `QMQEQ` 引用，05 `tIfdJ` 保留桌面浮层与对话并排场景。00 SEARCH 的三个索引行已改正，04 归位前后渲染截图哈希一致。[04 归位前](../../../.tmp/output/kk-design-acceptance/20261201-search-source-before/pencil-1.png) · [04 归位后](../../../.tmp/output/kk-design-acceptance/20261201-search-source-after/pencil-1.png)
- 03／04／05 七处积分示例采用 `$kk-on-button`，00 FEAT-018 注明设计修正与运行验收边界。主按钮 Token 与现有运行时 34 项颜色及尺寸映射通过 `pen:check`。各批 Pen 写入均有备份。全稿颜色和样板实例仍需逐类复核。
- 独立浏览器复测主线产物的画布窄窗用例，5 通过、8 失败。4 项是 320／390、50% 缩放下图片与视频上传按钮未达用例记录的 32px 视觉高度，按钮中心仍命中。03 母版的未缩放高度为 40。另 4 项的图片工具栏能显示「更多」，横向滚动实际为 `auto`，旧断言期待 `visible`。纳入 04 窄窗与 05 触控阶段，按实际尺寸和可完成操作复核。[失败现场](../../../.tmp/output/kk-design-acceptance/20261201-canvas-width-baseline/)
- 当前只看到 main 与协调台账树。源代码树中 `docs` 约 69.38 MiB，`public` 25.85 MiB，`design` 19.00 MiB，`src` 6.35 MiB。统计来自当前 HEAD 的追踪 blob 字节。无复制目录扫描显示 `.tmp/output` 45.43 GiB、`src-tauri/target` 12.87 GiB、`node_modules` 0.59 GiB、`dist` 0.06 GiB、`user-data` 0.15 GiB。后续按构建归属、验收证据和使用状态核查回收对象。


## 2026-11-30 · Pen 到本地软件复核

本轮按 Pen 原稿实现并验收五组交互。生产网页基于当前工作目录，使用独立数据和真实点击。Windows WebView2 使用开发版外壳和隔离数据目录，独立验证桌面入口及记忆文件。00 的 UI-04、UI-07、UI-09、UI-10、UI-11 已回写局部结果。记录保留了复核前后的 Pen 哈希、运行入口及截图位置。[本轮回执](../../../.tmp/output/2026-11-30-pen-runtime-parity/receipt.json)

| 模块 | 已核验 | 仍待核验 |
| --- | --- | --- |
| UI-09 扩展 | 模板同四项在 1920、1440、1099、768、390 宽按 2、2、3、2、1 列排列，拉宽回两列。技能列表按 3、3、2、1 列，390 宽正文和操作完整显示。 | Pen 的六张精选目录和扩展全态。本地技能列表取实际安装数据。 |
| UI-07 项目库 | 四个项目缩放时保持原顺序，按 4、3、2、1 列排列。页面只有一个新建项目、一个新建文件夹和一个导入项目入口。浏览器上传、刷新和下载原字节通过，桌面导入菜单三项可点。 | 实际选择本地项目目录或 MiniMax 工程包完成导入。 |
| UI-04 画布与对比 | 图片空卡恢复点击命中。框选、空白清选、多卡拖动、右键回焦、剪线、缩放到 400% 及快捷键隔离通过。图片滑块无边框、55% 底色，图标、文字全显，两端对称。 | 生成编辑专用页与全套工具状态。 |
| UI-10 任务 | 浏览器点通任务摘要、画布批次、工作台。筛选、搜索和所选任务继承，未知结果无法普通重试。桌面空队列能打开批次和工作台。 | 真实服务回执查询、审批和输出对比。 |
| UI-11 新建记忆 | 1440 和 390 宽网页点选项目范围和类型，保存后刷新可重读，同范围拒绝重复。桌面写入隔离目录的用户记忆文件。 | 搜索和四类筛选，与共享文件和跨设备的完整状态。 |

生产网页定向交互回归 27/27。390 宽包含浏览器模拟触控的图片对比和剪线。公开网页、实体手机与安装版此次未验收，整组仍为 0/13。当前 UI 标准检查剩余既有 `UiIcon.tsx` 351 行超限，Token 范围检查无回归。[浏览器用例结果](../../../.tmp/output/2026-11-30-pen-runtime-parity/browser-results.json) · [Pen 00 截图](../../../.tmp/output/2026-11-30-pen-runtime-parity/pen/GLogT.png)

独立 Expo 手机网页也已接入组合构建。浏览器验收 7/7，包含手机访客入口、真实新建项目及复读、导入项目包预检入口、创作库共享操作面板和任务空态。项目库去掉底栏重复的新建按钮，创作库合并三个打开同一面板的入口。独立手机记忆仍因缺少本机存储与检索适配而禁用，手机任务工作台全态和模板目录仍待对应。手机类型检查和 436 项单测通过。[独立手机网页验收](../../../.tmp/output/2026-11-30-pen-runtime-parity/expo-results.json) · [手机项目库截图](../../../.tmp/output/2026-11-30-pen-runtime-parity/screens/expo-projects-390.png)

2026-11-30 cursor-pen-ui：资产软删/还原接 `localStorage` 持久索引 + Pen `ijHrh` 确认弹窗；永久删除因引用检查未完成保持禁用并说明原因。`q4eiN`/`AjVj5`/`QdLdX`/`ufoNk` 已绑 `data-pencil-node`；残余 Figma `data-node-id` 已清。设置渠道分段导航不再误绑 `S0tP2`。`verify:fast` / `ui:check` 绿；浏览器 `asset-workspace-panel` 3/3 + 垃圾箱软删/还原 1/1 通过。00 `UI-08` 已诚实回写。证据：`.tmp/output/2026-11-30-pen-ui-inventory/truth-table.md`。整模块 13 族仍非全绿。

2026-11-30 分支收口接手后，修复两张图片同时加入旧对话时的草稿更新、批量生成卡片相互遮挡，以及旧名桌面程序仍在运行时的安装保护。定向回归已记录，完整验证按提交 SHA 单独保存。13 组界面验收仍继续沿用上方任务和原 Pen 00 的逐项状态。本地分支整理证据位于 `.tmp/output/branch-consolidation-20261130-135631/`。

2026-11-30 当前有界批次：04 Web外壳、窄窗首页与共享四项底栏已完成下述局部验收。用户在分支整理聊天授权当前批次完成后正式交接，随后不再启动下一批。原Pen主稿仍为D:/KK Design/design/kk-design.pen，仅经本地已登录Pencil MCP读取/保存。

Web删除原生Windows顶栏，宽屏外壳按ifoEJ上下12留白、72侧栏；1440×1000实测首页1356×976，灵感卡299×238=176封面+62底栏。旧16:10封面拉高已修复。原稿H7vVEz/zogas父高224低于原子卡238，已只修正父高238，不改变子卡与内容。窄窗按P3hwq布局：390×844主区366×744、12外距/16内距/24段距、24/36左标题和14/20说明；无附件默认输入334×132、长草稿自然增高；单列334×312卡（176+136）。Lk9QN共享四项底栏366×64、52命中、20图标与11/16标签，按宽度适配鼠标窄窗；首页/对话/项目库/设置真实入口、键盘选中、返回和草稿保留已核验，未触发生成。侧边浏览器已载入/assets/index-D7c8H9Z4.js，视口覆盖已恢复，页面保留供体验。

最新本机日常2.1.89已更新到C:/Users/Administrator/AppData/Local/Programs/KK Design/kk-studio.exe，SHA-256 f0e466e4a1d3a586d9930377c7e03f079ffbbea04fb1641e7bef8beb208ea5be；官方freshness=current，输入摘要4d65b1a201406a85ccf4968c8a767ada189f7b979d08322264726deafaceb091。安装字节与当前构建匹配，配套runtime/licenses校验通过；原快捷方式、8份关键非锁数据和7项其他随包资源原字节保留，回退目录保留。未启动或控制原生桌面窗口，本机体验更新不等于正式发布。

通过：41项Token/设计文档测试、目标ESLint、含TypeScript的生产构建、规则检查（43规则/0违规）、UI/Token/设计检查（0错误，25既有警告）、官方本机构建及安装字节校验。未跑：本批全仓verify、全量E2E、独立审核、原生桌面交互、1099/1920完整矩阵与物理触控。宽屏浏览器保留首连提示（hero额外66高），不冒充正常态318或整页像素验收。13组整模块仍0/13完成，37条旧绑定不据此全部通过；其余卡片、页面和完整六态仍待交接后推进。

证据：.tmp/output/2026-11-30-04-responsive/{source-contract.json,browser-observed.json,build.log,token-unit.log,eslint.log,rules-check.log,ui-check.log,native-build.log,local-install-update.json,installed-verified.json}。当前HEAD 317412015b4d11a42c43fc0cede74dd1cf61aa23，分支feat/TASK-KVIS-PEN-CONVERGE-20261129，现有未提交改动保留，未提交审核或合入main。

以下记录均为更早批次，哈希与状态只对应当时快照。

2026-11-30 13:18（台北）最新实际日常版：已包含下述媒体组和目录组，安装 `C:/Users/Administrator/AppData/Local/Programs/KK Design/kk-studio.exe` 为2.1.89，SHA-256 `7b8bde301e43bd27c844012bb4200e5e50fbe8d32616a9523bec69201826b0d2`；官方freshness=current，输入摘要 `4ac4f0a2278a5d0b33963dc03cc2c9cf9dd2b71e37757722e65ce4d1b09bc046`。安装字节与当前构建一致，4556份runtime、6份licenses一致，原快捷方式、8份关键非锁数据及其他7项随包资源原字节保留，回退文件留存。原Pen00的UI-04/UI-07/UI-09已补记此最新安装结果。证据：`.tmp/output/2026-11-30-catalog-family/local-install-update.json`、`installed-verified.json`。本轮始终只用侧边浏览器，未启动或操作桌面窗口，未合入main或正式发布；以下早期哈希仅为历史快照。

2026-11-30 后续目录组整改：先通过本地 Pencil MCP 核对原Pen `Co2by/KYIPR`共同内容布局及 `Q7wOG/vMJH8`外框，在原04登记对接约束，保持原稿尺寸不变。修正共同根布局，1440×1000生产侧边浏览器实测两页均为1356×936外框、右/下留12、圆角20、40内距，页头1276×64、标题24/36、说明间距4、分隔16、分类44、搜索320×40；项目资源四项各310×52、12间距和胶囊边界。扩展分类命中56/56/56/80×44、总272，选中视觉32。失效根锚点ZxblT/X8uaGU替换为当前原稿Co2by/KYIPR。

实际定位并修复共同根因：窄窗column工具栏中搜索的 `flex-basis:320px`由宽度变成高度；390×600原MCP搜索320高、工具栏356，修复后搜索40、工具栏76；项目搜索也保持40，均无页面横溢。分类各自查询保留、项目Home键选择聚焦、扩展ArrowRight切换插件/MCP、教程Esc关闭并回到查看教程按钮通过。最后实际页面加载 `/assets/index-DeEgB67D.js`，临时视口覆盖已重置。原00已按UI-07与UI-09分别逐项标注；项目封面卡、技能卡内部三行、全部目录与全六态尚未验收。证据：`.tmp/output/2026-11-30-catalog-family/source-contract.json`、`browser-observed.json`。本批40项Token文档测试、目标ESLint、含TypeScript的构建与UI/Token门禁通过，设计lint仍25项既有警告；未重复全仓verify。

2026-11-30 13:00（台北）整组媒体整改：仅经本地已登录 Pencil MCP 回读与保存原 `D:/KK Design/design/kk-design.pen`。先在03原母版补充屏幕控件与运行卡边界关系、05 `q7iTs`登记实际边界排布约束，再修改共享几何、卡片、工具栏与真实交互。图片/视频/音频/文本世界边界分别520×254、460×252、320×140、280×184，媒体本体分别520×220、460×220、320×112、280×156；空媒体320×208。原件元数据、手动尺寸和现有工作流插件保留。屏幕工具栏按原 `VOoAb/lvNhX/KALHg/VSXbD`统一484/363/275/186×52，44按钮、4内距、2间距，覆盖旧590壳、380方卡与选中额外预留。

实际核验全在侧边浏览器：生产入口加载 `/assets/index-uGkJ4VWq.js`，视频真实webm上传后5.951秒并可工具栏播放/暂停；音频真实wav上传归档后8秒、播放进度与结束正确；刷新保留媒体和草稿。文本直接编辑同步提示词、编辑聚焦、复制原文通过；图片与文本加入当前Agent草稿保留内容，重复图片去重，不自动发送。50/200%卡片随画布缩放而工具栏52与输入652/字号16保持；390×600输入358、工具栏自身横滚、页面无横溢。最终新增卡避让五张已有卡后，100%缩放不变且自动平移到可见区域；本轮额外测试卡已移除，临时视口覆盖已重置。证据：`.tmp/output/2026-11-30-media-family/source-contract.json`、`browser-observed.json`。

相关67项单测、目标ESLint、TypeScript及生产构建通过；映射更新后再跑 `ui:check` 为0错误/25项既有设计警告。新纯域测试覆盖实际边界排布、不相交、手动尺寸及锁定位置。原00 `z0Ad0`已分别标注图片、视频、音频、文本、共享排布及安装更新，原父容器随记录自然增高，未创建新主稿。组件映射保留LOCAL_PENDING，不把局部验收提升为全六态。未重复全仓verify、未执行付费生成或桌面交互。

本机日常安装版已实际更新：`C:/Users/Administrator/AppData/Local/Programs/KK Design/kk-studio.exe`，2.1.89，SHA-256 `b5898bb8b3a5ac2f89a5d13d40caaef948e9fc683e84f4b5bac595e7131a6327`。官方构建freshness=current，输入摘要 `d34ff37941dc55c1f8c714d706c187d0be9929a7a60636ae0ddd4640ea33e424`；4556份runtime与6份licenses校验通过，原快捷方式、8份关键非锁数据文件和其他7项随包资源保持原字节，保留回退文件。记录：`.tmp/output/2026-11-30-media-family/local-install-update.json`、`installed-verified.json`。HEAD仍为 `317412015b4d11a42c43fc0cede74dd1cf61aa23`且有未提交改动；本地体验更新未合入main或正式发布，未启动或控制桌面窗口。

仍未完成：文件卡领域与运行接入、图片附件标注、视频剪辑/抽帧/音频分离、音频剪辑/配音、完整A/B对比及六态；未接入动作保持禁用并说明。其他页面族按plan.md的11阶段顺序继续对照，37条历史绑定不因本批局部通过而宣布完成。

以下保留较早批次记录；其中尺寸、哈希和测试数量只对应当时快照。

2026-11-30 12:02（台北）最新本机更新：通过本地已登录 Pencil MCP 仅操作原 `D:/KK Design/design/kk-design.pen`，空图片卡按 `l6JR4` 320×208（本体320×180）落地，上传入口移入卡内，屏幕输入框不再扩展该卡的世界边界。本项尺寸和对应交互已在原00页标注，组件映射仍为LOCAL_PENDING，未把其他媒体或完整六态判为完成。

本批 UI 核验仅在侧边浏览器 `http://127.0.0.1:1423/` 进行：1440×1000下50/100/200%卡片随画布缩放，输入宽652/字号16稳定；390×600输入宽358、草稿保留、无横溢；Tab可到卡内上传；实际本地测试图上传后空态消失、原坐标与草稿保留，刷新仍可恢复；再双击添加仅新增320×208图片空卡，已有图未变。59项相关单测、目标ESLint、含TypeScript的生产构建、UI/Token门禁均通过（设计lint仍有25项既有警告）。记录：`.tmp/output/2026-11-30-empty-image-card/browser-observed.json`、`unit.log`、`build.log`、`ui-check.log`。未重复全仓verify，未做桌面交互核验；其他媒体卡、已载入图片旧590壳与工具栏、拖入及全六态仍待推进。

最新官方构建链freshness=current，输入摘要`52abd4aed81674d9cda5ee50f992ca8133e40c02317c6cac23c1b7b9b4572471`。日常安装目录实际主程序`C:/Users/Administrator/AppData/Local/Programs/KK Design/kk-studio.exe`已替换为当前2.1.89，SHA-256`0bc27d443eec045286d84e81bf90886c829486866ba254e6a26b7778da716da1`；配套runtime与licenses校验通过，原快捷方式及8份关键非锁数据文件字节保留，回退文件留存。没有启动或操作桌面窗口，可从原快捷方式打开体验。记录：`.tmp/output/2026-11-30-empty-image-card/local-install-update.json`。当前HEAD仍为`317412015b4d11a42c43fc0cede74dd1cf61aa23`且有未提交改动；属于本地体验更新，未合入main或正式发布。

以下保留较早批次的历史记录；其中哈希与数量仅对应当时快照。

# 收敛与功能收口验证记录

2026-11-30 日常桌面已完成本地更新：官方启动器构建链生成当前 dirty 源码的 2.1.89，freshness=current。保留桌面原快捷方式及安装目录主程序名 kk-studio.exe，更新新构建字节和配套 Agent/runtime、licenses；原程序、随包文件、快捷方式与关键数据已备份，现有媒体资源保持原字节。这是本机体验更新，未合入 main 或正式发布安装器。

已从原快捷方式启动安装目录实例，数据根仍为 D:/KK Design/user-data。实际加载的 JS/CSS 字节与当前构建一致，首页输入框760×140、文本区64、工具栏44、Noto Sans SC；8份非锁数据文件与启动前备份字节一致，3份运行锁排除读取。未注入夹具或执行生成。证据：.tmp/output/2026-11-30-daily-pen-ui-update/local-install-update.json、installed-runtime-observed-v2.json、installed-home.png。

本轮通过用户下载的本地 Pencil MCP 核对指定主稿 URI 和 fill_container。用户物理 Esc 停止 Windows 界面控制后未继续 Computer Use，也未用旧窗口缓存覆盖 Pen。日常版更新不代表原37绑定、整页六态或全部UI适配完成。以下保留此前记录。

- **Pen 主稿回读核验**：经 Pencil MCP 实时核对 `D:\KK Design\design\kk-design.pen`（LF SHA-256 `0057fcffa03dd560bf5d1095f04ae4474125ce366736ec1fbc119ab0b23f5734`）的 `BdD4P`、`P48e8K`、`n0yZ6`、`BWhZT` 及 `05` 板上 KVIS 节点（`ZGPKi`、`eMdJl`、`M6D0t`、`dQn1L`、`yTP0W`），未新建任何重复 `.pen` 文件。
- **静态与单测门禁**：TypeScript `tsc --noEmit` 0 错误；`ui:check` / `tokens:check` / `design:check` 0 违规；KVIS 全量契约、动态技能选择器、可执行算子、双端 `VisualDNA` 存储回退及多工作树归并单测通过。
- **浏览器与桌面端同步**：运行生产构建、Playwright 页面回归与 Tauri 桌面打包，将桌面端主二进制与构建回执统一为 `kk-design.exe` / `kk-design.build-receipt.json`，同步更新主目录 `D:\KK Design` 与本机安装入口。

## 2026-12-01 单主线 Desktop 与功能复验

基线 `d8a25afa1513`。创作接线 `0b94a4c6a8ea`，壳层和 Desktop 对照 `c65bd90cd472`。Pen SHA-256 前缀 `e6f60f1fa196`。开发版 2.1.43。Windows 私有桌面、隔离数据目录与 WebView2 配置，使用本次构建的前端和测试素材。

- B1：首页 CSV/XLSX 重开并比较原件字节。合成两色成品母图分成两张 48×16 PNG，重试新增 0 张。外部模型的创意质量待验。
- B2：1440×1000 下，顶栏 1440×52，通用设置 816×752，供应商设置 816×784，与 Pen `bxry6`、`gsYD1`、`bZnbY` 对应。实点首页项目选择、画布、主题与菜单，核对默认、悬停、禁用、展开、收起、选中和触屏 44 像素命中区。浏览器 27 项通过。
- FEAT-011：同一 SKILL.md 在 Web 和 Tauri 中真实导入，停用后不能应用，编辑后导出内容与原始 ID 均匹配，应用后重载保留原始草稿和新增指令，Tauri 进程重启后仍保留。用例 `tests/browser/local-skill-lifecycle.spec.ts` 与共享步骤 `tests/helpers/localSkillLifecycle.ts`。验收范围为本地技能。
- FEAT-051：Desktop 原生接口报告更新公钥未配置，设置页发出真实请求，正式发布服务返回 HTTP 200 与 v2.1.40。页面报告该条目无匹配的 Windows 安装包。浏览器用受控响应验证错误处理与旧包过滤。签名升级、回退待正式通道验证。
- FEAT-002/009/012/020/030/031/045：任务回执、上下文隔离、MCP、记忆、编排和反推工具已有局部证据。测试使用受控服务或纯本地路径，当前证据不足以确认真实供应商费用、在线视觉推理或生产级多阶段交付。

## 2026-12-02 连续 A+ 原生成品

在 Windows 私有桌面用隔离目录提交测试蓝瓷杯 PNG 与双行 CSV。复用本机已有 12AI 连接、原凭据引用和网络偏好，在隔离配置中选择供应商实际公布的同步图像模型 gpt-image-2.6-flare。已通过应用正常的外发审批，单次成功任务 project-mx4wu4rc-juzy6amt-task-mx4wu4rd-d1egs6。供应商回传的 PNG 原件为 asset-31430b4e02e75a507db28ee3，1254×1254。桌面按两行 1024×512 的需求比例自动生成 asset-e5bd4d69aa18f1f0e3ddb6bb、asset-b2d90a6ff5516bf666a58db1，各 1254×627。独立读取三份归档原件，逐 RGBA 像素比对上下两半相同。重新启动后仍为一笔成功任务和两个切片节点。首次尝试的另一条连接返回 HTTP 400 余额不足，未取得成品。无供应商账单金额回执。

## 2026-12-02 桌面壳层拆分复验

项目写入、对话草稿、首页生成、导航、收藏、画布命令和弹窗操作分别由 src/app 的控制器负责。私有 Windows 桌面以 1440×1000 重跑首页、创建空白项目、画布、设置、主题切换和模型接入。顶栏 1440×52，通用设置 816×752，接入页 816×784。抽测的菜单、窗口和设置按钮热区均至少 44×44。原生视图、计算样式和六态回执位于 .tmp/output/commercial-20261202/native-views.json。

设计摘要提示的 25 个孤立色彩角色均可按 scripts/design-md/model.mjs 映射到 src 下仍有 var() 引用的 CSS 变量，浅色与深色按主题共享变量名。逐项映射和引用示例保存在 .tmp/output/commercial-20261202/token-usage.json。

App.tsx 从 2005 行降到 131 行。以拆分前提交 c1f8c197 单独构建，恢复相同的样式加载顺序后，壳层拆分本身生成同一份 index-CbQnZA35.css。另在旧构建和候选中复现了 Web 画布提示词按钮已展开、文本区仍停在 80 像素的问题。调整展开态最小高度并给底部控件留出空间，横、竖、方、宽四种画幅分别验证实际输入区增高、剩余空间约束、端口和生成按钮可点击。

## 2026-12-02 九项 Desktop 优先能力核验

在隔离项目、私有 Windows 桌面和 WebView2 配置中核验。B1 基线 c1f8c1971bb1，B2 基线 9d8019a64aec。九项中 FEAT-011 为 REAL，其余八项保持 PARTIAL。

| 功能 | 本轮运行证据 | 仍待核验 |
| --- | --- | --- |
| FEAT-002 图像生成 | 12AI 同步成品、两张逐像素匹配切片、原任务重启恢复 | 其它供应商和异步受理 |
| FEAT-009 对话 | 浏览器覆盖对话原件、草稿与发送。8 MiB 边界用例发现打开引用选择后 Escape 同时关闭父菜单，现由同一套弹层管理焦点 | 真实账号的新回复与完整跨会话验收 |
| FEAT-011 本地技能 | 浏览器重跑导入、编辑、启停、导出、应用与重载，桌面已有进程重启证据 | 在线市场单列 |
| FEAT-012 MCP | Microsoft Learn 公共服务返回 2025-06-18。原生确认后完成 tools/list、tools/call，列出 3 个工具，搜索 WebView2 environment 取得微软文档 | 通用 Agent 自动调用、OAuth 和公网现代协议 |
| FEAT-020 记忆 | 浏览器实测作用域切换、编辑删除恢复与迟到读取保护 | 真账号 Codex 消费和跨应用共享 |
| FEAT-030 编排 | 商业需求表经宿主能力编译，审批后交付真实母图；独立 MCP 调用也已核实 | Agent 自主跨阶段审批、返工与交付 |
| FEAT-031 统一任务 | 使用成功任务回执恢复本地裁切，不重复提交；缺余额的连接保留失败结果 | 供应商逐笔成本与音视频实机 |
| FEAT-045 反推 | 12AI gpt-4.1-mini 从蓝杯母图生成摄影提示词。可编辑图片卡回填 1809 字符，重启逐字相同。已核验只读成品卡和可编辑卡，原件由原生宿主验 SHA 后按手动代理发送 | 多样本质量、未完成流程恢复、真实 Web 供应商和反推后多阶段出图 |
| FEAT-051 更新 | 浏览器覆盖错误提示、安装包平台过滤、签名偏好与显式安装；已有桌面公开版本检查回执 | 已签名 Windows 升级与回滚 |

供应商原始回执、归档图片与像素校验位于 .tmp/output/commercial-20261202/。本批私有桌面结果见 b3-mcp-learn.json、b3-vision-readonly.json、b3-vision.json。视觉原件来自合成蓝杯的验收项目。公网 MCP 查询只发送上述公开检索词。

在后续主线 51ad7c57d813 上重跑此前失败的五项浏览器用例。文本卡拒绝参考图时保留草稿；图片卡重开后保留结果来源，切换 API 能清除旧路由；授权的 SSE 工具重复投递只提交一次；空白名单拒绝发送；Codex 登录身份卡显示并刷新 5 小时额度。前两项通过独立画布编辑器操作，生成结果从实际媒体卡读取，额度从登录身份卡读取。授权名单随初始项目一起持久化，用例等待 IndexedDB 读回活动对话。五项各跑三遍，禁用重试，15 次全部通过。回执位于 .tmp/output/commercial-20261202/renew-b3-repeat-and-all.log。

六份关联浏览器规格合计 39 项全部通过，重试关闭。提交前通过 3491 项单测（20 项跳过）、313 项集成测试与 527 项 Rust 测试（4 项忽略）。verify:fast、ui:check、lint、format:check 全部通过。
