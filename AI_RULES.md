# AI 全自动闭环与人机分工契约（AI_RULES.md）

> 开工先读 [`RULES.md`](RULES.md) 与 [`AGENTS.md`](AGENTS.md)。本文件定义「用户掌方向，AI 单线包办闭环」契约（`C-*`），裁决见 [`docs/README.md`](docs/README.md)。

## 一、 单线自治、自动合流与四条红线（`C-AUTO-*`）

- **[C-AUTO-01] 单线全流程包办**：围绕 `design/kk-design.pen` 最新意图，AI 在唯一 `main` 单线调 `kk-dev-mcp`、只读回读 Pen（跑 `npm run pen:index` 与 `pen:check`）、完成逻辑与 Desktop UI 对齐、写单测、跑 `verify:fast`、合回 `main` 并刷新 `开发版` 供用户验收。
- **[C-AUTO-02] 仅有的四条人工确认红线**：
  1. 产品定位或核心交互语义根本转向；
  2. 引入商业付费或 GPL/AGPL 依赖；
  3. 可能破坏 `user-data` 老项目/Key 且无兼容路径；
  4. 外部公开发布、大额计费调用或密钥外发（`FAST` 切片通过后合入 `main` 与回收分支已获授权）。
- **[C-AUTO-03] 禁倾倒命令**：用户是决策者；Git、npm、Pen 索引、门禁与开发版构建由 AI 执行，简洁中文汇报结论与固定入口（`1421`/`1423` 或 `start-kk-studio.bat`）。
- **[C-AUTO-04] 无状态单线接力**：接力只看 `npm run dev:pulse` 与 `npm run task -- list --hot`（全局唯一活跃任务），避坑沉入 `MODULE.md`，禁写流水账或并行开新任务。

## 二、 事实、契约与防退化纪律（`C-FACT-*` / `C-QUAL-*`）

- **[C-FACT-01] 同源真校验**：规范与源码/Pen 冲突即跑 `npm run pen:check` 与运行校验拉齐（[`SPEC_BASELINE.md`](docs/governance/SPEC_BASELINE.md)）；严禁未通逻辑宣称完成。
- **[C-FACT-02] 诚实与双轨水印**：历史归档只读；禁静态壳冒充 `REAL`；交付 `开发版` 前确认产物指纹、源码 SHA 与双轨标签匹配最新 `main`。
- **[C-QUAL-01] 重大契约 ADR**：跨插件契约、存储与权限变更必写 ADR（含兼容回退），覆盖异常/取消/恢复路径；外部输入非受信校验。

## 三、 分档验收与交付门禁（`C-SHIP-*`）

- **[C-SHIP-01] 分档与转正**：切片过 `npm run verify:fast` 及固定入口自测后合回 `main`；整批开发版验收通过并准予上线时，跑 `npm run version:release` 转为同号 `正式版`（过全量 `npm run verify`），再改代码须先跑 `npm run version:dev` 开启下一 `开发版`。
- **[C-SHIP-02] 规则、版本与收据**：改规则跑 `npm run rules:check`（[`AI-EVALS.md`](docs/engineering/AI-EVALS.md)）；改版本跑 `npm run version:check && npm run version:consistency`；开发版桌面构建须过 `start-kk-studio.bat` 收据校验（[`LAUNCHER.md`](docs/engineering/LAUNCHER.md)）。
