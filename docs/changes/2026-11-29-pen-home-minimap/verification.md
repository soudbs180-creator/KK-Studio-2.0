# 验证

产品提交 `5fac436e9a17836c6544702a228d130d96dae20d`。Windows 候选版本为 2.1.89，EXE SHA-256 为 `1979f5b42939f33566c2019d0092f963d44761b67b2f7e9a89bfba9aff9a68bd`，加载 `index-C3wwwu1t.js`。

- `npm run build`、`npm run ui:check`、改动文件 ESLint 与 Prettier 通过。
- 首页、画布导航和工具栏动效 Playwright 回归 36 项通过。设计投影与文档来源单测 41 项通过。
- Windows 私有桌面原生回归 7 项通过。验证了首页标签、分类、卡片规格、桌面最近项目列宽、提示词草稿，以及小地图平移缩放和节点定位关闭。记录位于主仓 `.tmp/output/pen-home-workbench-acceptance/1795934099408/acceptance.json`。
- 同一 EXE 使用独立试用数据启动。在 Windows 输入桌面核对首页、进程路径和渲染资源。记录位于主仓 `.tmp/output/pen-home-windows-20261129-1434/trial/`。
