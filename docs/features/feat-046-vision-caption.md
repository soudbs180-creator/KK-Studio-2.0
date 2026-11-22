# 视觉反推 vision.caption（FEAT-046）

- 状态：PROTOTYPE
- 领域：intelligence
- 最近更新：2026-11-09
- 关联任务：TASK-FEAT-046-20261109

## 用户可见入口

- 能力清单中的 `vision.caption` 能力声明，无独立 UI 页面。
- 由反推提示词流程（FEAT-045）按需调用，Desktop / Web / Mobile 均无直接可见入口。

## 代码位置

- 前端：`src/features/capabilities/visionCaption.ts`
- 桌面 Rust：无
- 服务端：无
- 数据/存储：无持久化；执行器依赖外部注入。

## 测试与证据

- 无该能力的独立单测或浏览器回归；相关流程测试见 `tests/unit/reversePromptFlow.test.ts`（归属 FEAT-045）。
- 盘点依据：容器级只读报告 `output/feature-map-20261109/feature-map.md`「账本与代码不一致」B / C 节。
- registry 的 `tests` 留空是如实登记，不借用其它功能的测试冒充本能力证据。

## 当前能力

- 声明了视觉反推能力及其 manifest，可作为能力清单中的一条被检索。
- 执行器完全依赖注入，`src` 内没有真实视觉模型在线推理的调用证据。

## 差距与后端化

- 只有能力声明/壳，无真实视觉模型推理、无运行证据，按四档定义记 PROTOTYPE。
- **编号冲突处置（本轮核心）**：`visionCaption.ts` 的 manifest `card` 字段指向 `docs/features/feat-039-reverse-prompt.md`，该文件在磁盘上不存在；而 `FEAT-039` 在 `features.registry.json` 中已归属「画布喜欢、标签与分类搜索」（卡片 `feat-039-canvas-collections.md`）。本轮处置为：**保留 FEAT-039 不动**，本能力改用顺延新号 `FEAT-046` 并新建本卡；功能账本内不再存在两处 039 引用。
- 代码侧 manifest 的悬空 `card` 引用仍待修正为 `FEAT-046` 对应路径。按本轮「只改账本相关文件」的边界，未改任何 `src/` / `vendor/` 代码，已在 `TASK-FEAT-046-20261109` 的后续动作中登记。
- 变成 REAL 还缺：真实视觉模型接入、执行器生产注入点、Web/Desktop 同态运行证据与 DONE/PASS 任务。

## 变更记录

- 2026-11-09：按账本与代码不一致盘点 B / C 节补登，分配 FEAT-046 消解与 FEAT-039 的编号冲突，状态 PROTOTYPE。
