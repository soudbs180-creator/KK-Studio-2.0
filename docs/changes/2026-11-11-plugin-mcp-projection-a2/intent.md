parent: TASK-PLUGIN-MCP-PROJECTION-A2-20261111

# A2：MCP 架构感知与能力自动投影

以 main `894aa1352177b54bdc7be9c43ab907c4432d409f` 为基线，消费 A1 的公开 PluginHost 接口与 config/modules.json，向内置 Agent 和外部 MCP 客户端提供同源的模块自省、插件工具与设置操作。任务只持 mcp 锁，不改产品 UI、browser 或 A1 私有实现。

验收按用户派单及 TASK-COORD-LEDGER 任务卡；执行步骤与状态只记录在协调表。提交后停在独立审查，未经批准不合 main。
