# KK Design 技术边界（AGENTS.md）

> 红线见 [`RULES.md`](RULES.md)，自治见 [`AI_RULES.md`](AI_RULES.md)，裁决见 [`docs/README.md`](docs/README.md)。

## 一、 启动与基线

- **[R-ENTRY-01] 开工序列**：[`RULES.md`](RULES.md) → 本文件 → [`AI_RULES.md`](AI_RULES.md) → [`KK-CONTROL-FLOW-MAP`](docs/architecture/KK-CONTROL-FLOW-MAP.md) + `MODULE.md`；转切片见 [`PROMPTING.md`](docs/engineering/PROMPTING.md)。
- **[R-ENTRY-02] 兼容指针**：`CLAUDE.md`、`GEMINI.md`、`.github/copilot-instructions.md`、`.cursor/rules/project.mdc` 仅作入口。
- **[R-ENTRY-03] 进度与索引**：通断看 [`KK-CONTROL-FLOW-MAP`](docs/architecture/KK-CONTROL-FLOW-MAP.md)；检索走 `npm run dev:search`。
- **[R-REPO-01] 主仓与数据**：主仓 `D:/KK Design`（唯一 `main` 单线），工作树限 `.worktrees/`，数据 `D:/KK Design/user-data/`，禁赖旧目录。
- **[R-REPO-02] 双轨版本单源**：[`config/platform-versions.json`](config/platform-versions.json) 走 `正式版(Vn)` ↔ `开发版(V(n+1))`，`npm run version:check` 校验，`version:release`/`version:dev` 切换；key 向前兼容。
- **[R-REPO-03] 平台顺序**：**Desktop → Web → Mobile**（Desktop 未收口禁扩 Mobile）。

## 二、 无头底座与插件

- **[R-ARCH-01] 编码门禁**：遵循 [`CODING-STANDARDS.md`](docs/engineering/CODING-STANDARDS.md)，新函数复杂度 ≤ `20`，禁空 `catch`。
- **[R-ARCH-02] 底座与插件**（[`MODULARITY.md`](docs/architecture/MODULARITY.md)）：
  - **底座**：`packages/creation-contracts/`、`src/domain/`、`src/features/{capabilities,extensions}/`、`src/{integrations,runtime}/`、`src-tauri/`。
  - **插件**：`src/features/<id>/` 经 `index.ts` 与 `plugin.manifest.ts` 暴露，附 `MODULE.md`（≤ 4000B）；按钮挂 `data-kk-action`。
- **[R-ARCH-03] 复用与回放**：复用 MIT/Apache-2.0 库并 Adapter 隔离；网关联调先录回放。
- **[R-ARCH-04] 四象限**：1) `docs/reference/`；2) `docs/changes/`；3) `.tmp/output/`；4) `.tmp/`。
- **[R-ARCH-05]**：路由目录禁建 `features/`。

## 三、 数据、凭证与记忆

- **[R-SEC-01] 凭证零明文**：密钥只进凭据库（`com.kkstudio.provider`）或内存，配置存 `credentialRef`。
- **[R-SEC-02] 存储防炸**：资产存 `D:/KK Design/user-data/`（[`DATA-STORAGE.md`](docs/architecture/DATA-STORAGE.md)），Zod 校验；未接后端标 `Prototype`。
- **[R-SEC-03] 双记忆隔离**：用户记忆（`~/.kk-memory`，[`MEMORY-CONTRACT.md`](docs/MEMORY-CONTRACT.md)）与开发记忆隔离。

## 四、 `kk-design.pen` 与 Token 门禁

详见 [`docs/FIGMA-SYNC.md`](docs/FIGMA-SYNC.md)、[`DESIGN.md`](DESIGN.md)、[`docs/UI_INDEX.md`](docs/UI_INDEX.md)：

- **[D-SYNC-01] 单向只读与单文件**：唯一源 [`design/kk-design.pen`](design/kk-design.pen)（改前 `pen:backup`，AI 只读，索引 `npm run pen:index`），`npm run pen:check` 拦截多余 `.pen` 与漂移。
- **[D-TOKEN-01] 三层 Token**：Tier 1 → Tier 2 → Tier 3（仅 `var()`），禁往 `pen-workspace.css` 叠补丁。
- **[D-TOKEN-02] 零裸写棘轮**：CSS/TSX 零新增裸色与裸 `px`（`npm run ui:check`）。
- **[D-COMP-01] 分档对齐**：`FAST` 对齐 Desktop 与真实逻辑；`SEAL` 补 `design/figma-component-map.json` 六态与触控 ≥ `44px`。

## 五、 敏捷文档与单线合流

- **[R-DOC-01] 双档减负**：`FAST` 免建 `docs/changes/`（Commit + 单测 + `MODULE.md`）；`SEAL` 或契约变更建包/ADR。
- **[R-DOC-02] 控制流同步**：改 FEAT 必更 [`KK-CONTROL-FLOW-MAP`](docs/architecture/KK-CONTROL-FLOW-MAP.md) 并跑 `npm run features:write`。
- **[R-FACT-01] 实时事实**：脉搏 `npm run dev:pulse`；热表 `npm run task -- list --hot`（上限 1 条）；标明 `FACT`/`INFERENCE`/`UNKNOWN`/`CONFLICT`/`BLOCKED`。
- **[R-GIT-02] 单线合流**：禁攒并行分支；门禁全绿合入 `main` 并清理工作树，旧引用归档 `refs/archive/`。
