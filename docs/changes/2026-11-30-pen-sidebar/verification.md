parent: TASK-KVIS-PEN-CONVERGE-20261129

# 侧栏导航局部对接验收

2026-11-30，基于 `317412015b4d11a42c43fc0cede74dd1cf61aa23` 与当前分支未提交改动。当前 Pen `k0DyO/x4PpLL/HYmm4/opoKL/dKNG9/D8XqoA` 的桌面壳已落地：展开292、收起72，28/14/16外边距、16区块间距，三行导航与底部搜索/账号/设置均44高、间距8。保留单个搜索DOM、真实账号资料及原项目操作；平板220和手机既有顶栏/底栏兼容路径保持。目录行及整页其他区域不由本收据认定完成。

Native 私有桌面先验、Web 私有生产包后验，两端各通过32个主题/指针/展开状态主格、4个480最小高度压力窗、20个500/640/641/700/801菜单边界。真实IPC、41个完整项目、精确ID打开、节点数、草稿/双对话/视口、跨断点搜索回焦、刷新及Native正常保存退出0均通过。coarse为显式指针仿真，不代表实物触屏验收。

实测修复两处运行问题：窄窗父抽屉捕获Escape先关闭，导致搜索面板无法单次关闭并回焦；1440×480目录被挤为0，菜单触发器被底栏挡住。现使用现有工作区面板状态保护父关闭与稳定触发器回焦；短窗缩小壳留白并保持44导航/底栏，恢复48高独立目录，菜单向上展开逃离裁切且内部滚动，原按钮仍能关闭。默认Pen高度的几何保持，短窗仅为流式可用性。

根生产构建通过。正式7spec首轮44通过、1失败，保留两次失败证据：新增短窗账号测试在240ms入场动画中读取几何，间距尚为4.47。动画实证结束后恰8，真实查看更新与Escape回焦通过；仅修正该测试等待真实动画完成，全部原间距、滚动和操作断言保持。独立单项1通过后，完整7spec共45通过、0失败、0flaky。ui:check及定向ESLint通过；完整verify在本轮后续UI项后统一执行，不沿用旧批次通过结论。

Pen 00 `mFqYe` 已写回三行局部证据并增加60高度，顺延后续模块和文档底部。UI-03仍IN_PROGRESS/fullReviewRevision=null。全稿审计计数未变：450组件、108未用、6页面裁剪、57裸字号、73裸字体、45裸圆角、75非品牌裸色；不认定设计全稿或全态通过。映射维持LOCAL_PENDING，未合入main、未发布或替换日常安装。

证据入口：`.tmp/output/2026-11-30-pen-sidebar/scoped-sidebar-acceptance-index.json`。Native `native/run-jzC6qE/receipt.json`、Web `web/run-2rLexP/receipt.json`、最终正式 `formal/run-FaFONs/receipt.json`、原失败 `formal/receipt.json`、`account-animation-diagnostic.json`、`tested-source-final/manifest.json`、`final-cleanup.json` 与 `pen00-sidebar-receipt.json`。验收源码快照已单独保存，后续有界UI改动不冒用本批源码哈希。
