# Agent body-parser 最小安全修复规范

- 只允许 body-parser 与其要求的 qs 锁项变化。
- 保留既有解析顺序、压缩兼容和错误响应契约。
- 覆盖普通 JSON、合法 gzip、损坏 gzip、尾随字节与后续 health 存活检查。
- 真实漏洞复现、桌面运行树和完整发布验收必须单独标记。
