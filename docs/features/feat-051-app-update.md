# 软件更新页（FEAT-051）

- 状态：PROTOTYPE
- 领域：system
- 最近更新：2026-11-09
- 关联任务：TASK-FEAT-051-20261109

## 用户可见入口

- 设置 → 软件更新；该分区受 `KK_SHOW_UNFINISHED_UPDATE_SETTINGS` 控制，默认隐藏。
- 11-09 `ph1-ss1` 已把页内假控件隐藏，避免把未接通的更新能力展示为可用。

## 代码位置

- 前端：`src/components/settings/AppUpdatePage.tsx`
- 桌面 Rust：无 updater 配置（`Cargo.toml` / `tauri.conf.json` 未配置 updater）
- 服务端：无更新服务器 / 签名公钥 / 发布端点
- 数据/存储：无本地版本清单或更新包缓存。

## 测试与证据

- 浏览器：`tests/browser/app-update-honesty.spec.ts`（覆盖未完成控件的诚实展示）
- 盘点依据：容器级只读报告 `output/feature-map-20261109/feature-map.md`「账本与代码不一致」B 节。
- 无真实更新链路运行证据，不登记 runtimeEvidence。

## 当前能力

- 前端更新页骨架存在，并对未完成状态做了诚实标注，假控件默认隐藏。

## 差距与后端化

- 「UI 已显示但后端未接」：全部更新操作。Tauri 自动更新整体能力仍为 PLANNED，缺 updater 配置、签名密钥、发布端点与 Desktop 端到端验证。
- 账本 42 项原先没有「更新」独立条目，本条按前端页登记 PROTOTYPE；自动更新的 PLANNED 口径写在本节，不另建条目。
- 变成 REAL 还缺：updater 接入、真实更新包与签名、回滚路径、Web/Desktop 同态运行证据与 DONE/PASS 任务。
- 外部依赖与阻断条件：正式发布通道与签名密钥，属于生产发布动作，需按人工确认红线单独授权。

## 变更记录

- 2026-11-09：按账本与代码不一致盘点 B 节补登，状态 PROTOTYPE。
