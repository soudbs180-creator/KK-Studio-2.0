parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 首页父布局适配

沿原总序02继续，以当前Pen Desktop `kipYb/YiZRz/i46Hm`、Web `TtHDc/bQId8/uWAGT` 为来源。当前内核写锁由 `CodexPenUIConverge` 持有，在已正式交接的工作区及分支继续。品牌与场景上一项先完成独审、来源冻结和Pen00闭环，本项再改产品。

当前旧样式仍分别给hero、最近区和发现区设置宽度、left和margin，内容轨道不能共同遵循Pen。改为自然高度的纵向流：桌面首页自身右/底12，内容内距上下40/左右56，区段间距24，hero内部间距14。1440宽、收起72侧栏时，1356壳内留下1244内容宽。缺最近区时hero在其余空间居中；内容过高时保留顶部及末尾可滚达。首次使用引导、真实status及菜单保留自然高度。

产品白名单仅 `src/styles/tokens.css`、`src/styles/pen-workspace.css`、`design/figma-component-map.json`、`src/app/MODULE.md`，及令牌契约派生文件 `DESIGN.md`、`tests/unit/designMarkdown.test.ts`。核对当前实现后按既有T2/T3令牌落地，不修改存储、Provider、全局字体或其他页面。原48项并行改动、37条旧绑定状态/历史字段、5个SYNCED完整对象及361任务状态保留。

验证先Native再Web，使用新独立数据根和生产构建。覆盖真实0/1/3最近项目及仅回收站、配置元数据、首次使用和真实稍后设置流程、长短视口、内容和焦点可滚达、菜单及原品牌/场景回归。夹具始终经正式normalize/serialize/validate；配置元数据状态不视为Provider连通。编排见 `.tmp/output/2026-11-30-pen-home-layout/validation-plan.md`，所有失败另留新run，不覆盖历史。另运行类型、lint、令牌、设计契约及相关浏览器回归；完整门禁结果只绑定实际执行源码。

此项只接受当前App可达的双区段与无最近区状态。发现区始终存在，空分类仍保留真实功能入口；新鲜App包含两条内置技能，本轮不宣称空技能覆盖，也不通过删除DOM冒充Pen的无发现区状态。App未传入首页saveState/onRetrySave，内部保存错误仅属于组件夹具。Pen页面composer140与正式母版736×152、Web12顶部壳与当前共享52顶栏、Noto与Source Han字体差异均留后项；不固定hero318或宣称整页、窄屏设计对应、完整六态及物理触摸验收。局部验收通过后在Pen00 UI-01同组标注并保持进行中。
