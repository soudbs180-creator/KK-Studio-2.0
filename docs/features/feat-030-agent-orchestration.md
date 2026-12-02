# Agent 编排与画布交付契约（FEAT-030）

KVIS 的逐候选回执绑定归档原件。局部重绘后可进入复审确认，审核全部通过后仍需结果审批。[回执与兼容决策](../changes/2026-11-26-kvis-priority-fixes/adr-visual-review-receipts.md)

KVIS 的阶段费用累积在同一方案。接管后按当前画布重排，保留归档成果并重新审批。[预算与重排契约](../changes/2026-11-26-kvis-priority-fixes/adr-visual-budget-takeover.md)

KVIS 方向比选保存完整审核依据。用户选定通过审核的方向后，唯一精绘步骤进入独立审批。[方向比选与报告归档](../changes/2026-11-26-kvis-priority-fixes/adr-visual-directions.md)

KVIS 任务工作台支持保存产品档案、按当前画布指定六种参考图用途，并在试稿计划审批中核对档案版本和逐图影响范围。[项目档案与用途隔离](../changes/2026-11-26-kvis-priority-fixes/adr-product-visual-inputs.md)

KVIS 画布 Agent 可从当前方案保存本地构图示意。`kk_visual_archive_guide` 使用指定方案修订，归档 PNG 参考卡后返回素材与节点 ID。[构图归档验收条件](../changes/2026-11-26-kvis-priority-fixes/spec.md#本地构图示意归档)

单产品蒙版保真方案可接纳现有编辑器归档的结果。工作台按指定标准图与保护区核验，独立审核另行确认候选和标准图。 [产品保真验收条件](../changes/2026-11-26-kvis-priority-fixes/spec.md#单产品蒙版保真)

- 状态：PARTIAL
- 领域：intelligence
- 最近更新：2026-11-17
- 关联任务：TASK-ORCH-001, TASK-ORCH-002, TASK-ORCH-003, TASK-CANVAS-001, TASK-E2E-WIRING-20261104

## 用户可见入口

- 7C 通过 `kk_agent_run_team` 在可写画布发起本机文本团队，`kk_agent_get_team` 按运行 ID 查询裁决和工单。单兵继续使用 AgentLoop。团队支持按依赖顺序、带轮次裁决的 supervisor 以及并行 swarm。派发审批、结果裁决与接管使用画布状态栏。 [7C 规格](../changes/2026-11-17-agent-team-mode/spec.md)

- 能力：本地阶段计划采用 plan_review → doing → result_review → done；批准计划后签发并持久化 User Mandate，按依赖执行真实任务，结果仍须审批。拒绝计划进入 blocked，解除阻断只重置失败工作项。
- 当前 UI 入口：任务工作台 → Plan（阶段计划）；查看模型及参数，批准并执行、取消、结果审批、选项返工、空阶段拒绝、解除阻断与重新申请审批共用原编排器。unknown 任务必须核对受理，不能重复提交。
- Desktop / Web 差异：领域层与工具面两端一致；Agent MCP 注册（plan 工具面接入 Codex）由 BACKEND-MCP-AUTO（TASK-MCP-AUTO）负责，当前尚未接入，仅以宿主纯函数形态存在。

## 代码位置

- 前端：`src/domain/stagePlan.ts`（状态机）、`src/features/agent/orchestrator.ts`（编排器+工具面）、`src/features/agent/agentHost.ts`（宿主注入）、`src/features/agent/agentCanvas.ts`（交付契约）；`TaskWorkbench.tsx`、`TaskWorkbenchContent.tsx`、`TaskWorkbenchStages.tsx`、`StagePlanDetail.tsx`（阶段 UI），`src/App.tsx` 创建共享实例。
- 桌面 Rust：`src-tauri/src/project_package_snapshot.rs`（计划字段校验）、`src-tauri/src/project_package.rs`（计划素材原件打包）
- 服务端：无（阶段计划本地持久化，云端化属平台波次）
- 数据/存储：`CreationProject.stagePlans` 随 Web 本地快照或 Desktop creation-v2 快照保存，项目包导出/导入保留计划及其引用原件。

## 测试与证据

- 本轮TASK-ORCH-002本地AC DONE：领域/实际持久hook定向46/46、Stage浏览器12/12，完整verify根638/646、Agent172/174（原skip8/2）、browser389/389零retry；production Tauri审批/返工/重启和真实CAS冲突/草稿恢复通过。源码HEAD 41dd865独立复验PASS，最终文档精确SHA收据另记，见[本轮验证](../changes/2026-10-08-stage-workbench/verification.md)。以下数字是历史证据。
- 单测：`tests/unit/stagePlan.test.ts`、`tests/unit/orchestrator.test.ts`、`tests/unit/creationSaveQueue.test.ts`、`tests/unit/agentCanvas.test.ts`；历史全量 Node 422/422 通过。
- 浏览器回归：历史300/300；本轮新增 `tests/browser/stage-workbench.spec.ts` 的真实 App/IndexedDB 审批流，Desktop 对应 `tests/desktop/stage-workbench.mjs`。
- Rust 历史验收：项目包导出/导入及重复身份拒绝回归82/82；本轮Desktop GUI范围为上列本地审批/保存/冲突恢复，真实生成与正式发布未验收。
- 变更与验证证据：`docs/changes/2026-09-23-agent-orchestration/verification.md`

新主线历史验收：

- 单测：`tests/unit/stagePlan.test.ts`、`tests/unit/orchestrator.test.ts`、`tests/unit/agentCanvas.test.ts`；本轮 Node 全量 710 项（702 pass、0 fail、8 Windows skip）。
- 浏览器回归：全量 388/388 通过，包含阶段计划 Plan 标签与审批专项回归。
- Rust 测试 / 实机验收：项目包导出/导入及重复身份拒绝回归，当前 97/97 Rust 全量通过；Desktop GUI 与正式发布未验收。
- 变更与验证证据：`docs/changes/2026-10-03-incomplete-tasks/verification.md`

## 当前能力

- 已实现的本地领域与工作台能力（审批和持久化已有本地 fixture 端到端验收）：
  - Stage 状态机：doing / plan_review / blocked / result_review / done，CAS 推进（乐观锁），非法迁移与并发冲突拦截；计划审批前不得执行，全部工作项成功后才能请求结果审批或完成；
  - 编排器：计划物化（同 id 同定义重放保留进度，不同定义拒绝覆盖；写前校验）、审批决策（plan/result 两门）、异常阻断、解除阻断并只重试失败工作项、待审批汇总；
  - 结果审批拒绝由宿主指定返工项及可选新 prompt（省略时整个阶段返工）；关联下游工作项与旧素材引用失效，受影响的结果审批需重新进行；
  - 原提示词保持计划定义，返工执行提示词单独保存；已批准计划的有效提示词变更须重新通过计划审批，同 ID 原计划重放保留返工进度；
  - 工作项写入：按预期 revision 与合法状态迁移更新，审批后的迟到结果不得覆盖计划；依赖项须先成功，缺失、自依赖或环形依赖被拒绝；Web/Rust 项目包保留空计划字段与只由计划引用的素材原件，拒绝跨项目计划；
  - 计划工作项 ID 在所有阶段内唯一；重复 ID 在创建和项目包预检时拒绝，防止按 ID 更新误推进其它工作项。
  - MCP 风格工具面：plan_get_stage_status / plan_update_stage_state / plan_patch_stage / plan_replan（纯函数形态，供后续 MCP 注册）；Agent 工具不能自行完成 plan/result 审批或解除阻断，阶段操作与宿主审批均须携预期 revision；
  - 交付契约：图片产物必须携带 node_id 且已注册素材资产，文案产物必须带非空 provider 文本，否则在宿主/App 提交边界拦截并标记 unknown；本轮产物按 result 连线收集与摘要。
- 明确标注未接或待验：
  - TaskWorkbench计划审批与真实任务宿主执行已接；多阶段外部模型和当前Desktop终验待完成。主线plan_replan已实现增量重规划与接受前缀保护，但真实Agent注册尚未接入。
  - 工具面尚未注册到 Agent MCP 服务（BACKEND-MCP-AUTO）；
  - 复合 merge 工作项没有真实合成工作流时在签发前拒绝，不提供成功替身。

## 差距与后端化

- “UI 已显示但后端未接”的点：MCP plan 工具注册和合成工作流仍待接；阶段 UI 已接三阶段协调器并等待授权保存，高成本/远程门继续由现有 TaskExecutionApproval 控制。
- “已实现但未验证”的点：编排器驱动真实多视频任务未实机验证（媒体链路未闭合）。
- 变成 REAL 还缺什么：MCP 注册（BACKEND-MCP-AUTO）与当前 Desktop/真实多阶段模型验收；本地 fixture UI 验收不能替代外部能力。
- 外部依赖与阻断条件：无外部密钥依赖；媒体真实链路依赖供应商 Key（EXT-PROVIDER）。

## 变更记录

- 2026-11-05：批准计划签发 User Mandate 后执行真实任务，参数严格透传、唯一连接绑定、任务/节点身份持久化及取消/重试围栏。仍 PARTIAL，见[当前验证](../changes/2026-11-04-e2e-wiring/verification.md)。

- 2026-10-08：吸收 MiniMax 阶段审批入口，在原工作台/原项目状态上补 UI 和共享宿主接线；保留严格 revision、项目范围、依赖失效、原提示词及 unknown 围栏。功能仍 PARTIAL，详见[比较与融合顺序](../changes/2026-10-08-stage-workbench/comparison.md)。

- 2026-09-26：`9ddfcb5` 源码独立复审 PASS，Hosted verify/delivery 成功；功能仍为 PARTIAL，Desktop GUI、真实 Provider、MCP 注册与 UI 阶段视图未验收。详情见验证记录。

- 2026-10-03：`6ebaad8` 接入 TaskWorkbench Plan 标签与 plan/result 审批；`085b083` 补交付文本校验与不确定重试父任务锁定；`db84558` 补重启恢复时的重试子任务合并与重复提交防线；`760b3e0` 补终态回执解除父任务不确定状态；`f344563`/`a68fd10` 补齐终态缺回执、旧格式错误传播、排队 intent 源状态和 unknown 回执证据保护；`768326a`/`c4cac9c`/`e5644eb` 补归档失败、原生提交不确定、缺失文案正文、完整归档证据优先与恢复错误文案清理。功能仍为 PARTIAL，真实编排执行、MCP 注册、Provider 与 Desktop 运行证据仍待完成。

- 2026-09-26：`abb2bb8` 独立复审发现返工提示词绕过计划审批与破坏同 ID 重放；当前候选改为可选 `reworkPrompt` 并在提示词变化时重新审批，Web/Rust 包契约同步，新 head 待验证。

- 2026-09-26：`5fff9de` 独立复审关闭前五项问题，但发现结果拒绝后成功项不能返工的 P1；当前候选补宿主返工选择与跨阶段依赖失效，新 head 仍待独立复审与 Hosted CI。

- 2026-09-26：`36a3419` 独立复审发现审批门、未运行完成、ABA、依赖图及跨项目计划问题；当前候选已补跨端校验和回归，本地验证通过，新 head 仍待独立复审与 Hosted CI。

- 2026-09-23：创建卡片；新增 Stage 状态机、编排器、工具面与交付契约（TASK-ORCH-001 / TASK-CANVAS-001，见 `docs/changes/2026-09-23-agent-orchestration/`）。
- 2026-09-24：独立预检发现同 id 重放清空进度、非法计划写入后重载丢失；修复为重放保留原状态、写前校验与结构化错误。修复 head 的独立复审待完成。
- 2026-09-24：实现者自查修复 Agent 工具绕过人工审批门的问题；新增越权路径回归测试，独立复审仍待完成。
- 2026-09-24：独立预审发现旧计划覆写与跨端项目包漏同步两项阻断；已补受控工作项写入及 Web/Rust 项目包往返回归，修复后 head 的独立复审待完成。
- 2026-09-24：`67ff18fb` 独立复审关闭前两项 P1，同时发现重复工作项 ID 问题；新增 TS/Rust 失败先行测试并补计划级唯一性校验，新 head 仍待复审。跨端决定见 [ADR-006](../architecture/adr/ADR-006-stage-plan-package-contract.md)。

- 2026-10-08：`5cbfe99`/`dc05556` 完成原生回执双重身份、索引一致性和非法类型校验，实时与恢复共用围栏；既有归档、合法子集及缺失 outputs 的旧 assetIds 格式保留。定向原生/恢复53项与完整浏览器388项通过，独立源码复验PASS；真实Provider/Desktop运行与外部门禁仍未完成。

- 2026-10-08 主线融合：保留PR #34的唯一Plan入口与新主线重规划/回执/MCP能力，在TaskWorkbenchStages融合本轮增强审批及保存确认，不保留第二面板。组合本地49/49、708root/172Agent/400browser零retry、Rust97及fresh Desktop2.1.5真实重启/冲突恢复通过；精确新SHA独立补审/当前CI和推广以本轮PR为准，见本轮verification末节。功能仍PARTIAL。

本轮扩展页新增七种协作角色职责模板：可检索、查看、复制或应用到保留原内容的草稿，执行模型在任务菜单选择。角色自动分派到不同模型尚未接入；不提升编排能力状态，见[分类修复](../changes/2026-10-13-capability-ui/spec.md)。

- 2026-10-15：TASK-KK-UNIFIED-20261015 已获用户实施授权，新增范围见 [统一规格](../changes/2026-10-15-kk-unified/spec.md)。本卡既有证据仍限原版本；新范围实现/真实验收尚未完成，不能沿用旧 PASS 关闭。

2026-10-28 P3源码解耦候选：TASK-MOD-P3B、TASK-MOD-P3E，完整R4降至0，业务任务/原件/记忆隐私/凭据与旧存储身份保持；未证明原生、真实外部服务或main已更新，功能成熟度不据此升级。[验证TASK-MOD-P3B](../changes/2026-10-28-p3b-creation-agent/verification.md) / [验证TASK-MOD-P3E](../changes/2026-10-28-p3e-agent-memory-prompts/verification.md)。

2026-10-29 agent公开入口进行中；[TASK-MOD-P4-AGENT验证](../changes/2026-10-29-p4-agent/verification.md)。既有产品成熟度不因架构重构自动升级。

2026-10-29 其余切片公开入口进行中；[TASK-MOD-P4-REMAINING验证](../changes/2026-10-29-p4-remaining/verification.md)。既有产品成熟度不因架构重构自动升级。
