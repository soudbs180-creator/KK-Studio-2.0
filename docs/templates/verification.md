# Verification：<任务标题>

- Task ID：
- 记录状态：NOT RUN / IN PROGRESS / FINAL / CORRECTION
- 执行时间与时区：
- Intent / Spec / Plan / AC：
- cwd / branch：
- 被验证 base SHA / head SHA / tree SHA：
- dirty 状态及 patch/文件指纹（有未提交内容时）：
- Node/npm/Rust/浏览器/OS/工具版本：
- 规则版本或 commit：
- 交付包角色：`current` / `historical`
- 当前包必须绑定本次变更的账本 `taskId`；历史包只能作为辅助证据，不能替代本次 `verification.md` 与 `review.md`

## 实际命令和结果

保留真实退出码、日志和失败；未执行填 NOT RUN。历史日志不可覆盖，修复前失败和修复后结果分别保存。

| 命令/检查 | 时间 | 退出码 | PASS/FAIL/NOT RUN/N/A | 证据路径 | 范围与限制 |
| --------- | ---- | ------ | --------------------- | -------- | ---------- |
|           |      |        |                       |          |            |

## 验收覆盖

新增交付包同时提交可机检的 [验收轮次示例](acceptance/round-1.json)。将示例复制到交付包的验收目录，填写实际运行入口、操作、预期、观察结果、逐项必需证据和附件文件名。文件落在同轮的 `acceptance/round-1/` 下。下一轮追加 `round-2.json` 及对应附件目录。字段、平台与失败处理见 [验收证据契约](../engineering/TESTING.md#验收证据契约)。

| AC   | 平台/状态 | 预期 | 观察结果 | 证据 | PASS/FAIL/NOT VERIFIED |
| ---- | --------- | ---- | -------- | ---- | ---------------------- |
| AC-1 |           |      |          |      |                        |

## UI / 运行态证据（不适用写原因）

- 实际启动命令、cwd 与进程：
- URL/端口、Vite development / Vite preview / Tauri release：
- route → import → 页面/组件链：
- data-runtime-mode / data-runtime-entry / index script：
- Web bundle hash、Tauri EXE hash、数据根目录/profile：
- Figma 当前 URL/node/读取结果、同状态与工程补充边界：
- 视口、动态文案、交互/键盘/错误/取消/离线：
- DOM、computed style、截图与日志路径：
- 原生重启/恢复/安装验证与范围：

## 自查与边界覆盖

- [ ] 真实 diff、命名、重复实现、权限和错误路径已复查。
- [ ] 空输入、异常响应、取消、重试、超时、离线、重启和旧数据已覆盖或说明不适用。
- [ ] 重复提交、stale response、Provider 未配置和错误回执已覆盖或说明不适用。
- [ ] 数据一致性、原件保护、恢复/回滚和秘密边界已检查。
- [ ] 预存失败、本次失败、修复后结果和未验证项分开记录。

## 成果说明

- 用户可观察结果：
- 改动文件/模块/数据/平台：
- 本次实际验证与证据路径：
- 未验证项、外部条件和遗留 Task ID：
- 回滚触发条件与恢复入口：

## 外部能力与真实性

- 本地 fixture 验证范围：
- live Provider/ComfyUI/GPU/账号/账单/部署验收及凭据授权来源（不写密钥）：
- live eval 的模型、规则版本、样例、预算上限、run ID、结果；没有实际运行写 NOT RUN：
- 远端 PR/CI/ruleset 回读与时间：
- 未验证事项、外部条件和不受影响的本地工作：

## 结论和后续

- 实现：完成 / PARTIAL / 未实现
- 验证：PASS / FAIL / PARTIAL / NOT VERIFIED
- 产品能力：真实 / Prototype / 未接入（逐项）
- 独立 review 记录与审查 SHA：
- 用户产品验收和发布授权：实际存在的来源/范围；没有则写未发生。
- 未关闭风险与账本 ID：
- 新 SHA 或配置变化后需要的复验：

## 追加勘误（无则留空）

- 时间、原记录/结论、错误原因、正确结果、新证据、替代范围：
- 旧记录仅对其原 SHA/状态有效；不得重写成新 SHA 的通过证明。
