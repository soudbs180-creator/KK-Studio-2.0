# 用户长期记忆服务（module: memory）

> kind · status · interface 以 config/modules.json 为准；进行中任务：`npm run task -- list --module memory`

## 定位

管理终端用户级的本地长期记忆（偏好/习惯/约束规则采集、词法检索注入、V2 作用域读写与本机 `~/.kk-memory/memory.json` 共享契约）。

## 对外接口

- 服务与单例（`index.ts` / `memoryService.ts`）：`MemoryService`、`memoryService`、`useMemory`、`createMemoryStorage`、`KK_MEMORY_DIR_NAME`、`KK_MEMORY_FILE_NAME`。
- 采集、检索与回复（`extractor.ts`、`injector.ts`、`reply.ts`）：`extractMemoryCandidates`、`fingerprintFor`、`lexicalScore`、`selectMemoryRecords`、`formatInjectionBlock`。
- 作用域存储 V2（`kkMemoryStore.ts`）：`KkMemoryStore`、`kkMemoryStore`、`InMemoryMemoryDriver`、`CURRENT_MEMORY_STORE_VERSION`、`formatNamespaceKey`、`parseNamespaceKey`。
- 视觉基因：`createVisualDnaStore` 管理 Desktop 独立档案、修订、晋升与回滚。

## 依赖

- 底座：`packages/creation-contracts`、`@tauri-apps/api/core`、`react`。
- Rust 原生实现：`src-tauri/src/scoped_memory.rs`、`src-tauri/src/storage_paths.rs`（IPC 持久化）。

## 当前状态

- 2026-11-04：FEAT-020 处于 `PARTIAL`；global/project/session 作用域 V2、原子写、迟到回复防覆盖与共享开关已有实现与测试（ADR-035）。
- 2026-11-11：模块卡初始化；真实 Codex 长期跨应用联调仍待完成。
- 2026-11-30：设置中的「新建记忆」接入作用域 V2。手动保存校验 200 字上限、凭据与当前范围去重，使用原子比较写入，记录来源为 `manual_user`。浏览器授权的共享目录保持只读。
- 2026-11-17：7A-1 候选支持来源审阅、编辑、删除与恢复。自动提取在同轮成功回执后执行。对 Agent 提供 `memoryService.readSummary(query, scope?)`，沿用检索预算。

## 决策与坑

- 双记忆体系绝对隔离（核心红线）：本模块管**产品端用户记忆**（`~/.kk-memory/memory.json`），与**开发端 AI 记忆**（`MODULE.md`/任务表）完全无关，严禁混淆。
- 默认关闭且严禁上云：采集与注入开关默认关闭；规则采集（`extractor.ts`）纯本地执行，绝不把记忆原文上传任何云端模型、localStorage、日志或导出包。
- 作用域文件名哈希与原子写：project/session 文件名采用 SHA256 隔离，写入前生成 V1 `previous` 备份并在文件锁内比对原始字节，未知版本或损坏直接拒绝覆盖。
- 迟到结果防回填：`reply.ts` 与 `MemoryService` 阻止已清空/删除后的迟到提炼结果回填，且仅接受同线程新 turn 完成的回复。
- 共享文件只读保护：Web 授权读取的共享文件保留只读限制；禁止拿旧版 V1 客户端直接写入 V2 存储。

## 参考

- 功能卡：`docs/features/feat-020-memory.md`
- 契约与门禁：`docs/MEMORY-CONTRACT.md`、`docs/MEMORY-GOVERNANCE.md`、`docs/architecture/adr/ADR-035-scoped-memory-v2.md`
