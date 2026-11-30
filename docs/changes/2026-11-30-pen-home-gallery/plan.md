parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 首页灵感卡底栏与外壳

沿既有首页任务推进，分类筛选的实际运行、定向回归、独审、Pen00和64源最终索引已完成。本项六源已应用；第三实际轮 Native→私有生产构建→Web→原45项定向回归全部通过，独审无发现，已通过会话Pen MCP标注00并单独回读。当前局部完成，整页及六态仍进行中。两轮真实Native焦点裁切失败保留在验证历史。

Pen Desktop页面 `XtSow/jpd9J`、Web `UcTPM/pbEHe` 为含标题、元数据和操作文字的页面卡片。它们不是公共简版 `kQVlO` 的ref实例；按当前严格页面主稿核对底栏与外壳，不缩放公共简版或删除元数据。底栏内距12/14、间距4、文字12/17，标题/元数据/操作权重600/400/500，外壳surface、圆角16、divider内描边1。当前Pen变量由MCP回读；颜色须比较数值，不能只比较同名变量。

正式源码白名单为 `src/styles/tokens.css`、`src/styles/pen-workspace.css`、`src/components/StartPage.tsx`（仅来源绑定）、`design/figma-component-map.json`（仅新增局部LOCAL_PENDING）、`DESIGN.md`（正式派生）、`tests/unit/designMarkdown.test.ts`（精确Token契约）。现有MODULE局部进度说明保持，不改结构、handler、数据或存储协议。原48并行改动、原37绑定历史、5个SYNCED和已有全部映射逐对象保留。

从固定Pen值选择现有T2，新增T3只作var引用；纵内距使用固定12的space，操作文字使用深浅主题分别对应Pen的text-accent，保留用户强调色偏好。保持现有hover/active/focus反馈；覆盖层内描边不改变内容盒且不能拦截点击。底栏自然增长，不固定62或整卡238。封面比例、gallery高度、网格列数、素材、字体、公共母版归组与只读草稿反馈另项处理。

类型、lint治理链、UI/Token、41项设计契约和目标格式检查通过，实际冻结150源与25执行附件。Native/Web各18格、72卡几何、72真实Tab完整焦点及3个不同卡的click/Enter/Space和3次刷新通过，完整可持久JSON草稿、41项目和active ID保全。密度与粗指针为CSS/CDP模拟。原catalog/输入框/侧栏spec字节不改，45项通过；独审PASS、Pen00的13项检查通过。最终索引为 `.tmp/output/2026-11-30-pen-home-gallery/scoped-home-gallery-acceptance-index.json`。完整npm verify本项未重跑，未合入或替换日常安装。
