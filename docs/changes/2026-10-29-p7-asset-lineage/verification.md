# 资产溯源 验证

PARTIAL；TASK-MOD-P7，base `972adc011e040b6db76284de1daea42d8b2167cb`。head与源码/构建/报告hash见外部final-receipt.json。

复用既有promptHash/parentId/origins，修复同job/hash但不同parent或Provider、导入Origins丢失；TS与Rust去重身份同规则，不做读时回写或用户数据迁移。

验证表和运行限制统一见[共享接线验证](../2026-10-29-p6-image-host/verification.md)。本卡相关单元/浏览器均在该表中逐项列出。

P7旧项目/导出包/快照回归随根全测，Native为Rust存储测试，原生GUI/独审/main仍未验收。
## 2026-11-28 现场验收补证

当前源码 `e10cafbac962ff6d2187f0ba2ae92e36c0f79d32`。直接调用生产 CompanionStore 对隔离磁盘写入，使用受控文本和合成资产字节。Windows GUI 和真实外部上游沿用原独立验收。日志 SHA-256 为 `7d79fbd61fd4f112b7094059364e1b5bae543f7bce3f1ddbaf03492eea5d39ad`。

[本轮场景与附件](acceptance/round-1.json)。
