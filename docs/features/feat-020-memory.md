# 长期记忆服务（FEAT-020）

桌面「记忆管理 → 视觉基因」提供独立的本机视觉规则档案。可按当前范围查看规则、复核验收反馈生成的候选和本机留白估算，并审批或回退版本。[视觉基因管理决策](../changes/2026-11-26-kvis-priority-fixes/adr-visual-dna-management.md)

- 状态：PARTIAL
- 领域：platform
- 最近更新：2026-11-04
- 关联任务：TASK-E2E-WIRING-20261104、TASK-MEMORY-001、TASK-MEMORY-002、BACKEND-PLATFORM、T10、FEAT-017、TASK-222-ACTIONS-20261014、TASK-223-ACTIONS-20261014

## 用户可见入口

- 设置 › 记忆：默认关闭的真实开关、共享说明与目录授权；全局/当前项目/当前会话范围选择，以及该范围的列表、提炼、删除、清空与重置。Codex提炼需已连接且活动项目一致；共享只读限制保留。

## 代码位置

- `src/features/memory/`：types/extractor/injector/storage/memoryService/reply/useMemory。
- `src/components/settings/ConnectionSettings.tsx`、`src/components/settings/MemorySettingsSection.tsx`。
- `src/features/agent/agentConnection.ts`：sendMessage 注入 [长期记忆] 块。
- `src-tauri/src/storage_paths.rs`、`src-tauri/src/main.rs`、`src-tauri/src/scoped_memory.rs`：原全局API、作用域读写/列表/重置，原始字节备份、文件锁与原子写。
- `docs/MEMORY-CONTRACT.md`：跨产品 Agent 读写契约（Codex/豆包/WorkBuddy）。

## 测试与证据

- 2.1.24本地验证（TASK-223，本任务DONE/PASS；功能主状态保持）：提炼迟到结果不回填当前服务实例已经清除/删除/重置的记忆，失败保持真实状态；保护不外推为跨进程修改版本，已发送请求不冒称撤回；最终产品58b5c07f与完整验证、官方/便携回执见[本轮验证](../changes/2026-10-14-action-usability-223/verification.md)。

- 2.1.23本地按钮修复：`tests/unit/memoryService.test.ts`、`tests/browser/settings-persistence-failures.spec.ts`；结果及Web/Desktop边界见[2.1.23历史验证](../changes/2026-10-14-action-usability-222/verification.md)。

- 单测：tests/unit/memoryExtractor.test.ts、memoryInjector.test.ts、memoryStorage.test.ts、memoryService.test.ts、memoryReply.test.ts。
- 浏览器：tests/browser/memory-settings.spec.ts（开关、共享状态、空态、损坏数据、清空确认、390 px 可达性与存储库初始化）；提炼/注入由单测覆盖，真实会话仍待联调。
- 本轮验证：docs/changes/2026-09-24-local-memory/verification.md。

## 当前能力

- 记忆本轮2.1.23保存失败保留真实开关；关闭后排队采集、注入和提炼在异步读取后再核对状态，人工管理仍可使用。已发出的写入不能追溯撤回。

- 本地长期记忆（用户级）：对话消息规则采集 + 手动 Codex 提炼；Desktop 默认读写 `~/.kk-memory/memory.json`，`--data-dir` 将记忆隔离在指定数据根内，启动不迁移；开启后才在锁内读取/校验/迁移，Web 授权目录后只读参考共享文件。Web 未授权时使用可写的私有 IndexedDB，界面明示且可从共享视图切回；私有记忆不自动合并。
- 跨产品共享文件格式与路径已定义；当前自动采集和注入只接入 KK Studio 的 Codex 对话。豆包、WorkBuddy 原生客户端尚未实现该契约；换账号/换人时用户需手动清空或重置。
- 对话发送前词法检索相关记忆并注入 [长期记忆] 块（执行器零修改）。
- 隐私：完整记忆文件仅存本机，不进 WebDAV 同步、localStorage、日志、导出包；开启后相关片段会发送给当前模型用于回答。

## 差距与后端化（Wave 3）

- 真实账号 id 绑定（当前无身份键、本机共享，随 FEAT-017 身份体系升级后可按登录账号自动隔离/共享）。
- 品牌级/项目级记忆；记忆导出/导入；云同步明确不做（用户约束：记忆不上云）。
- 多模型群聊编排不属于本功能范围（ai_group_chat 仅吸收记忆能力）。
- 豆包、WorkBuddy 原生对话及 Codex 独立桌面应用不会因登录或本仓库存在记忆文件而自动获得记忆；需要各自受支持的适配器和真实联调。
- Web 系统目录授权与真实 Codex 对话记忆引用仍需真实环境验证；Desktop 当前 release 已验证私有读写/重启、取消/确认删除和共享文件不变；Web 私有记忆重置没有文件级备份。
- Desktop 文件锁与版本比较、Web 私有库事务比较已有回归；Web 共享写入因跨进程互斥缺口暂时禁用。外部客户端需先实现同一并发契约并联调。

## 变更记录

- 2026-09-21：创建卡片，状态 PROTOTYPE。
- 2026-09-24：TASK-MEMORY-001 接入本地长期记忆（用户级），状态推进 PARTIAL；真实账号绑定仍待 FEAT-017。
- 2026-09-24：TASK-MEMORY-002 改为本机共享（公共目录 ~/.kk-memory/memory.json，覆盖原隔离语义）；新增 MEMORY-CONTRACT.md 作为后续适配器契约。复核纠正了跨应用已打通的过早表述。

- 2026-09-30：集成版本当前验证与剩余边界见 [落地验证](../changes/2026-09-29-project-landing/verification.md)。

2026-10-28 P3源码解耦候选：TASK-MOD-P3E，完整R4降至0，业务任务/原件/记忆隐私/凭据与旧存储身份保持；未证明原生、真实外部服务或main已更新，功能成熟度不据此升级。[验证TASK-MOD-P3E](../changes/2026-10-28-p3e-agent-memory-prompts/verification.md)。

2026-11-04生产接线候选：MemoryService接到kkMemoryStore，Desktop V2与V1 API共存、session/project/global加权检索、共享只读作用域读取和Agent显式引用前置校验。范围管理先更新Figma03→04/05，再接实际设置链；真实IDB隔离删除/重载、390px热区、A→B→A迟到读取已有浏览器回归，StrictMode与卸载已独立复验。Desktop分域重置补原始字节备份与CAS恢复测试，最新门禁见[当前验证](../changes/2026-11-04-e2e-wiring/verification.md)。跨产品客户端与当前Desktop实机仍未验收，状态保留PARTIAL。
