# Verification：Desktop 整包 V1

- Task ID：TASK-WHOLE-V1-20261121
- 记录状态：**Desktop V1 用户终验通过**（2026-11-28，日常安装版 2.1.89）
- 执行时间与时区：2026-11-21（Asia/Shanghai）起
- Intent / Spec / Plan / AC：[intent.md](intent.md)；[spec.md](spec.md)；[plan.md](plan.md)；AC-1…AC-5
- cwd / branch：`D:/KK Design` / `main`
- 历史文档落地 HEAD：`e4383a1e323c895286d9f08fe901a27e341a10da`。终验版本以日常安装版的构建输入和 EXE 摘要为准，见下方版本身份。
- dirty 状态：以 git status 为准；本包允许文档/治理变更
- 交付包角色：`current`
- 当前包绑定账本 `taskId`：TASK-WHOLE-V1-20261121

## 实际命令和结果

| 命令/检查 | 时间 | 退出码 | PASS/FAIL/NOT RUN/N/A | 证据路径 | 范围与限制 |
| --------- | ---- | ------ | --------------------- | -------- | ---------- |
| 功能 registry 盘点 → scope-map | 2026-11-21 | 0 | PASS | [scope-map.md](scope-map.md) | 文档分类，非运行态 |
| 走查单就绪 | 2026-11-21 | N/A | PASS | [walkthrough.md](walkthrough.md) | 待用户执行 |
| `npm run governance:check` | 2026-11-21 | 0 | PASS | 157 tasks / 0 violations | 含 WHOLE-V1 与搁置 |
| P0-6 演示诚实标注 + `npm run build` | 2026-11-21 | 0 | PASS | GenerationAction 等；dist 已重建 | preview 必须吃新 dist |
| `npx playwright test demo-results` | 2026-11-21 | 0 | PASS | 2/2 | 端口 1423 preview |
| `generation-flow` + `ui-motion` | 2026-11-21 | 0 | PASS | 13/13 | 含演示音频/视频按钮名 |
| 本树 Desktop `client:build --no-bundle` | 2026-11-21 | 0 | PASS（历史烟测） | 原 `.tmp/whole-v1-desktop/kk-studio.exe` SHA256 `466C8598…A713E8` | **已作废作终验入口**；2026-11-22 移入 quarantine |
| 日常安装包晋升为最新 2.1.88 | 2026-11-22 | 0 | PASS（路径+版本+启动） | `%LocalAppData%\Programs\KK Design\kk-studio.exe` · **2.1.88** · SHA256 `49B68581…B40A30`；窗口标题 KK Design；旧 2.1.81 已备份 | 用户要求保证最新后晋升；桌面快捷方式已指向此包 |
| 浏览器主路径 UI 走查（preview 1423） | 2026-11-21 | 0 | PARTIAL | blockers-queue P0-7；截图 Temp `page-2026-11-21T11-10-31` | 非 Desktop 终验；账号/设置诚实态已见 |
| UI 赘字/密度/行距收口 + 矮屏 600 + model-access | 2026-11-21 | 0 | PASS | GeneralSettings/AgentComposer/OAuth 等；9/9 model-access | 1920 与 1280×600 preview；≠ Desktop 终验 |
| `agentConnection` Failed to fetch 中文化 + `npm run build` | 2026-11-21 | 0 | PASS | 点「连接 Codex」见中文 alert；`agentConnection.ts` | preview 1423 已换新 dist |
| `text-generation` + `unified-image-command` | 2026-11-21 | 0 | PASS | 23/23；`.tmp/whole-v1-text-image-tests.log` | fixture/受控，非用户 Key 计费链 |
| 用户整盘走查 AC-2/AC-3 | 2026-11-28 | N/A | PASS | [用户终验收据](acceptance/round-3/owner-signoff.txt) | 用户对必选流程和 UI 的整体签认 |
| 日常 Desktop 版本身份核对 | 2026-11-28 | 0 | PASS | [版本身份](#版本身份) | 核对运行进程、安装版构建收据及文件摘要 |

## 验收覆盖

| AC | 平台/状态 | 预期 | 观察结果 | 证据 | PASS/FAIL/NOT VERIFIED |
| ---- | --------- | ---- | -------- | ---- | ---------------------- |
| AC-1 | 文档 | 算进/不算进清晰 | 已写 scope-map + spec | 本包 | PASS（文档） |
| AC-2 | Desktop | 主路径跑通 | 用户终验通过 | [walkthrough](walkthrough.md) | PASS |
| AC-3 | Desktop | UI 过关 | 用户终验通过 | [walkthrough](walkthrough.md) | PASS |
| AC-4 | Desktop | 演示不冒充 | 用户整体签认覆盖必选 U5，另有第 1 轮本机账号检查 | [walkthrough](walkthrough.md) | PASS |
| AC-5 | 全项目 | 基线与迭代规矩 | Desktop V1 版本身份已登记 | [iteration-rules.md](iteration-rules.md) | PASS |

## UI / 运行态证据（不适用写原因）

- 浏览器（Vite preview `http://127.0.0.1:1423/`，production dist）：已创建走查项目、画布节点、Codex 未连接失败提示、设置通用/模型接入、个人信息「账号服务尚未接入」。**不能**代替 Desktop Tauri 终验。
- 历史模块 PASS **不**自动升级为本包 AC-2/AC-3。
- 终验身份见下表。发给用户的走查指定 Codex 文本和本机 ComfyUI 图片通道，签认以该走查的必选范围为准。

## 版本身份

| 项 | 值 |
| --- | --- |
| 终验日期 | 2026-11-28（Asia/Taipei） |
| 日常入口 | 桌面「KK Design」快捷方式，指向 `C:\Users\Administrator\AppData\Local\Programs\KK Design\kk-studio.exe` |
| 数据根 | `D:/KK Design/user-data` |
| 产品版本 | KK Design 2.1.89 |
| EXE SHA-256 | `77dff7d14d1e6012deebcbd37aee3579a16ce23308c881aea99fa967ddcb61cf` |
| 构建输入 SHA-256 | `48b97d2f004291641c2bd85ec145aed2d6f1d66e26e87b5c54a2ceda8eeb96b5`（安装版 `kk-studio.build-receipt.json`） |
| 用户结论 | 「Desktop V1 终验通过」 |
| 基线说明 | Desktop 整包 V1 已验收的安装版 |

## 已知限制（不假装完成）

- Web/Mobile 整包不在本 verification 完成范围内。
- PROTOTYPE 功能保持演示。
- 旁路任务仅为搁置，不是 DONE。

## 结论（当前）

**Desktop V1 用户终验通过。** 日常安装版 2.1.89 的身份已按构建收据登记，纳入后续 [V1 迭代规矩](iteration-rules.md)。整支交付中普通 Chat 的逐图额度、Presence 手机真机和 Windows 签名升级各按原计划等待，86 条跨分支绑定最后处理。

## 2026-11-28 日常 Desktop 实机分项走查

使用日常安装目录的 2.1.89 EXE，在私有 Windows 桌面和隔离数据根执行。启动、建项目、画布、本机图片生成、正常退出及重开原件回读通过。模型接入的不可达错误和有效本机连接保存均实测。账户未连接、仅统计本机用量和设置返回均有记录。[编号轮次与实测证据](acceptance/round-1.json)

首次重开时测试定位超时，现场和持久文件已有图片。随后从同一安装包、同一隔离项目重开，逐字节核对 PNG 和结果连线通过。隔离环境文本会话显示 `Codex app-server exited: 1`。真实文本、其结果重开与原走查单用户终验仍待完成。未勾选用户走查项或钉整包基线。

## 2026-11-28 Codex 启动与真实文本续验

随包 Codex 在走查夹具的 `CODEX_HOME` 目录不存在时退出 1。同一安装包预建目录后通过干净环境启动，仓库的桌面走查脚本也已修正目录准备次序。正常订阅环境发送一次真实文本，原生退启后从同一项目恢复同一回复和线程。整包用户签认仍待完成。[新增轮次](acceptance/round-2.json)

## 2026-11-28 用户终验签认

用户在收到日常安装版的走查清单后回复「Desktop V1 终验通过」。第 3 轮按用户的整体结论登记，同时保留第 1、2 轮的运行记录。附件截图来自第 2 轮同一安装版，仅作运行参考。[第 3 轮验收](acceptance/round-3.json)
