parent: TASK-KVIS-PEN-CONVERGE-20261129

# KK Design 单线串行收敛与 `v2.1.43 开发版` 交付路线图

> 2026-12-01 重梳为**唯一主线串行队列**。严格遵守：**Desktop → Web → Mobile**；`design/kk-design.pen`（`01–05`）用户单向维护、AI 只读同步；版本严格锁定 **`v2.1.42 正式版` → `v2.1.43 开发版`**，整批验收上线转正后才升至 `v2.1.43 正式版`。

## 单线推进队列（严格按序，前项未收口不扩后项）

| 阶段 | 范围与 Pen 真值锚点 | 目标与完成标准 | 当前状态 |
| --- | --- | --- | --- |
| 1. 工程与规则治理基线 | 主仓 `main`、台账、`config/platform-versions.json`、`scripts/design-tokens/pen-sync.mjs` | 废除日常版并确立 `2.1.42 正式版 / 2.1.43 开发版` 双轨；收拢台账仅留 1 条主线任务；实现 `npm run pen:index` 纯离线只读索引与 50 变量校验；清理根下外部仓与零引用临时目录；固定 `1421/1423` 与 `start-kk-studio.bat` 开发版入口。 | **治理基线落盘中**（待用户关停外部并发会话后干净提交回 `main`） |
| 2. Desktop 创作工作台核心闭环 | `03` 媒体卡（`PwdAj` / `ZrUy7` / `QBdP4` / `xbkrQ` / `tbZIJ`）+ `652×156` 统一画布输入（`cmpf_1`）+ `04` `M02/M04`（`H4PEvk` / `RaSpm`）+ `05` `M03` 零弹窗原位编辑与双击灯箱 | 严格对照用户最新 `kk-design.pen` 实现 Desktop 创作工作台：精简媒体卡选中工具栏、统一 `652×156` 屏幕输入、右侧主 Agent 协同对话与分镜计划卡、零弹窗原位图片编辑与灯箱；拆解消除多套重复 CSS 覆盖层。 | **下一顺位（最高优先）** |
| 3. Desktop 项目 / 资产 / 任务 / 设置整页对齐 | `04` `ATLSA`（项目与资产）、`fhXQ7`（任务工作台）、`bDKCw`（设置与模型接入）、`rVdLG`（扩展与 KVIS） | 逐页对齐 Desktop 布局与按钮真实逻辑；清理 `pen-workspace.css` 历史大补丁与 `--ui-*` / `--bg-*` 残留；确认 `npm run ui:check` 全绿并刷新开发版构建。 | **排队中** |
| 4. 内置 Agent / 产品 MCP / 本地模型实链验收 | `KK-CONTROL-FLOW-MAP` 网关、TaskHost、ComfyUI 与随包 `/mcp` | 跑通真实 Codex/模型任务、外部 MCP 授权读写/撤销边界、API 最小探测与一条本地 ComfyUI 出图归档闭环，并同步更新 `features.registry.json`。 | **排队中** |
| 5. Web 响应式与 Mobile 延后收口 | Web 窄窗、`mobile/` Expo 端 | 在 Desktop 1–4 阶段全部验收通过后再统一收敛 Web 窄窗与 `mobile/`，期间禁止反向插入 Mobile 扩张任务。 | **冻结延后** |
| 6. `v2.1.43 开发版` 终验转正与发布 | 全量 `npm run verify`、`npm run client:installer`、Tag `v2.1.43` | 整批开发版体验与门禁全绿后，执行 `npm run version:release` 转为 **`v2.1.43 正式版`** 并生成签名安装包。 | **待终验转正** |

## 并发与同步铁律

1. **禁止多 Agent 抢写**：任何新会话开始前先跑 `npm run dev:pulse`，只认唯一主线队列当前顺位，禁止并行拉分支或擅开 `1433+` 临时端口。
2. **禁止反向改写 Pen**：AI 默认只读 `design/kk-design.pen`，使用 `npm run pen:index` 生成索引、`npm run pen:check` 核对变量，绝不在开发过程中抢存 `.pen`。
3. **历史证据只读**：早先批次记录保留于 [verification.md](verification.md) 与 [handoff-20261130.md](handoff-20261130.md) 供追溯，不作为当前完成凭证。
