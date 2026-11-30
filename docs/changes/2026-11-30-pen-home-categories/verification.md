parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 首页灵感分类筛选验证

2026-11-30本项局部验收完成，以下为最终结论，后文保留逐轮失败和修正历史。本项完整npm verify未重跑；未合入main或替换日用安装，整页、完整六态、字体身份与硬件触控仍待验。

- 最终七源静态门禁为 `static-gates-v4-final.json`（9fca7f70…ce0）：typecheck、lint、UI/Token、41项设计契约及format全通过；design:sync已成功，未抬高基线。Token LF契约为 `b547f344c0e5f80494020f68ee078cdf37161cdca521ec01f6ec267c713cc139`。
- 实际冻结 `ready-ZwkwH1/manifest.json`（06278dfe…188a）：64份有界UI/既有回归输入、另列70份夹具导入产品文件、29份执行输入。不是整个App依赖。最终 `suites/run-815AG7` 无重试通过：Native `run-FS7TrT` → private build `run-oNtyRG` → Web `run-aOnBbK`。每端56格、840主动作、280几何、56刷新、280真实Tab、28次原固定21.5边缘点击；另外560次键盘激活前焦点检查单列，未全部称为Tab。
- `scoped-home-category-runtime-index.json`（fdf91170…334c）通过，完整41项目、HomeDraft及active ID按完整可持久JSON语义保全；Native实际磁盘文件与最终完整IPC深等。两端各140次严格提示等待、724条原始侧录，分别绑定真实vite/preview进程；原11+68点、独立参考与恢复深等断言保持。focused先决轮 `run-MvleIi` 的10个真实DOM负例拒绝和完整恢复通过，旧失败保留。
- 原有catalog/composer/sidebar三份spec在同一私有bundle `2ebd210d…6e6` 上实际45通过、0跳过/失败/flaky/retry，`formal/run-X4k5oC/receipt.json`（4b562ac9…8f42）。独立终审 `review-final.json`（f645fd92…f69c）PASS/findings=[]，精确核对64+70+29输入、完整JSON和原始行为记录。
- `preservation-final.json`（e4ffdb6a…f316）核实原48并行文件、父59其余52源、原map对象及361任务核心不变；map仅47→48增加分类LOCAL_PENDING，原37历史状态和5条SYNCED保留。formal结束后 `final-cleanup-current.json`（f5159951…efb5）核79个记录PID/6端口释放、日用程序未改，无进程被杀。
- Root实际查看Native和Web各1920宽屏/320窄屏截图，分类行未见新布局问题；此目检不代表全部截图像素通过。灵感卡底栏旧样式仍可见，按下一项处理。
- Pen00已通过当前会话MCP实际追加四行本项标注，截图检查和分别回读完成；`pen00-home-category-receipt.json`（0eb91480…b278）13项校验通过，自然高度+80，既有文字、上下文与模块流保留，placeholder清除。UI-01仍IN_PROGRESS/fullReviewRevision=null。最终冻结索引为 `scoped-home-category-acceptance-index.json`。

以下为历史过程，包含当时尚待执行的状态，不作为当前结论：

2026-11-30已通过当前Pen MCP核对 `Avmtw/C0tCn`、选中 `SHQKC/bQ0AP` 及默认分类，当前变量原始回读保存在上一项 `.tmp/output/2026-11-30-pen-home-layout/pen-category-variables-current.json`。父布局完成Pen00及最终59源冻结后，初始应用分类六源：28视觉高、12横内距、8间距/圆角、12/17文字、500→600权重，选中raised/divider；后续按真实焦点问题仅扩展StartPage焦点滚入，现为七源，筛选数据与正式browser specs保持。

