parent: TASK-AI-GATEWAY-S1-20261111

# S1 契约

## 范围与方案

纯净演进既有 AccountPool/Scheduler/GatewayCooldownScheduler。拒绝另建调度器（健康分裂）和引入上游源码（许可不通过）。保留账号排序 mode，新增 routeMode=direct/pooled；直连固定一个通道/账号，共享模式跨账号切换。两模式共用宿主 Scheduler 的账号健康、429 冷却与并发租约。旧 Scheduler 未给路由仍沿用池调度；旧偏好存储键/字段兼容，新路由默认 direct。

每次 dispatch 的尝试集合贯穿主通道、降级与冷却等待；任何已尝试账号禁止再次发送。不可重试错误或首块回调开始交付后立即终止。取消不计为账号故障；finally 释放租约。租约只限制本进程执行中的 submit，不冒充异步 job 的持久租约或厂商剩余额度。查询区分本地并发剩余和 UNKNOWN 厂商余额。

textRoutePlan 在 pooled 模式仅返回受验证 loopback 网关 URL 与独立 gatewayCredentialRef，禁止把上游凭证转交本地网关，也不静默回退直连。状态/MCP 不含 URL、错误正文、请求内容或明文凭证。插件使用 capabilities 公开入口及 runtime Port；MCP 仅投影只读健康和路由设置。宿主负责将同一 Scheduler 注入现有 HTTP chat 与插件，未装配时不宣称产品已接通。

## R-OSS 静态检索（2026-11-12）

关键词：account pool、429、Retry-After、cooldown、sticky、lease、channel adapter。检索本机指定候选，无运行上游代码，runtime_verified=false；star 本次未联网采集，UNKNOWN，不作为许可或质量判据。

| 候选与本机 SHA | S1 协议安全 | S2 代码质量 | S3 UI 主权 |
| --- | --- | --- | --- |
| [CodexPlusPlus](https://github.com/BigPizzaV3/CodexPlusPlus) `9aaa3946` | FACT LICENSE/remote=AGPL-3.0，仅 inspired | FACT CHANGELOG 描述冷却/单号熔断/粘性；INFERENCE 可作状态机参考；运行和测试质量 UNKNOWN | 不适用，仅后端模式，不取 UI |
| [sub2api](https://github.com/Wei-Shaw/sub2api) `5fc0e486` | FACT LICENSE/remote=LGPL-3.0，仅 inspired | FACT README_CN 描述请求错误不换号、限流错误换号；非 TS 宿主，整包不适合；运行质量 UNKNOWN | 不适用，不取 UI |

两者均淘汰源码复用，严禁复制、翻译、打包或新增依赖。只使用 KK 自有实现和已安装 Zod；受限参考台账补记本次筛查。事实来源为本机 LICENSE、git remote、上述文档，非真实服务验收。

## 验收与边界

定向测试覆盖混合路由共享冷却/并发、429 厂商窗口、同号排除、降级不可重试、首块/取消释放、插件生命周期与 A2 投影/设置拒密钥。优先以合成随机凭证、内存密文仓和真实 powershell.exe 验 CurrentUser 往返/篡改拒绝/错误脱敏，不触碰用户凭据库，不创建系统账号。跨 Windows 用户、Tauri 宿主、付费 Provider、真实 CLI 产品装配仍为 TASK-AI-GATEWAY-001 的验收边界。

完整执行用户指定七道门禁，收据写 output/TASK-AI-GATEWAY-S1-20261111。提交本地 feat 分支及 task submit，严禁自审、合 main 或外部发布。

## 已授权的门禁兼容修正

完整检查发现 R8 单纯按 basename 拦截第二份 plugin.manifest.ts，与 R-ARCH-02 的标准模块入口冲突。用户明确追加授权仅修改 scripts/governance/check-architecture.mjs 与 tests/unit/architectureRules.test.ts；支援卡 TASK-AI-GATEWAY-S1-R8-20261111 记录治理锁和提交。修正仅认定 `src/features/<module>/plugin.manifest.ts` 为标准入口，嵌套清单、普通业务文件重名继续阻断，架构基线不变。

agent:build 从 MODULE.md 生成 vendor/canvas-agent/src/config/module-catalog.ts，属于 A2 接口摘要的必要调用方同步；只保留本模块摘要变化，不手改生成内容。其它纯 EOL 副作用还原。
