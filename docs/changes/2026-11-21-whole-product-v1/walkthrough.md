# Desktop 整包 V1 用户走查单

- Task ID：TASK-WHOLE-V1-20261121
- 用途：你亲手验收；全部必选项勾选且 UI 过关，才可在 verification 记「终验通过」
- 环境：**唯一日常 Desktop 入口**（禁止 `.tmp` 候选、旧 `Local\KK Studio`、旧 `target/release`）
- 2026-11-28 用户确认「Desktop V1 终验通过」。下表按此次整体验收登记，任选项未收到逐项反馈。[第 3 轮](acceptance/round-3.json)

## 本轮日常入口（2026-11-28 核验）

| 项 | 值 |
| --- | --- |
| 启动方式 | 桌面快捷方式「KK Design」，或 `%LocalAppData%\Programs\KK Design\kk-studio.exe` |
| 绝对路径 | `C:\Users\Administrator\AppData\Local\Programs\KK Design\kk-studio.exe` |
| 产品 / 文件版本 | ProductName **KK Design** · FileVersion **2.1.89** |
| EXE mtime | 2026-11-26T17:46:30+08:00 |
| EXE SHA256 | `77DFF7D14D1E6012DEEBCBD37AEE3579A16CE23308C881AEA99FA967DDCB61CF` |
| 禁止启动 | `.tmp/whole-v1-desktop/`、`%LocalAppData%\KK Studio\kk-studio.exe`、`target/release`、过渡仓 `KK-Studio-2.0`、任意历史 quarantine / sandbox 候选包 |

现有桌面快捷方式带 `--data-dir "D:\KK Design\user-data"`。建议从「项目库 → 新建项目」开始，方便核对本次生成结果与重开状态。

## 环境记录（开始前填）

| 项 | 填写 |
| --- | --- |
| 启动方式（快捷方式/EXE 路径） | 日常：`C:\Users\Administrator\AppData\Local\Programs\KK Design\kk-studio.exe`（桌面「KK Design」） |
| 显示版本 / 构建日期 | KK Design **2.1.89**；mtime 2026-11-26 17:46 |
| EXE 身份 | SHA-256 见上表 |
| 文本通道（如 Codex / 某 API） | 走查指定 Codex |
| 图片通道 | 走查指定本机 ComfyUI |
| 数据目录是否日常资料（是/隔离） | 桌面快捷方式使用 `D:\KK Design\user-data` |

## 已有复验记录

- [第 1 轮](acceptance/round-1.json) 已验证本机 ComfyUI 生图、连接失败和恢复、画布保存以及冷启动后的图像与连线。
- [第 2 轮](acceptance/round-2.json) 已验证真实 Codex 文本。保存退出并重开同一项目后，回复完整且只有一条。
- 终验时可选现有 Codex 登录和本机 ComfyUI。文本和图片各发一次。故障项可在模型接入页测试无法连接的地址，恢复之前的地址后再退出并重开。

## 必选：主路径

| # | 步骤 | 通过 | 备注（失败现象） |
| --- | --- | --- | --- |
| 1 | 能启动进入主界面 | ☑ | 用户整体签认 |
| 2 | 创建或打开一个项目 | ☑ | 用户整体签认 |
| 3 | 连接或 Key 状态可见；异常时有原因 | ☑ | 用户整体签认 |
| 4 | 一次文本：有加载，有结果或可理解错误 | ☑ | 用户整体签认 |
| 5 | 一次图片：结果出现在画布或素材 | ☑ | 用户整体签认 |
| 6 | 取消或失败至少一次，提示可理解 | ☑ | 用户整体签认 |
| 7 | 完全退出后重开：项目与结果还在 | ☑ | 用户整体签认 |

## 必选：UI / 交互（主路径相关）

| # | 检查 | 通过 | 备注 |
| --- | --- | --- | --- |
| U1 | 主路径无死按钮（不能点的有原因） | ☑ | 用户整体签认 |
| U2 | 加载/成功/失败状态能看懂 | ☑ | 用户整体签认 |
| U3 | 设置里与连接相关的保存/错误可用 | ☑ | 用户整体签认 |
| U4 | 侧栏/导航能进出项目，无死路 | ☑ | 用户整体签认 |
| U5 | 账号/积分/视频等演示未当成「已真实完成」 | ☑ | 用户整体签认 |

## 可选抽查（不挡 V1，坏了记缺陷）

| # | 检查 | 通过/跳过 | 备注 |
| --- | --- | --- | --- |
| O1 | 画布基本编辑（已 REAL） | ☐ / 跳过 | |
| O2 | 素材预览（已 REAL） | ☐ / 跳过 | |
| O3 | 图片对比/喜欢标签 | ☐ / 跳过 | |

## 结论

| 项 | 值 |
| --- | --- |
| 日期 | 2026-11-28（Asia/Taipei） |
| 必选主路径 | 用户确认通过 |
| 必选 UI | 用户确认通过 |
| 验收人 | 用户本人 |
| 一句话结论 | Desktop V1 终验通过，登记 KK Design 2.1.89 为 Desktop V1 基线 |

未通过时：只把失败行写成缺陷列表，交回 AI 按 [plan.md](plan.md) P0 队列修；**不要**顺便开 Mobile/发布/新功能。
