# 设置三层导航（FEAT-050）

- 状态：PARTIAL
- 领域：system
- 最近更新：2026-11-09
- 关联任务：TASK-FEAT-050-20261109

## 用户可见入口

- 设置页左侧的三层导航分组（`SettingsTier` / `SETTINGS_NAV_GROUPS`），导航由 5 组收敛为 3 层。
- 4 个 `KK_SHOW_UNFINISHED_*` 开关控制的隐藏设置分区：通用设置、更新设置、OAuth、本地安装。

## 代码位置

- 前端：`src/components/settings/SettingsSectionData.ts`、`src/components/settings/GeneralSettings.tsx`
- 相关消费点：`src/components/settings/AppUpdatePage.tsx`、`src/components/settings/ModelAccessSettings.tsx`、`src/components/settings/LocalHardwareSettings.tsx`
- 桌面 Rust：无
- 数据/存储：导航结构为静态数据，偏好持久化沿用现有设置存储。

## 测试与证据

- 单测：`tests/unit/settingsThreeTier.test.ts`、`tests/unit/settingsNavigation.test.ts`
- 浏览器：`tests/browser/settings-tabs-reachability.spec.ts`
- 盘点依据：容器级只读报告 `output/feature-map-20261109/feature-map.md`「账本与代码不一致」A / B 节。
- 缺仓库内同态运行证据与 DONE/PASS 任务，因此不评 REAL。

## 当前能力

- 三层导航数据结构与分组渲染已实现，11-09 `ph1-ss3-20261109` 新建，单测与页签可达性回归覆盖。
- 4 个未完成分区默认隐藏（`KK_SHOW_UNFINISHED_*` 默认 false）。

## 差距与后端化

- 代码口径为 REAL，但账本门禁要求各平台仓库内运行证据与至少一个 DONE/PASS 任务，当前不齐；按验收口径暂记 PARTIAL，不伪造证据升级。
- 口径不一致：FEAT-022 设置中心卡片仍是旧「三组十页」描述，未记录 11-09 的三层导航与 4 个隐藏动作；本轮按「只改账本相关文件」未改 FEAT-022 卡片，已登记为后续任务。
- 「已实现但未验证」：Desktop 实机、隐藏项全部打开时的布局与滚动、与 Figma 三层导航的视觉验收。
- 变成 REAL 还缺：Web/Desktop 同态运行证据、视觉验收记录、DONE/PASS 验收任务，以及 FEAT-022 口径同步。

## 变更记录

- 2026-11-09：按账本与代码不一致盘点 A / B 节补登，状态 PARTIAL；记录 FEAT-022 旧口径待同步。
