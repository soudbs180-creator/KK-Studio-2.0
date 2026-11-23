# Web 本机伴随服务（module: local-service）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module local-service`

## 定位

为网页端提供本地 HTTP Loopback 伴随服务（Server/Store/Session/Pairing）与浏览器适配器（Client/Migration），用于读取和迁移旧 Node 本机项目快照与素材。

## 对外接口

- 浏览器客户端与连接：`client.ts`（`CompanionClient`、`CompanionClientError`、`CompanionConnectionState`）、`connection.ts`。
- 协议与迁移：`protocol.ts`（`COMPANION_PROTOCOL_VERSION = 1`、`MAX_COMPANION_ASSET_BYTES = 100MB`、`CompanionProtocolError`）、`migration.ts`（IndexedDB `kk-studio-next` / `kk-studio-assets` 预检与导入）。
- 服务端运行入口：`main.ts`、`server.ts`、`store.ts`、`session.ts`、`standaloneRoot.ts`（未从 browser `index.ts` 导出，避免前端打包引入 Node 模块）。

## 依赖

- 契约与底座：`packages/creation-contracts`（`admitCompanionRoot` 等）、`src/domain/{creationModel,creationSnapshotCodec,creationTypes}`、`src/runtime/storage-contract.ts`。
- Node 内置模块（仅服务端文件使用）：`node:http`、`node:fs`、`node:path`、`node:crypto`、`node:os`、`node:url`、`zod`。

## 当前状态

- 2026-11-09：FEAT-037 处于 `PARTIAL`；Node 伴随服务格式/IO 保护已验，Desktop 新增对旧备份 `manifest.json` 的显式导入候选。
- 2026-10-28：ADR-021 确立 Native 为本机完整仓库唯一写入权威，两者存储格式仍不兼容。
- 2026-11-11：模块独立记忆卡初始化；Web 完整共仓库读写与后台生命周期仍待交付。

## 决策与坑

- 禁止指错根目录：`standaloneRoot.ts` 严格校验目录与非符号链接；`app/repository.json` 是 Native 仓库标记，绝不能将旧 Node 服务指向 Native 数据目录（会误读）。
- 严格区分客户端与服务端边界：浏览器只能通过 `index.ts` 导入 `client`/`connection`/`migration`/`protocol`，严禁直接导入 `server.ts`/`store.ts` 导致 Node 内置模块打进 Vite bundle。
- 来源与认证守卫：`server.ts` 校验 `allowedOrigins` 与一次性配对码 Cookie 会话，不放开跨站任意 Origin 访问。
- 体积与总额上限：`MAX_COMPANION_ASSET_BYTES` 为 100MB，单请求体上限 120MB，IndexedDB 迁移总量上限 512MB。
- 错误显式暴露：`client.ts` 区分 `offline`/`unauthenticated`/`conflict`/`migration-required` 八态，服务不可用时禁止把浏览器缓存伪装为已持久化。

## 参考

- 功能卡：`docs/features/feat-037-web-local-service.md`
- 架构决策：`docs/architecture/adr/ADR-021-native-local-repository-authority.md`
- 设置入口：`src/components/settings/CompanionSettings.tsx`
