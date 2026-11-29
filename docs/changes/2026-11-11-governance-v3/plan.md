> parent: TASK-GOV-V3-20261111 · owner: Antigravity · board: yes

# 治理 v3 与插件化底座执行计划

详见 [`spec.md`](spec.md) §5–§7。

## 第一阶段：治理 v3（不改 `src/` 产品代码）
- [x] **G0**（`TASK-GOV-V3-G0-20261111`）：建立 `feat/TASK-GOV-V3-20261111` 隔离工作树，落盘 `docs/changes/2026-11-11-governance-v3/` 与 `config/modules.json` 骨架。
- [x] **G1**（`TASK-GOV-V3-G1-RULES-20261111`）：压缩 `RULES.md` / `AGENTS.md` / `AI_RULES.md` 至预算内，补充 `RULE-ONE-LEDGER`、`RULE-MODULE-LOCK`、`RULE-PLUGIN-BOUNDARY`。
- [x] **G2**（`TASK-GOV-V3-G2-LEDGER-CLI-20261111`）：初始化 `TASK-COORD-LEDGER` 唯一任务表工作树并实现 `scripts/governance/kk-task.mjs` CLI 与单测（已合流并补修 `snapshot` 与对称 `kernel` 互斥锁）。
- [x] **G3a**（`TASK-GOV-V3-G3A-MODULES-20261111`）：编制完整 `config/modules.json` 并编写前半区 17 个模块的 `MODULE.md`（已合流并精简 5 份贴线文件保证 CRLF ≤ 4000B）。
- [x] **G3b**（`TASK-GOV-V3-G3B-MODULES-20261111`）：编写后半区 16 个模块的 `MODULE.md`。
- [x] **G4**（`TASK-GOV-V3-G4-MIGRATE-20261111`）：收编散乱清单、补齐 `parent` 挂靠并退役旧记忆/收件箱通道。
- [x] **G5**（`TASK-GOV-V3-G5-GATES-20261111`）：落地模块全覆盖、体积预算、零孤儿清单与防手改台账自动化门禁。
- [ ] **G6**（`TASK-GOV-V3-G6-REVIEW-20261111`）：合流 G1–G5、执行双 Agent 并发抢锁与反向破坏演练、完成独立 SHA 审查。

## 第二阶段：插件化底座与 MCP 投影（R2 与第一阶段合入主线后）
- [ ] **A1**（`TASK-PLUGIN-KERNEL-A1-20261111`）：`ADR-039` + `PluginManifest` + `pluginHost` 加载器与故障隔离。
- [ ] **A2**（`TASK-PLUGIN-MCP-PROJECTION-A2-20261111`）：MCP 模块关系图、配置管线与业务工具自动投影。
- [ ] **A3**（`TASK-PLUGIN-PILOT-BROWSER-A3-20261111`）：`browser` 模块标准插件化迁移样板。
- [ ] **A4**（`TASK-PLUGIN-SWAP-TEST-A4-20261111`）：插件整体热替换与卸载降级契约测试。
