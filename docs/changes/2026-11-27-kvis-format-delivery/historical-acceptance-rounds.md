parent: TASK-KVIS-FORMAT-DELIVERY-20261127

# 2026-11-27 历史验收轮次追踪

以 GitHub main `6322adbb3d2c0fc46dd5e0ebab4fc5da585a4b0b` 为对照。原先缺轮次的 100 个变更包现均有编号轮次，97 个通过，3 个部分验收。新轮次按各自附件实测范围成立。历史失败、独立复核与原包未验平台保留在各自记录中。

轮次记录原件回读、原提交重验或当前生产入口的限定范围。界面和 CLI 分别保存实际截图或运行回执。早期全量验证和本次各复跑的具体范围见包内。旧外置报告根当前不可读。

Windows 签名升级等待适用的签名安装器。含分支名的只读交付检查仍额外报 86 条历史归属。按用户顺序，跨分支归属等待验收轮次后处理。

| # | 原包和规格 | 轮次 |
| --- | --- | --- |
| 1 | [2026-10-17-chat-migration](../2026-10-17-chat-migration/spec.md)，Spec：旧聊天无损迁移与普通聊天恢复 | [已重新验证](../2026-10-17-chat-migration/acceptance/round-1.json) |
| 2 | [2026-10-18-chatgpt-image-archive](../2026-10-18-chatgpt-image-archive/spec.md)，Spec：普通 Chat 图片归档 | [官网下载、用量和桌面读回](../2026-10-18-chatgpt-image-archive/acceptance/round-3.json)已补。逐图服务端额度待证。 |
| 3 | [2026-10-18-coldstart-local](../2026-10-18-coldstart-local/spec.md)，Spec：启动恢复与同值持久化幂等 | [隔离 Tauri 冷启及原源码回归](../2026-10-18-coldstart-local/acceptance/round-1.json) |
| 4 | [2026-10-18-gateway-stream](../2026-10-18-gateway-stream/spec.md)，Spec：增量流、取消与一次响应边界 | [已重新验证](../2026-10-18-gateway-stream/acceptance/round-1.json) |
| 5 | [2026-10-18-issue-68-main-closeout](../2026-10-18-issue-68-main-closeout/spec.md)，Spec：Issue 68 main 合后结项 | [原 CI 包和 Native 截图](../2026-10-18-issue-68-main-closeout/acceptance/round-1.json) |
| 6 | [2026-10-18-local-guards](../2026-10-18-local-guards/spec.md)，Spec：本地安全检查、凭据状态和测试证据 | [已重新验证](../2026-10-18-local-guards/acceptance/round-1.json) |
| 7 | [2026-10-18-sidebar-canvas](../2026-10-18-sidebar-canvas/spec.md)，Spec：复用现有持久源和真实几何 | [隔离 Tauri 侧栏持久化](../2026-10-18-sidebar-canvas/acceptance/round-1.json) |
| 8 | [2026-10-21-figma-first-rules](../2026-10-21-figma-first-rules/spec.md)，Spec：Figma 设计真值与本地派生规范 | [原规则与文档检查](../2026-10-21-figma-first-rules/acceptance/round-1.json) |
| 9 | [2026-10-23-figma-04-mapping](../2026-10-23-figma-04-mapping/spec.md)，Spec：编号与平台差异 | [原 162 项映射](../2026-10-23-figma-04-mapping/acceptance/round-1.json) |
| 10 | [2026-10-24-canvas-performance](../2026-10-24-canvas-performance/spec.md)，Spec：画布轻量性能优化第一批 | [已重新验证](../2026-10-24-canvas-performance/acceptance/round-1.json) |
| 11 | [2026-10-24-figma-ui-governance](../2026-10-24-figma-ui-governance/spec.md)，Spec：治理范围与本地契约 | [本地编组、参考与灯箱复验](../2026-10-24-figma-ui-governance/acceptance/round-1.json) |
| 12 | [2026-10-25-figma-04-05-rework](../2026-10-25-figma-04-05-rework/spec.md)，Spec：04/05设计整理与准确性 | [原生产 Web 30/30](../2026-10-25-figma-04-05-rework/acceptance/round-1.json) |
| 13 | [2026-10-25-figma-control-readability](../2026-10-25-figma-control-readability/spec.md)，Spec：Figma 先行修复 | [原设计预览 9/9](../2026-10-25-figma-control-readability/acceptance/round-1.json) |
| 14 | [2026-10-26-ai-drama-canvas-research](../2026-10-26-ai-drama-canvas-research/spec.md)，历史研究范围补录 | [恢复原静态研究成果](../2026-10-26-ai-drama-canvas-research/acceptance/round-1.json) |
| 15 | [2026-10-26-kk-optimization-roadmap](../2026-10-26-kk-optimization-roadmap/spec.md)，路线草案范围 | [原草案与研究来源](../2026-10-26-kk-optimization-roadmap/acceptance/round-1.json) |
| 16 | [2026-10-27-figma-parity-audit](../2026-10-27-figma-parity-audit/spec.md)，Figma 复刻一致性审计规格 | [原对照工具 19/19](../2026-10-27-figma-parity-audit/acceptance/round-1.json) |
| 17 | [2026-10-28-capability-contract](../2026-10-28-capability-contract/spec.md)，声明与Port设计 | [已重新验证](../2026-10-28-capability-contract/acceptance/round-1.json) |
| 18 | [2026-10-28-evidence-pilot](../2026-10-28-evidence-pilot/spec.md)，证据与恢复契约 | [从 Git 恢复 62 个原件](../2026-10-28-evidence-pilot/acceptance/round-1.json) |
| 19 | [2026-10-28-figma-sync-governance](../2026-10-28-figma-sync-governance/spec.md)，Spec：Figma-first 同步治理与 03 页视觉审计 | [原审计与校正记录](../2026-10-28-figma-sync-governance/acceptance/round-1.json) |
| 20 | [2026-10-28-four-document-coverage](../2026-10-28-four-document-coverage/spec.md)，范围及验收 | [恢复 4 份原文](../2026-10-28-four-document-coverage/acceptance/round-1.json) |
| 21 | [2026-10-28-inpaint-capability](../2026-10-28-inpaint-capability/spec.md)，P2边界与验收 | [已重新验证](../2026-10-28-inpaint-capability/acceptance/round-1.json) |
| 22 | [2026-10-28-modularity-format](../2026-10-28-modularity-format/spec.md)，格式修复范围 | [已重新验证](../2026-10-28-modularity-format/acceptance/round-1.json) |
| 23 | [2026-10-28-modularity-p0](../2026-10-28-modularity-p0/spec.md)，TASK-MOD-P0 规格与复核裁定 | [已重新验证](../2026-10-28-modularity-p0/acceptance/round-1.json) |
| 24 | [2026-10-28-p3a-creation-image-edit](../2026-10-28-p3a-creation-image-edit/spec.md)，TASK-MOD-P3A 边界与验收 | [已重新验证](../2026-10-28-p3a-creation-image-edit/acceptance/round-1.json) |
| 25 | [2026-10-28-p3b-creation-agent](../2026-10-28-p3b-creation-agent/spec.md)，TASK-MOD-P3B 边界与验收 | [已重新验证](../2026-10-28-p3b-creation-agent/acceptance/round-1.json) |
| 26 | [2026-10-28-p3c-creation-local-service](../2026-10-28-p3c-creation-local-service/spec.md)，TASK-MOD-P3C 边界与验收 | [已重新验证](../2026-10-28-p3c-creation-local-service/acceptance/round-1.json) |
| 27 | [2026-10-28-p3d-creation-models](../2026-10-28-p3d-creation-models/spec.md)，TASK-MOD-P3D 边界与验收 | [已重新验证](../2026-10-28-p3d-creation-models/acceptance/round-1.json) |
| 28 | [2026-10-28-p3e-agent-memory-prompts](../2026-10-28-p3e-agent-memory-prompts/spec.md)，TASK-MOD-P3E 边界与验收 | [已重新验证](../2026-10-28-p3e-agent-memory-prompts/acceptance/round-1.json) |
| 29 | [2026-10-28-provider-browser-contract](../2026-10-28-provider-browser-contract/spec.md)，当前契约、替代范围与保留项 | [已重新验证](../2026-10-28-provider-browser-contract/acceptance/round-1.json) |
| 30 | [2026-10-28-repo-layout-guard](../2026-10-28-repo-layout-guard/spec.md)，约束与验收 | [已重新验证](../2026-10-28-repo-layout-guard/acceptance/round-1.json) |
| 31 | [2026-10-28-repo-layout](../2026-10-28-repo-layout/spec.md)，ORG-1 验收 | [已重新验证](../2026-10-28-repo-layout/acceptance/round-1.json) |
| 32 | [2026-10-28-zod-security](../2026-10-28-zod-security/spec.md)，TASK-SEC-ZOD-20261028 规格 | [已重新验证](../2026-10-28-zod-security/acceptance/round-1.json) |
| 33 | [2026-10-29-p4-agent](../2026-10-29-p4-agent/spec.md)，TASK-MOD-P4-AGENT 边界与验收 | [已重新验证](../2026-10-29-p4-agent/acceptance/round-1.json) |
| 34 | [2026-10-29-p4-creation](../2026-10-29-p4-creation/spec.md)，TASK-MOD-P4-CREATION 边界与验收 | [已重新验证](../2026-10-29-p4-creation/acceptance/round-1.json) |
| 35 | [2026-10-29-p4-models](../2026-10-29-p4-models/spec.md)，TASK-MOD-P4-MODELS 边界与验收 | [已重新验证](../2026-10-29-p4-models/acceptance/round-1.json) |
| 36 | [2026-10-29-p4-plugins](../2026-10-29-p4-plugins/spec.md)，TASK-MOD-P4-PLUGINS 边界与验收 | [已重新验证](../2026-10-29-p4-plugins/acceptance/round-1.json) |
| 37 | [2026-10-29-p4-remaining](../2026-10-29-p4-remaining/spec.md)，TASK-MOD-P4-REMAINING 边界与验收 | [已重新验证](../2026-10-29-p4-remaining/acceptance/round-1.json) |
| 38 | [2026-10-29-p4-skills](../2026-10-29-p4-skills/spec.md)，TASK-MOD-P4-SKILLS 边界与验收 | [已重新验证](../2026-10-29-p4-skills/acceptance/round-1.json) |
| 39 | [2026-10-29-p5-plugin-permissions](../2026-10-29-p5-plugin-permissions/spec.md)，TASK-MOD-P5 边界与验收 | [已重新验证](../2026-10-29-p5-plugin-permissions/acceptance/round-1.json) |
| 40 | [2026-10-29-p6-1-comfy-canvas](../2026-10-29-p6-1-comfy-canvas/spec.md)，P6.1 规格 | [原 GPU 和 Windows 桌面归档实测](../2026-10-29-p6-1-comfy-canvas/acceptance/round-1.json) |
| 41 | [2026-10-29-p6-image-host](../2026-10-29-p6-image-host/spec.md)，图片能力任务接线 Spec | [原 GPU 应用任务回执](../2026-10-29-p6-image-host/acceptance/round-1.json) |
| 42 | [2026-10-29-p6-layer-split](../2026-10-29-p6-layer-split/spec.md)，图层拆分 Spec | [原双层 PNG 和互补透明度](../2026-10-29-p6-layer-split/acceptance/round-1.json) |
| 43 | [2026-10-29-p6-outpaint](../2026-10-29-p6-outpaint/spec.md)，扩图 Spec | [原扩图像素与归档回执](../2026-10-29-p6-outpaint/acceptance/round-1.json) |
| 44 | [2026-10-29-p6-upscale](../2026-10-29-p6-upscale/spec.md)，高清修复 Spec | [原 1024×1024 超分回执](../2026-10-29-p6-upscale/acceptance/round-1.json) |
| 45 | [2026-10-29-p7-asset-lineage](../2026-10-29-p7-asset-lineage/spec.md)，资产溯源对齐 Spec | [已重新验证](../2026-10-29-p7-asset-lineage/acceptance/round-1.json) |
| 46 | [2026-10-29-p8-composition](../2026-10-29-p8-composition/spec.md)，P8 规格 | [已重新验证](../2026-10-29-p8-composition/acceptance/round-1.json) |
| 47 | [2026-10-30-main-physical-org6](../2026-10-30-main-physical-org6/spec.md)，验收与安全边界 | [从 Git 恢复 ORG6 1,200 份原件](../2026-10-30-main-physical-org6/acceptance/round-1.json) |
| 48 | [2026-11-01-handoff-takeover](../2026-11-01-handoff-takeover/spec.md)，Spec：主线接管与 P6 live 测试基线收口 | [原默认与前置门禁复验](../2026-11-01-handoff-takeover/acceptance/round-1.json) |
| 49 | [2026-11-01-p6-p7-delivery](../2026-11-01-p6-p7-delivery/spec.md)，P6/P7 体验补齐规格 | [原 GPU 三能力和归档回执](../2026-11-01-p6-p7-delivery/acceptance/round-1.json) |
| 50 | [2026-11-01-w1-gate-zero](../2026-11-01-w1-gate-zero/spec.md)，W1 Gate Zero 规格 | [已重新验证](../2026-11-01-w1-gate-zero/acceptance/round-1.json) |
| 51 | [2026-11-02-w1-browser-closeout](../2026-11-02-w1-browser-closeout/spec.md)，验收与边界 | [恢复原 119 编号并按精确版本复验](../2026-11-02-w1-browser-closeout/acceptance/round-1.json) |
| 52 | [2026-11-03-comfy-production](../2026-11-03-comfy-production/spec.md)，交付范围 | [原 Native GPU、结果边和重开回执](../2026-11-03-comfy-production/acceptance/round-1.json) |
| 53 | [2026-11-03-mainline-reset](../2026-11-03-mainline-reset/spec.md)，验收与设计依据 | [原归档和同源码 Web 复验](../2026-11-03-mainline-reset/acceptance/round-1.json) |
| 54 | [2026-11-04-e2e-wiring](../2026-11-04-e2e-wiring/spec.md)，Spec：生产接线与兼容边界 | [已补本地范围复验](../2026-11-04-e2e-wiring/acceptance/round-1.json) |
| 55 | [2026-11-04-multimodal](../2026-11-04-multimodal/spec.md)，多模态提交与归档契约 | [已补本地范围复验](../2026-11-04-multimodal/acceptance/round-1.json) |
| 56 | [2026-11-05-figma-local-sync](../2026-11-05-figma-local-sync/spec.md)，同步规格 | [原生产 Web 20/20](../2026-11-05-figma-local-sync/acceptance/round-1.json) |
| 57 | [2026-11-05-rules-figma-token-governance](../2026-11-05-rules-figma-token-governance/spec.md)，Spec — 规则体系重构与 Figma 全面同步 / 组件 Token 化（TASK-RULES-005） | [原规则和 Token 13/13](../2026-11-05-rules-figma-token-governance/acceptance/round-1.json) |
| 58 | [2026-11-05-step2-deep-water](../2026-11-05-step2-deep-water/spec.md)，契约与验收 | [已重新验证](../2026-11-05-step2-deep-water/acceptance/round-1.json) |
| 59 | [2026-11-06-ci-gate-repair](../2026-11-06-ci-gate-repair/spec.md)，主线同步门禁修复规格 | [恢复原 Mobile Web 工件](../2026-11-06-ci-gate-repair/acceptance/round-1.json) |
| 60 | [2026-11-06-dpapi-protector](../2026-11-06-dpapi-protector/spec.md)，Spec：DPAPI 保护器受控契约 | [已重新验证](../2026-11-06-dpapi-protector/acceptance/round-1.json) |
| 61 | [2026-11-06-provider-cost-receipt](../2026-11-06-provider-cost-receipt/spec.md)，Spec：文本流报价进入任务发布 | [已重新验证](../2026-11-06-provider-cost-receipt/acceptance/round-1.json) |
| 62 | [2026-11-06-task-cost-archive](../2026-11-06-task-cost-archive/spec.md)，Spec：原生归档接入成本回执 | [已重新验证](../2026-11-06-task-cost-archive/acceptance/round-1.json) |
| 63 | [2026-11-08-agent-security-provenance](../2026-11-08-agent-security-provenance/spec.md)，Agent 依赖暴露面与插件隔离复核规范 | [原依赖与来源记录](../2026-11-08-agent-security-provenance/acceptance/round-1.json) |
| 64 | [2026-11-09-agent-body-parser](../2026-11-09-agent-body-parser/spec.md)，Agent body-parser 最小安全修复规范 | [已重新验证](../2026-11-09-agent-body-parser/acceptance/round-1.json) |
| 65 | [2026-11-09-companion-backup-import](../2026-11-09-companion-backup-import/spec.md)，契约与验收 | [已重新验证](../2026-11-09-companion-backup-import/acceptance/round-1.json) |
| 66 | [2026-11-09-figma-ui-align](../2026-11-09-figma-ui-align/spec.md)，Spec：Figma 对齐范围 | [390/320 复验及相邻设置](../2026-11-09-figma-ui-align/acceptance/round-1.json) |
| 67 | [2026-11-09-local-closure](../2026-11-09-local-closure/spec.md)，验收与存储保护规格 | [已补本地范围复验](../2026-11-09-local-closure/acceptance/round-1.json) |
| 68 | [2026-11-10-agent-presence](../2026-11-10-agent-presence/spec.md)，Agent 多光标 Presence 规格 | [真实 Codex 光标、撤销、导出与桌面 Pen 对照](../2026-11-10-agent-presence/acceptance/round-1.json)已验。手机真机待验。 |
| 69 | [2026-11-10-closeout-freeze](../2026-11-10-closeout-freeze/spec.md)，收口冻结与整合登记规范 | [回读原冻结登记](../2026-11-10-closeout-freeze/acceptance/round-1.json) |
| 70 | [2026-11-10-design-composer](../2026-11-10-design-composer/spec.md)，代码驱动设计排版与自动合成规格 | [真实 Codex、OCR、审批写回和冷启动读回](../2026-11-10-design-composer/acceptance/round-3.json)通过。 |
| 71 | [2026-11-10-onboarding-primary-agent](../2026-11-10-onboarding-primary-agent/spec.md)，首次引导选择主 Agent 规格（未来需求，未实现） | [原已实施契约与持久化复验](../2026-11-10-onboarding-primary-agent/acceptance/round-1.json) |
| 72 | [2026-11-10-parallel-b-figma-ui](../2026-11-10-parallel-b-figma-ui/spec.md)，Evidence matrix scope | [原浏览器 23/23](../2026-11-10-parallel-b-figma-ui/acceptance/round-1.json) |
| 73 | [2026-11-10-ui-contract-fix-r2](../2026-11-10-ui-contract-fix-r2/spec.md)，UI contract fix scope | [已重新验证](../2026-11-10-ui-contract-fix-r2/acceptance/round-1.json) |
| 74 | [2026-11-10-ui-contract-r2](../2026-11-10-ui-contract-r2/spec.md)，Contract scope | [已重新验证](../2026-11-10-ui-contract-r2/acceptance/round-1.json) |
| 75 | [2026-11-10-ui-runtime-r2](../2026-11-10-ui-runtime-r2/spec.md)，UI runtime lane scope | [已重新验证](../2026-11-10-ui-runtime-r2/acceptance/round-1.json) |
| 76 | [2026-11-11-governance-v3](../2026-11-11-governance-v3/spec.md)，需求：治理 v3（一表·一卡·一规则）+ 插件化底座 | [已重新验证](../2026-11-11-governance-v3/acceptance/round-1.json) |
| 77 | [2026-11-11-next-wave-g-ui](../2026-11-11-next-wave-g-ui/spec.md)，Scope | [已重新验证](../2026-11-11-next-wave-g-ui/acceptance/round-1.json) |
| 78 | [2026-11-11-parallel-dispatch](../2026-11-11-parallel-dispatch/spec.md)，并行收口轨道规范 | [回读原派单登记](../2026-11-11-parallel-dispatch/acceptance/round-1.json) |
| 79 | [2026-11-11-plugin-kernel-a1](../2026-11-11-plugin-kernel-a1/spec.md)，Spec：插件底座契约与加载器 | [已重新验证](../2026-11-11-plugin-kernel-a1/acceptance/round-1.json) |
| 80 | [2026-11-11-plugin-mcp-projection-a2](../2026-11-11-plugin-mcp-projection-a2/spec.md)，A2 投影契约 | [已重新验证](../2026-11-11-plugin-mcp-projection-a2/acceptance/round-1.json) |
| 81 | [2026-11-11-r2-regression](../2026-11-11-r2-regression/spec.md)，范围与验收 | [原门禁文档及新生产复验](../2026-11-11-r2-regression/acceptance/round-1.json) |
| 82 | [2026-11-11-unified-capability-contract](../2026-11-11-unified-capability-contract/spec.md)，统一能力与连接契约中枢规格 | [跨重启回执与配置](../2026-11-11-unified-capability-contract/acceptance/round-1.json)、[随包入站 MCP](../2026-11-11-unified-capability-contract/acceptance/round-2.json)通过。 |
| 83 | [2026-11-11-wave-k-l-m](../2026-11-11-wave-k-l-m/spec.md)，Wave K/L/M spec | [K 与 L 限定复验，M 保持待证](../2026-11-11-wave-k-l-m/acceptance/round-1.json) |
| 84 | [2026-11-11-wave-o-buttons](../2026-11-11-wave-o-buttons/spec.md)，Wave O 规格与边界 | [已重新验证](../2026-11-11-wave-o-buttons/acceptance/round-1.json) |
| 85 | [2026-11-12-ai-gateway-s1](../2026-11-12-ai-gateway-s1/spec.md)，S1 契约 | [已重新验证](../2026-11-12-ai-gateway-s1/acceptance/round-1.json) |
| 86 | [2026-11-15-reference-replacement](../2026-11-15-reference-replacement/spec.md)，U2C 参考图替换 | [已重新验证](../2026-11-15-reference-replacement/acceptance/round-1.json) |
| 87 | [2026-11-16-agent-native-control-m1](../2026-11-16-agent-native-control-m1/spec.md)，M1 应用控制面 | [原生产宿主与工具门](../2026-11-16-agent-native-control-m1/acceptance/round-1.json) |
| 88 | [2026-11-16-agent-native-safety-m2](../2026-11-16-agent-native-safety-m2/spec.md)，历史规格索引 | [原宿主与本机会话复验](../2026-11-16-agent-native-safety-m2/acceptance/round-1.json) |
| 89 | [2026-11-16-canvas-layered-s2](../2026-11-16-canvas-layered-s2/spec.md)，S2 分层画布契约 | [已重新验证](../2026-11-16-canvas-layered-s2/acceptance/round-1.json) |
| 90 | [2026-11-16-comfy-local-starter](../2026-11-16-comfy-local-starter/spec.md)，从本机模型组装 ComfyUI 文生图工作流 | [RTX 5080 实际生成、归档和重开](../2026-11-16-comfy-local-starter/acceptance/round-1.json) |
| 91 | [2026-11-16-model-picker-parity](../2026-11-16-model-picker-parity/spec.md)，模型选择器五态同步 | [已重新验证](../2026-11-16-model-picker-parity/acceptance/round-1.json) |
| 92 | [2026-11-16-ui-optical-metrics](../2026-11-16-ui-optical-metrics/spec.md)，光学度量规格 | [已重新验证](../2026-11-16-ui-optical-metrics/acceptance/round-1.json) |
| 93 | [2026-11-17-agent-loop](../2026-11-17-agent-loop/spec.md)，宿主无关 Agent Loop | [已重新验证](../2026-11-17-agent-loop/acceptance/round-1.json) |
| 94 | [2026-11-17-agent-signal-pipeline](../2026-11-17-agent-signal-pipeline/spec.md)，后台事件语义管道 | [已重新验证](../2026-11-17-agent-signal-pipeline/acceptance/round-1.json) |
| 95 | [2026-11-17-agent-team-mode](../2026-11-17-agent-team-mode/spec.md)，7C Agent 团队协作 | [已重新验证](../2026-11-17-agent-team-mode/acceptance/round-1.json) |
| 96 | [2026-11-17-headless-route-kernel](../2026-11-17-headless-route-kernel/spec.md)，路由与无头宿主契约 | [已重新验证](../2026-11-17-headless-route-kernel/acceptance/round-1.json) |
| 97 | [2026-11-17-memory-review-surface](../2026-11-17-memory-review-surface/spec.md)，ADR · 来源、终态回执与可恢复删除 | [已重新验证](../2026-11-17-memory-review-surface/acceptance/round-1.json) |
| 98 | [2026-11-17-unified-gateway-core](../2026-11-17-unified-gateway-core/spec.md)，统一网关核心与全场景融合实施规格 | [已重新验证](../2026-11-17-unified-gateway-core/acceptance/round-1.json) |
| 99 | [2026-11-21-whole-product-v1](../2026-11-21-whole-product-v1/spec.md)，Spec：Desktop 整包 V1 | [本机出图与重开](../2026-11-21-whole-product-v1/acceptance/round-1.json)、[真实文本与重开](../2026-11-21-whole-product-v1/acceptance/round-2.json)已通过。用户终验待签认。 |
| 100 | [2026-11-22-model-gateway-store](../2026-11-22-model-gateway-store/spec.md)，Spec：统一模型网关与本地模型商店 | [应用和 Windows 原生文件复验](../2026-11-22-model-gateway-store/acceptance/round-1.json) |

