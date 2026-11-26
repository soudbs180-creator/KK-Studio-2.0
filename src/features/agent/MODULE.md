# Agent 会话与编排（module: agent）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module agent`

## 定位

Agent 后端唯一前端出口：Codex/Gemini/Google 连接、SSE 事件流、画布交付契约、编排与安全钩子，含 Router/Worker 与委派管线。

## 对外接口

- 连接与 API：`createAgentApi` / `agentEndpoint` / `AgentApiError`、`createAgentConnection` / 单例 `agentConnection`、`createAgentEventStream`、`createAgentHost`、`AGENT_PROTOCOL_VERSION` / `AGENT_DEFAULT_URL` / `AGENT_CONNECT_TIMEOUT_MS`。
- 画布交付：`buildAgentSnapshot`、`applyAgentOpsToItems`、`assertCanvasDelivery` / `assertCanvasDeliveries`、`collectRecentOutputs`、`agentNodeTypeToKind`（agentCanvas.ts）；`AgentCanvasView`、`AgentOpTranslation`。
- 附件与用量：`prepareAgentAttachments`、`MAX_AGENT_ATTACHMENTS` 等三项上限常量、`parseAgentUsage` / `isAgentQuotaExhausted`。
- 编排：`createStageOrchestrator` / `createStageExecution` / `createConversationRewind`、`RouterWorkerEngine`、`WorkerSession`、`DelegationPipeline`、`ToolRegistry` / `UnifiedActionRegistry`、`AgentToolRuntime`、`SuperagentEngine`（自 `domain/superagent/engine.ts` 再导出）。
- 安全与适配：`SecurityHookEngine` + 四类守卫（workspace escape / secret leak / destructive command / MCP stdio）；`geminiCliChat` / `geminiCliStatus`、`createGoogleAgentConnection` / `executeGoogleTool`。
- W2：`evaluateSingleReference` / `buildMultiReferenceMatrix` / `resolveConfirmedReferenceSelection` / `ReferenceVisionAnalyzerPort`（`referenceCritique.ts`）。

## 依赖

`src/domain/configTools.ts`、`agentWorkflow.ts`、`superagent/engine.ts`；`src/features/memory`；`packages/creation-contracts`；App 注入 `safeStorage` / `EventSourceLike` / `AgentBridge`。

AgentHost 可注入 `mcpProjection`，共享动作经 MCP 同源投影（ADR-040）。

## 当前状态

- 7A–7C：循环、额度、SSE 双路投影及本机文本团队（画布审批和接管）。
- 2026-11-06 `6891d5b9`：硬件调度、外部 Bridge、防碰撞。
- 2026-11-07 `04278bfb`：架构违规归零。
- FEAT-009 对话、FEAT-030 Agent 编排、FEAT-020 长期记忆、FEAT-038 模型网关均 PARTIAL / PROTOTYPE。
- ADR-022：每 chat 保存主 Agent 选择、新聊天默认 Codex、切换保留输入不发送。
- U2C/W2：单图与批次替换已接，`kk.agent` 待装配。反推流程区分已提供文案与真实视觉回复，失败时保留原画布。

## 决策与坑

1. 主 Agent 优先级见 `docs/agent-backends.md`，取「第一个探测通过」；`dsh-superagent` 本期不嵌入。
2. 三层不可混：L1 主 Agent ≠ L2 Provider 凭据 ≠ L3 MCP 双向；凭据只存 `credentialRef`。
3. 配置工具结果必须过 `safeConfigToolResult`；SSE 解析结果不得携带明文凭据。
4. 画布交付须过 `assertCanvasDelivery`；拒绝冲突身份、越界边与非法继承操作名。
5. 附件大小上限三常量是硬红线，超出在 `prepareAgentAttachments` 阶段拒绝，不可在传输层兜底。
6. `unknown` 任务必须核对受理后再决定是否重试，禁止重复提交（统一任务态契约）。
7. 主 Agent 只规划、子 Agent 干活、有额度先上；主 Agent 不直接执行生图/生视频（`docs/agent-dispatch.md`）。
8. `SecurityHookEngine` 的四类守卫在调用前执行；MCP stdio 命令必须过 `createMcpStdioCommandGuard`。
9. 不得把 fixture / 演示响应当作真实模型回复；FEAT-009 真实回复验收未完成。
10. 无自有 Figma 节点；会话 UI 遵循 `docs/FIGMA-SYNC.md`。

## 参考（关联 feat-*.md、ADR、Figma 节点链接）

`docs/features/feat-002-image-generation.md`、`feat-009-conversation.md`、`feat-012-mcp.md`、`feat-020-memory.md`、`feat-030-agent-orchestration.md`、`feat-038-ai-model-gateway.md`；ADR-004 / 005 / 006 / 007 / 016 / 022 / 024；`docs/agent-backends.md`、`docs/agent-dispatch.md`。
