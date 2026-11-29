# 功能开关体系（FEAT-049）

- 状态：PARTIAL
- 领域：system
- 最近更新：2026-11-09
- 关联任务：TASK-FEAT-049-20261109

## 用户可见入口

- 应用启动读取 `KK_FF_*` 与 `KK_SHOW_UNFINISHED_*` 开关，决定未完成功能的页签与分区是否可见。
- 任务工作台的 Planner / Export / Share 页签可见性，以及设置页 4 个隐藏分区。

## 代码位置

- 前端：`src/app/featureFlags.ts`、`src/components/TaskWorkbenchVisibility.ts`
- 相关消费点：`src/components/settings/GeneralSettings.tsx`、`src/components/settings/AppUpdatePage.tsx`、`src/components/settings/ModelAccessSettings.tsx`、`src/components/settings/LocalHardwareSettings.tsx`
- 桌面 Rust：无
- 数据/存储：开关来自运行时配置/环境变量，不做用户数据持久化。

## 测试与证据

- 单测：`tests/unit/featureFlags.test.ts`、`tests/unit/settingsRestHidden.test.ts`
- 盘点依据：容器级只读报告 `output/feature-map-20261109/feature-map.md`「账本与代码不一致」B 节。
- 缺仓库内同态运行证据与 DONE/PASS 任务，因此不评 REAL。

## 当前能力

- 11 个 `KK_FF_*` 与 4 个 `KK_SHOW_UNFINISHED_*` 开关已实现并有单测，11-09 `hide-batch-a-20261109` 新建。
- 默认关闭的隐藏项在设置页与任务工作台生效。

## 差距与后端化

- 代码口径为 REAL，但账本门禁要求各平台仓库内运行证据与至少一个 DONE/PASS 任务，当前不齐；按验收口径暂记 PARTIAL，**不伪造证据升级**。升级条件见 `TASK-FEAT-049-20261109`。
- 口径冲突：`half-finished-20261109/report.md` 写「已有 featureFlags 模块：无（计划 2.4 才建）」，同日 `hide-batch-a-20261109` 已建该模块，报告自身已过时；本卡按代码实情登记。
- 「已实现但未验证」：Desktop 实机开关组合、开关热切换、与 FEAT-016 / FEAT-022 卡片描述的同步。
- 变成 REAL 还缺：Web/Desktop 同态运行证据、开关矩阵回归、DONE/PASS 验收任务。

## 变更记录

- 2026-11-09：按账本与代码不一致盘点 B 节补登，状态 PARTIAL；记录与 half-finished 报告的口径冲突。
