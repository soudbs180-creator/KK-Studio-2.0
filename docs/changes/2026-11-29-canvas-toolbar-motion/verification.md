# 画布工具栏验证

- Pen 已保存到 `D:/KK Design/design/kk-design.pen`。通过 Pencil 回读 `FpWkg`、`u1v3jd`、`YQdD7`、`AJPbt`、`cp3Mm`，前三项复核渲染。保存后 SHA-256 为 `acd886a4cf204ecadeae35b7e4563547d60356d2259f22025439ec791b8104771`，该文件也含之前的未提交工作。
- 生产前端构建通过。UI、Token 和规则检查通过。根测试 3,348 通过，20 跳过，0 失败。
- 浏览器回归 26 通过。1920 宽度下首页容器高度为 152，预期为 156。在改动前的 `91f6e873` 源码归档重新构建，复现 152。候选和基线的报告分别在工作树下 `test-results/browser/2a321a3e-6c67-4cb0-92b2-c859f88681dd/browser-results.json` 与 `.tmp/canvas-motion-baseline/test-results/browser/76155c9d-fd2f-4765-a72f-468ed741505e/browser-results.json`。
- Windows 2.1.89 本地候选以独立数据目录和私有桌面运行。深浅色工具菜单和添加菜单入场、Escape 恢复焦点、减弱动态效果及键盘切换小手工具均通过。WebView2 实际样式包与本工作树构建的样式包 SHA-256 一致。证据在 `.tmp/output/canvas-toolbar-motion/desktop.json`，附深浅色截图。EXE SHA-256 为 `4eca0eb96512cb227f2e305570957e77e357ce1a577a3cb01495e58cec72ef08`。
- 整仓 lint 的治理步骤仍受历史证据缺失和台账快照提交标记影响。候选保留在任务分支，日用安装未切换。