## 上次补录的代表性证据

- ORG6 以原迁出提交与其父提交为准，恢复 1,200 份原件、160,288,854 字节，逐份读回匹配 60 份原清单。
- Issue 68 原 CI 验收包含 827 项 Edge 记录和 11 项 Windows 隔离验收。归档试点按原清单恢复 62 份原件。另有四份架构原文完整匹配原来源摘要。
- 11 月 6 日原质量运行的 Mobile Web 归档含 40 项通过。同一运行的完整 Verify 仍为历史失败。
- 生产浏览器批次取得 81/81、57/57 和 227 通过、1 跳过。组合站 Mobile Web 有 49/49。模型选择器独立移动复验 2/2。
- 图片编辑追加批次 28 通过、1 失败，串行复验 2 通过、1 失败。失败范围是 1440 宽的桌面图片编辑模式切回后工具栏位置。原断言和失败记录保留。
- 受控网关及契约定向用例 49/49。实时回执含 HTTP 和直连共享租约、旧路由派单前拒绝、实际任务发布首张报价，以及架构 R1–R8 零新增。

## 2026-11-28 补录和复验

- 桌面裁切切回重绘后，工具栏偏移从 94 px 降到 0 px。原断言零重试连续 8 次通过。相邻浏览器 47 项通过，1 项需本机模型而跳过。完整 verify 退出 0，独立审查通过。此修复在独立工作树。
- 原局部重绘开关使用同一历史提交重建，OFF 与 ON 各 2/2，四对前后截图逐字节相同。原失败留档。
- 当前 Windows 原生项目包 55/55，含 Companion v2/v3 备份导入、原件保护及故障重试。旧聊天迁移另做 12 项原生专项。实际 Companion HTTP 服务重启及备份恢复通过。
- 找回原冻结和派单登记，核对首轮 50 个工作树及后补 4 个工作树。原 R2 回归从 Git 找回九份原文，同时记录当前 25 项开关套件通过。
- 原工程防护六文件复跑 54/54。旧主线 Web 入口摘要与历史相同，四份布局规格 18/18，三份归档正文与原提交吻合。
- Windows 签名覆盖安装等待适用安装器。86 条跨分支绑定留待编号轮次完成后处置。

