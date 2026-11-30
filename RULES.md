# RULES.md — KK Design AI 铁律（全平台 Agent 通用首读）

> **最小启动**：每次开工先读本文件与目标模块 `MODULE.md`，调用研发控制面 `kk-dev-mcp`（或 `npm run dev:context`）按需获取切片上下文。细则索引 [`AGENTS.md`](AGENTS.md) 与 [`AI_RULES.md`](AI_RULES.md)。

## 1. 绝对不做（最高红线 · 禁止项优先）

1. **[RULE-NO-DRIVEBY] 禁止越界顺手改动**：只准修改当前垂直切片明确声明的目标文件；严禁格式化、重命名或清理范围外代码。
2. **[RULE-NO-RAW-UI] 禁止裸写 UI 与私建设计稿**：全仓唯一合法设计文件锁死为 [`design/kk-design.pen`](design/kk-design.pen)，严禁新建任何额外 `.pen` 文件或引用旧 Figma；禁在业务 CSS/TSX 写死 Hex/RGB、裸 `px` 圆角字号或直接消费 Tier 1 原始令牌（[`docs/FIGMA-SYNC.md`](docs/FIGMA-SYNC.md)）。
3. **[RULE-NO-CROSS-SLICE] 禁止跨切片私有导入与领域污染**：`src/domain/` 零框架/IO 依赖；`src/features/<A>` 严禁导入 `src/features/<B>` 私有文件（仅经公开 `index.ts`）。
4. **[RULE-NO-REINVENT] 禁止重复造轮子与违规依赖**：复杂能力优先复用 `docs/reference/` 或 MIT/Apache-2.0 成熟库并经 Adapter 隔离；严禁引入 GPL/AGPL 或未授权付费库。
5. **[RULE-NO-FAKE-PASS] 禁止空壳 UI、伪造通过与明文密钥**：严禁交付无真实逻辑绑定的空壳按钮；禁删断言或上调 `*baseline.json` 混过门禁；禁将 API Key 写入代码、localStorage、日志或导出包。
6. **[RULE-ONE-LEDGER] 禁止自建清单与长篇过程日记**：任务状态唯一由 `npm run task` 管理（活跃热表 `--hot` ≤10 条）；开发记忆无状态优先，跨会话只认实时 `main`、`kk-design.pen` 与模块 `MODULE.md`，禁写过期流水账。
7. **[RULE-PLUGIN-BOUNDARY] 禁止插件间硬耦合**：除底座（`contracts`/`domain`/`capabilities`/`extensions`）外，画布、对话、浏览器等插件仅经事件总线与能力中心联动。

## 2. 必须做（单主线快跑硬约束）

1. **[RULE-STACK-PIN] 技术栈与端口锁定**：Node `24` / TS `5.6.3`（strict） / React `18.3.1` / Vite `7.3.6` / Tauri `2.11.1` / Zod `4.6.7` / Playwright `1.63.0` / ESLint `10.10.0`；唯一用 `npm` + `package-lock.json`；主端口 `1421`，预览 `1423`。
2. **[RULE-MODULE-LOCK] 单主线日清与租约保护**：主目录 `D:/KK Design` 永远保持干净的 `main`；隔离开发使用短命工作树（全局活跃上限 ≤2），超时 30 分钟无心跳锁支持 `--reclaim-stale` 安全回收。
3. **[RULE-READ-FIRST] 渐进式按需上下文**：优先通过 `kk-dev-mcp` `kk_context_pack` 读取目标功能流、模块 `MODULE.md` 与公开接口签名；单组件 ≤ `300` 行；`user-data` 存储 key 只增不破、向前兼容。
4. **[RULE-COMP-TOKEN] Pen 自动拉齐与双档交付**：修改 UI 后必跑 `npm run pen:check` 确保与 `design/kk-design.pen` 134 项变量同源；日常默认走 **`FAST` 快速对齐档**（Desktop 桌面布局对齐 + 真实按钮逻辑与 `data-kk-action` 100% 跑通），定型后走 **`SEAL` 封板档**（补齐六态、窄窗与 [`design/figma-component-map.json`](design/figma-component-map.json)）。
5. **[RULE-WORKTREE-GATE] 三级门禁与完结即合流**：`FAST` 切片跑通 L1 快速门禁（`npm run verify:fast` + 内置浏览器真实点击校验）即刻合入 `main`、当场销毁临时分支与工作树；`SEAL` 封板跑通全量 `npm run verify`。

## 3. 敏捷单主线闭环流程（FAST 默认档 / SEAL 封板档）

1. **取上下文**：调 `kk_context_pack`（或读 `KK-CONTROL-FLOW-MAP` + 目标 `MODULE.md` + `design/kk-design.pen` 目标节点）。
2. **UI 与功能同批实现**：无头逻辑与 Pen UI 正交实现，按钮必绑真实动作与加载/错误反馈。
3. **L1 自测与真机点通**：跑通 `npm run verify:fast` 及侧边浏览器同状态交互校验。
4. **即时合回 `main` 与清理**：提交并合入唯一 `main`，同步更新 `MODULE.md`，立即移除临时分支/工作树，按需刷新本机日常版。

## 4. 合并前红线检查清单（Checklist）

- [ ] **范围与主线纯净**：改动 100% 在当前切片范围内，完结后工作树已回收、主仓停在干净 `main`。
- [ ] **UI 与功能真对齐**：唯一源 `design/kk-design.pen` 与 `tokens.css` 经 `pen:check` 零漂移，按钮真实逻辑已点通，无空壳。
- [ ] **数据与契约安全**：未破坏既有 `user-data` 项目或系统凭据库，`MODULE.md` 避坑项已同步。
- [ ] **门禁真实全绿**：`verify:fast`（或封板期 `verify`）真实通过，零删断言、零调高基线。
