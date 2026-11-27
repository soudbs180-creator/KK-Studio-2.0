# Verification：A1

- Task ID：TASK-PLUGIN-KERNEL-A1-20261111。
- Base SHA：a45547e6e9fef45ec75a0ebce162ceaf215d6e04。
- 分支：feat/TASK-PLUGIN-KERNEL-A1-20261111。
- 运行证据：D:/kk-studio/output/TASK-PLUGIN-KERNEL-A1-20261111/。

环境：Windows / Node 24.20.0 / npm；既有锁定依赖通过 node_modules junction 复用，Agent 在本工作树独立构建。基线 typecheck/lint 均退出 0。

最终结果（命令退出码均为 0）：

- typecheck-final.log：主应用 typecheck。
- lint-03.log：完整 lint，包括 rules/version/架构/文档/健康检查。
- test-02.log：完整 npm test，2936 项，2916 PASS / 20 原有 SKIP / 0 FAIL。
- rules.log、governance-final.log：规则和治理；R1–R8 均 0，台账校验 0 违规。
- ui.log、tokens.log：UI 与 Token 门禁；设计 lint 保留既有 25 条 warning，0 error。
- contracts-typecheck.log、test-types.log：契约包独立类型检查，以及新增单测的编译期事件类型校验。
- targeted-02.log：最终逻辑变更后的插件/旧包/插槽/目录规则定向 41 PASS，0 SKIP。
- agent-build.log、format-final.log：Agent 测试依赖构建与改动代码格式检查。

lint 的代码健康门禁当前按主线配置为 advisory，仍报告 17 个既有 blocking findings（位于本任务未修改的实现）；没有修改配置、基线或弱化断言。初轮 test/lint/governance 失败日志原样保留：版本预期与通知范围已修正；Agent 依赖缺失已补齐；MODULE 通过 config/modules.json 精确登记后由目录门禁放行，任意源码旁 Markdown 仍被阻断并有回归测试。

任务认领和 submit 复用 G2 CLI（864c90a9）与权威 coord 工作树；主仓尚无 task script，临时 npm 路由位于 output 证据目录。未引入该治理候选的其他改动。提交 SHA 与 task submit 回执另见该目录 submission.log / report.md。

本轮测试使用本地工厂与注入 Port/parser，仅证明内核契约。没有 Desktop/Web 业务插件迁移、真实 Provider、GPU、第三方沙箱或发布验收。

## 2026-11-27 现场验收补证

当前生产源码 `9976efc480a336e9d9b44021adbe205155f43c97`。直接操纵原 PluginHost，两个实例为受控本地插件。三组定向联测共 20 项通过，含 manifest、异常隔离和贡献。第三方沙箱与独立安装沿原范围。运行日志 SHA-256 为 `46a7216419716f1861cc923fd7870bfc3c4eb732b3f0dc33bb390184e62eb429`。

[本轮场景与附件](acceptance/round-1.json)。
