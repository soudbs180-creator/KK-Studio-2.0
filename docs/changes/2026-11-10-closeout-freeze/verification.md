# 收口冻结与整合登记验证

- [x] 冻结前 `npm run radar`：55 个工作树、32 处冲突。
- [x] 主 checkout `a45547e6` 与旧候选 `e2252bd3` 分叉事实已记录。
- [x] 创建 R2：`integration/TASK-INTEGRATION-CANDIDATE-R2-20261110`，基于 `a45547e6`。
- [x] 登记 50 个无法匹配现有 taskId 的实时工作树。
- [x] 交付结构轨合入：`delivery:check` 0 violations。
- [x] UI runtime 轨合入证据：ui/tokens/typecheck/lint/build PASS；Playwright 19/23，4 个失败保留。
- [x] UI composer 契约修复：652×156→158，focused Playwright 1/1 PASS。
- [x] UI Provider/channel 契约修复：显式展开高级 details、4 渠道、模型目录旧按钮隐藏，focused Playwright 3/3 PASS；未改产品代码。
- [x] Storage/Security 轨登记：focused storage 38/38、cost/externalBridge 36/36；5 个依赖公告和 runtime provenance blocker 保留。
- [x] Desktop/Native 轨登记：build/client/client-build/agent-install PASS；TaskHost 整体失败，installer/Hosted/签名/干净机未完成。
- [x] 候选依赖补齐后：`agent:build` PASS；完整 `npm test` 2905 pass / 20 skip / 0 fail。
- [x] 隔离 `CODEX_HOME` 后 `test:agent` 212 pass / 2 skip / 0 fail；用户旧 Codex 配置导致的单项失败已确认是环境污染。
- [x] 隔离 `CODEX_HOME` 的 `npm run verify` 通过 lint、typecheck、unit、agent、ui/token checks。
- [x] 格式审计确认 30 个失败文件均非治理/证据范围，无安全最小修复；未自动格式化存量产品/测试/脚本。
- [ ] `format:check` 30 个存量问题仍未清零。
- [ ] TaskHost UI provider 字段失败、installer/Hosted/签名/干净机、真实 Provider 仍阻断。
- [ ] R2 完整 verify、Hosted、独立 SHA 审查。
- [ ] 经审核批准后合并 main。

当前状态：治理、登记、交付结构、基础单测、Agent 门禁与 UI 测试契约修复已完成；格式债务、Native/Hosted/真实 Provider 等验收仍未完成，R2 仍 NOT_VERIFIED，禁止合并。

## 2026-11-28 现场验收补证

找回原登记提交 05c3d817987c8a2027b013d1c6da0ce43b36234f 中的登记及同树台账，对照原父提交做只读复核。R2 全量、Desktop、Hosted 和独审沿原冻结记录未结束。

[本轮场景与附件](acceptance/round-1.json)。
