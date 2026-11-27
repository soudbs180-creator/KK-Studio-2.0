# 实际验证

两个代表用例在原入口均失败（red.log）：Agent设置卡片不存在、等待登录账号tab超时。只更新入口后两个均通过（green.log）。扩展为9项，workers=2、retries=0，全部通过（regression.log）：首页就绪不建会话、拥有线程恢复/暂停、旧线程拒绝接管与显式替换边界、审批锁定、Web Token不持久化、三类卡片原件保护。所有原业务断言保留。

本次对四份任务的额外只读核查：165份仓内reference/superpowers与容器9文件进行原字节和LF规范化hash对照，均无证明等价副本；全部保留，不能认定为重复后删除。脚本output/scripts/reference-content-audit-20261028.cjs，结果output/repo-layout-2026-10-28/reference-content-audit.json。只补齐这一项比对，不据此宣称整个ORG-0或ORG-4完成。

快速门禁结果及提交指纹另在本包收尾记录；完整verify、当前增量独审、Hosted/原生和main整合未完成。

快速typecheck/lint/npm test均exit0，2333项中2313 pass/0 fail/20 skip；回执绑定2e473afa及本次working-tree候选。两份测试原文件指纹另存容器candidate-fingerprint.json。文档及账本收尾检查另执行，不把提交前回执冒称提交后精确SHA重跑。

## 2026-11-27 生产浏览器复验

原测试变更提交为 `3362398ee4b08239c8796a5df1de49f458e561f3`，当前生产构建源为 `cc92ff9425e72618049793c17bf1f4e2f0b777cc`。复验原修改的两个浏览器文件。六个设置与恢复场景及三个卡片原件保护场景均通过。服务端和桌面连接由原用例的回环夹具提供，浏览器运行的是生产页面。

[本次截图与验收](acceptance/round-1.json)。原来的失败、现场范围及审查时间仍由原记录说明。当前浏览器运行 `a34106e7-6403-4a86-9ba8-1e1b94eb0df2`，JSON SHA-256 为 `31c0fe5888daf648455baec4022cc41ef6cf377299f5275ada42ae1dc274a8c9`。
