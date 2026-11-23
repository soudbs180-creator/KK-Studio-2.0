# M2 会话工具权限与修改收据

parent: TASK-AGENT-NATIVE-SAFETY-M2-20261112

## 授权

本机连接 Token 验证服务访问。网页在 SSE 转发和作用域请求中另送内存中的客户端凭据，服务端按 clientId 验证重连。SSE 握手为本次 epoch 签发独立工具凭据。外部 REST 在请求中提供 clientId、完整 scope 与工具凭据，读取和派发均从该连接的快照与实时目录取得。SSE 换代或断开时凭据失效。共享服务 Token 持有者按既有服务权限使用其他端点。

服务私下给内置 Codex 传递进程凭据。内置调用从当前已绑定的 turn 解析目标，具备同样的 scope 校验。服务进程重启会撤销已有凭据与内存中的幂等记录。CORS 接受现有配置或本机连接授权，授权过程只读取磁盘配置。

## 版本与收据

画布读取返回项目快照 revision。修改提供 expectedRevision 与 idempotencyKey，服务端先校验并缓存同一客户端、项目、聊天和连接 epoch 下的请求收据。内容不同的同键请求、过期 revision 与原生锁冲突返回 409。服务进程最多保留 4096 条本次运行的修改收据。未确认的调用使用原键查询，切换连接或重新启动服务后先读取当前项目与任务状态。

桌面持有 Rust CommandBus 的项目存储锁期间复核持久 revision、执行并等待落盘。浏览器使用可用的 Web Locks 与既有快照持久化路径。对同一修订的旧请求仍以宿主当下状态为准。纯画布批量修改校验后一次发布。多步命令涉及生成、导出等副作用时可拆成单独操作；旧独立生成工具沿用既有任务受理流程。

编排已有计划使用当前计划 revision。新增计划使用 expectedRevision:null。持久化仍由既有项目快照仓库负责。快照写入失败保留现有恢复机制和待保存草稿。

## 工具配置与兼容

inspect、canvas、generation、plan、assets、config、delegate 七类 Profile 从已有工具声明与实时挂载中筛选。外部客户端连接时选择 Profile，stdio 使用环境中的对应设置。内置 Codex 默认使用 canvas，包含常用生成入口。服务启动环境可调整。delegate 的 CodeBuddy 入口由 stdio 提供。需要第三方插件动作时使用 assets。手动入口详见 FEAT-012。

选中的原生 Skill 使用 YAML frontmatter 与 SKILL.md 正文。发现疑似凭据时拒绝读取或写入，声明 allowed-tools 时只允许其中的 KK 工具。旧应用内 Skill 仍按只读指令导入，旧存储格式保持兼容。

回退运行时应同时回退网页与本机 Agent 服务。旧项目快照可直接读取，旧客户端的非工具 API 保留原有协议；外部工具客户端升级后按握手凭据调用。
