# 软件更新页（FEAT-051）

- 状态：PARTIAL
- 领域：system
- 最近更新：2026-12-01
- 关联任务：TASK-FEAT-051-20261109

## 用户可见入口

设置 → 软件更新。首页上新速递也可打开此页。

## 代码位置

前端由 `src/components/settings/AppUpdatePage.tsx` 展示版本、来源与公开安装包。`src/runtime/desktopUpdate.ts` 管理下载、确认和安装前保存。`src-tauri/src/desktop_update.rs` 按构建内的公钥检查原生更新能力。

## 测试与证据

`tests/browser/app-update-honesty.spec.ts` 覆盖公开条目、版本、旧包、网络失败和签名更新接口的模拟回执。隔离 Desktop 从正式 GitHub 发布接口读回 HTTP 200 和 v2.1.40，该条目没有匹配的 Windows 安装包。[验收记录](../changes/2026-11-29-kvis-pen-converge/verification.md)

## 当前能力

公开条目与对应安装包分别校验。开发构建的签名公钥为空，实测原生开关为关闭。应用按公开条目报告版本和包的可用性。

## 差距与后端化

正式签名包、已配置公钥的端到端下载更新、安装重启和回退尚无本轮实测收据。

## 变更记录

- 2026-12-01：从 PROTOTYPE 调整为 PARTIAL。无匹配安装包时展示实际发布记录。
- 2026-11-09：按当时的更新页原型登记。
