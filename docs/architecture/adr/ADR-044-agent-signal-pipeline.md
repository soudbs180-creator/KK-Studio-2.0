parent: TASK-AGENT-SIGNAL-PIPELINE-7B-20261117

# ADR-044 共享事件语义管道

状态：PROPOSED

## 决策

`signalPipeline` 统一运行 Source → Signal → Action → Policy，并共享一份内存订阅表。SSE、插件事件与画布日志适配器仍拥有各自的传输和权限语义。调度额度使用同一个执行入口，既有候选状态与 Journal 仍是其幂等边界。

Codex 会话策略由实际 SSE 和已确认的宿主结果驱动。后台会话的工具执行、审批和归档无需等待观察者，也无需由前台按钮发起当前事件。已有的工作区身份检查和工具权限约束继续适用。插件 `publish` 保持其等待插件处理器的既有语义。

- `AgentConnection.subscribeAgentSignals` 输出关联身份、信号类型、阶段、用量和决策等运行字段。`AgentRegistry.subscribeQuotaSignals` 在候选状态实际写入后交付额度分类和已核验的身份，重投复用回执。
- `AgentConnection.subscribeCanvasEvents` 输出 `content`（助手文本或已归档图片节点引用）、`branch`（带父卡片关联的 turn 或活动生命周期）和 `checkpoint`（等待、接受、拒绝、取消）。

消费者用 `scope`（项目、聊天、连接 epoch）和 `threadId`、`turnId` 加各事件的 `itemId`、`cardId` 或 `requestId` 更新同一实体。`scope_closed` 指示消费者收起旧连接的数据与卡点。恢复连接时，用握手中匹配线程的进行中 turn 建立根卡，再交付缓冲的子活动。侧车在获知 turn 身份后发布带作用域的开始信号，原始通知由会话按 turn 去重。连续后台 turn 按验证后的开始身份换用控制器，迟到的旧工具得到拒绝回执。回执失败的停止动作只归属发起该工具的控制器。

会话隔离在收帧与投递时分别校验。图文端扫描合并后的完整文本，再对最长 12,000 UTF-16 码元的投影标记 `truncated`。活动和审批只给出状态、已知类别和固定标签。图片节点引用在宿主归档完成后发布。两个出口分别为每个订阅者复制事件。

## 兼容与回退

现有 SSE 协议、插件订阅声明、画布 SQLite 命令和额度回执格式继续可用。画布采集端保留 `ShadowEventBus` / `shadowEventBus` 兼容名。投影为内存事件，可单独停止订阅。回退代码直接恢复先前适配器，无需迁移已有日志或项目。

本阶段交付事件契约和 Codex 会话出口。可视化接线、跨进程存续和独立 Google 会话出口另行验收。
