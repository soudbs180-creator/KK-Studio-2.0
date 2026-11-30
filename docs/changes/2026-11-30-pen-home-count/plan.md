parent: TASK-KKD-PEN-HOME-CANVAS-20261129

# 首页数量按钮局部对接

继续已正式交接的TASK-KVIS-PEN-CONVERGE-20261129，先完成模型/图片参数工具及Pen00实际回标，再应用本项。当前Pen由实际MCP重新核对cn8ps/plE7w、p3pCC/MO8p2并查看截图：外层与内层同位48×32，内层raised/r8覆盖外层圆角；无可见描边、横向12、24×16居中文字槽、Noto12/16/500/muted，前后图标禁用。来源见fresh-count-before-implementation-mcp.json与fresh-count-label-alignment-mcp.json，不读或哈希.pen文件。

复用GenerationCount的两段真实xN文字及菜单，只改Home直接footer-right数量按钮。桌面>=48rem且primary pointer:fine时使用Pen48×32默认表面，包括同时支持触控的混合设备；混合设备以透明伪元素保留44高点击区域，放在既有44高工具行内。纯coarse与手机More保持原兼容。新增一枚语义宽度48及Home组件var别名，触控命中别名引用既有kk-hit-touch；保留共享21/32/52/44旧Token和其他调用。显式保留原hover/active/open反馈、focus和disabled；仅混合设备的数量按钮按下时固定宿主transform，防止全局press缩放把44命中区缩小，不改共享motion源、数量上限、菜单、持久化或Provider。

正式白名单为src/styles/tokens.css、src/styles/pen-workspace.css、design/figma-component-map.json、DESIGN.md、tests/unit/designMarkdown.test.ts。沿用home-media-controls条目，仅补四个数量来源和局部组件别名；另外49对象及目标条目外原文字节保全，不提升LOCAL_PENDING或runtimeVerified。DESIGN由官方design:sync生成，单测只更新批准的Token UTF8-LF摘要。

静态门禁后，绑定模型/图片工具最终接受索引及当前源码，再冻结父168份来源和GenerationCount.tsx、generation-count.css、composer.css、motion.css四份新增且不改的输入，共172份有界来源。执行Native→私有构建→Web与原45项回归；保留原18格/3focused、独立几何/字形居中与默认主题、hover/held-active/open/Esc/focus，真实点击/键盘选择1/2/4并恢复原数量。必须核对实际媒体条件确实命中新默认表面；混合设备另以elementFromPoint和实际上下扩展带点击证明44高命中，按下等待后仍须命中原点且宿主transform为none，再释放开启真实菜单；检查外点、邻控件和完整焦点环。默认Codex上限4，8必须不可选；不为扩大覆盖新建Provider夹具，不发送生成请求。完整41项目及草稿JSON按业务允许的outputCount/updatedAt/revision变化核对，最后恢复原值。

首轮原生与Web实际都报告primary fine与any coarse同时成立，旧排除条件使新默认命中为0；首轮18格及45回归仅保留为兼容和业务证据，不能作为本项视觉接受。新修复须在真实混合媒体条件下通过；点击使用真实鼠标动作，硬件触屏手势仍不冒充已验收。独立复核通过后实际标注Pen00并分次回读；完整六态、数量弹层设计、真实Provider执行、140/80/44高度冲突、整页及原37绑定继续保留未完成。未合入、发布或替换日常安装。
