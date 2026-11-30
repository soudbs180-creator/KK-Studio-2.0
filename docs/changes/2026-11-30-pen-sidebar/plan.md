parent: TASK-KVIS-PEN-CONVERGE-20261129

# 当前 Pen 侧栏导航对接

承接原总序02与 `TASK-PROJECT-SIDEBAR-001`，沿用已交接的 kernel 单写者、根工作区和当前分支。先完成上一项最近创作的运行验收及 Pen 00 标注，再落实本项。

已通过当前 Pen MCP 回读 00 `avpWo`、01 规范、主稿 `k0DyO/x4PpLL/HYmm4/opoKL/dKNG9/D8XqoA`：展开292、收起72，外边距28/14/16、组间距16；品牌栏44；三行导航与底部搜索/账号/设置均44高、间距8，底部16。品牌图标44槽内24图形；展开/收起控件32，触控目标44。只有中部目录滚动。产品真实账号资料沿用，不写入设计示例姓名。

白名单：`src/components/Sidebar.tsx` 搜索归位及底栏标签、`src/styles/sidebar.css` 当前桌面覆盖与搜索移动所需窄屏兼容、`src/styles/workspace.css` 原首尾选择器改明确账号/设置选择器而保持值、`src/styles/tokens.css` 对应语义和组件令牌、`tests/unit/designMarkdown.test.ts` 批准投影、`tests/browser/sidebar.spec.ts`、`frame-accuracy.spec.ts`、`figma-governance-layout.spec.ts`、`panel-resize.spec.ts`、`runtime-ui.spec.ts`、`sidebar-rail-interaction.spec.ts`、`frontend.spec.ts` 的旧桌面尺寸断言及本项必要交互回归、`design/figma-component-map.json`、`src/app/MODULE.md` 状态、本变更包及生成的 `DESIGN.md`。

搜索保留一个稳定 DOM 节点，复用现有导航、隐藏回焦、弹层回焦和项目操作。保留平板220与手机顶栏/底栏当前行为，逐断点运行核验。Native 私有桌面及隔离数据先验，Web 生产构建后验；深浅主题、展开/收起、三入口、键盘/Escape/跨断点回焦、短窗目录滚动、折叠动画与触控边界均核验。验证后逐项回写 Pen 00 `mFqYe`，保留导航模块全态待复核。未包含首页父容器布局、输入区设计冲突、main 合入、发布或替换日常安装。

运行发现的同域修正：窄窗展开侧栏的 document capture Escape 抢在工作区搜索面板的 bubble Escape 前执行。白名单补充 `src/App.tsx` 仅为 Sidebar 传递现有 workspacePanel 状态；Sidebar 在工作区面板打开时暂停父抽屉关闭注册，保留子菜单关闭与触发器回焦。面板首次打开时清理旧侧栏菜单；从菜单内按现有搜索快捷键时先把焦点交给对应稳定触发器，由原全局快捷键继续打开搜索。单次 Escape 关闭搜索并保持侧栏展开；点击搜索、Ctrl+K 和菜单内 Ctrl+K 均须回归，不改通用 dismiss hook。

短窗压力验收发现1440×480时中部目录被挤到0高，目录菜单中心被底部搜索挡住。高度≤640的桌面响应式间距复用现有8组件令牌，缩小壳顶部/底部/组间留白，保留292/72宽度及所有导航/底栏44高度；480时恢复48高独立滚动目录。默认Pen960高度仍用28/14/16与组间16，短窗仅作流式可用性回归，不认定不存在的480设计像素通过。

短目录中的排序菜单也须逃离目录滚动裁切：桌面高度≤800时改由侧栏定位并在目录标题上方展开，限高且内部滚动，保留原触发器再次点击关闭；更高窗口保留向下展开，按目录剩余高度限制菜单。补验480、640、641、700、801边界的真实首末项命中、Escape回焦、再次点击关闭及底栏固定，不能仅以DOM可见判通过。
