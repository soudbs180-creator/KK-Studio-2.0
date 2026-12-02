parent: TASK-AGENT-LOOP-STOP-REASON-20261117

# 历史验证出处

补录状态为 NOT RUN。原任务台账记为 DONE。保留了循环与检查点规格，台账引用的三份外部报告不可读。 原任务状态与原口径分别见协调台账和 [spec.md](./spec.md)。本次核对的是文档出处，功能现场验收仍待原件或新的运行回合。

源文档来自导入提交 `23f34a12df6dcdb2118cb15001ed0223ce6cf1fe`，Git blob 为 `c44fd03ac06a0b4d344dbc363bf4b7ba832629c3`。

## 2026-11-27 现场验收补证

源码 `9976efc480a336e9d9b44021adbe205155f43c97`。真实 Loop 接口写入的回执和审批文件在两个独立 Node 进程之间读回。文件、成本与宿主回调为隔离用例。此轮与本机 MCP 宿主实测共同证明停止和恢复语义。外部模型计费与安装端沿用原边界。日志 SHA-256 为 `8f8573c0edb907c4f57c9e1c08b0d3015ed14558a646d5c547a3ac5bca932700`。

[本轮场景与附件](acceptance/round-1.json)。
