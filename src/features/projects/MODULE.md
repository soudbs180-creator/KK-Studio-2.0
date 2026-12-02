# 项目库、生命周期与项目包（module: projects）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module projects`

## 定位

承担本地项目列表/分组/置顶/垃圾箱生命周期状态机、侧栏项目模型构建以及跨端 `.kkproject` 项目包（Manifest 校验、SHA256 校验和、Native 导入/导出）逻辑。

## 对外接口

- 项目包纯契约与校验（`projectPackage.ts`）：`createProjectPackageManifest`、`preflightProjectPackage`、`collectReferencedAssetIds`、`canonicalJson`、`sha256Hex`、`manifestChecksum`、`ProjectPackageError`。
- Native 适配器与 UI 操作（`nativeProjectPackageAdapter.ts`、`ProjectPackageActions.tsx`）：`exportNativeProjectPackage`、`importNativeProjectPackage`、`preflightNativeProjectPackage`、`openRestoredProjectPackage`。
- 生命周期与侧栏模型（`projectLifecycle.ts`、`sidebarProjectModel.ts`、`useProjectLibrary.ts`）：`applyProjectLifecycle`、`sortSidebarProjects`、`resolveSidebarFolders`、`useProjectLibrary`。
- MiniMax 单页交换（`MiniMaxExchange.tsx`）：先预检单页、带原件图片、Markdown、单层分组与连线，再确认写出。Native 按修订和原件指纹复核，暂存回读后另存新文件。源目录写回保持独立。

## 依赖

- 底座与运行时：`src/runtime/confirmAction`、`@tauri-apps/api/core`、`@tauri-apps/plugin-dialog`、`react`、`zod`。
- 兄弟切片公开入口：`../creation/index.ts`（快照、资产编解码、未结算任务校验）、`../agent/index.ts`。

## 当前状态

- 项目库在存储初读或恢复期间禁用新建，恢复可写后启用，沿用分组和侧栏使用的同一写入条件。

- 2026-11-30：Desktop pOZYF 用实际分组与项目数据验证三列文件夹快捷入口、四列项目卡和 156 高封面。窄窗搜索维持独立比例。

- 2026-11-29：项目库按页签保留搜索。共享展示远端项目包状态，回收站直接恢复项目或文件夹。

- 对已通过共享目录登记的原件，再次显式导入相同字节时，素材仓按完整 SHA-256 保存本地副本。仅登记共享引用的旧工程仍支持重新定位来源目录。原生项目包继续恢复至新目录。
- 原生项目包保留本地编辑、审核、预算、方向选择以及产品档案和参考用途引用的原件。

- 2026-10-18：FEAT-015 处于 `PARTIAL`；同一快照内项目、持久分组、软删除恢复与项目包导入导出已验，多聊天/共仓库/新 Native UI 仍开放。
- 2026-11-11：模块卡初始化；与 `creation` 切片的快照编解码依赖将在第二阶段按底座存储契约进一步解耦。
- MiniMax 新 ZIP 提供 4.0.16.169 与 4.0.15 目标选择。格式往返单测覆盖新 ZIP，目标安装版分别按实机记录验收。

- 2026-11-22：项目封面限制在预览区域，标题与日期使用独立空间。

## 决策与坑

- 未结算任务保护：`applyProjectLifecycle` 依赖 `projectHasUnsettledTasks`，防止在任务未结算时误删项目破坏归档一致性。
- 校验和不可绕过：`projectPackage.ts` 使用规范化 JSON（`canonicalJson`）计算 SHA256 校验和，导入前必须先跑 `preflight*` 校验资产引用完整性，绝不可跳过 preflight 直接覆盖当前库。
- 数据文件名历史包袱：桌面存储沿用 `%APPDATA%/kk-studio/creation-v2.json` 文件名，但实际已是 schema 3 / repository format 2，切勿误判为 v2 格式或重写旧文件名。
- 显式备份导入：导入旧 Node 备份 `manifest.json` 必须走 Native 暂存与准入，不能直接混用未校验结构。

## 参考

- 功能卡：`docs/features/feat-015-projects.md`
- 架构决策：`docs/architecture/adr/ADR-020-project-lifecycle-in-creation-snapshot.md`、`ADR-021-native-local-repository-authority.md`
