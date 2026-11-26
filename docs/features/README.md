# 功能总览与状态看板

> 本文件由 `docs/features/features.registry.json` 经 `npm run features:write` 生成，请勿手改。
> 每个功能的人类可读入口是同目录 `feat-*.md` 卡片；任务进度以 [`../governance/task-ledger.json`](../governance/task-ledger.json) 为权威。
> 演示功能后端化的分批顺序见 [`BACKEND-ROADMAP.md`](BACKEND-ROADMAP.md)。

## 状态定义（任何 AI 必须按此口径汇报）

| 状态 | 含义 |
| --- | --- |
| REAL | 声明范围内真实可用；各适用平台均有同态运行证据和 DONE/PASS 任务；未覆盖的外部服务能力不得据此宣称完成 |
| PARTIAL | 部分子能力真实可用、部分未接或未验证；卡片必须逐条列清已 REAL 部分与差距 |
| PROTOTYPE | 只有 UI、本地 fixture 或固定演示素材，无真实后端；界面必须显式标注 Prototype |
| PLANNED | 只有计划/设计，无实现或无 UI |

当前共 **50** 个功能：REAL（真实可用）9、PARTIAL（部分可用）37、PROTOTYPE（仅演示/UI）3、PLANNED（仅计划）1。

## 如何新增一个功能（任何 AI 照此执行）

1. 复制 [`_feature-template.md`](_feature-template.md) 为 `docs/features/feat-<name>.md`，填全入口、代码位置、测试、当前能力与差距。
2. 在 `features.registry.json` 增加一条记录，状态从 PROTOTYPE/PLANNED 起步，并关联账本任务（新工作先在 task-ledger.json 建任务）。
3. 运行 `npm run features:write` 重新生成本看板，并刷新 [`../architecture/KK-CONTROL-FLOW-MAP.md`](../architecture/KK-CONTROL-FLOW-MAP.md) 进度快照；再运行 `npm run features:check`（已并入 `npm run lint`/`verify`）。
4. 同步更新控制流主图中该 FEAT 的完整/进行中标签与实线/虚线（见 `KK-CONTROL-FLOW-MAP` §0）。
5. 功能做到 REAL 必须有同态运行证据（Web 与 Desktop 分别验证），并更新卡片、账本与 `docs/PROGRESS.md`；证据不足只能标 PARTIAL/PROTOTYPE。

## 画布

| ID | 功能 | 状态 | 卡片 | 关联任务 |
| --- | --- | --- | --- | --- |
| FEAT-001 | 创作画布（节点/连线/编辑） | REAL（真实可用） | [卡片](feat-001-canvas-workbench.md) | T2, UI-004, TASK-UI-006, TASK-CANVAS-KAWORKAI-001, TASK-UI-011, TASK-CANVAS-SYNC-20261014, TASK-CANVAS-WIDE-PORT-20261014, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014, TASK-CODEX-HOME-20261015, TASK-CANVAS-PERF-20261024 |
| FEAT-036 | 画布图片对比 | REAL（真实可用） | [卡片](feat-036-image-compare.md) | TASK-COMPARE-001, TASK-COMPARE-002, UI-004 |
| FEAT-039 | 画布喜欢、标签与分类搜索 | PARTIAL（部分可用） | [卡片](feat-039-canvas-collections.md) | TASK-UI-CONSOLIDATE-20261014, TASK-PROTOCOL-CLI-20261014, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014 |
| FEAT-043 | 进阶画布操作 | PARTIAL（部分可用） | [卡片](feat-043-advanced-canvas.md) | TASK-E2E-WIRING-20261104, TASK-DEEP-WATER-20261105 |

## 创作生成

