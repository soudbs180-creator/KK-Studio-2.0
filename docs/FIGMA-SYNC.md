# Pen 设计同步与组件 Token 化规范（原 FIGMA-SYNC.md，保留文件名以兼容门禁）

> **强制声明（唯一设计源锁死 + AI 默认只读）**：KK Design 的唯一合法 UI 设计真值文件为 **`design/kk-design.pen`**（严禁在仓库任何位置新建第二个 `.pen` 文件或副本，由 `npm run pen:check` 硬门禁拦截）。`01–05` 画板由用户主导修改，**AI 默认严格只读回读**（严禁为写索引反向抢存 `.pen`，索引同步一律运行纯离线只读命令 `npm run pen:index`）。任何新 UI 需求或视觉调整一律以 `design/kk-design.pen` 为准，禁止再引用或回退到旧 Figma。下文中保留的 `design/figma-component-map.json` 等文件名仅作为工程门禁兼容标识。

本文件是「`design/kk-design.pen` → 本地 Token → 组件」同步链路与组件 Token 化的**唯一规范**。根 [AGENTS.md](../AGENTS.md) 的 `D-*` 条款引用本文件；视觉数值真值永远在 `design/kk-design.pen`。登记入口见 [UI_INDEX](UI_INDEX.md)。

## 1. 真值链（单向，自动化门禁校验）

```text
design/kk-design.pen（00/01/02/03/04/05 六大顶层画板）   ← 唯一设计真值（用户改前 npm run pen:backup；AI 只读）
   │ npm run pen:index（纯本地只读导出 design/pen-component-index.json）
   │ npm run pen:check（校验唯一 .pen、索引指纹与 50 项核心变量 ↔ CSS 同步）
   ▼
src/styles/tokens.css                                  ← Pen 语义/组件映射，运行时唯一注册处
   │ npm run design:sync（CSS → DESIGN.md YAML）
   ▼
DESIGN.md YAML 投影                                     ← 派生视图
   ▼
组件 CSS / TSX                                          ← 只能 var(--kk-语义/组件)；禁向 pen-workspace.css 叠补丁
```

历史 `figma:audit:pull` / `tokens:export` / `tokens:css` 与 `design/tokens/figma.tokens.json`、`src/styles/tokens.figma.css` 保留兼容用途，不能重新成为设计输入；当前 Pen 映射不得被旧快照覆盖。

- **D-SYNC-01**：方向只能自上而下。禁止先改 CSS/组件再回填 Pen 当依据；禁止手改生成文件（`figma.tokens.json`、`tokens.figma.css`、`DESIGN.md` YAML）。
- **D-SYNC-02**：同一个值只能有一个注册处。`src/styles/tokens.json`（Ardot 历史来源）已退役，不得恢复为任何运行时或工具输入。
- **D-SYNC-03**：本地 Pencil MCP 无法读取原主稿时记录缺口与 `BLOCKED` 原因，暂停依赖该设计的本地 UI 修改；不得套用旧本地值并宣称已同步。
- **D-SYNC-04**：当前 `tokens.css` 按原 Pen 人工映射，新增值必须记录原稿节点。未来采用生成映射前先登记工具和快照来源；禁止把历史 Figma 快照当作当前 Pen 的生成结果。

## 2. 三层 Token 模型

| 层 | Figma 集合 | CSS 形态 | 谁能消费 | 允许的取值 |
|---|---|---|---|---|
| Tier 1 Primitive | `primitive` | `--kk-gray-900`、`--kk-space-4` | 只限 `tokens*.css` 内部 | 字面值 |
| Tier 2 Semantic | `semantic`（模式：dark / light） | `--kk-surface-container`、`--kk-text-secondary` | 全部业务代码 | 引用 Tier 1 |
| Tier 3 Component | `component` | `--kk-<组件>-<部件>-<属性>[-<状态>]` | 对应组件 | 引用 Tier 2（必要时 Tier 1），**禁止字面值** |

- **D-TOKEN-01 分层**：高层只能引用低层；Tier 1 不得引用 Tier 2/3，Tier 2 不得引用 Tier 3。`tokens.css` 的 `:root` 必须按 Tier 1 → Tier 2 → Tier 3 分区，分区之外不得出现声明。
- **D-TOKEN-02 业务禁用原始层**：`src/components/**`、`src/features/**`、页面 CSS 不得直接 `var()` Tier 1。
- **D-TOKEN-03 命名机械可逆**：Figma 变量路径去掉首段集合名后，`/` 换成 `-`、加 `--kk-` 前缀，即为 CSS 变量名。例：`component/button/primary/bg/hover` ⇄ `--kk-button-primary-bg-hover`。只允许小写字母、数字和 `-`；脚本 `scripts/design-tokens/naming.mjs` 是唯一转换实现，禁止人工翻译。
- **D-TOKEN-04 状态后缀固定**：`default`（省略）、`hover`、`active`、`selected`、`disabled`、`focus`；业务态用 `loading`、`error`、`success`。不得发明同义词（如 `pressed`、`on`、`checked` 作后缀）。
- **D-TOKEN-05 主题与密度**：主题只切换 Tier 2 的取值（`[data-theme]`、`[data-accent]`），密度只切换尺寸语义（`[data-density]`）；Tier 3 不得按主题重复定义。

