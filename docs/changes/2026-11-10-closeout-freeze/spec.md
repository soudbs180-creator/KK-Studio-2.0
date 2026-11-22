# 收口冻结与整合登记规范

## 登记结果
`docs/governance/unregistered-worktrees-20261110.json` 记录了实时发现但无法匹配现有 taskId 的 50 个工作树，并为每个工作树生成了唯一 TODO/NOT_VERIFIED 台账项。登记不代表实现完成、门禁通过或允许合并。

## 唯一候选
R2 从实时 HEAD `a45547e6` 建立，避免把旧 `e2252bd3` 分叉候选带入当前主线。R2 只接受经过登记、审查和门禁绑定的提交。

## 并行门禁边界
以下轨道可以并行，但必须将结果绑定到同一个 R2 SHA：

1. 治理/交付：ledger、delivery、rules、格式与冲突复核。
2. UI/Figma：当前 Figma 回读、04/05、六态、像素与布局。
3. 存储/安全/Agent：跨格式导入、来源链、依赖公告、宿主注入。
4. Desktop/Native/发布：构建收据、TaskHost、安装生命周期、签名、干净机、Hosted。

任何轨道未通过时，不得把局部 PASS 升级为整体 DONE。
