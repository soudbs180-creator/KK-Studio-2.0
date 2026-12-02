parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 首页灵感卡底栏验证

当前六源已应用；第三实际轮 Native/Web及原45项定向回归通过，独审PASS，真实Pen00写入、单独回读和13项检查通过。最终索引为 `.tmp/output/2026-11-30-pen-home-gallery/scoped-home-gallery-acceptance-index.json`。本项为底栏和外壳局部，完整npm verify本项未重跑，整页六态仍进行中。下文首、第二轮为保留的历史状态，不代表当前结论。MCP源角色、全局祖先链和最新变量读回分别保存在同目录 `source-role-root-mcp.json`、`source-global-ancestry-mcp.json`、`pen-current-variables-root-mcp.json`。

页面含元数据的底栏与公共简版不同，按实际页面角色修正；gallery224与卡片238的几何冲突保留，截图证明底栏并未可见裁切，不据诊断提示强制改高度。候选检查与后续运行应分别留证；准备通过不等于本项运行通过。

2026-11-30已再次通过当前会话Pen MCP读取Desktop `XtSow/jpd9J` 与Web `UcTPM/pbEHe` 的实际bounds：两卡均299×238、封面176、底栏62，内距12/14、gap4、标题17高/600，元信息271×17、正文normal、操作500。新读回为 `current-footer-bounds-before-apply-mcp.json`，独立复核 `gallery-fresh-bounds-independent-review.json` 通过。Web元信息ID为 `F8EUYy`。这是当前来源几何证据，不是本地运行验收。

分类最终父据为 scoped-home-category-acceptance-index.json（2945a8e3…c7d6）。当前Pen页面角色再次由MCP实读 current-footer-before-application-mcp.json；原通用组件来源改为实际页面XtSow。首静态 static-gates-v1-before-focus.json（a6adabb0…bd50）六门禁均exit0、41设计契约通过，未加基线。首冻结 runtime-freeze-61iPMF 为primary77/transitive85/并集150正式源、22TMP+3既有执行附件；不是整个App。

首实际轮 suite/run-QINPP5 / native/run-0EZeJt 在1920×1000深色首格测得四张卡当前底栏后，于首真实Tab的完整focus ring检查失败，SECTION.start-page bottom988裁切底缘。原rest首卡bottom987.875不是focused时刻的raw，不能冒称同一采样；failure.png中可见底环贴边。未完成任何格，build/Web/formal未启动。失败清理 failure-cleanup-xOgp34/independent-cleanup-and-durable.json（a59d17c4…b573）确认150源/25harness/来源附件无漂、实际磁盘与failure IPC完整JSON相同，41项目/草稿/active ID原样、自有进程和1421/1423/CDP已清理；这是失败清理退出，不是正常保存退出验收。

针对该实际缺陷仅在当前灵感卡作用域增加 scroll-margin-block: calc(var(--ui-focus-width) + var(--ui-focus-offset))，让原生焦点滚动为外圈留余量；不改卡片尺寸、内容流、handler、全局focus或原探针/断言。首失败及静态收据保留，后续新静态、新冻结与同18格原始矩阵待实际执行，未将准备或局部样式通过当作本项完成。

第二实际轮 suite/run-HnsZ4S（eea5c539…1ffa）/native/run-GoXqBr（3d49a6e5…5819）原断言下前6格通过；320×1000首Tab仍在顶部裁切，后续阶段未运行。失败截图由root实看；rest top57.3333与clip top53并非focused同一采样，不冒称精确焦点raw。失败清理5397ca91…7435证实150/25不漂、41项目/草稿完整磁盘与IPC相同，端口和自有进程释放。现仅在同一scroll-margin加既有1px卡片描边Token，给原生小数滚动舍入留余量，不改绘制、布局、handler或任何原断言；先复验窄屏，再新冻结全18格。当前仍未运行通过。

第三轮之前，320/390窄屏专项实际通过8次真实Tab，保留focused当时raw、完整focus ring与clip/scroll采样；不是由rest几何推测。`scroll-margin-block`消费focus宽度、offset及原描边Token，是工程滚动余量，不是Pen可见间距或已证明的DPR公式。

当前冻结 `runtime-freeze-QIOHlL/manifest.json`（f85f763a…82a5），150产品源、22TMP+3既有附件。实际 `suite/run-DqQl0W/receipt.json`（7bb6566b…e0b9）exit0；Native `run-sfok2v`、build `run-vFO2AS`、Web `run-fmedLz`、formal `run-X4E6Ke`均通过。每平台18格/72卡几何/72真实Tab/3非幂等激活/3刷新；密度为CSS数据属性契约模拟，coarse为CDP模拟。Native正常保存退出0，实际磁盘/复制JSON/最终IPC完整相等；Web实际localStorage/IndexedDB完整可持久JSON保全，41项目和active ID保持，仅草稿prompt与App真实updatedAt按业务变化。

私有bundle `140ce733…22f`由本冻结构建，两端来源与25执行附件逐字节一致。正式回归45 expected、0 skip/unexpected/flaky，worker1/retry0/trace on；不修改原三spec。`static-gates-v3-final.json`为6门禁exit0/41设计契约通过、基线未提高。`preservation-final.json`证明分类父据64源中仅白名单6变化/其余58保持、原48并行改动/37历史绑定/5SYNCED/361任务保留；完整150源由freeze、实际运行复制源与独审另行绑定。

离线整合器先后误读density证据对象、可见metadata与激活description，实际运行没有相应失败。旧工具、真实第二次失败log及两次勘误保存在 `density-schema-correction-20261130/`、`prompt-schema-correction-20261130/`；第一次原stdout未单独落盘，记录明确为root实际调用报告，不补造。修正只在TMP，不改150产品源、25执行附件或原探针断言；第三次实际finalizer exit0，运行索引e4b0542f…6632。

独审 `review-final.json`（da7f77e2…4954）PASS/findings[]，绑定当前150源、真实四阶段、运行索引、保全与静态。最终只读清理 `final-cleanup.json`（d75e8550…4bbb）确认自有进程退出、1421/1423/历史实际CDP端口无监听，原daily与native shell哈希保持；未杀未知进程。Pen00实际追加4行、自然增高80，全部13项审计计数保持，祖先重排、placeholder清理与单独回读均通过。封面比例、gallery高度/网格、素材与字体身份、公共母版及完整页面六态另验；本项未合入或替换日常安装。
