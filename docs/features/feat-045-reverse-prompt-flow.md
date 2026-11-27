# 反推提示词流程编排（FEAT-045）

- 状态：PARTIAL
- 领域：intelligence
- 最近更新：2026-11-09
- 关联任务：TASK-FEAT-045-20261109

## 用户可见入口

- 画布节点上的反推提示词操作，以及 Agent / MCP 工具 `canvas_create_reverse_prompt_flow` 与 `canvas_get_result`。
- Desktop / Web 共用同一套前端流程编排；Mobile 无独立入口。

## 代码位置

- 前端：`src/features/agent/reversePromptFlow.ts`
- Vendor Agent：`vendor/canvas-agent/src/canvas/schemas.ts`、`vendor/canvas-agent/src/server/mcp.ts`
- 桌面 Rust：无
- 数据/存储：流程状态驻留在会话内存，不落本地持久化。

## 测试与证据

- 单测：`tests/unit/reversePromptFlow.test.ts`
- Vendor 工具契约：`tests/canvas-agent/reverse-prompt-tools.test.ts`
- 盘点依据：容器级只读报告 `output/feature-map-20261109/feature-map.md`「账本与代码不一致」B 节。
- 无 Web/Desktop 同态运行证据，因此不登记 runtimeEvidence，状态不评 REAL。

## 当前能力

- `kk.visual-intelligence` 经内核装配 `vision.caption`。画布和 MCP 使用同一 `kk_vision_caption` 操作，原图与模型连接经宿主确认。真实模型质量仍待验收。
- 反推提示词流程的状态编排与结果读取契约已实现，并有单元与工具契约测试覆盖。
- 两个画布 MCP 工具已在 vendor `schemas.ts` 与 `server/mcp.ts` 注册。

## 差距与后端化

- 真实视觉模型在线推理与真实出图链路未完成（`ph1-1.3-20261109` 报告自述），不能宣称端到端可用。
- 已实现但未验证：Desktop 实机、流程取消/超时/迟到回执、跨会话恢复。
- 变成 REAL 还缺：真实视觉模型接入、Web/Desktop 同态运行证据、对应任务验收为 DONE/PASS。
- 编号说明：11-09 新增代码曾把反推提示词关联到 `FEAT-039`，该号在 registry 中属于画布集合功能。本条与 FEAT-046 改用新号，冲突处置见 `feat-046-vision-caption.md`（本卡以纯文本引用，非链接）。

## 变更记录

- 2026-11-09：按账本与代码不一致盘点 B 节补登，状态 PARTIAL。