类型、lint及其治理链、UI/Token、41项设计契约单元和七源format检查均通过，最新收据为 `static-gates-v3-final.json`；未增加baseline。令牌LF契约为 `ff26a7e55ee8660ae192ac2776d60bba620da22f59ed12917e183ec0c542ffe8`，DESIGN经正式design:sync派生。最新 `preservation-after-keyboard-focus.json` 核实原48并行变更、父59冻结副本及非白名单52源保持；map47→48只新增home-category-filters LOCAL_PENDING。Native验收正在进行，Web和正式回归待本项桌面通过后执行；未写Pen00本项通过标注。

桌面首轮 `native/run-78QcyZ` 在5次点击后，焦点计算offset为2.66667px，与测试硬编码3px不符而停止，原失败保留。独立诊断 `focus-diagnostic-aqZU0o/native/run-fx5Gc6/focus-diagnostic.json` 在同一1920×900、DPR1.5环境证明：声明仍为width2px/offset3px，实际分类和显式消费全局变量的普通参考button计算值严格相同，焦点环与全部祖先裁切、中心命中检查通过。诊断不计矩阵验收；matchedCss采样器未取得动态匹配声明，保持UNKNOWN。独审同意仅修正临时测试为每次新建独立参考控件作严格相等比较，同时保留声明2px/3px、宽度2px、solid、颜色及完整焦点可见断言，无容差、无产品代码改动；新冻结后重跑。

新桌面轮 `native/run-kxpjNp` 在1920/1440/1099/768/700五格完整通过后，于390发现真实产品裁切：横向滚动后键盘返回精选，按钮被露出，但外圈左侧约5被scrollport裁掉；该失败与80次实际动作保留，未进入build/Web。仅在原窄屏分类row增加消费全局focus宽度及offset的scroll-padding-inline，布局、按钮尺寸、handler、原探针和焦点裁切断言不改。修复后五项静态检查再次全通过（`static-gates-v2-corrected-final.json`），390/320真实自动滚动诊断待通过后再新冻结全矩阵。

随后的真实Tab诊断 `narrow-focus-diagnostic-qLfe6r/native/run-A9lzS2` 显示只加CSS仍不足：显式聚焦首末项通过，但从内容页签Tab到精选后button仍部分离开横向scrollport，中心命中失败；原失败与cleanup均保留。再仅给分类button添加overflow行条件下的onFocus原生nearest滚入，保留scroll-padding焦点余量，不改选择handler或数据；新诊断记录Tab前后row与Home滚动，行原本可见时不得发生无关纵向移动。相对父59的白名单现为七源，其他52保持；本项64有界输入键不变。

修复后的 `narrow-focus-diagnostic-qLfe6r/native/run-cdae9G` 在390/320通过20次连续Tab及8次Enter/Space激活前焦点检查，28条Tab过渡中行原本可见时Home纵向滚动最大变化为0；完整JSON与实际Native磁盘终态保全及进程端口清理独立通过。此诊断不计完整矩阵。

随后新冻结 `ready-8njAia` 的正式完整轮 `suites/run-LVFyLd` / `native/run-GLHUqn` 在7种fine宽全部通过后，于第8格dark/comfortable/coarse1920停止：原半CSS像素外侧点在上/左返回自身，下/右没有返回自身，5枚按钮一致。累计120次实际主动作、7格已完成，不作为56格通过；没有进入build/Web。`coarse-boundary-failure-pxn6vW/cleanup-and-failure.json` 独立确认64+70+29输入未漂移、实际磁盘与全JSON保全、所有本轮进程/端口释放。下一步仅对同坐标普通button及独立伪层作可证伪诊断，不先归因或改产品、断言。

同坐标对照 `coarse-reference-diagnostic-rSE0cu/native/run-M38hw4` 正常退出：独立BODY普通44高button及28高host/44高伪层，实际几何均与该轮真实控件逐项严格相等；原11点与四侧68点的坐标/命中一致，上/左半像素外命中也在两参考控件复现。各参考移除后原DOM命中stack、选择/焦点/滚动状态恢复；四侧2像素外均不命中。该轮全局Y与上一失败轮不同，同坐标仅指本次真实/参考对照；不推导引擎公式，也不计完整矩阵通过。独立cleanup与完整JSON保全通过，独审允许准备仅临时observer更正，仍须真实扩大命中层/扩尺寸/平移的负例能被拒绝后再新冻结完整复验。产品七源不因这个诊断改变。