## 3. 组件 Token 化完成定义（DoD）

一个共享组件只有同时满足下列各项，才可在映射表中标为 `SYNCED`：

1. 已在 [`design/figma-component-map.json`](../design/figma-component-map.json) 登记：稳定 ID、Figma `fileKey` + `nodeId`（有则加 `componentKey`）、本地路径、token 前缀、状态、核验日期。
2. 拥有自己的 Tier 3 token 块（前缀与映射表 `tokens` 一致），且块内只有 `var()` 引用。
3. 该组件的 CSS/TSX 中，颜色、圆角、间距、字号、字重、行高、阴影、z-index、动效时长与缓动全部为 `var(--kk-*)`；行内 `style` 只允许传入运行时动态几何（拖拽坐标、画布缩放等）。
4. Figma 变体属性 ⇄ React props ⇄ `data-*` 属性一一对应，名称相同（如 Figma `size=sm` ⇄ `size="sm"` ⇄ `data-size="sm"`）。
5. 六态（default / hover / active / selected / disabled / focus）全部消费同一族 token；不适用状态在映射表 `notes` 写明 N/A 与原因。
6. 浅色/深色、各强调色与 390 / 1099 / 1920 宽度下的同状态截图证据，满足后才可推进到 `RUNTIME_VERIFIED`。

## 4. 同步状态（映射表 `status` 字段）

| 机器值 | 含义 | 进入条件 |
|---|---|---|
| `DESIGN_PENDING` | 设计待修 / 待核验 | 新登记、Figma 源变化或缺失 |
| `FIGMA_READY` | Figma 源、组合上下文与适用状态已回读核验 | 有回读日期与节点 |
| `LOCAL_PENDING` | 待本地同步 | Figma 就绪、本地尚未迁移 |
| `SYNCED` | 本地已按 §3 第 1–5 项完成 | 门禁全绿 |
| `RUNTIME_VERIFIED` | 同状态浏览器证据通过 | `evidence` 指向可复核证据 |

Figma 源变化后，受影响条目退回 `DESIGN_PENDING`，保留旧证据的日期与范围。只有 `FIGMA_READY` 及之后的条目允许修改对应本地 UI。

## 5. 门禁（`npm run tokens:check`，已并入 `ui:check`）

| 检查 | 失败条件 | 存量 |
|---|---|---|
| 分层 | 违反 D-TOKEN-01；Tier 3 含字面值；分区外声明 | 棘轮 |
| 原始层泄漏 | 业务文件 `var()` 引用 Tier 1（D-TOKEN-02） | 棘轮 |
| 漂移 | `figma.tokens.json` 存在时，同名 CSS 变量取值与快照不同或缺失 | 棘轮 |
| 映射表 | schema 不合法、路径不存在、token 前缀未注册、`RUNTIME_VERIFIED` 缺证据 | 严格 |
| 历史来源 | `src/styles/tokens.json` 重新出现 | 严格 |

`scripts/check-ui-standards.mjs` 另外负责：颜色字面量（含 `global.css`，不再整体豁免）与裸 `px` 数量棘轮。

**棘轮规则**：存量记在 `config/design-token-baseline.json` 与 `config/ui-legacy-baseline.json`，只允许下降。清理后运行 `npm run tokens:tighten` / `node scripts/check-ui-standards.mjs --tighten` 收紧基线；任何人不得为了通过门禁上调基线、扩大豁免或关闭检查。合流时若上游合法新增了 token 文件结构，必须在 review 中写明原因并单独提交基线变化。

## 6. 双档工作流（FAST 探索对齐档 vs SEAL 定稿封板档）

1. **备份与回读**：修改 `design/kk-design.pen` 前先执行 `npm run pen:backup`，通过 Pencil MCP 读取 `01 · 设计系统`、`03 · 基础组件` 或 `04/05` 目标节点。
2. **Token 同步**：若 Pen 变量调整，同步更新 `src/styles/tokens.css` → 运行 `npm run pen:check && npm run design:sync`。
3. **快速对齐（`FAST` 默认档）**：优先保证 **Desktop 桌面端布局与 `kk-design.pen` 对齐 + 按钮背后的真实功能逻辑 100% 接通可测**（绑定稳定 `data-kk-action` 语义锚点，禁止交付空壳假按钮），同时拆并清理被取代的旧 CSS 规则（冻结 `pen-workspace.css` 增量），跑通 `verify:fast` 后合入唯一 `main`。
4. **定稿封板精修（`SEAL` 档）**：模块交互经用户确认定型后，补齐全部六态细节、多断点窄窗适配与 `design/figma-component-map.json` 归档，运行 `npm run ui:check` 全绿收口。

