# 语音听写输入（module: speech）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module speech`

## 定位

封装浏览器 Web Speech API（`SpeechRecognition` / `webkitSpeechRecognition`）的听写状态机 Hook 与通用麦克风输入按钮组件。

## 对外接口

- 状态机 Hook（`useSpeechInput.ts`）：`useSpeechInput`、`SpeechInputState` 类型。Desktop 发送控件长按用 `start` / `stop`。
- UI 组件（`VoiceInputButton.tsx`）：`VoiceInputButton` 默认导出组件。

## 依赖

- UI 框架：`react`（无其他内部或第三方依赖）。

## 当前状态

- 2026-10-30：FEAT-010 处于 `PARTIAL`；从 `creation` 独立拆出为 `speech` 切片，避免与 `creation`/`image-edit` 形成双向环。Web 浏览器听写回归通过，Desktop WebView2 可用性仍未验证。
- 2026-11-11：模块卡初始化。

## 决策与坑

- 禁止伪造支持与降级假成功：若当前运行环境（如 Desktop WebView2）缺少 `SpeechRecognition` 实现，必须显式展示禁用态与真实原因，绝不模拟识别结果或假装成功。
- 严禁回迁造成循环依赖：历史因放回 `creation` 导致循环引用，保持本模块独立切片并通过 `index.ts` 向外暴露（`creation` 仅可单向消费或重导出）。
- 样式遵循 Token 化：修改 `VoiceInputButton` 样式前须核验 Figma 设计规范与 `tokens:check`。

## 参考

- 功能卡：`docs/features/feat-010-voice-input.md`
- 消费方：`StartComposer`、`ConversationActions`、`tests/browser/composer-voice.spec.ts`
