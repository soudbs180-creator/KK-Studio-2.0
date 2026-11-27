# 2026-11-24 Pen 主稿统一、50 FEAT 全景索引与本地视觉同步

- **关联任务**：`TASK-KKD-PEN-UNIFY-20261124`
- **目标文件**：`design/kk-design.pen`、`design/pen-component-index.json`、`scripts/pen-audit/`、`src/styles/tokens.css`、`DESIGN.md`、`src/components/settings/SettingsScopeBar.tsx`、`src/components/ConversationChannelSelector.tsx`、`src/styles/pen-workspace.css`、`docs/FIGMA-SYNC.md`

## 1. 解决的核心问题

1. **改一处忘一处**：移出 `1×1` 隐藏框（`_page_shells_for_04`、`_legacy_icon_size_masters`）与 `04` 页面板私藏母版（`65 → 0`）；将 40 个无引用的重复/历史碎片迁入 `99 · 归档组件（未引用）`；把全稿裸字号（`1620 → 0`）、裸字族（`447 → 0`）、裸圆角（`791 → 0`）收敛为 `$kk-*` 变量。
2. **功能漏画与视觉难统一**：新建 `00 · 功能覆盖与视觉规范总览（50 FEAT 全景索引）`，按四大业务域登记全部 50 个 `FEAT-*`；新增 6 个全语义化组件（设置三层作用域 `gpP98`、图像反推提示词 `KZjuE`、离线本机保护条 `Zxx9F`、Astra 调研助手 `amdIY`、Agent 预算门 `K90Vg`、加载骨架卡 `yMv6D`）并在 `00` 板以实时 `ref` 联展多模态节点与全套设置子面板。
3. **层级模糊、命名混乱与操作繁杂**：
   - 建立深浅双主题五阶表面明度阶梯（`bg` / `input` / `surface` / `card` / `raised`），同步落地 `src/styles/tokens.css` 与 `DESIGN.md`；
   - 全稿 472 个活跃组件 100% 统一为 `Brand / Vendor / Icon / Atom / Block / Shell / Page` 七大前缀（非规范命名 `506 → 0`，重名 `2 → 0`），导出 `design/pen-component-index.json`；
   - 工作台默认收起伴随素材抽屉、保持纯净画布舞台，并在本地落地 `SettingsScopeBar`（显式标注全局/工作空间/本机系统生效范围）与对话栏执行方式语义徽章。

## 2. 审计棘轮前后对比（FACT）

| 指标 | 整改前 | 整改后 |
| --- | ---: | ---: |
| 页面板私藏母版 (`pageBoardComponents`) | 65 | **0** |
| 非规范命名组件 (`offConventionNames`) | 506 | **0** |
| 顶层命名前缀种类 (`prefixCount`) | 100 | **7** |
| 同名冲突组件 (`duplicateNames`) | 2 | **0** |
| 可见被裁切节点 (`pageClippedVisible`) | 101 | **0** |
| 裸写字号 (`rawFontSize`) | 1620 | **0** |
| 裸写字族 (`rawFontFamily`) | 447 | **0** |
| 裸写圆角 (`rawRadius`) | 791 | **0** |
| 未引用业务母版 (`unusedActive`) | 255 | **87** |

## 3. Pen ↔ 代码 1:1 对位、代码健康度与本地安装包落地（2026-11-25 续完）

1. **失效锚点清零与核心组件双向绑定（FACT）**：
   - 修复 Pen 统一重排后遗留的 **16 个失效 `data-pencil-*` 锚点（`16 → 0`）**，覆盖 `BatchMatrix`、`ReferenceReplacementAction`、`ReferenceReplacementDialog`、`SkillRecordCard`、`StartVoiceParameters`、`ImageLightbox`、`FirstRunModelAccess`、`ModelAccessSettings` 及 6 个设置子页过期变体属性；
   - 为 `Atom`（`Button` / `Input` / `Textarea` / `Select` / `Badge`）、`Shell`（`TopBar` / `Sidebar` / `LibraryPage`）、`Page`（`StartPage`）与 `Block`（`StartComposer` / `CanvasToolbar` / `CanvasHud` / `TaskWorkbench` / `CreationStorageNotice` / `ConnectorCatalog` / 多模态画布节点）补齐有效 `data-pencil-node` 绑定；
   - 复核报告见 `.tmp/output/pen-code-map-20261125/README.md`：**已锚定 UI 组件由 `39 (15%)` 提升至 `93 (37%)`**（其中 `Atom` 层 `0 → 25`、`Block` 层 `32 → 57`、`Shell` 层 `4 → 8`）。
