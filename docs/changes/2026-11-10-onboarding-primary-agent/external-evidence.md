# 外部旁证：pen.dev 与 OpenPencil 的「首次配置」机制

状态：只读观察（`runtime_verified=false`）。本文件是 `TASK-ONBOARD-PRIMARY-AGENT-20261110` 的设计输入，不是实现证据，不升级任何功能真实度。

## 1. 两个案例，同一套骨架

| 环节 | pen.dev（6 张截图，2026-11-10） | OpenPencil（README + coding-agents 文档，2026-11-11） | 收敛出的机制 |
| --- | --- | --- | --- |
| 选什么 | 一等候选大卡片（Claude Code / ChatGPT）+ 长尾提供商 | Coding agents on this computer（Claude Code / Codex / Gemini CLI / Cursor / Grok Build / Pi） | 先选**运行时/Agent**，不是先选模型 |
| 凭据从哪来 | 复用本机 Codex 设置 / 订阅登录 / API Key | ACP 程序复用本机登录态；未登录时 Sign in；BYOK 自带 key；Pi 凭据留在 Pi 侧 | 同一 Agent 允许多种凭据来源，宿主只持有引用 |
| 怎么算配好 | 绿色成功条「模型已可在选择器中使用」 | 不发送消息，先确认 session 能到达 MCP server（OpenPencil tools） | **先连通检查、后显示成功**，且检查本身不触发付费 |
| 状态粒度 | 已登录 / 未连接（偏粗） | not found / install adapter / update needed / signed-in / tools reachable / couldn't reach tools | 多值状态词表，禁止布尔 `connected` |
| 失败怎么办 | 返回提供商列表、可退出登录 | Check again、Install adapter、Copy setup prompt 让 agent 自己装 | 可重试、可撤销、不留半配置 |
| 之后去哪改 | 「可随时在设置中连接更多账号」 | guided setup 本身就在 `Settings → Models` | **引导与设置同源**，设置里可重跑 |

## 2. 对本需求决策的旁证（只作参考，不代替用户拍板）

| 决策 | 外部做法 | 对默认建议的影响 |
| --- | --- | --- |
| D2 主 Agent 候选清单 | OpenPencil 按「本机已装且支持 ACP 的程序」列举，并区分受支持 / 过时 adapter | 支持沿用 `agent-backends.md` 优先级，但探测必须区分「存在」与「可用」并给出原因 |
| D3 引导步数 | 两家都是「选 → 配 → 验证 → 完成」四段 | 支持 S0–S4 四步结构，MCP 作为可跳过的增强步 |
| D5 无可用主 Agent | OpenPencil 明确浏览器不能用 coding agents，只留 Design agent 角色 | 支持「允许进入但如实报无可用主 Agent」，并按平台做能力声明 |
| D7 MCP 入站默认 | OpenPencil 要求用户主动装 `@open-pencil/mcp` 并 Run guided setup | 支持默认关闭、由用户显式启用，避免启动时改写外部客户端文件 |
| D9 首次登录 vs 首次打开 | 两家都只有一个入口（设置里的 guided setup / 首次引导） | 支持汇流到同一 `onboardingState` |
| D10 移动端 | OpenPencil 明确 coding agents 仅 Desktop | 支持后置，符合 `R-REPO-03` 平台顺序 |

## 3. 边界

- **不取**：Vue 3 / Tauri v2 / Skia / Yoga 实现、ACP 包名与安装命令、`.fig`/`.pen` 管线、任何视觉或页面结构。
- **未验证**：未安装或运行 OpenPencil、未登录、未做真实 MCP 连通、未读其源码；结论来自 README 与官方文档的静态观察。
- **D1 口径冲突仍在**：13:39 的「交互流程一律不取」与本次取用「引导机制」之间的 `CONFLICT` 未裁决，本文件不擅自修订口径。
- 相关既有产物：象限 2 报告 `D:/kk-studio/docs/05-references/competitive/pen-dev-onboarding-primary-agent-2026-11-10.md`（`KW08`）、`D:/kk-studio/docs/05-references/research/open-pencil-kk-studio-comparison-2026-11-10.md` 的 2026-11-11 补遗（`KW09`）、`TASK-DESIGN-COMPOSER-20261110`（既有路线，状态原样保留）。
