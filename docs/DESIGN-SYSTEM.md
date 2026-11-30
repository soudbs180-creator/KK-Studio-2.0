# KK Design 设计系统规范

> **唯一设计真值**：[`design/kk-design.pen`](../design/kk-design.pen)（`01 · 设计系统` `U2WTOM`、`02 · 图标与品牌` `z3Eu0`、`03 · 基础组件` `board_03_components`）；同步规则与门禁见 [UI_INDEX](UI_INDEX.md) 与 [FIGMA-SYNC](FIGMA-SYNC.md)。严禁新建额外 `.pen` 文件或回退参考旧 Figma。

设计裁决由 [UI_INDEX](UI_INDEX.md) 路由；[DESIGN.md](../DESIGN.md) 是派生概览与运行时投影。

## 01 · 色彩调色板 / Color Palette

语义颜色从 `design/kk-design.pen` 内置变量映射到唯一运行时注册处 [tokens.css](../src/styles/tokens.css)，并由 `npm run pen:check` 强校验。[global.css](../src/styles/global.css) 与 [ui-tokens.css](../src/styles/ui-tokens.css) 承接主题状态和旧名称映射，页面不建立第二套调色板。

Dark / Light 使用根节点 `data-theme`；`data-accent` 支持默认绿色及蓝、黄、粉、橙、紫、白预设。普通主操作在深色主题使用浅色反色表面（`#E9E9E9` / Hover `#FAFAFA`）、浅色主题使用深色反色表面（`#252525` / Hover `#171717`）；Primary 是视觉层级而非强调色同义词。焦点环（`#B8B8B8` / `#555555`）与持续选中态（`#2A2A2A` / `#E0E0E0`）严格分离。

## 05 · 层级与深度 / Elevation & Depth

遵循 `01 (A01/A05)`：3 档常驻主基底（`bg / surface / raised`）配卡片/输入专用槽（`card / input`）；按 Flat → Outlined（1px）→ Floating（菜单阴影 `0/8/24 16%`）→ Modal（模态阴影 `0/16/48 24%`，遮罩 `72%`）分层。页面内容低于非模态浮层，非模态浮层低于遮罩和模态。

## 06 · 图标与控件 / Icons & Components

- Primary / Secondary / Tertiary / Danger 共用语义尺寸、间距和状态。文字动作使用胶囊、按内容扩展；常规文字完整显示，超出容器上限才省略并保留完整名称。可见文字和图标整体居中。
- 上传与 IconButton 采用方形圆角命中区；上传是可执行的文件选择动作，加载/失败有反馈。
- 输入过程保持克制；键盘 focus-visible 按当前 Figma 焦点角色可见，与选中态分开。IME、增长高度、语音和附件行为继续复用 [ComposerTextarea](../src/components/ComposerTextarea.tsx)。
- 图标复用 [UiIcon](../src/components/UiIcon.tsx) 或原有 Figma 资产，图形与命中区分开。
- 字阶、图标/字重配对及尺寸目标见 [DESIGN_TOKENS](DESIGN_TOKENS.md#figma-目标与本地映射)。标准图文按钮为高40、字号16/500、行高24、图标16、描边1.25、gap8、水平padding16；紧凑与触控命中区分别按目标变体核对。
- 生成入口共用 [uiGovernance](../src/domain/uiGovernance.ts) 的可用性谓词；未配置、离线或无效输入有真实原因。
- 模型选择按 [当前批准规格](changes/2026-10-15-kk-unified/spec.md) 固定为渠道、搜索筛选、模型三排，不增加供应商下钻；参数随实际执行模型和操作能力显示，推荐默认值，各模型草稿切换保留。生成数量与数据模式仍属于各生成操作，不据此宣称对应实现已完成。
- 设置按分组导航、列表与详情的密度选择二栏或三栏。窄屏保留完整内容，原生 Mobile 的布局与触控验收独立。
- 共享弹层保持键盘导航、Escape、关闭与回焦；喜欢/标签屏幕面板和数据职责见 [UI_RULES](UI_RULES.md)。

尺寸索引见 [DESIGN_TOKENS](DESIGN_TOKENS.md)，页面选型见 [UI_ARCHETYPES](UI_ARCHETYPES.md)，运行证据见 [UI_SPEC](UI_SPEC.md)。

## 验收边界

当前源码与构建不是视觉完成证据。Web development、production preview 和 Tauri release 分别核验实际入口、bundle、computed style、同状态截图及真实操作；旧截图不证明当前候选。响应式 Web 不证明原生 Mobile 已实现。

本轮默认绿、按钮、输入、面板、预设和使用记录的源码候选见 [本轮验证](changes/2026-10-14-ui-consolidation/verification.md)。功能与任务状态仍分别由注册表和账本决定；真实外部模型、Hosted、安装器与用户验收不从 fixture 推导。
