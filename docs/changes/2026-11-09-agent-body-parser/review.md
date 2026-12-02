# Agent body-parser 最小安全修复审查

已有证据支持最小锁项修复方向，但当前整体仍 PARTIAL：完整 Agent 测试曾受 spawn EPERM 影响，桌面运行树仍可能保留旧 body-parser，真实 Native/Hosted/Provider 未验。不得将局部 HTTP 回归升级为全仓或发布通过。
