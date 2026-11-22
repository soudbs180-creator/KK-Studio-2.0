# 画布影子事件总线与 WebDAV 云同步（module: sync）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module sync`

## 定位

包含两类同步基础设施：1) 非阻塞微批处理画布影子事件总线（`ShadowEventBus`）与快照归约器（`canvasEventReducer`）；2) 面向用户个人网盘的 WebDAV 清单同步服务（`webdav.ts`）。

## 对外接口

- 影子事件总线（`index.ts` 当前导出）：`eventTypes.ts`、`ShadowEventBus`（`shadowEventBus.ts`，<2ms 非阻塞入队、Tauri IPC 落盘与 Checkpoint/Prune）、`canvasEventReducer.ts`（EventBus 重放归约器）。
- WebDAV 同步服务（`webdav.ts`，目前未在 `index.ts` 重导出，由调用方或后续接线暴露）：`WebdavSyncConfig`、`WEBDAV_MANIFEST_FILE_NAME` 及上传/下载/目录创建方法。
- 设置页通过 `transferProjectPackage` 传输完整的二进制项目包，使用 ETag 防止覆盖其他设备的版本，上传成功前回读核对文件内容。

## 依赖

- 底座与领域：`src/domain/{canvasGraph,canvasHistory,canvasItems,canvasViewport}`。
- 平台：`@tauri-apps/api/core`（ShadowEventBus 在桌面环境下通过 `isTauri()` 调用 Tauri IPC）。

## 当前状态

- 2026-10-15：FEAT-019（云端保存）处于 `PARTIAL`；WebDAV 服务层移植与单测（`webdavSync.test.ts`）就绪，设置页云端接入 UI 与账号多端冲突策略仍待排期。
- 2026-11-11：模块卡初始化；`ShadowEventBus` 需注意非 Tauri 环境下的数据边界与回放一致性。

## 决策与坑

- 主线程开销铁律：`ShadowEventBus` 设计目标是 UI 线程开销 < 2ms，不得在入队路径执行同步全量序列化或阻塞磁盘 I/O。
- WebDAV CORS 与凭据安全：`webdav.ts` 支持传入 `localProxyUrl`（配合 `vendor/canvas-proxy`）绕过浏览器 CORS 拦截；Basic 认证凭据严禁明文写入公开项目快照或日志。
- 云端同步严禁私自篡改：在未接入明确的多端冲突解决策略与用户授权前，不得后台静默上传本地项目或资产原件。

## 参考

- 功能卡：`docs/features/feat-019-cloud-sync.md`
- 单测：`tests/unit/webdavSync.test.ts`