2. **代码复杂度与行数门禁收敛**：
   - 拆分 `FirstRunModelAccess.tsx`、`ModelAccessSettings.tsx`、`CliConnectionForm.tsx`、`GeneralSettings.tsx`、`SettingsSectionData.ts` 5 个高复杂度模块，全部满足圈复杂度 `CC <= 20` 且单组件 `<= 300` 行。
3. **本地视觉走查修复与 Tauri 二进制重编译同步**：
   - 修复首页发现栏折行、设置侧栏底部裁切、技能卡双列网格、模型接入四通道边框、全局搜索/资产弹窗外壳及项目库四入口居中等 6 处真机视觉漂移；
   - Tauri 桌面端静态内嵌 `dist/`，通过 `npx tauri build --no-bundle` 重新编译 `src-tauri/target/release/kk-studio.exe` 并同步覆盖本地安装目录 `C:/Users/Administrator/AppData/Local/Programs/KK Design/kk-studio.exe`（SHA-256 校验一致）。

## 4. 旧代码/旧运行时干扰清零与全链路交互修复（2026-11-25 二次加固）

1. **桌面端旧运行时与旧存储路径彻底解耦（FACT）**：
   - 重新执行 `npm run agent:package` 打包最新 `src-tauri/agent-runtime/`（含 `desktop-entry.mjs`、`generation-gateway.mjs`、`inbound-config-host.mjs`、`gemini-bridge.mjs` 与 `agent/dist/`），同步替换安装目录中停留在 5 天前的旧 `agent-runtime/`，并使用 `--config src-tauri/tauri.agent.conf.json` 重编 `kk-studio.exe` 及构建回执 `kk-studio.build-receipt.json`；
   - 在 `vendor/canvas-agent/src/config.ts`（`ensureSiteWorkspace`）补齐桌面模式旧路径自愈：检测到历史遗留 `\kk-studio\app\agent\codex-workspaces\site` 自动迁移至当前 `D:\KK Design\user-data\app\agent\codex-workspaces\site`，并同步修复现有 `canvas-agent.json`；
   - 为 Windows 开始菜单快捷方式 `Start Menu\Programs\KK Design.lnk` 补齐 `--data-dir "D:\KK Design\user-data"` 启动参数，与桌面快捷方式对齐，消除从开始菜单启动落回 `%APPDATA%\kk-studio` 旧库的问题。
2. **前端交互遮挡与失活控件修复（FACT）**：
   - **画布连线悬停与剪断恢复**：移除 `src/styles/pen-workspace.css` 中将 `.node-add-follow::before` 拉伸至整卡高度（`64px × 400px`）的透明热区覆盖，恢复 `64px × 72px` 端口紧凑热区，不再吞噬连线悬停与「删除连线」剪刀按钮点击；
   - **添加节点菜单防遮挡与双击直达**：在 `src/components/canvas/useAddNodeMenuPosition.ts` 增加基于底栏锚点的动态 `maxHeight` 约束，收紧菜单项高度至 `44px`（`pen-workspace.css`），并在 `AddNodeMenu.tsx` 补齐双击直接创建节点（保留单击预览与底部确认）；
   - **设置作用域胶囊可交互化**：将 `SettingsScopeBar.tsx`（`gpP98`）三枚静态 `<span>` 升级为可点击切换按钮，直达「全局默认 / 工作空间 / 本机系统」对应设置分组；
   - **首页/扩展/模型接入细节对齐**：提升首页 `创作灵感 / 技能` 标签栏层级防遮挡，对齐 `SkillsPage` 标题 `24px` 与技能行 `12px` 圆角，恢复首次运行 CLI 接入表单 `520px` 对称布局。

