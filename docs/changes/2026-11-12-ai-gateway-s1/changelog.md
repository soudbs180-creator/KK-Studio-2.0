parent: TASK-AI-GATEWAY-S1-20261111

# S1 变更

- 保留旧偏好键/账号排序字段和旧导出，新增 direct/pooled、loopback 目标和受限并发设置；旧写者不重置新增字段，上游 credentialRef 不转发给本地网关。
- Scheduler 共享账号健康、厂商冷却、本地租约与账号粘性；外部宿主调用和插件调用均读同一运行态设置。取消不罚健康，租约重复释放无副作用。
- 修复池引用误作凭据、同号冷却重试、非重试 429 换号、降级吞错、首块缺调用方标志仍重连、字符串 retryAfterMs 按秒解析、较短提示/迟到成功缩短冷却、零健康分冷却到期不能探测的问题。
- 旧冷却测试原来要求同一失败账号再次提交，与本次硬约束冲突；改为验证“初始冷却、尚未尝试账号”的恢复及取消，断言成功仅提交一次、取消零提交；新增独立回归明确失败账号绝不重复。
- 新增插件公开出口、能力/事件/无密钥 settingsSchema；A2 MCP 工具仅健康/路由。MCP 参数保持 object 根，严格执行器拒绝额外字段；替换/卸载回收订阅，不重建共享池。
- CurrentUser DPAPI 使用真实 powershell.exe + 随机合成凭据/内存仓验证，未接触真实凭据。真实付费服务、Desktop/Tauri/跨用户及持久异步任务仍归父任务。
- R-OSS：2026-11-12 静态检索指定两仓 LICENSE/remote/文档；S1 AGPL-3.0/LGPL-3.0 均仅 inspired；S2 运行质量 UNKNOWN，整包不引入；S3 纯后端不适用。runtime_verified=false，未复制、翻译或打包源码，未新增依赖，详见 spec 与署名台账。
- 全量回归保留原成功探测解除冷却语义；并发普通成功只在健康仍可用时回写，不能越过较新失败窗口。外部健康上报也进入未尝试账号的冷却等待。
- 用户追加授权后，R8 仅识别规范 feature 根 plugin.manifest.ts 为公共入口，普通/嵌套同名仍拦截，基线未改；支援卡 TASK-AI-GATEWAY-S1-R8-20261111。MODULE 接口同步到既有 Agent 构建生成的 module-catalog.ts。

精确提交与完整门禁结果以协调表 submit 和 `D:/kk-studio/output/TASK-AI-GATEWAY-S1-20261111/report.md` 为准；未独审、未合 main。
