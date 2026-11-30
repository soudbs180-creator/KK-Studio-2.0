parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 主应用共享字体验证

共享Noto字体局部对接已完成：实际Native/Web、55项定向回归与独审通过，完整npm verify真实exit0，Pen00已标注并单独回读。全量浏览器1040项首轮通过、3项重试通过、3项既有跳过；重试原因仍UNKNOWN，不称首轮全绿或整页完成。下文保留各阶段历史失败与当时状态，最新终态见文末及scoped-font-acceptance-index.json。

2026-11-30会话Pen MCP再次读取 `kk-font=Noto Sans SC`；原始缓存为 `.tmp/output/2026-11-30-pen-font-candidate/current-font-before-implementation-mcp.json`。固定上游TTF、OFL与完整WOFF2转换证据为同目录 `prepared-noto-woff2-resource.json`。原SourceHan3资源及完整face前缀保全。范围限定共享family，不声称Pen二进制或所有页面一致。

新候选在 `candidate/fresh-gallery49-scoped-s_sh8q4y/`，11路径基于当前49对象与150源准备；root核验真实父据、全部preimage、原48并行改动及任务持锁后应用，实际收据 `actual-apply-5q5nju96/receipt.json`（c6645421…95b6）。原notice完整70511字节前缀和原SourceHan face保留。应用后格式检查发现字体spec可并为一行、DESIGN混合换行；只在既有白名单内用Prettier修正，原始检查失败log保留。spec仅两名称字符串和排版变化，4图/hero40断言不变；DESIGN只换行归一，Typography内容和数值不变。

驱动静态复核发现未使用的无效ESM导入，已仅在TMP删除并保留旧版本和新 `runtime-preparation-unused-import-corrected.json`。freeze的spec证据引用随后改为root实际已审的格式化副本，旧driver与 `font-spec-prettier-reference-fix-20261130/correction-receipt.json`保留；未以语法检查冒充加载验收。

实际新freeze为 `runtime-prepared/runtime-freeze-LvXbaY/manifest.json`，SHA `2735bc9ce934f9ad960295b1783a32f562f36e8be4357833d2e97c3364b4026f`，161产品源、106实际import closure；这些数量不代表整个App。后续Native、私有build、Web和formal55仅使用此新冻结，旧gallery READY不复用。

首次实际字体suite `runtime-prepared/suite/run-1KiPya/receipt.json`（756274da…d75cc）及Native `run-CoX3ey/receipt.json`（9c01fd6f…b525）失败保留。冷reload双通道均取得真实WOFF2完整7,782,072字节、SHA aef8c342…b55a；loaded FontFace记录与四字重/双脚本加载已收。首400节点实际platform返回family=Noto Sans SC Thin、postScriptName=NotoSansSC、custom=true/glyph19；collector只摘旧摘要nameID6=NotoSansSC-Thin而拒绝该名称，完整产品节点/临时脚本样本及原18格未执行，不能称身份验收通过。

只读元数据诊断分别读取官方TTF、候选及正式WOFF2，均有真实nameID25=NotoSansSC；原摘要未摘ID25不代表字体没有该字段。后续仅针对此固定资源的真实name6/name25精确接受，保持响应SHA、custom/family/glyph、字重、脚本及清理断言；实际WebView底层backend分支仍未知，不声称内部因果已证明。

失败清理 `runtime-prepared/failure-cleanup-QVwvk3/independent-cleanup-and-durable.json`（c52c8ff5…b4aa）确认161源/23执行附件/10来源附件均不漂、冷reload前完整JSON与failure IPC、实际磁盘及退出后复制一致，41项目/草稿/active ID保留，自有进程退出、1421/1423/CDP52737无监听、daily与native shell不变。helperCleanupExitCode0仅为失败清理，不是正常保存退出验收。

真实静态 `static-final.json`（891d9dbb…decf）7门禁exit0、41设计契约通过、基线与HEAD一致未提高。`actual-preservation.json`（2b6a2567…77b9）确认11源符合候选及已审格式、原48/SourceHan3及face218/notice70511前缀/库存仅两处/其余48map对象与37历史/5SYNCED/361任务和当前持锁保留；父150中仅4项变化，其余146精确。全部仍为运行前保全，完整源由实际新freeze与运行另绑。

第二实际冻结 `runtime-prepared/runtime-freeze-nzd6ar/manifest.json`（51ccedbe…8428）保持161产品源不变，仅TMP probe/entry纠错并纳入元数据依赖。第二suite `runtime-prepared/suite/run-sdjBiZ/receipt.json`（be02371b…a5b52）与Native `run-oY9UWO/receipt.json`（91e2414b…46456）真实失败，未进入矩阵/build/Web/formal。400节点已通过，500节点真实返回 `NotoSansSC-Medium`、custom=true/glyph6；第二版仅name6/name25仍漏掉固定资源fvar命名实例规则，不能以该失败反推产品字重错误，也不能称运行验收通过。原始 `font-identity.json`（ff4562ae…c3cb6）和两个完整冷响应SHA保留。

