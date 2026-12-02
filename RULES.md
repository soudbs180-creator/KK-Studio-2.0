# RULES.md — KK Design AI 铁律（全平台 Agent 通用首读）

> **最小启动**：开工先读本文件与目标 `MODULE.md`，调 `kk-dev-mcp`（或 `npm run dev:context`）取切片上下文。细则见 [`AGENTS.md`](AGENTS.md) 与 [`AI_RULES.md`](AI_RULES.md)。

## 1. 绝对不做（最高红线 · 禁止项优先）

1. **[RULE-NO-DRIVEBY] 禁止越界改动与并发扩线**：只准修改当前单线切片声明文件；严禁多 Agent 并行混写、擅拉多工作树或顺手改范围外代码。
2. **[RULE-NO-RAW-UI] 禁止裸写 UI、反向抢写 Pen 与叠补丁**：唯一设计真值为 [`design/kk-design.pen`](design/kk-design.pen)。`01–05` 由用户主导，AI 默认严格只读，禁抢存覆盖原稿、建额外 `.pen`、引旧 Figma、向 `pen-workspace.css` 叠补丁或业务层写死色值/裸 `px`/Tier 1（[`docs/FIGMA-SYNC.md`](docs/FIGMA-SYNC.md)）。
3. **[RULE-NO-CROSS-SLICE] 禁止跨切片私有导入与领域污染**：`src/domain/` 零框架/IO 依赖；`src/features/<A>` 禁导 `src/features/<B>` 私有文件（只经 `index.ts`）。
4. **[RULE-NO-REINVENT] 禁止造轮子与违规依赖**：优先复用 `docs/reference/` 或 MIT/Apache-2.0 库并经 Adapter 隔离；禁引 GPL/AGPL 或未授权付费库。
5. **[RULE-NO-FAKE-PASS] 禁止空壳 UI、伪造通过与明文密钥**：禁交无真实逻辑按钮；禁删断言或上调 `*baseline.json`；禁将密钥写入代码、localStorage、日志或导出包。
6. **[RULE-ONE-LEDGER] 禁止自建清单、多线并发与流水账**：活跃 `IN_PROGRESS` 任务全局上限 `= 1`，由 `npm run task` 统管；跨会话只认 `main`、`kk-design.pen`、`KK-CONTROL-FLOW-MAP` 与 `MODULE.md`。
7. **[RULE-PLUGIN-BOUNDARY] 禁止插件硬耦合**：除底座（`contracts`/`domain`/`capabilities`/`extensions`）外，插件仅经事件总线与能力中心联动。

## 2. 必须做（单主线快跑硬约束）

1. **[RULE-STACK-PIN] 技术栈、端口与双轨版本**：Node `24`/TS `5.6.3`/React `18.3.1`/Vite `7.3.6`/Tauri `2.11.1`/Zod `4.6.7`/Playwright `1.63.0`/ESLint `10.10.0`；唯一用 `npm`；固定入口 `1421`/`1423`，禁乱开临时端口。版本仅分 **正式版 (`Vn`)** 与 **开发版 (`V(n+1)`)**，开发周期内禁私自递增。
2. **[RULE-MODULE-LOCK] 单主线日清与平台顺序**：`D:/KK Design` 常驻干净唯一 `main`，串行推进；严格遵循 **Desktop → Web → Mobile**，Desktop 未收口禁扩 `mobile/`。
3. **[RULE-READ-FIRST] 按需上下文**：用 `kk-dev-mcp` `kk_context_pack` 读功能流、`MODULE.md` 与公开签名；单组件 ≤ `300` 行；`user-data` 存储 key 向前兼容。
4. **[RULE-COMP-TOKEN] Pen 只读索引与双档交付**：改 UI 前跑 `npm run pen:index && npm run pen:check` 保 50 项核心绑定同源；默认 **`FAST` 档**（Desktop 布局 + 真实按钮与 `data-kk-action` 跑通），定型走 **`SEAL` 档**（六态、多断点与 [`design/figma-component-map.json`](design/figma-component-map.json)）。
5. **[RULE-WORKTREE-GATE] 三级门禁与完结即合流**：`FAST` 过 `npm run verify:fast` 与实测即合入 `main` 并清理临时分支；`SEAL` 过全量 `npm run verify`。

## 3. 敏捷单主线闭环流程（FAST 默认 / SEAL 封板）

1. **只读上下文**：调 `kk_context_pack`（或读 `KK-CONTROL-FLOW-MAP` + `MODULE.md` + 只读 `kk-design.pen` 节点）。
2. **UI 与功能同批对齐**：无头逻辑与 Pen UI 正交落地，同步拆并旧 CSS。
3. **L1 自测与固定入口验真**：过 `npm run verify:fast`、`npm run ui:check` 与固定开发版校验。
4. **即时合回 `main`**：提交合入唯一 `main`，更 `MODULE.md` 并刷新 `开发版`。

## 4. 合并前红线检查清单（Checklist）

- [ ] **单线纯净**：改动在切片内，主仓停干净 `main`，无并行工作树或临时端口。
- [ ] **Pen 单向零漂移**：未改坏 `kk-design.pen`，`pen:index`/`pen:check`/`ui:check` 零违规，按钮真实可点。
- [ ] **双轨与数据安全**：处于规定 `开发版`，未破坏 `user-data` 与凭据库。
- [ ] **门禁全绿**：`verify:fast`（或 `verify`）真实通过，零删断言、零调高基线。
