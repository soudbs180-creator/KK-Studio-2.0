parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 首页数量按钮局部核验

2026-11-30；实际工作区 `D:/KK Design`，分支 `feat/TASK-KVIS-PEN-CONVERGE-20261129`，HEAD `317412015b4d11a42c43fc0cede74dd1cf61aa23`。本项继续正式交接的唯一内核，保留既有未提交改动。仅接受 Home 数量按钮的细指针默认表面、实测混合输入命中和下述交互范围。

当前 Pen 实际 MCP 核对 Desktop `cn8ps/plE7w`、Web `p3pCC/MO8p2`：视觉 48×32、r8、横向12、24×16居中文字槽、Noto12/16/500/muted、无可见描边及前后图标。桌面 primary fine 包含实际 fine+anyCoarse；混合输入透明命中区高44，按下时宿主保持 transform:none，避免共享按压缩放缩小命中。纯粗指针与手机保留44兼容；共享数量组件、菜单、上限及Provider逻辑未改。

正式五路径实际写回见 `.tmp/output/2026-11-30-pen-home-count/hybrid-five-path-apply-actual.json`。模型/图片工具接受来源168份，加 GenerationCount、generation-count.css、composer.css、motion.css 四份既有且本项不改的输入，共172份。map仅补原home-media-controls的局部来源/Token说明，不提升状态或runtimeVerified；其余49对象和全局元信息保留。DESIGN由官方design:sync生成，设计单测只更新批准的Token LF摘要。

静态实际收据 `static-hybrid-final.json`：typecheck、lint、ui:check、41项设计契约及目标格式检查均退出0，41项无失败或跳过。保留25条既有UI警告；整份map格式基线原本不通过，未宣称整份map格式通过。后续仅修订TMP观察器，172份正式输入不变，因此不重复相同静态检查。完整npm verify未在本项重跑。

实际 v5 冻结：`runtime-v5-prepared/runtime-freeze-Sm33c7/manifest.json`，SHA `f5dc1e394f9d88aa234c38b4b51c01621f8047c2e1d7548da7a6dbafae962923`，172份来源、26份驱动及63份证据。根实际执行 `Native → build → Web → formal`，suite `run-LLVekw` 退出0。Native `run-2mCf9L`、构建 `run-6OHe2L`、Web `run-u9QpeN`、正式回归 `run-1zZCaV` 均通过。私有构建253文件摘要 `9d7e2d808df802161d0c5370836c2d13e41cfcc0712f13d1aea6774ce2d5aaf7`，Web和正式回归使用同一bundle。

Native/Web各18格、3格focused；各实际命中细指针新默认10格、混合44命中10格、手机兼容8格。混合默认每格保留13个原坐标，对照独立字面48×44控件严格同位实际命中；内部点必须命中，四侧远2.5px必须不命中，逐点bool与参考相同，参考移除前后几何、表面、焦点、hover/active及命中stack保持。近边界0.5px的浏览器命中现象按独立参考实测保留，未扩大尺寸或容差。所有可见邻控件中心均不被Count截获；真实disabled Send的pointer-events:none与不参与命中保持。

两端各真实执行上下扩展带按下等待再释放2次，按下期间原点仍命中且宿主几何不动；释放开启真实数量菜单，slider获得焦点，Esc恢复触发器焦点。各18次主数量操作：真实点击及范围键盘选择1/2/4；另9次前置与还原操作单列。默认Codex上限4且x8不可选。原输入框/模型Tab6次及新增数量Tab3次分别记录；既有工具20次默认采样和10次反馈采样保留。原三spec完整45项单次运行，0失败、0重试、0flaky、0跳过，未筛选用例。

完整41项目与草稿按允许的outputCount/updatedAt/revision变化核对，最终恢复原数量，其他完整可持久JSON字段及数组顺序保持。Native实际文件与IPC完整值一致，正常保存退出0；Web三种存储传输与重载证据保留。根已实际查看Native/Web深浅主题4张1440截图；fresh清理收据 `v5-root-cleanup-observed.json` 核对30个已知自有PID全部退出、1421/1423/CDP59474无监听、0次杀进程。日常debug/release安装与其他进程保持。

历史首轮 fineDefault=0 仅作兼容及业务证据；v4首格近边界硬编码与disabled邻控件观察器失败原件保留。独立字面44 Native诊断 `run-TQCerA` 13/13逐点一致，只支持有界修正TMP观察器；v5闭态参考比较和反馈/held阶段不插参考的接线经独审后实际执行。失败、诊断、修订前件和独审均进入最终接受索引，不掩盖失败或把诊断当矩阵验收。

运行独审 `runtime-v5-scoped-readonly-review.json` 为PASS/findings[]。随后根通过实际MCP向Pen00的UI-01证据快照追加4行，查看写回截图并分次回读全部5个节点与placeholder。实际自然高度增加80，5层高度及4层后续文档流按实测差值更新；既有文字前缀、13项审计数及全部context保持，placeholder退出，未发生折叠或越界。UI-01仍IN_PROGRESS/fullReviewRevision=null/r1/baseline896a0893/69依赖；收据 `pen00-count-receipt.json`，最终索引 `scoped-home-count-acceptance-index.json`。

边界：完整六态、真实禁用数量场景、数量弹层设计、硬件触屏、OS IME及真实Provider生成未验收。Pen140/80/44高度冲突仍UNKNOWN，保留152/48及手机132/56兼容。非整个App依赖、整页、完整Pen像素、合入、发布或日常安装替换验收；原37绑定、首页及主任务继续进行中。
