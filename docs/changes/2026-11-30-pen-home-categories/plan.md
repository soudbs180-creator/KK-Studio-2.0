parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 首页灵感分类筛选

沿 `TASK-KKD-PEN-FINAL-UI-20261119` 总序02和原Home任务推进，不新增任务或提升父任务状态。首页父布局已完成验收、Pen00标注及59源冻结；本项原六源已应用，真实窄屏焦点与按压命中问题使白名单扩为七源；Native、私有production Web、原45项回归及独立终审均已通过，Pen00已实际标注并分别回读。

设计来源为当前Pen `Avmtw/C0tCn`：28视觉高、左右12内距、8间距和圆角、12/17字号行高、默认500与选中600。选中背景 `kk-raised` 对应 `--kk-bg-elevated`，描边 `kk-divider` 对应 `--kk-border-subtle`；通过当前Pen MCP变量核对，不引用旧Figma。沿用现有筛选DOM、分类数据及筛选行为。

正式来源白名单为 `src/styles/tokens.css`、`src/styles/pen-workspace.css`、`design/figma-component-map.json`、`src/app/MODULE.md`、`DESIGN.md`、`tests/unit/designMarkdown.test.ts` 及 `src/components/StartPage.tsx`（分类焦点可见与独立视觉span）。新增独立分类T3别名、局部样式和一条 `home-category-filters` 的LOCAL_PENDING映射；窄屏scrollport保留完整焦点余量，分类获得焦点且行横向溢出时以原生nearest滚入，未改选择handler。当前Pen `LPrPH/ns671` 要求按下80ms/0.97、释放140ms spring；沿用既有画布工具栏稳定宿主模式，仅内部视觉层缩放，button及44命中层保持稳定。T3动效引用已注册语义，减弱动态时移除缩放。原47条映射、原37条状态和5条SYNCED完整对象保留；不更改存储、筛选数据、卡片、字体和输入框。64个有界输入键不变，相对父59为七源变化、其余52保持。

验证使用类型、lint、UI/Token和既有设计契约检查；现有catalog/输入框/侧栏正式回归保持原样，不新增镜像测试。私有Native后私有production Web探针核对真实五类点击、Enter/Space、空态返回、页签往返和刷新重置，以及完整项目、草稿和activeProjectId。深浅主题、宽窄视口、焦点完整可见、横滚提示和44粗指针命中分别验证。密度及粗指针为CSS模拟，不能替代硬件验收。

已独立复核精确来源、保全原48份并行改动，并实际写回Pen00的UI-01四行证据；自然增高80，逐层扩高与后续模块移位一致，13项分离回读校验通过。最终收据见 .tmp/output/2026-11-30-pen-home-categories/scoped-home-category-acceptance-index.json。当前Pen只有默认/选中来源，完整六态与整页仍保持进行中。字体身份和精确字宽、灵感卡父子高度差异、输入框源尺寸差异另项处理。本项不会合入main、替换日用安装或发布；完整项目verify仍是后续合入门禁，旧verify不覆盖本项来源。