## 2026-11-28 后续 35 轮逐项核对

- 新增 18 轮，累计 83/100。先核对原 Git 或原文件，缺少原运行报告时在对应历史提交或明确隔离的现行候选上复验。
- Windows Tauri 隔离侧栏三次启闭通过，置顶和排序保留，两次冷启的项目快照逐字节一致。原幂等源码专项 41/41。
- 原 04/05 生产 Web 30/30、并行 B 原浏览器 23/23、原同步 20/20、设计预览 9/9。Figma 04 映射回读 162 个原实例，原 03 校正清单按 Git 对象核对归档。
- 原 Agent M1 控制面两个浏览器用例通过。M2 原宿主 20/20、随包会话和 Skill 47/47。模型商店应用 42/42，Windows 受控传输与实际文件路径四项通过。
- 尚缺 17 轮，具体依赖见每行。旧窄屏画布失败按原运行保留。适用签名安装器及 86 条跨分支绑定留到各自阶段。

## 2026-11-28 剩余 17 轮的后续核对

- 390px 和 320px 现场原失败源于测试定位固定参数摘要。按钮实际为 1:1。历史源码在只同步现行定位后，两条画布与相邻设置合计 17/17。现行候选原用例 6/6。尺寸、命中、操作和切换草稿断言全部保留。
- 从原聊天恢复真实扩图、超分、前后景拆层、写盘及重开 stdout。另用 RTX 5080 和原 SD 1.5 做当前浏览器与 Windows 生产复验，重开仍能读回同一 PNG 和结果边。
- W1 找回原 119 个稳定编号。在 71064b0e 首轮 118/119，缺四个随包插件导致一项失败，按原顺序重建后 119/119 零重试。入口 JS 与原摘要相同。旧 228 条完整分类与原错误未从当前可读目录找回，旧记录保持原样。
- 引导原有逻辑及存储 37/37。Wave K/L 有范围独立的窄屏和开关复验，M 原安装回执待找回。
- 剩余 5 个包逐项列于表内。Windows 签名覆盖安装与 86 条跨分支绑定继续按用户顺序。

