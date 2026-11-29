parent: TASK-CANVAS-LAYERED-STUDIO-S2-20261112

# S2 分层画布契约

- 路径 B 使用 `Background`、`EditableText` 和 `Vector`，沿用 S2 场景图及项目数据。锁定原背景，文案和图形可独立编辑。S2 `Mask` 及 C04 的 LOGO 保护层继续沿用现有类型。
- `kk.canvas` 注册 `canvas.decompose-image`，消费宿主 Port `canvas.image-decomposition`。输入与回复经 S2 schema 校验，请求和结果的源图身份、尺寸及文字数量需匹配。调用返回拆层 JSON，真实提交收据由宿主任务队列生成。
- 宿主负责归档栅格、验证尺寸并重新定位原项目和源节点。合并使用最新场景并保留原背景身份、现有图形及文案，将新文案放到 LOGO 保护层之下。相同任务重复写回保持幂等。
- C04 复用 Pencil 图层面板 `bXveh` 与拆分选择器 `svJpA` 的本地实现。无兼容模型时禁用拆分。当前 BiRefNet 工作流产出两个栅格图层。

本变更继续使用已有项目格式与 `splitTaskId`，无需迁移。旧调用方继续使用 `mergeLayerSplit` 消费两张归档产物。可回退此插件及合并逻辑，保留已存场景和资产。
