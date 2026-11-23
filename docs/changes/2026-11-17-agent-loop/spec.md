parent: TASK-AGENT-LOOP-STOP-REASON-20261117

# 宿主无关 Agent Loop

`runAgentLoop` 接收初始上下文、步数上限、可选的运行预算和宿主 `step`。一次 `step` 返回继续所需的 JSON 上下文，或报告完成、故障、中断、等待。宿主负责审批、调用、取消、受理记录、持久化和真实费用结算。

`LoopStopReason` 是回执 `stopReason` 的唯一类型。显式步骤结果按 `done`、`error`、`interrupted` 或 `parked` 出栈，优先于同一步触及的限制。没有显式结果时依次检查 `cost_limit`、`max_steps` 和 `no_next_context`。开局允许无上下文，只有步骤请求继续时才检查下一上下文。

## 暂停与恢复

`parked` 可携带版本化 `LoopCheckpoint`，包含下一上下文、累计步数、累计成本和原运行限制。晋级到下一步之前的等待默认不计步。若已完成一步再等待，步骤可以报告已消费一次和实际新增成本。直接从 `resume(checkpoint, step)` 恢复到下一上下文，先核查原运行限制。宿主负责验证快照归属、审批和新鲜度，按稳定运行身份消费恢复请求，并沿用既有受理核对和幂等控制。快照仅保存继续所需的 JSON 数据，密钥、工具实例和完整供应商响应留在宿主侧。

画布工具在审批前暂停，宿主确认快照身份与当前画布后调用 `resume`。获批前没有扣减步数或执行工具。阶段工作完成后由宿主通过已有 StagePlan CAS 进入结果审批。取消时仍先绑定已受理的任务身份，显式重试沿用原任务。项目存储格式沿用既有 StagePlan。设计参考 [LangGraph 的节点边界与幂等恢复](https://docs.langchain.com/oss/javascript/langgraph/durable-execution) 与 [OpenHands SDK 的会话恢复](https://www.openhands.dev/blog/introducing-the-openhands-software-agent-sdk)。

## 步数和预算

阶段循环计数描述工作项推进。Mandate 额度描述授权工具的调用，管理器和注册表沿用其现有扣减时机。两者共享停止判定。

子 Agent 的回合也由共享循环推进。隔离历史和工具白名单由原 sandbox 管理。耗尽回合仍生成部分结果，回执同时带 `max_steps`。

Google API 工具回合沿用八步上限和请求内回执去重。宿主步骤把工具结果作为下一次交互的输入，并保留原会话保护。

画布工具通过同一结果字段传递业务失败和中止原因。修订冲突、节点锁冲突和传输错误继续走原错误协议。阶段派发在宿主受理前重核作用域。项目内切换聊天后只结算已受理的任务身份。无法安全结算的受理保留原执行记录，之后的重试保持阻断。

`budgetGate` 管付费派单前的估价和人工确认。循环仅消费宿主明确提供的运行上限和已确认增量成本，达到上限且 `onExceeded === "stop"` 才返回 `cost_limit`。沿用宿主原有计费与授权行为。
