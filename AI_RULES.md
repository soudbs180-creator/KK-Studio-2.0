# AI 全自动闭环与人机分工契约（AI_RULES.md）

> 开工先读 [`RULES.md`](RULES.md) 与 [`AGENTS.md`](AGENTS.md)。本文件定义「用户掌方向与体验，AI 包办工程闭环」契约（`C-*`），冲突裁决见 [`docs/README.md`](docs/README.md)。

## 一、 全权自治、自动合流与四条红线（`C-AUTO-*`）

- **[C-AUTO-01] 全流程包办**：围绕用户方向与体验反馈，AI 自主调 `kk-dev-mcp` 检索上下文、读 `design/kk-design.pen`、完成无头逻辑与 UI 对齐、写单测、跑 `verify:fast`、合回本地 `main`、清理临时工作树并按需刷新桌面日常版。
- **[C-AUTO-02] 仅有的四条人工确认红线**：
  1. 产品定位或核心交互语义发生根本转向；
  2. 引入商业付费或 GPL/AGPL 协议依赖；
  3. 可能破坏 `user-data` 老项目/Key 且无向前兼容路径的操作；
  4. 外部公开发布、真实外部大额计费调用或密钥外发（本地日常 `FAST` 切片验证通过后合入本地 `main` 与回收分支已获常规授权）。
- **[C-AUTO-03] 禁倾倒命令**：用户是决策者而非操作员；所有 Git、npm、Pen 同步、门禁与构建由 AI 自主执行，简洁中文汇报结论与可体验入口。
- **[C-AUTO-04] 无状态接力**：接力统一看 `npm run dev:pulse` 与 `npm run task -- list --hot`，仅在 `MODULE.md` 沉淀长效避坑规则，禁写过程流水账。

## 二、 事实、契约与防退化纪律（`C-FACT-*` / `C-QUAL-*`）

- **[C-FACT-01] 同源真校验**：规范与源码/Pen 冲突时即跑 `npm run pen:check` 与运行校验拉齐（[`SPEC_BASELINE.md`](docs/governance/SPEC_BASELINE.md)）；严禁未点通按钮逻辑就宣称 UI 完成。
- **[C-FACT-02] 诚实与水印**：历史归档只读；禁拿静态壳冒充 `REAL`；交付前确认子包指纹与进程匹配最新 `main` SHA。
- **[C-QUAL-01] 重大契约 ADR**：跨插件契约、存储 schema 与权限变更必写 ADR（含兼容与回退），覆盖异常/取消/恢复路径；外部输入按非受信校验。

## 三、 分档验收与交付门禁（`C-SHIP-*`）

- **[C-SHIP-01] 分档闭环**：日常 `FAST` 档必过 `npm run verify:fast` 及内置浏览器真实交互自测后合回 `main`；`SEAL` 封板或正式发版须绑定精确 SHA 完成独审与全量 `npm run verify`。
- **[C-SHIP-02] 规则、版本与桌面收据**：改规则跑 `npm run rules:check`（[`AI-EVALS.md`](docs/engineering/AI-EVALS.md)）；改版本跑 `npm run version:check`；桌面日常版更新必过安装收据校验（[`LAUNCHER.md`](docs/engineering/LAUNCHER.md)）。
