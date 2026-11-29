parent: TASK-AI-GATEWAY-S1-20261111

# S1 验证索引

外部收据目录：`D:/kk-studio/output/TASK-AI-GATEWAY-S1-20261111/`。精确 base/head、最终状态和各命令退出码以 report.md 与 gates.json 为准，本页不代替任务表。

- 基线：main@4ef08dd2，干净 checkout；隔离树首次 npm test 缺 Agent 生成物，原失败保留。运行既有 agent:build 后，基线 3022 pass、20 skip、0 fail。
- 先失败后实现：shared-red.log、affinity-red.log、plugin-red.log、shared-settings-red.log；通过收据见对应 green 与 plugin-projection-green.log。
- 定向检查覆盖共享路由/配额/冷却、降级终止、首块/取消、偏好兼容、插件生命周期/MCP/A2 设置拒密钥。shared-http.log 为真实 loopback HTTP 与进程内并发共享的受控收据，上游适配器为离线合成实现。
- dpapi-and-shared.log：真实 powershell.exe/CurrentUser 往返、篡改失败、argv/stdin 边界与错误脱敏；合成凭据和内存密文仓清理。不是跨用户、跨机器、Tauri 系统凭据库或付费服务验收。
- 全部指定门禁：typecheck、format:check、agent:build、test:agent、lint、npm test、ui:check；逐项日志及最终退出码保存在外部收据目录。
- 首轮格式失败、第二轮 R8 同名入口失败及全量成功探测回归失败均保留原收据；probe-recovery-green.log 为兼容修正后 61 项通过。后继完整结果不覆盖旧失败。
- R8 经用户追加授权修正；r8-red.log 复现，r8-green.log 的 15 项架构测试通过，包含嵌套清单/普通业务文件仍被拦截；基线零改动。module-catalog.ts 由 agent:build 生成，仅同步 AI 网关接口摘要。
- MODULE.md ≤4000B；仅 AI 网关、必要测试和规格/许可记录变化；UI/TSX/CSS、browser/mcp 源码、锁文件及任务快照零改动。生成步骤产生的纯 EOL 副作用还原后再交付。

TASK-AI-GATEWAY-001/FEAT-038 保持 PARTIAL。S1 停在 submit 等独立上下文精确 SHA 审查，严禁自审或合 main。

## 2026-11-27 现场验收补证

源码 `9976efc480a336e9d9b44021adbe205155f43c97`。同一生产 Scheduler 配装到真实回环 HTTP 及同进程调用，模拟的是上游适配器和账号标识。DPAPI 系统和外部付费服务仍依据独立记录。独立运行日志 SHA-256 为 `64564ee9b5ef2c4320a6d2d61f0138c942d5c2af439119402a0d12bc029e23f7`。

[本轮场景与附件](acceptance/round-1.json)。
