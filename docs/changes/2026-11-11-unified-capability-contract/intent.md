# 统一能力与连接契约中枢：未来需求

- 状态：PLANNED / TODO
- 记录日期：2026-11-11
- 来源：用户要求「针对当前项目中已存在、但我未逐一列出的多处相似且分散的功能点或逻辑，归纳出把它们整合为一个新功能后，该新功能应具备哪些内容才算符合要求」；用户 01:36 确认「可以按照你的来」，即按既有归流链路正式收录，不实现产品代码。

## 目标

把项目里多处**语义相近但各自维护**的状态词表、能力声明、动作/完成契约、外部接入声明与配置入口，归纳为一个与 UI 解耦的「统一能力与连接契约中枢」：统一回答有哪些可接入对象、各自什么状态、允许什么能力与参数、一次写操作如何提交并判定完成。引导、设置、画布与 Agent/MCP 都成为它的视图或消费者，不再各存一份。

本需求只回答「新功能应具备什么才算符合要求」，**不展开实现步骤、不写组件、不定义代码结构**。

## 当前事实（来自 2026-11-11 只读盘点）

- 连接状态语义分散在引导领域层、`providerConnections`、调度 SkipReason、AI Gateway 通道、MCP 设置与本地服务客户端等多个模块，各自定义枚举。
- 能力声明分散在图像模型能力域、`capabilityManifest`、单值 `aspectRatio`、本地模型包清单，作用域与是否可收窄不一致。
- 提交/完成契约分散在画布 vendor 会话层（requestId 与 ok 判据）、配置事务（CAS 与快照回滚）与竞品协议（动作信封 + 任务查询）；无统一信封与唯一完成判据。
- 外部接入声明分散在外部软件桥、连接器目录、MCP 出站客户端与入站客户端意图开关，方向（出站/入站）与生命周期未统一。
- 配置入口分散在引导领域层、`kk_config_*` 事务、设置三层 IA 与各设置页；「引导与设置同源」尚未成为事实。
- `TASK-ONBOARD-PRIMARY-AGENT-20261110`、`TASK-AGENT-PRESENCE-20261110`、`TASK-DESIGN-COMPOSER-20261110` 三条任务均 TODO / unallocated / NOT_VERIFIED；`ADR-038` 为 PROPOSED 的引导契约层，由另一条思维链于 01:14 授权产出。
- 功能真实度仍为 49 项中 REAL 9；本需求不升级任何真实度。

完整证据与逐项状态见容器层 `D:/kk-studio/output/implementation-progress-audit-20261111/report.md`。

## 核心决定

1. 新功能是**描述/判定层**，不是执行层；现有画布、生成链、ComfyUI、插件包、设置页、MCP 客户端硬化继续各自执行。
2. 引导与设置共用单一数据源，复用既有配置事务，不新建第二套配置模型。
3. L1 主 Agent / L2 Provider 凭据 / L3 MCP 双向三层不混；状态用多值词表而非布尔 `connected`，未验证不得显示成功。
4. 能力声明显式三值（缺省 unknown、只能收窄），并明确是否纳入模型级参数边界为待确认项。
5. 一次写操作应有稳定 requestId、版本乐观锁与唯一完成判据；`queued/running` 不算完成。
6. 外部接入按出站 / 入站分栏，只登记对象与意图，不越权写外部配置。
7. 只取能力边界 / 数据流 / 接口契约；UI、视觉、页面结构、点击路径与交互流程一律不取（按 11-10 口径，`D1` CONFLICT 未裁决前保守处理）。
8. 本需求不替代、不关闭、不改动三条 11-10 任务与 `TASK-PROV-BYOK-001` / `TASK-AGENT-001` 的状态。
9. 遵守「收录 ≠ 实现」与 Figma 门禁（`D-SYNC-01` / `RULE-NO-RAW-UI`）：UI 未定稿前不写引导界面代码；静态归纳不升级功能真实度。

## 非目标

- 不实现产品代码、不写 UI、不改 Figma、不引入新 Provider 或新依赖。
- 不裁决 `D1` 竞品取用口径 CONFLICT 与 `D1–D11`；不替用户决定 §5 的待确认零散点。
- 不把静态观察、只读盘点或竞品机制当作功能通过；不升级 `features.registry.json`。
- 不批量修改台账既有任务状态；不手改 `TASK_LEDGER.md`。
- 不展开详细实现步骤、目录结构、接口签名或代码。

## 设计依据

需求归纳全文（定位、共性/差异、范围、边界、待确认、暂不纳入、9 条判断标准）见容器层象限 2 报告 `D:/kk-studio/docs/05-references/research/unified-capability-contract-2026-11-11.md`；实现进度事实见 `D:/kk-studio/output/implementation-progress-audit-20261111/report.md`；外部机制输入见 `KW08`（pen.dev）、`KW09`（OpenPencil）、`KW10`（本次综合归纳）与 Atelier 两份报告。交付收据 `D:/kk-studio/output/unified-capability-contract-20261111/report.md`。

## 挂接

- 账本任务：`TASK-UNIFIED-CAPABILITY-CONTRACT-20261111`（TODO / unallocated / NOT_VERIFIED）。
- 竞品入口：`docs/reference/competitor/INDEX.md`、`COMPETITOR_CONCLUSIONS.md`（`KW10`）、`docs/engineering/COMPETITIVE-LEARNING-POLICY.md` §4 学习 Backlog。
- 思维链：`docs/governance/ai-memory/memlog.md`（本次收录留痕）。
