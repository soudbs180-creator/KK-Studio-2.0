# RULES.md — KK Design AI 铁律（开工必读）

> **执行步骤**：每次会话开工必读本文件（L0）与目标模块 `MODULE.md`（L1），按需索引 [`AGENTS.md`](AGENTS.md) 与 [`AI_RULES.md`](AI_RULES.md)。严禁顺手改无关代码。

## 1. 绝对不做（最高红线 · 禁止项优先）

1. **[RULE-NO-DRIVEBY] 禁止顺手改无关代码**：只准修改当前任务明确声明的目标文件；禁止格式化、重命名或清理范围外文件。
2. **[RULE-NO-RAW-UI] 禁止裸写 UI 与逆向设计**：严禁在业务 CSS/TSX 写死 Hex/RGB、裸 `px` 圆角/字号或消费 Tier 1 令牌；UI 已全面转向 Pen（`design/*.pen`）为唯一设计真值，禁止再指定旧 Figma，未在 Pen 设计稿核验前禁改本地 UI（[`docs/FIGMA-SYNC.md`](docs/FIGMA-SYNC.md)）。
3. **[RULE-NO-CROSS-SLICE] 禁止跨切片私有导入与领域污染**：`src/domain/` 禁导入框架/IO；`src/features/<A>` 禁导入 `src/features/<B>` 私有文件（只能经 `index.ts`）。
4. **[RULE-NO-REINVENT] 禁止手写复杂通用轮子与滥加依赖**：画布矩阵、流式解析、遮罩等优先复用 `docs/reference/` 或 MIT/Apache-2.0 成熟库并经 Adapter 隔离；禁引 GPL/付费库。
5. **[RULE-NO-FAKE-PASS] 禁止伪造通过或明文凭证**：禁删跳过断言、禁调高 `*baseline.json` 混过门禁；禁将 API Key 写入代码、localStorage、日志或导出包。
6. **[RULE-ONE-LEDGER] 禁止自建清单/看板/backlog**：任务状态、步骤（`steps`）与协作记忆（`log`）唯一记录在专用协调任务表（`TASK-COORD-LEDGER`）；子计划首行必带 `parent: TASK-ID`。
7. **[RULE-PLUGIN-BOUNDARY] 禁止插件间直接耦合**：除底座（`contracts`/`domain`/`capabilities`/`extensions`）外，画布、聊天、浏览器等皆为插件，联动只走底座事件总线与能力中心。

## 2. 必须做（量化硬约束）

1. **[RULE-STACK-PIN] 技术栈与端口锁定**：Node `24` / TS `5.6.3`（strict） / React `18.3.1` / Vite `7.3.6` / Tauri `2.11.1` / Zod `4.6.7` / Playwright `1.63.0` / ESLint `10.10.0`；唯一用 `npm` + `package-lock.json`；主端口固定 `1421`，预览 `1423`。
2. **[RULE-MODULE-LOCK] 先锁模块再动代码**：动代码前必经 `npm run task -- claim` 锁定目标 `module`（单模块单写者，`kernel` 任务全局串行）。
3. **[RULE-READ-FIRST] 按模块独立上下文阅读**：只读目标模块的 `MODULE.md`、`index.ts`、`docs/features/feat-*.md` 与单测；单组件 ≤ `300` 行；改公共导出或存储 key 必供兼容迁移。
4. **[RULE-COMP-TOKEN] 组件三层 Token 化**：以 Pen（`design/*.pen`）为准，在 [`design/figma-component-map.json`](design/figma-component-map.json) 登记组件与路径，消费 Tier 2/3 Token，覆盖 default/hover/active/selected/disabled/focus 六态。
5. **[RULE-WORKTREE-GATE] 隔离分支、门禁全绿、即时合流**：复用或新建 `.worktrees/<TASK-ID>`，跑通 `typecheck`/`lint`/`test`/`ui:check`/`tokens:check`/`rules:check`，独审与批准后合入 `main` 并回收工作树。

## 3. 标准 7 步工作流（唯一协作协议）

1. **读铁律**：读 `RULES.md`。
2. **查/建任务**：`npm run task -- list --module <id>` 或 `new` 登记需求。
3. **认领加锁**：`npm run task -- claim <TASK-ID> --agent <名> --worktree <路径> --branch <分支>`。
4. **读模块卡**：只读目标模块 `MODULE.md`（独立记忆与避坑点）。
5. **隔离开发**：在任务工作树内修改白名单文件，进展记入 `npm run task -- log/step`。
6. **提交审核**：跑通门禁，更新 `MODULE.md`「当前状态」，执行 `npm run task -- submit --evidence <路径> --sha <SHA>`。
7. **独审与合流**：非本人执行 `review --pass`，经老大批准合入 `main` 后执行 `close` 释放模块锁。

## 4. 合并前红线检查清单（Checklist）

- [ ] **范围纯净**：`git diff --name-only` 100% 在当前任务白名单内，零顺手改动。
- [ ] **模块与台账合规**：已持锁、已更新目标 `MODULE.md`、未私建无 `parent` 清单、未在代码分支手改 `task-ledger.json`。
- [ ] **零裸写 UI 与边界合法**：以 Pen 设计稿为准，`tokens:check`、`ui:check`、切片边界与单组件 ≤ 300 行全绿。
- [ ] **真实通过**：`typecheck` / `lint` / `test` / `rules:check` 真实跑通，零删断言、零调高基线。
