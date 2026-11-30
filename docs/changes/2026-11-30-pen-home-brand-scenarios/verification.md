parent: TASK-KVIS-PEN-CONVERGE-20261129

# 首页品牌与快捷场景验证

2026-11-30，基于 `317412015b4d11a42c43fc0cede74dd1cf61aa23` 的当前脏工作树。本项属于原总序02及原首页任务，整页和六态验收仍未完成。证据目录为 `.tmp/output/2026-11-30-pen-home-brand-scenarios/`。

## 当前实现

- 品牌绑定改为当前 Pen `cOnNm`；Desktop/Web `cOnNm/Uxhvd` 内部图标40、间距6、标题32/46/700、说明14/20/400，自然高度118。
- 场景依据 `n0yZ6/H6XDfE`：视觉高32、实际内容左右内距14、横距8、12/17文字、默认500及选中600；默认和选中均保留line描边，选中底色/文字使用当前Pen语义。内描边不挤占14内容内距。
- 粗指针以伪元素扩展44命中，上下留6，换行额外为命中区保留8间隔。键盘、选中、真实预设应用及草稿刷新行为保留。
- 新增 `home-brand`、`home-scenario-presets` 两个 `LOCAL_PENDING` 绑定；原37条的状态与历史字段以及原5个SYNCED完整对象保留。

## 运行证据

Native完整最终轮为 `native/run-Aqiyiu/receipt.json`：28组fine、8组coarse模拟、8组短窗；8组场景行为，各含五项click/Enter/Space，共120次应用及24次草稿刷新。真深浅主题、七个宽度1920/1440/1099/1088/1087/700/390及480/640短高通过；20个输入在前后及冻结副本一致。41个完整项目记录、activeProjectId保留，草稿仅允许真实预设应用字段改变。应用正常保存退出0。

Native使用私有Windows桌面及证据目录下独立数据根，复用已核验原生输入未变化的 `kk-design.exe`，不是日用或发布版替换。`native-cleanup-before-web.json` 已核对本lane记录的42个进程全部退出、1421/1423及6个CDP端口可绑定，日用程序和壳hash保持。

Web私有生产构建 `build/run-0fu0ho/receipt.json` exit0，20源前后相同，bundle SHA256 `16e601fc2b3e44cca3a0e8184e926d84665e657e0558beedf3db03c1e6ab9bed`。Web最终轮 `web/run-aW2Ews/receipt.json` 也通过28fine、8coarse、8short及120次应用/24次刷新。两端合计88个几何状态、240次应用、48次刷新；三份manifest内20源路径/摘要一致，各自文件含不同采集时间，不声称manifest文件本身同hash。

运行范围索引 `scoped-home-acceptance-index.json` SHA256为 `7ea771640c688d0c078d249c378c8e0527e10616a37e3101909035b3d2717796`。`final-cleanup.json` 核对55个本lane自有PID退出、固定端口及CDP释放、日用exe保全。完整门禁首轮 `fullverify/run-wGOG8X/` 真实EXIT1，原因与后续复验如下，不能用局部运行替代完整门禁。

## 失败历史与修正

`native/run-W2BxBn/` 初轮记录了夹具加载时新增82个模型默认空数组，项目规范化指纹未变。后续仅在独立夹具写入前通过现有正式normalize/serialize/validate入口完成规范化，原始项目完整相等断言仍保留。

`run-nO72jf` 的390宽Native DPR1.5检查失败；`run-VFR9Uo`、`run-zxUQ1n` 保留诊断。原row-gap12使两行44命中区共边，`elementFromPoint` 在第一行下边缘内0.5处返回下一行。该点的CDP mouse.click仍选第一项，因此证据仅说明DOM分数坐标命中边界问题，不声称硬件触控或真实鼠标错选。行距改为20后，两行44区之间留8；原边缘、越界及相邻项断言未放宽。`run-ttNdON` 单例及最终完整Native均通过；正式回归另保留原±21并新增±21.5及DPR1.5覆盖。

