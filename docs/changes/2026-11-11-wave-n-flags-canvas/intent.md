# Wave N：Task Workbench harness 与 Canvas 390/320 复核

本轮从 R2 `6400b2e1b85e169220def637777dd6ceefb52ca1` 复核两个 blocker：

- 为默认关闭的 Planner/Export 建立只在旧浏览器契约运行时使用的显式 Vite flag harness。
- 重新验证 Canvas 390/320 的 `自适应 · 1K · 最小` 控件，并以当前 Figma 读回裁决是否可以改 UI。

只修改测试运行入口和 feature flag 的浏览器环境读取；不新增 Canvas 控件、不隐藏恢复提示、不改 Provider 表单或旧断言来伪造通过。
