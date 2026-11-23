parent: TASK-AGENT-TEAM-MODE-20261117

# 7C Agent 团队协作

基线为 7B 已合入的 `511bff7021bac0cc161aab211afe6c5813e006dc`。本次 Prompt 的 `solo` · `supervisor` · `pipeline` · `swarm` 是任务验收口径。

现有单兵路径复用 7A-2 的 AgentLoop。应用里的 Agent 可以在可写、可见的项目画布上使用 `kk_agent_run_team`。团队工单声明 `text.generate`、角色、目标、依赖和可选的本机连接 ID。当前聊天须授权模型，连接须支持本机免密文本生成。

启动回执立即返回运行 ID，派发与裁决由画布上的按钮完成，团队在发起工具的 Agent 回合结束后仍可继续。点选工单卡可打开目标、正文与资产引用，裁决卡连到该轮工单。查看状态可使用 `kk_agent_get_team`，每次读取当前聊天的一条工单结果。人类可确认、打回或从画布状态栏接管。

验收覆盖有序派发、并行汇聚、裁决和返工、环路与轮数熔断、预算拒绝、作用域隔离、真实画布命令、接管后的迟到结果、MCP 工具挂载及本机固定路由。回执保存在协调任务表。

[决策与回退](../../architecture/adr/ADR-045-agent-team-mode.md)