## 5. 首屏旧 Figma 布局残留清零与 1:1 Pen 主稿视觉落地（2026-11-25 终检）

1. **取证核实（FACT）**：
   - 核查 `EBWebView\Default\Code Cache\js` 与 `D:\KK Design\user-data\app\authority-endpoint.json` 时间戳，确认桌面应用进程已加载新编译包；之所以打开仍呈「旧版感」，是因为首页、首次连接引导、扩展页和项目库此前为兼容旧 Figma 测试保留了旧版 3 列竖幅巨图（`312×328` 导致右侧留出整列黑边且标题掉出视口）、`.sliding-line-indicator` 双重白底线重叠，以及无边框幽灵式引导列表。
2. **页面级 Pen 1:1 视觉重构**：
   - **首页（`BdD4P` / `K3TpkV`）**：`40×40` 英雄区标志 + 副标题「属于你的多模态 Agent 创作工作台」；补齐第 4 张封面资产 `inspiration-camera` 并切换为 **4 列等宽 `16:10` 横版灵感画廊**（首屏完整露出四卡标题与标签、消除右侧黑洞）；消除页签与分类芯片底部的 `.sliding-line-indicator` 双重白线；为「继续最近创作」补齐左侧 `84×60` 画布缩略图预览框与场景胶囊前置符号；
   - **首次连接 AI 引导页（`fU55f`）**：新增顶部绿色强调步数胶囊，将四通道入口升级为桌面 `2×2` 圆角带边框表面卡片（`--kk-bg-card` + `--kk-border-subtle`），彻底替换旧无边框幽灵按钮；
   - **扩展页（`X8uaGU`）与项目库（`ZxblT`）**：为扩展页补齐页头 `1px` 分隔线并将分类页签与搜索/筛选合并为单行两端对齐工具栏；为项目库补齐 Pen 副标题「整理创作页面、管理项目资产，集中呈现项目内容」。
3. **测试门禁同步与本地覆盖**：
   - 同步更新 `catalog-pages.spec.ts`、`figma-current-sync.spec.ts`、`page-alignment.spec.ts`、`selection-control-types.spec.ts` 中指向旧 Figma 3 卡竖图与旧中性色阶的断言；重新编译 `kk-studio.exe` 并清理 WebView2 静态 HTTP 缓存（完整保留本地存储与 `user-data`）。

## 6. 6 处实机截图逐项精修与目录双页 0px 像素重合落地（2026-11-26 收尾闭环）

1. **前序未完成项核查结论（FACT）**：
   - 昨日中断时 `dist/` 已构建但未重编同步至安装目录 `C:\Users\Administrator\AppData\Local\Programs\KK Design\kk-studio.exe`；本次已完成补齐、验证、Tauri 正式编译与本地二进制覆盖（内嵌 `index-BkI7VNvf.js` / `index-OmJ1egS8.css` 一致）。
2. **针对 6 张实机截图的逐项落地（FACT）**：
   - **首页下划线清零**：全视口移除 `.start-tabs` 与 `.start-chip-row` 的底部白线及 `.sliding-line-indicator`；
   - **「项目库」与「扩展」1:1 像素重合**：统一壳层边距与 `100rem` 容器宽度，对齐扩展页右上主次胶囊按钮（`新建技能` 反色胶囊 + `导入` 次要胶囊）及右侧 `320px` 搜索框，实测两页 `h1`（`x=116, y=92, h=36`）、右上操作区（`right=1556, y=110`）、分隔线（`y=184`）、分类页签（`x=116, y=215`）与搜索框（`right=1556, w=320`）**0px 偏差**；
   - **WebDAV 共享面板与 MiniMax 交换工程卡片化**：将 `ProjectWebdavActions.tsx` 与 `.minimax-exchange` 收敛为 `46rem` 圆角表面卡片、双列凭据网格、虚线文件选择区与胶囊操作组；
   - **扩展「筛选」浮层去拥挤**：重构 `.skill-filters` 下拉框宽度、内边距与中性选中态，前置到搜索框左侧避免遮挡卡片操作；
   - **画布节点栏、添加节点菜单与对话气泡层级收敛**：收紧 `AddNodeMenu`（`16.75rem`）与底部「创作工具」入口，去除画布卡片参数栏竖线挤压与 `16px` 超大模型字号，将右侧用户消息由全宽亮绿条改为右对齐深色气泡。