| ID | 功能 | 状态 | 卡片 | 关联任务 |
| --- | --- | --- | --- | --- |
| FEAT-002 | BYOK 图片生成与持久任务宿主 | PARTIAL（部分可用） | [卡片](feat-002-image-generation.md) | T5, TASK-PROV-001, EXT-PROVIDER, TASK-AGENT-001, TASK-AGENT-004, TASK-AGENT-008, TASK-PROV-005, TASK-PROV-006, TASK-CODEX-HOME-20261015, TASK-CODEX-REF-20261015, TASK-KK-UNIFIED-20261015, TASK-AUDIT-REPAIR-20261017 |
| FEAT-003 | 图片比例与清晰度参数 | PARTIAL（部分可用） | [卡片](feat-003-image-parameters.md) | BACKEND-IMAGE-PARAMS, TASK-AGENT-001, TASK-MODEL-001, TASK-KK-UNIFIED-20261015 |
| FEAT-004 | ComfyUI 本地出图链 | REAL（真实可用） | [卡片](feat-004-comfyui.md) | T6, EXT-COMFY, TASK-KK-UNIFIED-20261015, TASK-MOD-P6-1, TASK-COMFY-IMAGE-20261103 |
| FEAT-005 | ComfyUI 工作流库（本地管理） | REAL（真实可用） | [卡片](feat-005-comfyui-workflows.md) | T6, TASK-CAP-001, TASK-DS-002, TASK-KK-UNIFIED-20261015, TASK-MOD-P6-1, TASK-COMFY-IMAGE-20261103 |
| FEAT-006 | 视频生成节点 | PARTIAL（部分可用） | [卡片](feat-006-video-generation.md) | BACKEND-MEDIA-001, TASK-MINIMAX-001, EXT-PROVIDER, TASK-KK-UNIFIED-20261015 |
| FEAT-007 | 音频生成节点 | PARTIAL（部分可用） | [卡片](feat-007-audio-generation.md) | BACKEND-MEDIA-001, EXT-PROVIDER, TASK-UI-005 |
| FEAT-008 | 文本创作节点 | PARTIAL（部分可用） | [卡片](feat-008-text-node.md) | BACKEND-TEXT-NODE, TASK-UI-005, T5, TASK-PROV-006, EXT-PROVIDER, TASK-KK-UNIFIED-20261015 |
| FEAT-009 | 对话与模型聊天 | PARTIAL（部分可用） | [卡片](feat-009-conversation.md) | T4, BACKEND-CONVERSATION, TASK-UI-005, TASK-AGENT-001, TASK-AGENT-002, TASK-AGENT-003, TASK-AGENT-004, TASK-AGENT-005, TASK-AGENT-007, TASK-AGENT-008, TASK-AGENT-RECOVERY-20261013, TASK-CANVAS-SYNC-20261014, TASK-AGENT-UX-20261014, TASK-CODEX-HOME-20261015, TASK-KK-UNIFIED-20261015, TASK-AUDIT-REPAIR-20261017, TASK-CHAT-MIGRATION-20261017 |
| FEAT-010 | 语音输入 | PARTIAL（部分可用） | [卡片](feat-010-voice-input.md) | TASK-CAP-001 |
| FEAT-029 | 提示词库 | PARTIAL（部分可用） | [卡片](feat-029-prompt-library.md) | TASK-UI-005, BACKEND-PLATFORM |
| FEAT-031 | 统一任务态契约 | PARTIAL（部分可用） | [卡片](feat-031-unified-task-state.md) | TASK-TASKSTATE-001, TASK-TASKSTATE-002, BACKEND-MEDIA-001, TASK-KK-UNIFIED-20261015 |
| FEAT-035 | 图片蒙版编辑 | PARTIAL（部分可用） | [卡片](feat-035-image-mask-editing.md) | TASK-IMAGE-EDIT-001, TASK-IMAGE-EDIT-VERIFY-002, TASK-MOD-P2, TASK-MOD-P3A, TASK-MOD-P4-CREATION, TASK-MOD-P4-REMAINING, TASK-COMFY-IMAGE-20261103 |
| FEAT-040 | 扩图 | REAL（真实可用） | [卡片](feat-040-outpaint.md) | TASK-MOD-P6-OUTPAINT, TASK-COMFY-IMAGE-20261103 |
| FEAT-041 | 高清修复 | REAL（真实可用） | [卡片](feat-041-upscale.md) | TASK-MOD-P6-UPSCALE, TASK-COMFY-IMAGE-20261103 |
| FEAT-042 | 图层拆分 | REAL（真实可用） | [卡片](feat-042-layer-split.md) | TASK-MOD-P6-LAYER-SPLIT, TASK-COMFY-IMAGE-20261103 |
| FEAT-044 | 分镜、光学与逐帧拉片 | PARTIAL（部分可用） | [卡片](feat-044-storyboard-optics-shots.md) | TASK-E2E-WIRING-20261104, TASK-DEEP-WATER-20261105 |

## 智能能力

