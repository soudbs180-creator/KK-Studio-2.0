parent: TASK-PLUGIN-MCP-PROJECTION-A2-20261111

# A2 验证记录

原始日志保存在 `D:/kk-studio/output/TASK-PLUGIN-MCP-PROJECTION-A2-20261111/`，最终矩阵与 SHA 见该目录 report.md。

基线首次 npm test 因新工作树尚无 vendor dist 失败；构建后复跑为 3009 通过、20 个既有跳过。保留 baseline-tests.log 与 baseline-tests-after-build.log。新接口红灯见 red-projection.log；设置和传输红灯见 red-behavior.log、red-mcp-transport.log。

首轮根投影/配置回归 16/16；传输/安全定向 27/27。真实 SDK 动态 tools/list、通知及长轮询/客户端目录 2/2；fixture 需在 connect 前安装初始自省工具，与既有 MCP server 启动顺序一致。最终验证已完成，完整命令、源码 SHA 与收据见 report.md；历史失败和红灯原件保留。

Claude/Codex/Cursor 真实进程及桌面 UI/真实插件迁移不在本轮测试收据中。无付费调用、无凭据外发、无 main 合流。

## 最终收据

| 检查 | 结果 | 输出日志 |
| --- | --- | --- |
| typecheck | PASS / exit 0 | gate-typecheck-04.log |
| agent:build | PASS / exit 0 | gate-agent-build-04.log |
| test:agent | 214 通过、2 跳过、0 失败 | gate-test-agent-04.log |
| format:check | PASS / exit 0 | gate-format-check-04.log |
| lint（含 rules、governance） | PASS / exit 0 | gate-lint-04.log |
| npm test | 3017 通过、20 跳过、0 失败 | gate-test-04.log |
| ui:check（含 tokens） | PASS / exit 0，25 warnings | gate-ui-check-04.log |
| 额外 Vite build | PASS / exit 0；chunk size warning | gate-build-04.log |
| rules:check / governance:check 独立运行 | 均 exit 0 | gate-rules-check-final.log / gate-governance-final.log |

A2 专项 8/8：新增/替换/卸载、同源动作、JSON Schema 校验与动作归属、同名模块/能力/Port/事件身份、故障隔离、设置确认/回滚/过期 schema、真实 stdio→HTTP→SSE 往返及断线自省。SDK 内存传输与目录长轮询专项另 2/2，纳入 test:agent。

首轮全量出现的 feature 环、配置契约换行、署名 inventory 与 test lint 失败均已修正。保留原断言：动作表通过 Port 注入消除依赖环；配置生成逐字节复制；新增署名对应精确 4 条记录并校验来源；新 SDK 测试按路径门禁移至 tests/canvas-agent。图谱合法同名 ID 的红灯见 red-graph-identities.log，分类节点修正后 8/8。

lint 默认健康度以旧 origin/main 为基线，仍输出 16 条 advisory findings（另 2 条显式 allowed），不是零告警；指定任务基线 894aa135 的新增健康问题为 0，收据 health-task-base-final.json。UI 的 25 条设计告警与构建大 chunk 告警未通过放宽基线处理。一次额外命令的 PowerShell 重定向包装出错，已用两个独立命令重跑并保留最终独立收据，未据包装退出码宣称通过。

## 2026-11-27 现场验收补证

当前生产源码 `9976efc480a336e9d9b44021adbe205155f43c97`。真实 SDK 连接上的 handler 与目录直接通过生产投影绑定器。注入的是本地工具定义与传输端口；20 项联测也覆盖设置审批、目录长轮询和模块图。运行日志 SHA-256 为 `e4bdc49c30f81b4b38fd3117bcb35980c37d57bc2d01500b5bf94ff025472725`。

[本轮场景与附件](acceptance/round-1.json)。