## 2026-11-28 最后 5 个变更包复核

- 普通 Chat 找回两份原图及原正式任务的持久化回执。两个 Native 数据根分别核对字节摘要、完整解码、任务来源和唯一画布引用。服务端额度归属和完整阶段日志仍待证。
- Desktop V1 使用日常 2.1.89 安装包和隔离数据目录实测。本机生图、原件重开、连接失败提示及保存恢复已通过。真实文本和用户终验仍待证。
- Agent Presence、设计合成器、统一能力与连接契约中枢逐条回指可复用实现和缺口。三项未具备按原规格执行的完整入口。
- 新增两份编号轮次。累计 97 个变更包有验收记录，其中 2 个部分验收。签名升级等待安装器，86 条跨分支绑定留到最后。

## 2026-11-28 启动、文本与原始终端回执续验

- Desktop V1 纠正走查脚本的 Codex 隔离目录准备。日常 2.1.89 订阅真实文本及重开读回已验，用户整包走查仍开放。
- 普通 Chat 恢复并核对原 Native 下载、归档和本地提交终端回执。服务端逐图额度仍未证实。
- 新轮次只追加两包已证实事项，未关闭用户终验和额度缺口。

## 2026-11-28 三项领域实现

- Agent Presence 提交 d3ee7f29，设计合成器 fd510f40，统一能力中枢 19017c3d。三条独立分支共有 46 项定向用例及各自类型检查通过。
- 三条分支的治理诊断与共同基线 de315665 逐条一致。三项后续仍需各自生产接线和现场证据，编号验收计数保持 97/100。
- Windows 签名等待安装器，86 条跨分支绑定排在历史运行验收之后。

## 2026-11-28 验收轮次汇入交付分支

| 变更包 | 原始验收提交 | 汇入轮次 |
| --- | --- | --- |
| 设计合成器 | `81121cdc6626d71db3e79e0acb98767373d77269` | 第 1–3 轮 |
| 统一能力中枢 | `0c3c46889e1efca43a60583c06e4de4b84f66138` | 第 1–2 轮 |
| Agent Presence | `6042c2ec8d98b8f2bc84a2e1b9579ff4e6e902c7` | 第 1 轮 |

验收结论、编号和运行观察按表中 Git 对象汇入。六张超过仓库体积上限的原截图转为同尺寸 JPEG，Presence 日志以 TXT 保存原字节。普通 Chat 的重开截图也按同一规范收录。[原件清单](consolidated-evidence-manifest.json)保留原 Git 对象、完整摘要和归档路径。实现及独立复核保留在各自工作树。交付分支的全量检查对应交付分支自身的源码及汇入的验收记录。
