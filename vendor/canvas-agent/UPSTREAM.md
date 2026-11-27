# canvas-agent 上游追溯

## 来源与固定版本

- 上游地址（FACT）：https://github.com/basketikun/infinite-canvas 。依据：[vendor/README](../README.md) 与 [历史来源清单](../../docs/changes/2026-09-22-agent-desktop/evidence/vendor-source-manifest.json)。
- 固定上游提交 SHA：UNKNOWN。现有材料只将 `e6d0911e9d509d00150eaab02f9ca05be94ffc46` 标为审计参考提交 / `referenceCommit`，并明确为本地适配快照；不能据此证明当前副本逐文件来自该固定提交。
- 本仓首次引入 LICENSE 的提交（FACT）：`b45c5bc7a180c641dbcc3d127d1106f05174df12`，`chore: integrate KK Studio 2.1.0 source into main (#9)`。这是 KK 集成提交，不是上游 SHA。一级目录未发现 `.git`；本轮未访问上游。
- 许可证（FACT）：MIT，Copyright (c) 2026 basketikun；见本目录 [LICENSE](LICENSE)，保留许可证、作者声明与源码注释。
- 上游目录（FACT）：`canvas-agent/`；当前包 `@basketikun/canvas-agent`，本地 package.json 为 0.6.0。这不是不可变来源证明。

## KK 补丁与已知缺口

- 已记录适配（非完整 diff）：条件会话准备、账号额度、受保护的生成图片读取、规范工作空间路径；桌面内存凭据、专用配置目录、动态端口、原生所有权握手、停止接单门。依据：vendor/README.md、scripts/agent/install-desktop-support.mjs 与当前 server/http.ts。
- Zod 运行时 4.6.7 及 canvas/schemas.ts 两处兼容调整，依据：[Zod 验证](../../docs/changes/2026-10-28-zod-security/verification.md)。该历史记录仍有其余依赖公告，不代表全量安全清零。
- Codex 锁版本与新持久线程 historyMode 适配记录见 vendor/README.md；不得迁移或覆盖既有线程数据。
- KK 本地构图归档工具 `kk_visual_archive_guide` 在 `src/server/toolProfiles.ts` 归入 Canvas 和 Assets。宿主实现经动态工具投影发布。
- 相对真实固定上游 SHA 的完整补丁集：UNKNOWN。安装脚本的锚点补丁不是全部历史差异，不可拿它覆盖现有源码。

## 同步与验证步骤（后续操作方案，本轮未执行）

1. 新建有界同步任务，先确认真实上游基准及完整 40 位 SHA；无法确认则保持 UNKNOWN，不把参考提交升级为已验证基准。
2. 保存当前源码/锁文件指纹与本地 Git 差异；历史 manifest 仅是历史快照，不能当作当前完整指纹。
3. 在独立临时目录准备已确认提交，逐文件对照本模块上游路径、LICENSE 与上述 KK 补丁；人工审查并重放补丁。禁止直接拉取覆盖当前 vendor，禁止夹带 node_modules、dist、会话、日志或凭据。
4. 依锁文件在隔离环境安装依赖（禁用依赖安装脚本），运行下述模块验证；失败保留原文件及失败证据，不弱化根检查或生产门。
5. 补充确证 SHA、完整补丁清单、输入指纹与回归证据，经审查后由独立授权的提交/合流任务处理。本轮不 commit、不 push。
   模块验证：Agent 独立 TypeScript 编译、npm run test:agent、生产依赖审计；涉及桌面打包时另验构建收据/生命周期、凭据不落盘与历史恢复。根检查不混入 vendor 独立依赖，不改存储格式。
