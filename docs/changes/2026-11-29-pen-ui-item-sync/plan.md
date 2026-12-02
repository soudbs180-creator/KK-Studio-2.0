parent: TASK-KVIS-PEN-CONVERGE-20261129

# Pen 逐项本地对接

用户已明确授权通过协调 CLI 代理交接原 kernel 任务，并复用其登记的 `D:/KK Design` 工作区和当前分支。保留原有 48 项修改；本轮不含 main 合入或发布授权。

本批先应用既有 37 项来源迁移候选，其中30项找到当前Pen主来源、7项尚缺匹配；保留 27 LOCAL_PENDING / 10 DESIGN_PENDING 和原 5 项状态，来源定位不算 UI 完成。随后修通用设置撤销历史步进器，依据当前 MCP 回读 `kKk2I/t8Wxd`，将旧 134×32 外壳改为 160×40、子控件 32×32、横向内距 12、间距 8，跟随当前普通字重、文字加减号与语义边界色。

任务步骤与状态仅记 TASK-COORD-LEDGER。修改范围为组件映射、步进器 TSX、settings.css 中对应选择器、对应组件 Token、模块卡及本变更包；核验后才更新 Pen 00 的 FEAT-022 对接回执。Pen 设计版本和整模块复核状态保持原口径，不把局部源码通过标为整模块全态通过。

验证采用隔离数据和浏览器上下文，核对真实应用中的几何、默认值、边界禁用、加减、键盘焦点、重开持久化、双主题与短屏；当前源码门禁与独立审查分开留证。原生桌面与安装交付按实际验证结果登记。

实测发现窄屏通用输入最小高度和控件46%限宽覆盖，白名单扩展到 `responsive-content.css` 对应两处。`DESIGN.md` 由 `design:sync` 更新，批准 Token 哈希及步进器尺寸断言在 `designMarkdown.test.ts` 同步，原检查保持有效。

首项回写 Pen 00 后，沿既有总序02推进 G02：`App.tsx` 的精选技能应用复用现有 `getWriteBlockReason`，阻断时回传真实原因，保留原草稿。此项只验证应用反馈与存储保护，不扩大为首页全视觉通过。任务跨本地午夜，任务ID和证据目录保留2026-11-29，后续回执按实际2026-11-30记时。

继续总序02首页页签：以04实际组合 `NJBHX/W8J5w/bBoNu` 及Web `L4RLo/CML5t` 为准，不能套用01共享Atom。白名单扩展至 `pen-workspace.css` 首页作用域、`StartDiscoveryTabs.tsx` 来源标识、相应Tier2/3 Token及批准投影断言。统一32高度、横14内距、间距6、12字号、默认500/选中600及当前语义选中色；清除宽屏重复覆盖，完整padding覆盖手机底部16遗留。触控通过透明44命中区保留32视觉高度，单独实测；共享catalog样式不变。

验证补充范围：现有 `catalog-pages.spec.ts` 增加首页首尾方向键及Home/End焦点回归，`selection-control-types.spec.ts` 跟随Pen内描边更新选中断言；完整verify发现HEAD旧 `task-workbench.spec.ts` 仍把缺省开关视为关闭，仅修测试契约读取，保留当前默认开启Plan及显式覆盖路径。下一项仍承接原 `TASK-KKD-PEN-HOME-CANVAS-20261129` 最近创作卡片；本轮只回读真实新节点 `j1LNi6/l100Br`，旧代码 `wiF8C/M8lowY` 已失效，空/少内容设计仍待复核，不先补造。

构建派生范围：必要 `agent:build` 按现有 `sync-canvas-schema.mjs` 自动刷新跟踪生成件 `vendor/canvas-agent/src/config/module-catalog.ts` 与 `tools.ts`，分别投影当前MODULE公开接口和domain/configTools字节。保留规范生成结果，不手改生成件或其源契约；与原48项修改分开核对。
