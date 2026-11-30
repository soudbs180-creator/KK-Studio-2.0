parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 首页模型与图片参数默认触发器

继续已交接的 TASK-KVIS-PEN-CONVERGE-20261129。先关闭首页输入默认表面并实际回标 Pen00，再实施此项。当前 Pen MCP 已重新核对 Desktop P8rRKb/m2XIE/mZetw 与 Web xkHXq/RWAxT/nU43F，并实际查看操作栏截图；证据为 fresh-tools-before-implementation-mcp.json。

复用现有 StartModelPicker/StartMediaControls 和 Token，仅修正桌面直接显示的模型、图片参数触发器：32高、圆角8、12/16/500文字、间距8、raised背景，模型外部左距归零；声明横向内距12，以描边1与CSS内距11实现。按独立BODY参考核对真实缩放结果，不称Native实际精确12。保留动态模型文字、省略和既有菜单反馈，不以Pen示例名称替换实际选择。

正式白名单为 src/styles/tokens.css、src/styles/pen-workspace.css、design/figma-component-map.json、DESIGN.md、tests/unit/designMarkdown.test.ts。复用home-media-controls原绑定，补入刚发现的页面操作栏来源，只将缺来源的DESIGN_PENDING改为局部LOCAL_PENDING；保留原来源审计、另外49对象及5个SYNCED，不宣称完整媒体参数组完成。DESIGN通过官方design:sync生成，单测只同步已批准Token来源摘要。

静态门禁后使用新scope与父Composer最终索引冻结全部168有界来源；Native→私有构建→Web，各沿用18格及原45项定向回归。新增核对原10个桌面格的2个默认触发器，并在原深色1440 focused流程内观察悬停、真实按住、打开及Esc回焦；手机8格保留现有流程，完整41项目与草稿JSON守恒。独立复核后单独回标Pen00并回读。

数量、动态品牌图标、音视频/对话专属控件、菜单内容、手机设计、完整六态与物理触控另验。Pen140/80/44高度冲突仍UNKNOWN；本项不改高度、共享数量Token、Provider或业务逻辑，不合入或替换日常安装。

首轮真实Native发现既有hover选择器优先级高于active，使按住仍显示hover背景。仅在相同Home桌面白名单CSS补一个enabled/closed active规则，恢复既有ui-state-pressed-bg意图；不更改颜色Token或观察器，不宣称模型按下色已与Pen精确六态一致。失败记录保留，重新静态核验与新冻结后从Native开始。

第二轮真实Native确认按下反馈恢复，但通用toolbar hover仍覆盖模型展开背景；原流程已等待动画结束，不是采样时机问题。仅补Home桌面模型expanded背景规则，恢复既有selected Token，原前景、描边、阴影与观察断言不变。保留两次失败及独立收尾，使用第三份来源冻结重新执行全流程。
