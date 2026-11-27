parent: TASK-KVIS-FORMAT-DELIVERY-20261127

# 2026-11-27 历史验收轮次追踪

以 GitHub main `6322adbb3d2c0fc46dd5e0ebab4fc5da585a4b0b` 为对照。本表覆盖这一轮起始的 100 个缺轮次变更包。已补 36 个轮次，待补 64 个。新轮次按各自附件实测范围成立。历史失败、独立复核与原包未验平台保留在各自记录中。

6 包找回原件或原始来源。其余 30 包用对应历史提交、当前生产入口或原规范允许的受控上游重新验证。界面和 CLI 分别保存实际截图或运行回执。早期全量验证和本次各复跑的具体范围见包内。旧外置报告根当前不可读。

Windows 签名升级等待适用的签名安装器。含分支名的只读交付检查仍额外报 86 条历史归属。按用户顺序，跨分支归属等待验收轮次后处理。

| # | 原包和规格 | 轮次 |
| --- | --- | --- |
| 1 | [2026-10-17-chat-migration](../2026-10-17-chat-migration/spec.md)，Spec：旧聊天无损迁移与普通聊天恢复 | 浏览器重开通过，仍需 Native 归档、续写和所有权恢复证据。 |
| 2 | [2026-10-18-chatgpt-image-archive](../2026-10-18-chatgpt-image-archive/spec.md)，Spec：普通 Chat 图片归档 | 需要原运行证据，或经授权的真实模型出图与 Desktop 保存、重开核验。 |
| 3 | [2026-10-18-coldstart-local](../2026-10-18-coldstart-local/spec.md)，Spec：启动恢复与同值持久化幂等 | 需要可追溯 Native 构建和受控资料副本，执行真正冷启、同值与状态变化对照。 |
| 4 | [2026-10-18-gateway-stream](../2026-10-18-gateway-stream/spec.md)，Spec：增量流、取消与一次响应边界 | [已重新验证](../2026-10-18-gateway-stream/acceptance/round-1.json) |
| 5 | [2026-10-18-issue-68-main-closeout](../2026-10-18-issue-68-main-closeout/spec.md)，Spec：Issue 68 main 合后结项 | [原 CI 包和 Native 截图](../2026-10-18-issue-68-main-closeout/acceptance/round-1.json) |
| 6 | [2026-10-18-local-guards](../2026-10-18-local-guards/spec.md)，Spec：本地安全检查、凭据状态和测试证据 | 待补。按原规格和验证记录核实对应环境。 |
| 7 | [2026-10-18-sidebar-canvas](../2026-10-18-sidebar-canvas/spec.md)，Spec：复用现有持久源和真实几何 | 生产 Web 宽图连线已复验，仍需同源 Native 隔离侧栏重启与持久化回执。 |
| 8 | [2026-10-21-figma-first-rules](../2026-10-21-figma-first-rules/spec.md)，Spec：Figma 设计真值与本地派生规范 | 待补。按原规格和验证记录核实对应环境。 |
| 9 | [2026-10-23-figma-04-mapping](../2026-10-23-figma-04-mapping/spec.md)，Spec：编号与平台差异 | 待补。按原规格和验证记录核实对应环境。 |
| 10 | [2026-10-24-canvas-performance](../2026-10-24-canvas-performance/spec.md)，Spec：画布轻量性能优化第一批 | [已重新验证](../2026-10-24-canvas-performance/acceptance/round-1.json) |
| 11 | [2026-10-24-figma-ui-governance](../2026-10-24-figma-ui-governance/spec.md)，Spec：治理范围与本地契约 | 寻找原 Figma 状态稿和对应页面证据，当前 Pen 只用于另起的现行验收。 |
| 12 | [2026-10-25-figma-04-05-rework](../2026-10-25-figma-04-05-rework/spec.md)，Spec：04/05设计整理与准确性 | 待补。按原规格和验证记录核实对应环境。 |
| 13 | [2026-10-25-figma-control-readability](../2026-10-25-figma-control-readability/spec.md)，Spec：Figma 先行修复 | 待补。按原规格和验证记录核实对应环境。 |
| 14 | [2026-10-26-ai-drama-canvas-research](../2026-10-26-ai-drama-canvas-research/spec.md)，历史研究范围补录 | [恢复原静态研究成果](../2026-10-26-ai-drama-canvas-research/acceptance/round-1.json) |
| 15 | [2026-10-26-kk-optimization-roadmap](../2026-10-26-kk-optimization-roadmap/spec.md)，路线草案范围 | 待补。按原规格和验证记录核实对应环境。 |
| 16 | [2026-10-27-figma-parity-audit](../2026-10-27-figma-parity-audit/spec.md)，Figma 复刻一致性审计规格 | 待补。按原规格和验证记录核实对应环境。 |
| 17 | [2026-10-28-capability-contract](../2026-10-28-capability-contract/spec.md)，声明与Port设计 | [已重新验证](../2026-10-28-capability-contract/acceptance/round-1.json) |
| 18 | [2026-10-28-evidence-pilot](../2026-10-28-evidence-pilot/spec.md)，证据与恢复契约 | [从 Git 恢复 62 个原件](../2026-10-28-evidence-pilot/acceptance/round-1.json) |
| 19 | [2026-10-28-figma-sync-governance](../2026-10-28-figma-sync-governance/spec.md)，Spec：Figma-first 同步治理与 03 页视觉审计 | 待补。按原规格和验证记录核实对应环境。 |
| 20 | [2026-10-28-four-document-coverage](../2026-10-28-four-document-coverage/spec.md)，范围及验收 | [恢复 4 份原文](../2026-10-28-four-document-coverage/acceptance/round-1.json) |
| 21 | [2026-10-28-inpaint-capability](../2026-10-28-inpaint-capability/spec.md)，P2边界与验收 | 两条蒙版路径实测通过。桌面裁切切回重绘时，拖动后的工具栏两次偏移 94 px，期望小于 2 px。历史 ON/OFF 严格对拍仍需原件。 |
| 22 | [2026-10-28-modularity-format](../2026-10-28-modularity-format/spec.md)，格式修复范围 | [已重新验证](../2026-10-28-modularity-format/acceptance/round-1.json) |
| 23 | [2026-10-28-modularity-p0](../2026-10-28-modularity-p0/spec.md)，TASK-MOD-P0 规格与复核裁定 | [已重新验证](../2026-10-28-modularity-p0/acceptance/round-1.json) |
| 24 | [2026-10-28-p3a-creation-image-edit](../2026-10-28-p3a-creation-image-edit/spec.md)，TASK-MOD-P3A 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 25 | [2026-10-28-p3b-creation-agent](../2026-10-28-p3b-creation-agent/spec.md)，TASK-MOD-P3B 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 26 | [2026-10-28-p3c-creation-local-service](../2026-10-28-p3c-creation-local-service/spec.md)，TASK-MOD-P3C 边界与验收 | [已重新验证](../2026-10-28-p3c-creation-local-service/acceptance/round-1.json) |
| 27 | [2026-10-28-p3d-creation-models](../2026-10-28-p3d-creation-models/spec.md)，TASK-MOD-P3D 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 28 | [2026-10-28-p3e-agent-memory-prompts](../2026-10-28-p3e-agent-memory-prompts/spec.md)，TASK-MOD-P3E 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 29 | [2026-10-28-provider-browser-contract](../2026-10-28-provider-browser-contract/spec.md)，当前契约、替代范围与保留项 | [已重新验证](../2026-10-28-provider-browser-contract/acceptance/round-1.json) |
| 30 | [2026-10-28-repo-layout-guard](../2026-10-28-repo-layout-guard/spec.md)，约束与验收 | [已重新验证](../2026-10-28-repo-layout-guard/acceptance/round-1.json) |
| 31 | [2026-10-28-repo-layout](../2026-10-28-repo-layout/spec.md)，ORG-1 验收 | [已重新验证](../2026-10-28-repo-layout/acceptance/round-1.json) |
| 32 | [2026-10-28-zod-security](../2026-10-28-zod-security/spec.md)，TASK-SEC-ZOD-20261028 规格 | 待补。按原规格和验证记录核实对应环境。 |
| 33 | [2026-10-29-p4-agent](../2026-10-29-p4-agent/spec.md)，TASK-MOD-P4-AGENT 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 34 | [2026-10-29-p4-creation](../2026-10-29-p4-creation/spec.md)，TASK-MOD-P4-CREATION 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 35 | [2026-10-29-p4-models](../2026-10-29-p4-models/spec.md)，TASK-MOD-P4-MODELS 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 36 | [2026-10-29-p4-plugins](../2026-10-29-p4-plugins/spec.md)，TASK-MOD-P4-PLUGINS 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 37 | [2026-10-29-p4-remaining](../2026-10-29-p4-remaining/spec.md)，TASK-MOD-P4-REMAINING 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 38 | [2026-10-29-p4-skills](../2026-10-29-p4-skills/spec.md)，TASK-MOD-P4-SKILLS 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 39 | [2026-10-29-p5-plugin-permissions](../2026-10-29-p5-plugin-permissions/spec.md)，TASK-MOD-P5 边界与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 40 | [2026-10-29-p6-1-comfy-canvas](../2026-10-29-p6-1-comfy-canvas/spec.md)，P6.1 规格 | 待补。按原规格和验证记录核实对应环境。 |
| 41 | [2026-10-29-p6-image-host](../2026-10-29-p6-image-host/spec.md)，图片能力任务接线 Spec | 待补。按原规格和验证记录核实对应环境。 |
| 42 | [2026-10-29-p6-layer-split](../2026-10-29-p6-layer-split/spec.md)，图层拆分 Spec | 待补。按原规格和验证记录核实对应环境。 |
| 43 | [2026-10-29-p6-outpaint](../2026-10-29-p6-outpaint/spec.md)，扩图 Spec | 待补。按原规格和验证记录核实对应环境。 |
| 44 | [2026-10-29-p6-upscale](../2026-10-29-p6-upscale/spec.md)，高清修复 Spec | 待补。按原规格和验证记录核实对应环境。 |
| 45 | [2026-10-29-p7-asset-lineage](../2026-10-29-p7-asset-lineage/spec.md)，资产溯源对齐 Spec | 待补。按原规格和验证记录核实对应环境。 |
| 46 | [2026-10-29-p8-composition](../2026-10-29-p8-composition/spec.md)，P8 规格 | 待补。按原规格和验证记录核实对应环境。 |
| 47 | [2026-10-30-main-physical-org6](../2026-10-30-main-physical-org6/spec.md)，验收与安全边界 | [从 Git 恢复 ORG6 1,200 份原件](../2026-10-30-main-physical-org6/acceptance/round-1.json) |
| 48 | [2026-11-01-handoff-takeover](../2026-11-01-handoff-takeover/spec.md)，Spec：主线接管与 P6 live 测试基线收口 | 本机 8188 和 18188 无监听服务。真实 P6 回放需具备原规定模型的本机 ComfyUI。 |
| 49 | [2026-11-01-p6-p7-delivery](../2026-11-01-p6-p7-delivery/spec.md)，P6/P7 体验补齐规格 | 找到了原验证说明。真实推理和产物仍需原报告/附件，或指定本机工作流现场回放。 |
| 50 | [2026-11-01-w1-gate-zero](../2026-11-01-w1-gate-zero/spec.md)，W1 Gate Zero 规格 | 待补。按原规格和验证记录核实对应环境。 |
| 51 | [2026-11-02-w1-browser-closeout](../2026-11-02-w1-browser-closeout/spec.md)，验收与边界 | 待补。按原规格和验证记录核实对应环境。 |
| 52 | [2026-11-03-comfy-production](../2026-11-03-comfy-production/spec.md)，交付范围 | 待补。按原规格和验证记录核实对应环境。 |
| 53 | [2026-11-03-mainline-reset](../2026-11-03-mainline-reset/spec.md)，验收与设计依据 | 待补。按原规格和验证记录核实对应环境。 |
| 54 | [2026-11-04-e2e-wiring](../2026-11-04-e2e-wiring/spec.md)，Spec：生产接线与兼容边界 | 待补。按原规格和验证记录核实对应环境。 |
| 55 | [2026-11-04-multimodal](../2026-11-04-multimodal/spec.md)，多模态提交与归档契约 | 待补。按原规格和验证记录核实对应环境。 |
| 56 | [2026-11-05-figma-local-sync](../2026-11-05-figma-local-sync/spec.md)，同步规格 | 待补。按原规格和验证记录核实对应环境。 |
| 57 | [2026-11-05-rules-figma-token-governance](../2026-11-05-rules-figma-token-governance/spec.md)，Spec — 规则体系重构与 Figma 全面同步 / 组件 Token 化（TASK-RULES-005） | 待补。按原规格和验证记录核实对应环境。 |
| 58 | [2026-11-05-step2-deep-water](../2026-11-05-step2-deep-water/spec.md)，契约与验收 | [已重新验证](../2026-11-05-step2-deep-water/acceptance/round-1.json) |
| 59 | [2026-11-06-ci-gate-repair](../2026-11-06-ci-gate-repair/spec.md)，主线同步门禁修复规格 | [恢复原 Mobile Web 工件](../2026-11-06-ci-gate-repair/acceptance/round-1.json) |
| 60 | [2026-11-06-dpapi-protector](../2026-11-06-dpapi-protector/spec.md)，Spec：DPAPI 保护器受控契约 | 待补。按原规格和验证记录核实对应环境。 |
| 61 | [2026-11-06-provider-cost-receipt](../2026-11-06-provider-cost-receipt/spec.md)，Spec：文本流报价进入任务发布 | [已重新验证](../2026-11-06-provider-cost-receipt/acceptance/round-1.json) |
| 62 | [2026-11-06-task-cost-archive](../2026-11-06-task-cost-archive/spec.md)，Spec：原生归档接入成本回执 | 待补。按原规格和验证记录核实对应环境。 |
| 63 | [2026-11-08-agent-security-provenance](../2026-11-08-agent-security-provenance/spec.md)，Agent 依赖暴露面与插件隔离复核规范 | 待补。按原规格和验证记录核实对应环境。 |
| 64 | [2026-11-09-agent-body-parser](../2026-11-09-agent-body-parser/spec.md)，Agent body-parser 最小安全修复规范 | [已重新验证](../2026-11-09-agent-body-parser/acceptance/round-1.json) |
| 65 | [2026-11-09-companion-backup-import](../2026-11-09-companion-backup-import/spec.md)，契约与验收 | 等待隔离 Native 导入执行，按原 v2/v3 fixtures 验证预检、发布和源原件保全。 |
| 66 | [2026-11-09-figma-ui-align](../2026-11-09-figma-ui-align/spec.md)，Spec：Figma 对齐范围 | 待补。按原规格和验证记录核实对应环境。 |
| 67 | [2026-11-09-local-closure](../2026-11-09-local-closure/spec.md)，验收与存储保护规格 | 待补。按原规格和验证记录核实对应环境。 |
| 68 | [2026-11-10-agent-presence](../2026-11-10-agent-presence/spec.md)，Agent 多光标 Presence 规格 | 原包还是路线图，需先核实任务对应功能是否实现。 |
| 69 | [2026-11-10-closeout-freeze](../2026-11-10-closeout-freeze/spec.md)，收口冻结与整合登记规范 | 待补。按原规格和验证记录核实对应环境。 |
| 70 | [2026-11-10-design-composer](../2026-11-10-design-composer/spec.md)，代码驱动设计排版与自动合成规格 | 原包还是路线图，需先核实任务对应功能是否实现。 |
| 71 | [2026-11-10-onboarding-primary-agent](../2026-11-10-onboarding-primary-agent/spec.md)，首次引导选择主 Agent 规格（未来需求，未实现） | 原包还是路线图，需先核实任务对应功能是否实现。 |
| 72 | [2026-11-10-parallel-b-figma-ui](../2026-11-10-parallel-b-figma-ui/spec.md)，Evidence matrix scope | 待补。按原规格和验证记录核实对应环境。 |
| 73 | [2026-11-10-ui-contract-fix-r2](../2026-11-10-ui-contract-fix-r2/spec.md)，UI contract fix scope | [已重新验证](../2026-11-10-ui-contract-fix-r2/acceptance/round-1.json) |
| 74 | [2026-11-10-ui-contract-r2](../2026-11-10-ui-contract-r2/spec.md)，Contract scope | 待补。按原规格和验证记录核实对应环境。 |
| 75 | [2026-11-10-ui-runtime-r2](../2026-11-10-ui-runtime-r2/spec.md)，UI runtime lane scope | [已重新验证](../2026-11-10-ui-runtime-r2/acceptance/round-1.json) |
| 76 | [2026-11-11-governance-v3](../2026-11-11-governance-v3/spec.md)，需求：治理 v3（一表·一卡·一规则）+ 插件化底座 | [已重新验证](../2026-11-11-governance-v3/acceptance/round-1.json) |
| 77 | [2026-11-11-next-wave-g-ui](../2026-11-11-next-wave-g-ui/spec.md)，Scope | [已重新验证](../2026-11-11-next-wave-g-ui/acceptance/round-1.json) |
| 78 | [2026-11-11-parallel-dispatch](../2026-11-11-parallel-dispatch/spec.md)，并行收口轨道规范 | 待补。按原规格和验证记录核实对应环境。 |
| 79 | [2026-11-11-plugin-kernel-a1](../2026-11-11-plugin-kernel-a1/spec.md)，Spec：插件底座契约与加载器 | [已重新验证](../2026-11-11-plugin-kernel-a1/acceptance/round-1.json) |
| 80 | [2026-11-11-plugin-mcp-projection-a2](../2026-11-11-plugin-mcp-projection-a2/spec.md)，A2 投影契约 | [已重新验证](../2026-11-11-plugin-mcp-projection-a2/acceptance/round-1.json) |
| 81 | [2026-11-11-r2-regression](../2026-11-11-r2-regression/spec.md)，范围与验收 | 待补。按原规格和验证记录核实对应环境。 |
| 82 | [2026-11-11-unified-capability-contract](../2026-11-11-unified-capability-contract/spec.md)，统一能力与连接契约中枢规格（未来需求，未实现） | 原包为跨模块路线图，需先核实该阶段实施和宿主入口。 |
| 83 | [2026-11-11-wave-k-l-m](../2026-11-11-wave-k-l-m/spec.md)，Wave K/L/M spec | 待补。按原规格和验证记录核实对应环境。 |
| 84 | [2026-11-11-wave-o-buttons](../2026-11-11-wave-o-buttons/spec.md)，Wave O 规格与边界 | [已重新验证](../2026-11-11-wave-o-buttons/acceptance/round-1.json) |
| 85 | [2026-11-12-ai-gateway-s1](../2026-11-12-ai-gateway-s1/spec.md)，S1 契约 | [已重新验证](../2026-11-12-ai-gateway-s1/acceptance/round-1.json) |
| 86 | [2026-11-15-reference-replacement](../2026-11-15-reference-replacement/spec.md)，U2C 参考图替换 | [已重新验证](../2026-11-15-reference-replacement/acceptance/round-1.json) |
| 87 | [2026-11-16-agent-native-control-m1](../2026-11-16-agent-native-control-m1/spec.md)，M1 应用控制面 | 待补。按原规格和验证记录核实对应环境。 |
| 88 | [2026-11-16-agent-native-safety-m2](../2026-11-16-agent-native-safety-m2/spec.md)，历史规格索引 | 待补。按原规格和验证记录核实对应环境。 |
| 89 | [2026-11-16-canvas-layered-s2](../2026-11-16-canvas-layered-s2/spec.md)，S2 分层画布契约 | [已重新验证](../2026-11-16-canvas-layered-s2/acceptance/round-1.json) |
| 90 | [2026-11-16-comfy-local-starter](../2026-11-16-comfy-local-starter/spec.md)，从本机模型组装 ComfyUI 文生图工作流 | 待补。按原规格和验证记录核实对应环境。 |
| 91 | [2026-11-16-model-picker-parity](../2026-11-16-model-picker-parity/spec.md)，模型选择器五态同步 | [已重新验证](../2026-11-16-model-picker-parity/acceptance/round-1.json) |
| 92 | [2026-11-16-ui-optical-metrics](../2026-11-16-ui-optical-metrics/spec.md)，光学度量规格 | [已重新验证](../2026-11-16-ui-optical-metrics/acceptance/round-1.json) |
| 93 | [2026-11-17-agent-loop](../2026-11-17-agent-loop/spec.md)，宿主无关 Agent Loop | [已重新验证](../2026-11-17-agent-loop/acceptance/round-1.json) |
| 94 | [2026-11-17-agent-signal-pipeline](../2026-11-17-agent-signal-pipeline/spec.md)，后台事件语义管道 | [已重新验证](../2026-11-17-agent-signal-pipeline/acceptance/round-1.json) |
| 95 | [2026-11-17-agent-team-mode](../2026-11-17-agent-team-mode/spec.md)，7C Agent 团队协作 | [已重新验证](../2026-11-17-agent-team-mode/acceptance/round-1.json) |
| 96 | [2026-11-17-headless-route-kernel](../2026-11-17-headless-route-kernel/spec.md)，路由与无头宿主契约 | [已重新验证](../2026-11-17-headless-route-kernel/acceptance/round-1.json) |
| 97 | [2026-11-17-memory-review-surface](../2026-11-17-memory-review-surface/spec.md)，ADR · 来源、终态回执与可恢复删除 | [已重新验证](../2026-11-17-memory-review-surface/acceptance/round-1.json) |
| 98 | [2026-11-17-unified-gateway-core](../2026-11-17-unified-gateway-core/spec.md)，统一网关核心与全场景融合实施规格 | [已重新验证](../2026-11-17-unified-gateway-core/acceptance/round-1.json) |
| 99 | [2026-11-21-whole-product-v1](../2026-11-21-whole-product-v1/spec.md)，Spec：Desktop 整包 V1 | 待补。按原规格和验证记录核实对应环境。 |
| 100 | [2026-11-22-model-gateway-store](../2026-11-22-model-gateway-store/spec.md)，Spec：统一模型网关与本地模型商店 | 受控推荐有现行浏览器覆盖。大文件下载、原子发布、GPU FastVideo 仍需原生实机。 |

## 本轮代表性证据

- ORG6 以原迁出提交与其父提交为准，恢复 1,200 份原件、160,288,854 字节，逐份读回匹配 60 份原清单。
- Issue 68 原 CI 验收包含 827 项 Edge 记录和 11 项 Windows 隔离验收。归档试点按原清单恢复 62 份原件。另有四份架构原文完整匹配原来源摘要。
- 11 月 6 日原质量运行的 Mobile Web 归档含 40 项通过。同一运行的完整 Verify 仍为历史失败。
- 生产浏览器批次取得 81/81、57/57 和 227 通过、1 跳过。组合站 Mobile Web 有 49/49。模型选择器独立移动复验 2/2。
- 图片编辑追加批次 28 通过、1 失败，串行复验 2 通过、1 失败。失败范围是 1440 宽的桌面图片编辑模式切回后工具栏位置。原断言和失败记录保留。
- 受控网关及契约定向用例 49/49。实时回执含 HTTP 和直连共享租约、旧路由派单前拒绝、实际任务发布首张报价，以及架构 R1–R8 零新增。
