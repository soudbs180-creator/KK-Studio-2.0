# Agent body-parser 最小安全修复意图

目标：记录 body-parser 2.3.0 → 2.4.0 与 qs 6.16.0 → 6.16.1 的最小修复、回归和剩余边界。
范围：仅 vendor/canvas-agent 的锁文件、HTTP 测试和本包证据；不改变主 checkout、存储格式、Provider 或生产插件门。
状态：PARTIAL / NOT_VERIFIED。桌面运行树、完整 Agent 回归、Hosted 和正式发布仍待验。
