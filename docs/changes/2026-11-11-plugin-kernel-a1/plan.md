# Plan：A1 最小完整实现

- Task ID：TASK-PLUGIN-KERNEL-A1-20261111；parent: TASK-PLUGIN-KERNEL-A1-20261111。

1. 核对仓库/任务/工作树/规则与现有注册器；隔离认领，不覆盖主 checkout。
2. 追加契约与兼容类型，版本升 minor；新 Host 复用 CapabilityRegistry，事件总线按插件管理生命周期。
3. extensions 通过公开宿主接口把 manifest 投影进现有 SlotRegistry；不建立重复运行时。
4. 故障注入与替换测试，现有旧包/能力/扩展回归；完整用户门禁和契约包类型检查。
5. ADR/MODULE/验证报告同步；按用户指定 submit 进入审核，未获批准不合主线。

回滚仅撤销 A1 文件/出口、类型收窄和 package minor/file-lock 记录；没有用户数据迁移。