完整verify首轮中lint、typecheck、3441单测（20原skip）、218 agent测试（2原skip）、ui:check、format及生产构建已过；浏览器为1041pass、3skip、1fail、1flaky，因此整个verify未通过，后续设计等门禁当轮未执行。失败的 `composer-fidelity.spec.ts` 仍按旧220侧栏断言工具栏中心；当前Pen292使可用画布原点右移72、宽减72，中心净右移36，两个预期926→962、682→718已按来源修正。五个动画时间点、导航/地图、锚点和滚动断言全部保留；产品20源没有改变。

启动spec首轮等待侧栏未挂载失败、重试通过；历史run无trace或DOM快照，无法认定其根因。没有为未知原因修改helper或产品。`focused/run-bACtN9/receipt.json` 对两个完整spec分别连跑三轮、workers2、retries0、traceon，30pass/0skip/0flaky且源不变。

第二轮 `fullverify/run-3FdL3c/` 在单测阶段EXIT1：3440pass、20原skip、1fail。`agentTurnFreezingStress.test.ts` 的50个pause调用全部完成且已进入paused，仅墙钟完成跨度27ms超过原断言25ms。正式pause共享一次内部deferred且无逐调用timer；失败没有证明丢调用、提前完成或死锁，具体计时波动原因未知。该测试及实现保持不变；`stress-followup/run-HtIjf5/receipt.json` 原完整压力文件连续三轮EXIT0。两轮完整失败日志均保留。

第三轮 `fullverify/run-fwCxZb/receipt.json` 完整EXIT0，32项门禁输入前后逐字节相同：3441单测通过（20原skip）、218 Agent测试通过（2原skip）、1043浏览器通过（3原skip、0flaky）、25任务工作台通过、41设计单测及9设计浏览器通过，development插件实跑PASS。旧Figma像素基线未建立的1项继续如实skip，不认作像素验收。运行20源与门禁32源交集13项相同，合39项当前输入。`fullverify-final-cleanup.json` 单独在此完整门禁后核对64个已知自有PID均退出、8个端口可绑定、日用程序保全；不冒称穷举了每个历史子进程。

`review-runtime-final.json` 独立复算两端全部运行矩阵、250项生产bundle及原始失败，局部运行无新增问题。Pen00已通过实际MCP追加4行并另次读回：UI-01证据180→260、模块486→566，根19392→19472，后序模块和页尾顺延80；上下文保持IN_PROGRESS和fullReviewRevision=null，全稿13项审计计数完全不变。收据为 `pen00-home-brand-scenarios-receipt.json`，最终精确来源索引为 `scoped-home-brand-scenarios-acceptance-index.json`。

## 限定与剩余项

- 密度为 `data-density` CSS合约模拟，当前没有密度设置UI；coarse由CDP模拟，不是物理触摸屏验收。
- Web持久审查按JSON可持久语义比较，不能称JS对象own-key完全相同。1051次读取的localStorage、IndexedDB与所选snapshot中，41项目的非undefined JSON值差异为0；IDB/所选对象有1549种额外own undefined路径，均由冻结正式normalize/serialize入口独立复现，JSON会省略这些键。首轮对象键比较失败与完整路径清单保存在 `review-web-undefined-paths.json`，未改产品或原断言。
- Pen指定Noto Sans SC；实际加载Source Han Sans CN VF。标题实测157.802×46、说明212.042×20不构成同字体或完整像素一致证明，未在本项改全局字体。仓内未捆绑Noto字体，详见 `font-assets-readonly-review.json`。
- 父容器轨道、hero定位、输入框140设计源冲突、分类及灵感卡样式另按原顺序处理。`home-layout-1440x1000-diagnostic.*` 仅为后项诊断，未当作这些布局已通过。
- 未验Native只读草稿拒写反馈、Provider实跑、IME、完整六态、窄屏Pen像素、整页或整模块；不提升原37状态或父任务状态，不合入main或发布。
- 当前静态检查typecheck、ESLint及ui:check通过，25条原有设计警告保留，token棘轮无新增。`review-native-final.json` 独立核验全部44边缘、原失败位置、20源冻结与完整项目守恒；`preservation-map-ledger-final.json` 的27项保全检查通过，48项原有改动、37旧绑定状态/历史、5SYNCED整对象、361任务状态及核心字段保留。门禁后保全另存 `preservation-map-ledger-post-fullverify.json`，最终独审另存 `review-final.json`，不覆盖此前pending或失败历史。