## 7. 扩展四子页、首次引导、任务工作台与 `00` 总览五项业务组件全量落地（2026-11-26 完整同步）

1. **修复扩展切换页签文字被胶囊遮挡及四子页 Pen 视觉统一（FACT）**：
   - 修复 `pen-workspace.css` 中页签 `z-index: 1` 仅绑在 `[data-pencil-node="X8uaGU"]` 导致切换到 `插件 / MCP / 协作伙伴` 时选中胶囊遮盖文字的问题；为插件视图绑定 `data-pencil-node="vMhYV"`；
   - **本地技能模板（`H4bPse`）**：对齐 `28px` 页标题、Prototype 副标题、`1px` 分隔线与 `100rem` 容器宽度，与「扩展 / 项目库」页头完全重合；
   - **MCP 连接器目录（`PCz3A`）**：移除旧版 `192px` 空白占位巨图，升级为带工具语义图标、分类胶囊、配置状态与紧凑操作按钮的双列横排表面容器；
   - **协作伙伴（`YTzsZ`）**：补齐 `data-pencil-node="YTzsZ"`，重构为自适应多列角色卡 + 底部水平职责交付与「应用到草稿」操作卡；
   - **插件管理（`vMhYV`）**：桌面扩展视图采用双列卡片网格，弱化刺眼纯红卸载底色为中性描边（悬停警示色），并将底部 URL 安装栏收敛为 `46rem` 卡片。
2. **首次引导（`fU55f`）、模型接入（`S0tP2`）、侧栏头像与任务工作台（`j1zGwg`）对齐（FACT）**：
   - 首次引导补齐 `启动设置 / 连接 AI（可选）` 顶栏、`本机创作工作区与伴随服务已就绪` 推荐卡片（`ZiddO`）、分类标题（`yom2R`）与凭据库安全说明（`lLpUL`），兼容 `1280×540` 矮视口零遮挡；
   - 模型接入入口补齐 `40×40` 渠道图标底框与热门服务商一键接入预设提示栏（`S29wzV`）；侧栏底部账户缩写升级为圆形边框徽章；
   - 任务工作台将英文 `TASK WORKBENCH / QUEUE` 统一为中文「批次输出与阶段审批 / 任务队列」，空态升级为居中表面卡片。
3. **`00` 功能总览五项新增业务组件锚点全部进码（FACT）**：
   - 新增 `ReversePromptDialog.tsx`（`KZjuE` 图像反推提示词面板，挂接画布图片更多菜单并支持一键回填生成框）、升级 `AgentConversationStart.tsx`（`amdIY` Astra 视觉调研助手卡）、`ConversationTaskApproval.tsx`（`K90Vg` 多步编排执行确认门）、`GenerationAction.tsx`（`yMv6D` 生成加载骨架与后台保活提示）及 `CreationStorageNotice.tsx`（`Zxx9F`）；
   - `rebuild-map.mjs` 复核：**已锚定 UI 组件提升至 `98` 项，`unknownPencilCount: 0`**；`ui:check` 0 违规、`tsc` 0 错误、单测全绿、E2E `313/313` 通过、Playwright `116/116` 通过；
   - 重新编译桌面端 `kk-studio.exe`（SHA-256 `77DFF7D14D1E6012DEEBCBD37AEE3579A16CE23308C881AEA99FA967DDCB61CF`，内嵌 `index-B2WSMsak.js` / `index-CqRUIiag.css`）及 `kk-studio.build-receipt.json`，同步覆盖 `C:\Users\Administrator\AppData\Local\Programs\KK Design\` 并清空 WebView2 静态缓存。