## 7. UI 壳与无头功能核正交契约（Headless Function + Pen UI）

为支持界面快速试错迭代且永不改坏已通功能，UI 与业务逻辑严格分层：
- **轨道 A（Pen UI 呈现层）**：读取 `design/kk-design.pen` 节点与 `--kk-*` Token 构建纯呈现 TSX/CSS，严禁在视图组件内硬编码网络请求或持久状态。
- **轨道 B（Headless 功能核）**：生图、对比、上传、模型路由与资产保存收敛于 `src/app` / `src/features/*` 逻辑层，通过 Props / Command 与 UI 绑定并挂接 `data-kk-action` 语义属性。
- **上下文恢复（无状态优先）**：跨会话恢复一律直接读取 `design/kk-design.pen`、[`KK-CONTROL-FLOW-MAP`](architecture/KK-CONTROL-FLOW-MAP.md) 与目标模块 `MODULE.md`，不再读写已退役的历史 `ai-memory` 流水账。

## 8. `design/kk-design.pen` 主稿治理铁律

1. **唯一单文件与六大顶层画板**：全仓唯一合法 Pen 文件为 `design/kk-design.pen`，顶层固定为 6 块主画板：`00 · 对接文档` (`pwULo`) → `01 · 设计系统` (`U2WTOM`) → `02 · 统一图标与品牌库` (`z3Eu0`) → `03 · 基础组件与业务组合` (`board_03_components`) → `04 · 页面模板与响应式对照` (`board_04_pages`) → `05 · UI交互与界面状态` (`fe1ew`)（`99 · 归档组件` 位于内部归档区）。严禁新建额外 `.pen` 文件或在 `04`/`05` 页面板私建 `reusable` 母版。
2. **命名契约**：所有活跃母版统一命名为 `<Layer> / <Domain> / <Name>`（`Token`、`Brand`、`Vendor`、`Icon`、`Atom`、`Block`、`Shell`、`Page`；归档为 `Archive / ...`），全量索引记录于 [`design/pen-component-index.json`](../design/pen-component-index.json)。
3. **表面明度与零裸值**：遵循 `01 (A01)` 的 **3 档常驻主基底（`$kk-bg` / `$kk-surface` / `$kk-raised`）+ 卡片/输入专用槽（`$kk-card` / `$kk-input`）**，主按钮黑白反色（`$kk-button` / `$kk-button-hover` / `$kk-on-button`）；字号、字族（`Noto Sans SC` 深浅同字重）、圆角（`sm=6px` / `control=8px` / `menu=12px` / `lg=16px` / `panel=20px`）与语义色一律消费 `$kk-*` 变量并经 `npm run pen:check` 强校验。
4. **简约操作与审计棘轮**：单屏反色主按钮 `≤ 1`；修改 `design/kk-design.pen` 后运行 [`scripts/pen-audit/audit.js`](../scripts/pen-audit/audit.js) 对照 [`scripts/pen-audit/baseline.json`](../scripts/pen-audit/baseline.json)，违规指标只降不升。
5. **00 同轮对接**：新界面与交互先归入所属 03／04／05，在 00.B2 的对应功能行登记节点后再接本地界面和动作。每批在同一功能行记录平台、实测路径、证据与待验范围。使用 Pencil MCP 执行 [`scripts/pen-audit/read-index.js`](../scripts/pen-audit/read-index.js)，将输出同步到 `design/pen-component-index.json`。`npm run dev:search -- FEAT-014` 可查询 00.B2 及真实画板位置。
6. **按 04 整页顺序验收**：逐页核对实际入口、外壳、正文、主要操作和滚动边界。04 用 03 的母版组合代表性整页，组件变体与未展出的子页逐项回查同域 03，展开、取消、失败和恢复逐项回查 05。整页和状态复用相同母版 ID，整页验收结果在对应 00.B2 功能行登记。
7. **回查共享组件的各入口**：动手前从原稿画板实例和本地调用处列出受影响的页面、平台、断点和状态。用相同视口、主题和数据逐项复核截图，并在真实入口操作主要按钮。回执记录主稿摘要、画板节点、运行路由和实际加载的构建指纹。局部通过只更新对应条目，未覆盖的入口保留待验。`pen:check` 和 Token 检查通过属于静态证据，逐页同步以运行证据为准。
