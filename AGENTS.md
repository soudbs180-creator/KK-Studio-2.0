# KK Design 技术边界与设计同步索引（AGENTS.md）

> 技术边界（`R-*`）与 Pen/Token 门禁（`D-*`），与 [`RULES.md`](RULES.md)、[`AI_RULES.md`](AI_RULES.md) 不重复。细则见 [`UNIFIED-PROJECT-RULES.md`](docs/governance/UNIFIED-PROJECT-RULES.md)，裁决见 [`docs/README.md`](docs/README.md)。

## 一、 入口与工程基线

- **[R-ENTRY-01] 开工序列**：先读 `RULES.md` → 本文件 → `AI_RULES.md` → [`KK-CONTROL-FLOW-MAP`](docs/architecture/KK-CONTROL-FLOW-MAP.md) → 目标 `MODULE.md`；转有界任务（[`PROMPTING.md`](docs/engineering/PROMPTING.md)）。
- **[R-ENTRY-02] 兼容入口**：`CLAUDE.md`、`GEMINI.md`、`.github/copilot-instructions.md`、`.cursor/rules/project.mdc` 仅作指针。
- **[R-ENTRY-03] 进度单页**：能力与进度查 [`KK-CONTROL-FLOW-MAP`](docs/architecture/KK-CONTROL-FLOW-MAP.md)（快照看数，主图看流）。
- **[R-REPO-01] 主仓与数据**：唯一主仓 `D:/KK Design`，工作树 `.worktrees/`，数据 `D:/KK Design/user-data/`，禁赖旧目录。
- **[R-REPO-02] 版本单源**：`config/platform-versions.json`（`npm run version:check`），保持存储 key 兼容。
- **[R-REPO-03] 平台顺序**：**Desktop → Web → Mobile**。

## 二、 插件化底座与四象限

- **[R-ARCH-01] 技术栈与编码**：遵循 `RULE-STACK-PIN` 与 [`CODING-STANDARDS.md`](docs/engineering/CODING-STANDARDS.md)。
- **[R-ARCH-02] 底座与插件分层**（[`MODULARITY.md`](docs/architecture/MODULARITY.md)）：
  - **底座**：`packages/creation-contracts/`、`src/domain/`（零框架/IO）、`src/features/capabilities/`、`src/features/extensions/`、`src/integrations/`、`src/runtime/`、`src-tauri/`。
  - **插件**：`src/features/<id>/`，经 `index.ts` 与 `plugin.manifest.ts` 暴露，附 `MODULE.md`（≤ 4000B）。
- **[R-ARCH-03] 复用成熟方案**：优先复用 `docs/reference/` 或 MIT/Apache-2.0 库并经 Adapter 隔离。
- **[R-ARCH-04] 四象限**：1) `docs/reference/`；2) `docs/changes/`；3) `.tmp/output/`；4) `.tmp/`。
- **[R-ARCH-05]**：路由目录禁建 `features/`。

## 三、 数据与凭证安全

- **[R-SEC-01] 凭证零明文**：密钥只进系统凭据库（`com.kkstudio.provider`）或内存，配置只存 `credentialRef`。
- **[R-SEC-02] 存储与原型**：数据存 `D:/KK Design/user-data/`（[`DATA-STORAGE.md`](docs/architecture/DATA-STORAGE.md)）；未接后端标 `Prototype`。
- **[R-SEC-03] 双记忆隔离**：用户记忆 `user-data/memory/memory.json`（[`MEMORY-CONTRACT.md`](docs/MEMORY-CONTRACT.md)）与 `MODULE.md`/任务表物理隔离。

## 四、 Pen 设计同步与 Token 门禁

详见 [`docs/FIGMA-SYNC.md`](docs/FIGMA-SYNC.md)、[`DESIGN.md`](DESIGN.md)、[`docs/UI_INDEX.md`](docs/UI_INDEX.md)：

- **[D-SYNC-01]** 唯一设计真值为 Pen（`design/kk-design.pen`），先改 Pen 再落地代码，禁指旧 Figma。
- **[D-TOKEN-01] 三层 Token**：Tier 1 Primitive（禁用）→ Tier 2 Semantic → Tier 3 Component（仅 `var()` 引用）。
- **[D-TOKEN-02] 零裸写棘轮**：业务 CSS/TSX 零新增裸色与裸 `px`（`npm run ui:check` / `tokens:check`）。
- **[D-COMP-01] 映射与响应式**：登记 `design/figma-component-map.json` 覆盖六态；流式布局、触控 ≥ `44px`。

## 五、 文档、事实与工作树闭环

- **[R-DOC-01] 文档分级**：S 级（≤3 文件）以 Commit + 单测闭环；M/L 级建 `docs/changes/<date>-<task>/`。
- **[R-DOC-02] 控制流图同步**：改 FEAT 状态或控制关系必更 [`KK-CONTROL-FLOW-MAP`](docs/architecture/KK-CONTROL-FLOW-MAP.md) 并跑 `npm run features:write`。
- **[R-FACT-01] 事实源**：任务看 `TASK-COORD-LEDGER`；状态看 `PROJECT_STATE.md`；进度看 `KK-CONTROL-FLOW-MAP`。区分 `FACT`/`INFERENCE`/`UNKNOWN`/`CONFLICT`/`BLOCKED`。
- **[R-GIT-02] 分支保护**：禁直推 `main`；`.worktrees/<TASK-ID>` 跑通 `npm run verify` 获批合入后即刻回收。