| ID | 功能 | 状态 | 卡片 | 关联任务 |
| --- | --- | --- | --- | --- |
| FEAT-011 | 本地技能 Skills | PARTIAL（部分可用） | [卡片](feat-011-skills.md) | TASK-CAP-001, TASK-DS-002, TASK-MOD-P4-SKILLS |
| FEAT-012 | MCP 客户端 | PARTIAL（部分可用） | [卡片](feat-012-mcp.md) | TASK-CAP-001, BACKEND-MCP-AUTO, TASK-AGENT-001, TASK-AGENT-003, TASK-MINIMAX-001, TASK-MCP-PROTO-001, TASK-MCP-REGISTRY-001, TASK-MCP-REGISTRY-002, TASK-CANVAS-SYNC-20261014, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014 |
| FEAT-013 | 连接器目录 | PARTIAL（部分可用） | [卡片](feat-013-connectors.md) | TASK-CAP-001, TASK-MINIMAX-001, TASK-UI-005, PLUGIN-DESKTOP-001, TASK-PLUGIN-DEV-001, TASK-PLUGIN-RECOVERY-001, TASK-PLUGIN-MARKDOWN-001, TASK-DESKTOP-FLUSH-001, TASK-MOD-P4-PLUGINS, TASK-MOD-P5 |
| FEAT-030 | Agent 编排与画布交付契约 | PARTIAL（部分可用） | [卡片](feat-030-agent-orchestration.md) | TASK-ORCH-001, TASK-ORCH-002, TASK-ORCH-003, TASK-CANVAS-001, TASK-UI-CLASSIFY-20261013, TASK-KK-UNIFIED-20261015, TASK-MOD-P3B, TASK-MOD-P3E, TASK-MOD-P4-AGENT, TASK-MOD-P4-REMAINING, TASK-E2E-WIRING-20261104 |
| FEAT-032 | 多供应商接入与多目标配置 | PARTIAL（部分可用） | [卡片](feat-032-provider-connectivity.md) | TASK-PROV-002, TASK-PROV-003, TASK-PROV-004, TASK-UI-CONSOLIDATE-20261014, TASK-PROTOCOL-CLI-20261014, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014, TASK-KK-UNIFIED-20261015, TASK-AUDIT-REPAIR-20261017 |
| FEAT-045 | 反推提示词流程编排 | PARTIAL（部分可用） | [卡片](feat-045-reverse-prompt-flow.md) | TASK-FEAT-045-20261109 |
| FEAT-046 | 视觉反推 vision.caption | PROTOTYPE（仅演示/UI） | [卡片](feat-046-vision-caption.md) | TASK-FEAT-046-20261109 |
| FEAT-047 | Agent 调度注册表与预算门 | PROTOTYPE（仅演示/UI） | [卡片](feat-047-agent-dispatch.md) | TASK-FEAT-047-20261109 |

## 平台服务

| ID | 功能 | 状态 | 卡片 | 关联任务 |
| --- | --- | --- | --- | --- |
| FEAT-017 | 账号与登录 | PARTIAL（部分可用） | [卡片](feat-017-account.md) | BACKEND-PLATFORM, T10, TASK-KK-UNIFIED-20261015 |
| FEAT-018 | 积分、订阅与平台额度 | PARTIAL（部分可用） | [卡片](feat-018-credits.md) | BACKEND-PLATFORM, T10, TASK-KK-UNIFIED-20261015 |
| FEAT-019 | 云端保存与多端同步 | PARTIAL（部分可用） | [卡片](feat-019-cloud-sync.md) | BACKEND-PLATFORM, T10, T9, TASK-KK-UNIFIED-20261015 |
| FEAT-020 | 长期记忆服务 | PARTIAL（部分可用） | [卡片](feat-020-memory.md) | TASK-MEMORY-001, TASK-MEMORY-002, BACKEND-PLATFORM, T10, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014, TASK-MOD-P3E, TASK-E2E-WIRING-20261104 |
| FEAT-021 | 应用内代理 | PARTIAL（部分可用） | [卡片](feat-021-proxy.md) | BACKEND-PLATFORM, TASK-UI-005, TASK-KKD-DESKTOP-PROXY-20261121 |
| FEAT-037 | Web 本机伴随服务 | PARTIAL（部分可用） | [卡片](feat-037-web-local-service.md) | TASK-LOCAL-SERVICE-001, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014, TASK-KK-UNIFIED-20261015, TASK-MOD-P3C |
| FEAT-048 | 配置代理工具 kk_config_* | PARTIAL（部分可用） | [卡片](feat-048-config-tools.md) | TASK-FEAT-048-20261109 |

## 系统与数据

