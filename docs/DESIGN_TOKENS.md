# KK Design 运行时 Token 索引

> **唯一设计真值**：[`design/kk-design.pen`](../design/kk-design.pen)（`01 · 设计系统` `U2WTOM` 及 134 项内置变量）；同步规则与门禁见 [UI_INDEX](UI_INDEX.md) 与 [FIGMA-SYNC](FIGMA-SYNC.md)。每次变更均由 `npm run pen:check` 确定性校验 `kk-design.pen` 与 [tokens.css](../src/styles/tokens.css) 的双主题一致性。

设计裁决从 [UI_INDEX](UI_INDEX.md) 开始；本页索引当前组件角色，运行时唯一注册处为 [tokens.css](../src/styles/tokens.css)。[历史 v2 表](archive/ui-history/DESIGN-TOKENS-2026-09-28.md) 保留溯源。

## Figma 目标与本地映射

> 注：保留原章节锚点以兼容既有文档链接；现行数值来源已全面统一至 `design/kk-design.pen` 的 `01 · 设计系统`（`U2WTOM`）。

| 章节与 Pen 来源 | 当前设计真值（`design/kk-design.pen`） | 本地映射与状态 |
| --- | --- | --- |
| A01 · 语义色与表面明度 | 3 档常驻主基底（`kk-bg` / `kk-surface` / `kk-raised`）配卡片/输入槽（`kk-card` / `kk-input`）；主按钮黑白反色（`kk-button` `#E9E9E9/#252525`、Hover `#FAFAFA/#171717`、前景 `#161616/#F2F2F2`）；焦点环 `#B8B8B8/#555555`；警告 `#F2CE83/#704800` | `--kk-bg-*`、`--kk-button-primary-*`、`--kk-focus-ring`、`--kk-warning*`；详见 [DESIGN-SYSTEM](DESIGN-SYSTEM.md) |
| A02 · 强调色与数据色边界 | 默认强调色与绿色预设同源（`kk-accent` `#7FD6B2/#166443`）；7 套强调色仅作用于显式关注态；角色/场景/服装/道具数据标签色独立 | `--kk-accent*`、`--kk-text-accent`、`--kk-tag-*` |
| A03 · 排版字阶 | `Noto Sans SC`（**深浅主题共用同一字重**，废除历史暗色减字重规则）；展示 `40/48`、大标题 `28/36`、页题 `24/36`、弹窗标题 `20/28`、副标题 `16/24`（扩展 `18`）、正文 `16/24`、字段标签 `14/20`、帮助说明 `12/18`、紧凑控件 `12/16`、微字号 `11` / `13` | `--kk-font-sans`、`--kk-font-*`、`--kk-line-*`、`--kk-font-weight-*` |
| A04 · 间距比例 | 4px 网格：`kk-space-1..6` 为 `4 / 8 / 12 / 16 / 24 / 40`；布局间距 `20 / 32 / 48 / 64`；标准卡片内边距 `24` | `--kk-space-*`、`--kk-layout-gutter-*` |
| A05 · 圆角与 4 级深度 | `xs=4px`、`sm=6px`、`segment=6px`、`control=8px`、`combo/hud=10px`、`menu=12px`、`lg=16px`、`panel/card=20px`、`full=1000px`；同心嵌套 `R_outer = R_inner + P` | `--kk-radius-*`、`--kk-elevation-*` |
| B01–B05 · 控件与图标线宽 | 桌面标准按钮 `32px`、字段/主按钮 `40px`、触控热区 `44px`；图标描边 `1 / 1.25 / 1.5 / 1.75 / 2` | `--kk-control-h-*`、`--kk-icon-stroke-*`、`UiIcon` |

图标描边来自 `KK / Geometry` 与 `KK / Icon Weight`：12px 的 Regular/Medium/Bold 为 0.75/1/1.25；16px 为 1/1.25/1.5；Standalone · 24 为 1.5。不要按旧图标尺寸轴推测描边。

Figma 共享 Text Styles 已核对 `KK/caption`、`KK/body`、`KK/body-strong`、`KK/subtitle`、`KK/title`、`KK/display`、`KK/字阶/40-Bold`、`KK/字阶/12-Medium`。特殊页面可有已登记样式，需读取其目标节点，不把此表当作任意扩展许可。

## 唯一运行时数值注册处

