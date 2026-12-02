parent: TASK-KVIS-PEN-CONVERGE-20261129

# 当前源码逐项核验

基于 `317412015b4d11a42c43fc0cede74dd1cf61aa23` 的未合入候选。用户授权正式代理交接并复用已登记主目录；未合入 main、未发布或覆盖日用安装包。任务跨午夜，回执使用真实时间。

37条历史绑定已逐项核对并迁移登记：30条找到当前Pen主来源，7条尚缺匹配；旧Figma信息仅保留为历史参考，原5条保持不变。27 LOCAL_PENDING / 10 DESIGN_PENDING 不代表本地完成。步进器条目补充局部实施证据，仍保留LOCAL_PENDING，未把设计来源审计升级为运行通过。

撤销历史依据当前 MCP `kKk2I/t8Wxd`：160×40外壳、32×32加减、数字高32、内距12、间距8、字号16和普通字重。修正旧134×32、按钮跟随外壳高度、窄屏46%限宽及通用输入40最小高度。Web真深浅主题×1920/1099/390/1099×640共8组通过；私有Windows桌面Native真深浅×1099×700/1024×700/760×700/1099×640共8组通过。尺寸、步进5、5/100禁用、键盘焦点、设置重开及刷新持久化均已验。触控、六态和整页保真未覆盖；760宽仍有返回文案竖排和顶栏拥挤问题。Pen00 `CERkQ` 已记录局部结果。

G02精选技能只读反馈：1920/1099/390三宽均返回真实受阻原因，原草稿及localStorage字节保持，IDB未写；另三组正常态可应用并持久化，刷新后保留。仅 `App.tsx` 复用现有写阻断guard，无新增存储路径。Pen00 `yT3zu` 已记录局部结果，Native与首页全态未验。

首页发现页签依据当前04实际组合 `NJBHX/W8J5w/bBoNu`、Web `L4RLo/CML5t`，修正旧窄屏40高/底部16内距及宽屏14字号/400字重/旧选中色，统一32高、横14、间距6、圆角8、12字号/17行高、默认500/选中600。仅首页CSS作用域，不改共享catalog。运行检查发现首页旧首尾方向键不循环，按项目现有CatalogSearchTabs/ConversationChatTabs规则修正并扩展既有浏览器回归；这不是Pen新增循环声明。Native真深浅×四种实际窗尺寸共8组通过，点击、循环、Home/End、焦点、ARIA、无横溢及主题颜色均验，源码前后hash一致。Pen00 `yT3zu` 已逐项标注；全六态、真机触控、整页与安装包未验。

Web页签首轮保留真实键盘失败，修复后24普通+8触控模拟行为通过，但运行中最后格式化造成源码hash漂移，中间总收据仍记FAIL。源码冻结并重新构建后，最终精确绑定复跑24普通+8触控模拟全部通过；32次位于视觉框上下各5处的触控点击均命中44高透明扩展区，0页面错误，源码5文件前后hash及资源digest一致。真实深浅主题几何和颜色独立匹配当前Pen MCP变量，16张截图保存。`home-tabs-web.json` 总状态为PASS_WEB_HOME_TABS_SCOPE，未覆盖真机触控或完整设计六态；Pen00已补齐最终Web与Native回执。

定向20项设置/撤销历史单测、designMarkdown尺寸与投影测试、typecheck、生产Vite构建及ui:check通过。完整verify首次3461项中3439通过、2失败、20跳过：批准Token哈希需随本项更新；另真实MCP配置回合使用旧Agent dist失败。后者已在无本轮UI改动的HEAD隔离副本复现，按现有agent:build重编后同测通过，属于构建准备问题；未改transport逻辑。

第二次完整verify：lint/typecheck、3441单测（20跳过）、Agent build及218 Agent测试（2跳过）、ui:check、format:check通过。test:ui在测试收集阶段因共享Playwright转译缓存引用已不存在的旧安装路径而退出，未执行产品用例；独立缓存下--list已恢复1040项/167文件。后续完整验证使用本轮独立PWTEST_CACHE_DIR，不修改测试或删除共享缓存。此前两次均不算完整verify通过。

第三次完整verify：同门禁通过，生产浏览器1036通过、3跳过、1失败。唯一失败为HEAD已有Plan默认开启但旧测试误将缺省env视为关闭；独立审查确认registry默认来自317412015，旧helper来自23f34a12d。本轮只修 `task-workbench.spec.ts` 期望，复用isEnabled的契约默认/非法值回退并按实际VITE优先，不改产品开关，也不跳过断言。

最终完整 `npm run verify` exit 0：lint、typecheck、3441单测（20跳过）、Agent build及218 Agent测试（2跳过）、ui:check、format:check、生产浏览器1037通过（3跳过）、专用任务工作台25通过、设计单测41通过与预览9通过、开发插件真实路径PASS。旧Figma像素门禁因无注册参考基线跳过1项，不能作为Pen像素一致性通过。正常浏览器中的Plan默认开/Export默认关用例已通过；专用25项不含此无tag用例，显式on/off同一用例另行隔离验证。日志 `verify-final-after-flag-contract.log`，退出记录 `verify-final-after-flag-contract-exit.txt`。此前三次失败历史均保留。

显式开关矩阵已完成：两个私有构建分别设置KK_FF及VITE_KK_FF的Planner/Export为1或0，同一生产浏览器用例各1通过、0跳过/失败/重试；trace实际Plan/Export计数分别1/1与0/0。成功终态截图已保存并目视确认页签有无；off截图仍含打开过渡，仅用于存在性核对，不作整页视觉结论。两构建资源及源码前后hash均一致，1423及自有runner/浏览器已清理。证据 `.tmp/output/2026-11-30-flag-contract/matrix-screenshots-receipt.json`、`final-cleanup.json`，首轮无成功截图证据也保留。

`agent:build` 自动生成件独审：module-catalog注册模块列表不变，仅补齐当前HEAD已有的domain KVIS公开接口和visual-intelligence的10个确定性能力；tools.ts归一化换行后与HEAD一致，实际字节严格等于官方生成头加domain/configTools原文。未修改这两份源契约。两生成件列入构建派生范围，原48项修改hash均保持。

Pen00文字修改后每次运行仓库Pen审计，计数不变，但当前主稿未满足旧基线：pageClippedVisible=6、rawFontSize=57、rawFontFamily=73、rawRadius=45、rawHexNonBrand=75；未提高基线、未声明全稿通过。新增回执文字完整可见，按DOCFLOW传播首页G02回执增加的40高度、页签回执增加的60高度；原目录 `ZTrlp` 部分裁切未改。

最终源码范围为16项跟踪文件与本变更包2文件，另Pen00仅由MCP修改；原48项既有文件hash均保持。独立复核无可操作缺陷，当前分支仍是未合入候选。任务与Pen模块保持进行中；下一项为原首页任务的“继续最近创作”卡片，已回读新主稿和真实项目展示接口，尚未实施，不用示例假时间替代真实数据。

证据位于 `.tmp/output/2026-11-29-pen-ui-items/` 的 `stepper-web.json`、`stepper-pen00-native-current.json`、`g02-runtime.json`、`g02-pen00.json`、`home-tabs-web.json`、`home-tabs-pen00-verify.json`、`pen-audit-after-verify.json`；原生最终证据为 `.tmp/output/2026-11-29-stepper-native/acceptance-index.json` 与 `.tmp/output/2026-11-30-home-tabs-native/acceptance-index.json`。历史主题探针只改变浏览器偏好，旧回执单独保留，已被应用内radio实际切换并断言主题的新回执取代。