| ID | 功能 | 状态 | 卡片 | 关联任务 |
| --- | --- | --- | --- | --- |
| FEAT-014 | 素材库与资产管理 | REAL（真实可用） | [卡片](feat-014-assets.md) | T3a, TASK-PERF-ASSETS-001, PERF-001, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014, TASK-KK-UNIFIED-20261015, TASK-AUDIT-REPAIR-20261017, TASK-CHAT-MIGRATION-20261017, TASK-MOD-P7 |
| FEAT-015 | 项目与项目包 | REAL（真实可用） | [卡片](feat-015-projects.md) | T3a, T3b, T9, TASK-DS-002, TASK-PROJECT-SIDEBAR-001, TASK-KK-UNIFIED-20261015 |
| FEAT-016 | 任务工作台与审批 | PARTIAL（部分可用） | [卡片](feat-016-task-workbench.md) | T4, T5, UI-003, TASK-UI-006, TASK-ORCH-002, TASK-TASKSTATE-001, TASK-AGENT-UX-20261014 |
| FEAT-022 | 设置中心 | PARTIAL（部分可用） | [卡片](feat-022-settings.md) | TASK-PROV-001, UI-004, TASK-DS-001, TASK-DS-002, TASK-UI-005, TASK-AGENT-001, TASK-AGENT-RECOVERY-20261013, TASK-UI-CONSOLIDATE-20261014, TASK-CCSWITCH-LEARN-20261014, TASK-PROTOCOL-CLI-20261014, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014, TASK-SETTINGS-LATEST-20261015, TASK-KK-UNIFIED-20261015 |
| FEAT-023 | 导航、侧栏与多创作页 | PARTIAL（部分可用） | [卡片](feat-023-navigation.md) | TASK-UI-DISMISS-002, UI-004, TASK-UI-006, TASK-PROJECT-SIDEBAR-001, TASK-UI-013, TASK-UI-CONSOLIDATE-20261014, TASK-KK-UNIFIED-20261015 |
| FEAT-025 | 生产生成去演示与显式离线夹具 | PARTIAL（部分可用） | [卡片](feat-025-demo-media.md) | UI-003, BACKEND-MEDIA-001, BACKEND-TEXT-NODE |
| FEAT-026 | Windows 启动器与分享包 | PARTIAL（部分可用） | [卡片](feat-026-launcher.md) | T7, TASK-DESKTOP-INSTALLER-001, TASK-LAUNCH-001, TASK-PROTOCOL-CLI-20261014, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014, TASK-KK-UNIFIED-20261015 |
| FEAT-049 | 功能开关体系 | PARTIAL（部分可用） | [卡片](feat-049-feature-flags.md) | TASK-FEAT-049-20261109 |
| FEAT-050 | 设置三层导航 | PARTIAL（部分可用） | [卡片](feat-050-settings-three-tier.md) | TASK-FEAT-050-20261109 |
| FEAT-051 | 软件更新页 | PROTOTYPE（仅演示/UI） | [卡片](feat-051-app-update.md) | TASK-FEAT-051-20261109 |

## 后端服务

| ID | 功能 | 状态 | 卡片 | 关联任务 |
| --- | --- | --- | --- | --- |
| FEAT-024 | Generation Gateway/Worker（持久后端） | PARTIAL（部分可用） | [卡片](feat-024-gateway.md) | T5, T8 |
| FEAT-038 | 多平台 AI 模型网关 | PARTIAL（部分可用） | [卡片](feat-038-ai-model-gateway.md) | TASK-AI-GATEWAY-001, TASK-LOCAL-GUARDS-20261018, TASK-MOD-P3D, TASK-MOD-P4-MODELS |
| FEAT-052 | 本地模型商店与统一网关路由 | PARTIAL（部分可用） | [卡片](feat-052-local-model-store-and-gateway-routing.md) | TASK-MODEL-GW-20261122 |

## 未来规划

| ID | 功能 | 状态 | 卡片 | 关联任务 |
| --- | --- | --- | --- | --- |
| FEAT-027 | Astra 研究助手 | PLANNED（仅计划） | [卡片](feat-027-astra.md) | TASK-ASTRA-001, BACKEND-ASTRA-001 |
| FEAT-028 | Mobile 适配 | PARTIAL（部分可用） | [卡片](feat-028-mobile.md) | TASK-MOBILE-COMPOSER-001, T12, TASK-MOBILE-12AI-001, TASK-UI-CONSOLIDATE-20261014, TASK-PROTOCOL-CLI-20261014, TASK-222-ACTIONS-20261014, TASK-223-ACTIONS-20261014, TASK-WEB-RELEASE-20261017 |

## 门禁

- `npm run features:check` 校验：卡片状态元数据和固定章节、路径在仓库内且类型正确、任务 ID、非 REAL 关联开放任务（排除 DONE/OBSOLETE）、REAL 非空入口/代码/测试与 DONE/PASS 任务、platforms 各平台的 runtimeEvidence 文件、全部卡片登记及看板一致。
- 门禁验证证据的结构与路径；证据内容、来源新鲜度和声明范围仍须独立审查，不能靠创建空文件证明真实能力。
- 该检查已并入 `npm run lint` 与 `npm run verify`；新增/改动功能却不更新登记册会直接失败。