[tokens.css](../src/styles/tokens.css) 声明全部 --kk-* 语义与组件值；[ui-tokens.css](../src/styles/ui-tokens.css) 仅承接兼容别名，[ui-governance.css](../src/styles/ui-governance.css) 提供共享状态类。历史 Ardot 导出已归档至 `docs/archive/ui-history/tokens-ardot-legacy.json` 并退役，Figma → DTCG 快照 → CSS 单向同步管线与三层 Token 规范详见 [FIGMA-SYNC.md](FIGMA-SYNC.md)。

先在 Figma 完成设计并记录变量/样式或组件 node ID 到本地 token 的映射，再更新 CSS。根 [DESIGN.md](../DESIGN.md) 的 YAML 是当前 CSS 的生成投影：标准角色、全部声明及作用域、源 SHA-256（UTF-8、LF 规范化）和生成路径归属。`npm run design:sync` 仅同步 CSS → YAML，`npm run design:check` 仅检查该投影漂移；两者均不读取 Figma，也不证明 Figma 一致性。未知 YAML 和人工正文保留。预览与导出见 [UI_SPEC](UI_SPEC.md#designmd-与独立预览)。

下表保留**当前实现快照**与使用者，便于迁移；与上表冲突的数值不作为新设计依据。

| 角色               | 当前 token 与使用者                                                                                                                                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 控件高度           | --kk-control-h-sm/md/lg：24 / 32 / 40；共享按钮和设置控件                                                                                                                                                                          |
| 图标图形           | --kk-icon-glyph-sm/md/lg：16 / 20 / 24；UiIcon                                                                                                                                                                                     |
| 胶囊动作           | --kk-button-radius 引用 --kk-radius-full；--kk-model-capsule-max-width：260，超出上限的长模型名才省略                                                                                                                              |
| 方形圆角控件       | --kk-radius-control：8；输入、上传及 IconButton                                                                                                                                                                                    |
| 中性主动作         | --kk-button-primary-bg/hover/text；深浅主题分别配对                                                                                                                                                                                |
| 强调状态           | --kk-accent、--kk-accent-soft、--kk-text-accent；默认绿色、显式其他颜色兼容                                                                                                                                                        |
| 弱键盘焦点         | --kk-focus-ring-subtle、--kk-focus-width-subtle、--kk-focus-offset-subtle；输入聚焦提示                                                                                                                                            |
| 菜单与面板         | --kk-radius-menu、--kk-radius-panel；不复制局部圆角                                                                                                                                                                                |
| 设置外壳与接入导航 | --kk-settings-width（1120）、--kk-settings-compact-width（960）、--kk-settings-height（680）、--kk-settings-nav-width（208）、--kk-settings-method-width（160）；2026-10-15用户密度反馈，SettingsPanel按分类消费，手机分级导航保留 |
| 手机画布屏幕编辑器 | --kk-canvas-screen-editor-width/bottom/max-height；CanvasComposerShell 与 canvas-composer-screen.css，固定屏幕容器受窗口和安全区限制，节点草稿与动作保持同源                                                                       |
| 屏幕编辑器层级     | --kk-z-canvas-editor：高于 dropdown，低于浮动喜欢/标签面板；编辑器仍在画布 covered/inert 边界内                                                                                                                                    |
| 画布菜单层级       | --kk-z-canvas-menu：HUD普通入口及缩放/背景菜单高于屏幕编辑器，低于喜欢/标签面板；入口和展开后使用同一层级，卡片动作避让实际矩形；临时可用高度限制短屏滚动，颜色入口采用32px/8px共享控件                                            |
| 喜欢/标签面板      | --kk-collection-panel-width/height：360 / 480；FloatingCollectionPanel，受可视窗口限制、不随画布缩放                                                                                                                               |
| 浮动面板层级       | --kk-z-floating-panel/active：高于画布工具栏、canvas-editor 和 canvas-menu，低于 overlay、modal、popover；活动面板在同类面板之上                                                                                                   |
| 任务弹层           | --kk-task-popover-width/height/min-height；任务浮层与 HUD                                                                                                                                                                          |
| 字体与间距         | --kk-font-_、--kk-line-_、--kk-space-*；文字层级与 4px 间距网格                                                                                                                                                                    |

数值的实际使用者、默认/hover/pressed/selected/disabled/focus 状态须消费同一角色。断点可改变容器、排列和宽度，不复制第二套语义；新几何先注册 token 再使用。交互规则见 [UI_RULES](UI_RULES.md)，颜色与组件用法见 [DESIGN-SYSTEM](DESIGN-SYSTEM.md)。

本次更新规范目标与来源映射，未修改运行时 CSS、在线 Figma 或业务页面，不能标为 UI 已迁移或已通过视觉验收。后续迁移先读取对应 Figma 组件/页面，再按 AGENTS.md 执行。