后续固定44参考observer的真实复验在1920/coarse通过原11点和四侧68点，但固定下边缘点的实际点击仍失败；该轮未保存点击前完整几何，不能用前一采样重建点击时坐标。单次实际输入对照 `coarse-click-pipeline-diagnostic-SEy7xq/native/run-oQlHmD` 另行在点击前保存 fresh p：可信pointerdown命中精选，而同坐标pointerup/click命中行容器；普通BODY44参考button同坐标成功。实际发送坐标没有被脚本改变；参考与产品不只动效单变量不同，此阶段不单独推断因果。

随后 `coarse-pressed-transform-diagnostic-B3fTCq/native/run-z1quVN` 在按住期间取得computed动态证据：原分类host从48×28缩到46.559898×27.159994，transform为0.97矩阵，44伪层随之缩到42.68；原固定点在按下后落到行容器。松开后几何恢复但未触发筛选。现已通过当前Pen MCP核实01页 `LPrPH/ns671` 的按下80ms/scale0.97/释放140ms spring，以及 `Dq8o5` 的稳定44命中层与独立视觉框分离。最小修正沿用现有canvas-tools稳定host模式：本分类button及命中伪层保持稳定，内部视觉span承接背景、内描边、文字与按压缩放；不改全局motion、选择handler或数据。应用后需新静态收据、新冻结及真实复验，前述失败不改写为通过。

上述视觉层拆分已应用，七源白名单未扩张。最初T3引用motion.css的旧别名导致design:sync真实拒绝（`static-v4-design-sync.log`），随后在tokens注册既有press/spring曲线的Tier2值并由T3引用；不改全局motion或基线。最新 `static-gates-v4-final.json` 核实typecheck、lint、UI/Token、41项设计契约和七源format均退出0，design:sync已真实成功，Token为1283存量/0回归/0严格问题；LF契约 `b547f344c0e5f80494020f68ee078cdf37161cdca521ec01f6ec267c713cc139`。`preservation-after-stable-hit.json` 确认原48、父59其余52源、原map对象与协调表保持。真实pressed/边缘点击及1920/390负例、完整Native/Web复验均仍待完成，未标本项Pen00通过。

v4首次双宽 focused `stable-hit-visual-harness-1FRkYe/native/run-AOXGhE` 的两次原21.5边缘点击、10次真实Tab、1920的80ms/0.97/140ms稳定命中层按压及reduce均已通过；6个真实DOM负例均被拒绝，前5个完整恢复。390首个负例恢复比较仅两项row fade opacity互换，整个focused仍记失败，后4负例未执行。原始收据、独立完整差分和cleanup均保留；64+70+29输入、daily程序与实际私有41项目/草稿/active ID完整JSON保全，失败轮未经过最终正常退出流程。现在仅在TMP测量的每次scroll后严格等待实际scroll导出的data属性、已生成fade最终opacity以及实际有限动画，并保留原始等待侧录；原11+68点、参考控件、几何对象、全部断言及完整恢复deepEqual不变。`coarse-hint-stability-nUPSFQ` 已静态独审并以新READY重跑同样两宽，尚不将此准备或旧局部通过记为完整矩阵通过。

设计与运行边界：Source Han字体与Pen Noto身份仍不同，不断言49/73/78的字宽或378整行宽度；只核实可确定的角色、尺寸、内距、权重与深浅主题色。当前App的分类是普通按钮，不声称支持方向键roving或不存在的disabled/loading/error状态。灵感卡238子高度与gallery224父高度是待核布局差异，不能据此认定实际可见裁切。
