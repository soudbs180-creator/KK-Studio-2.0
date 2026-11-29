# Wave N 审查

- 变更仅为浏览器 flag 环境读取、显式 Workbench 测试 runner 和 npm 入口；没有修改 Canvas/Provider 产品行为，也没有弱化旧断言。
- 生产默认值仍由 `DEFAULT_FLAGS` 关闭；只有 `test:ui:task-workbench` runner 构建时注入两个 `VITE_KK_FF_*` 值。
- Canvas blocker 与当前 Figma 05 页的“手机与小平板不提供画布入口”保持一致，待产品决定移动端路由后再另立任务。
