# Wave K/L/M verification

- K：build PASS；390/320 focused 失败，缺 `自适应 · 1K · 最小` 控件，当前 Figma无支持证据，未改代码。
- L：focused unit 61/61；Planner/Export 默认关闭，旧浏览器契约 stale，Provider字段仍无证据。
- M：最终候选上 `build/client:check/client:build` PASS；`agent:package` 确定性生成 win32/x64 manifest（4532 files），NSIS 与 receipt（4534 files）PASS。receipt 内 `commit`、`buildInputs.buildCommit`、`sourceTree` 与 `buildInputs.sourceTree` 必须精确一致；对应 receipt：`output/installer-r2-20261111-final-head2-receipt/installer-receipt.json`；对应隔离安装审计：`output/installer-r2-20261111-final-head2-audit/runtime.json`，损坏包拒绝、安装/重装/资源修复/卸载重装、bundled Agent 健康、数据保留均通过。能力审计另证实：`pwsh .github/scripts/ensure-webview2.ps1` 在本机 PASS（157.0.4341.42）；Hosted 因未登录 GitHub CLI/无 `GH_TOKEN` BLOCKED，签名因无 `signtool.exe` BLOCKED，clean Windows/WebView2 缺失与低版本回滚为 NOT RUN。详见 `output/wave-m-closeout-audit-20261111/report.md`。

## 2026-11-28 Wave K/L 定向复验

本轮仅补 K 的窄屏交互与 L 的开关契约。L 原 Provider 字段和实际 Planner/Export 完整任务仍待验。M 的历史安装清单和隔离原回执仍缺，Windows 签名待适用安装器。

[本轮场景与附件](acceptance/round-1.json)。
