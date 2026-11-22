# Review：A1

- Task ID：TASK-PLUGIN-KERNEL-A1-20261111。
- Self-review：PASS（A1 范围）；核对公开出口、所有旧 PluginManifest 消费者、R5 依赖、热替换/失败回退、异步清理与事件隔离；最终门禁见 [verification](verification.md)。不将已有产品功能自动判定为插件化完成。
- Independent review：NOT_VERIFIED；本轮 submit 提交独立审核，不把实现者自检视作独立审查。
- GitHub / main / 发布：未提交托管 PR、未合并、未发布；审核通过后由老大批准再合回主线。
- 回滚：撤销新增内核/出口/桥与契约 minor 记录，无用户数据迁移。