第二失败的独立收尾为 `runtime-prepared/failure-cleanup-L6P7Vs/independent-cleanup-and-durable.json`（68a75676…dcfae）：161源/23执行附件/11来源附件不漂，41项目及完整before/failure IPC/退出后磁盘JSON一致，自有进程无幸存，1421/1423/CDP54596无监听，daily/native二进制未变。该清理不替代正常保存退出验收。后续身份判断将依据固定文件的完整fvar/name/STAT元数据生成有限精确名称，不按逐次观察放宽名称前缀；实际轴坐标与底层backend仍未证明。

完整 `npm run verify` 已在第二轮清理后实际启动，原始输出为 `.tmp/output/2026-11-30-pen-font-candidate/full-verify-actual-20261130.log`；启动不等于通过，待进程终态后另记实际结果。

上述完整verify首轮真实exit1：lint/typecheck、3441单测（20既有跳过）、218 Agent测试（2既有跳过）、UI/Token、格式与生产构建通过，随后浏览器测试收集报4次Windows裸D盘ESM路径错误，未执行总浏览器回归和后续阶段。161产品源仍精确不变；失败日志保留，不登记全量通过。独立只读诊断通过新隔离Playwright转换缓存可收集原1046测试/167文件，具体旧共享缓存残留另有原始证据；后续仅以独立缓存运行，不删改全局缓存或断言。

第三次只修TMP collector，`instance-name-correction-20261130/correction.json`（6ab10af5…b9b90）保留精确before/diff，新增固定资源实例元数据（91ad791d…81e0c4）；基于name6/name25、全部9命名实例和本scope四坐标串导出15来源/14精确去重值，未知名称仍拒绝。新freeze `runtime-prepared/runtime-freeze-IxoYJ8/manifest.json`（69736ec8…432e）161产品不变、106 closure/23执行附件/12来源附件。`source-continuity-after-probe-corrections.json`（e89c3a0f…42ad）将旧静态门禁与三个冻结的同一161产品源绑定，未修改旧静态记录。第三实际suite `run-emLNwH` 已开始；Native `run-AgKuTt` 四产品节点/八中英样本及冷加载完整字节已通过，18格通过、normalExit0；这仍不替代后续Web/formal及最终独审。

第三轮运行真实suite run-emLNwH正常exit0：Native/Web各18格、72次几何与72次真实Tab、各3种异卡动作和刷新，完整41项目/active ID及草稿JSON保全；冷加载双通道同一Noto资源SHA、4产品/8中英样本custom glyph和有限精确内部名称通过，真实字形轴坐标仍UNKNOWN。原55项正式定向回归首轮通过、无skip/flake，root已审实际截图，运行索引 scoped-font-runtime-index.json（e5a4f6f9…65a6b）仅声明运行局部通过。

第二完整verify full-verify-actual-private-cache-v2.log实际exit1：1038 passed、3既有skip、3 failed均为ui-full-pages Home390/1099/1920旧20px值，另2项首轮失败后retry通过（居中精度与779设置键盘Home）。当前会话MCP再次确认XtSow/UcTPM引用kk-radius-lg=16；独审090e57e6…a524与0f7dad4b…1181支持只改该strict期望为16px，不改其他20px角色、不放宽或删除任何断言。本轮正式范围补入tests/browser/ui-full-pages.spec.ts这一单值修正；actual-apply.json（2ebc32b5…278d）保留完整preimage及161源不漂证明。两flaky正在原断言不变、单worker/0retry/3repeat/trace模式复查，不能称已解决或全verify通过。

第三完整verify真实进程52861退出0：3441单测/20既有skip，218 Agent/2既有skip，1040浏览器首轮通过/3 retry通过/3既有skip，任务工作台25、设计契约41、设计预览9及开发插件通过；旧Figma像素1项skip，未提高基线。3 flaky分别为项目库居中、390设置Home滚动1px、启动设置双locator，均保留原严格断言和UNKNOWN原因。此前旧Home20px断言按当前Pen16px作单值修正，原Home三宽度与两旧flaky严格0retry重复3次共15项通过；不据此宣称根因已解决。

最终独审review-final.json（43f70074…675b9）PASS/findings[]；最终只读cleanup（2792d308…d3e2）确认登记63 PID无幸存、1421/1423及三历史CDP端口无监听、162源和原48并行改动未漂移。字体运行冻结161源不变，最终162仅补入ui-full-pages.spec.ts的严格16px断言。实际Pen MCP在yT3zu追加四行，文本自然增高80，同步文档流，13审计值与各context保持、placeholder关闭；独立回读见pen00-font-receipt.json。完整索引scoped-font-acceptance-index.json只接受共享family，原37/全页六态/父任务仍进行中，未合入、发布或替换日常安装。
