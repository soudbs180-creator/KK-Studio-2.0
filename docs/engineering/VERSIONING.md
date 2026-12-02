# 平台版本管理（正式版 ↔ 开发版双轨制）

## 一、 核心口径：彻底废除「日常版」，只认「开发版」与「正式版」

自 2026-12-01 起，KK Design 全平台（Desktop / Web / Mobile）严格采用 **「正式版 (`Vn`) ↔ 开发版 (`V(n+1)`)」双轨状态机**：

1. **只有两种形态**：
   - **`正式版` (`channel: "release"`)**：已整体验收上线、打过不可变 Git Tag 并对外交付的版本（例如当前线上基准 **`v2.1.42 正式版`**）。
   - **`开发版` (`channel: "dev"`)**：在当前正式版之上顺延一位、处于本地开发与体验验证周期的版本（例如当前 **`v2.1.43 开发版`**）。
2. **周期锁死原则**：
   - 同一开发周期内无论合并多少切片，**版本号固定锁死在 `V(n+1) 开发版`**（如 `2.1.43`），严禁每修一个小界面就私自递增版本号导致版本膨胀。
   - **上线转正（`V1 开发版 → V1 正式版`）**：当 `v2.1.43 开发版` 整体验收通过准备发布上线时，执行 `npm run version:release`，将 `channel` 切为 `"release"` 并把 `released` 设为 `2.1.43`（版本号保持 `2.1.43` 不变，仅状态转正）。
   - **下轮开发（`V1 正式版 → V2 开发版`）**：正式版上线后若开始新一轮修改，先执行 `npm run version:dev`，自动切回 `channel: "dev"` 并基于 `released` 顺延一位开启 `2.1.44 开发版`。

## 二、 版本源与镜像同步

[`config/platform-versions.json`](../../config/platform-versions.json) 是唯一版本源，格式为：

```json
{
  "schemaVersion": 1,
  "channel": "dev",
  "released": { "desktop": "2.1.42", "web": "2.1.42", "mobile": "2.1.42" },
  "desktop": "2.1.43",
  "web": "2.1.43",
  "mobile": "2.1.43"
}
```

- 禁止手改 `VERSION`、`package.json`、`package-lock.json`、`src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`、`src-tauri/tauri.conf.json`、`mobile/package.json`、`mobile/package-lock.json`、`mobile/app.json` 中的版本号。
- 镜像与状态切换命令：
  - `npm run version:sync`：将 `config/platform-versions.json` 同步到所有平台元数据文件；
  - `npm run version:release`：`dev → release`（当前开发版上线转正为同号正式版）；
  - `npm run version:dev`：`release → dev`（正式版后开启下一号开发版）；
  - `npm run version:check`：校验双轨状态合法性及所有平台镜像完全一致；
  - `npm run version:consistency`：校验嵌套 `package-lock.json`、Tauri 依赖锁定、活动源码硬编码及 `CHANGELOG.md` 正式版基准一致性。

## 三、 构建校验与发布门禁

- 桌面开发版启动统一走 `start-kk-studio.bat` 与 `scripts/windows/desktop-release.mjs`，按内容指纹、锁定依赖、`kk-design.exe` SHA-256 与 `kk-design.build-receipt.json` 校验新鲜度，失败则 fail-closed 拒绝启动旧包。
- 正式发布由 `.github/workflows/windows-release.yml` 响应 `vMAJOR.MINOR.PATCH` 不可变 tag 从干净 checkout 构建签名安装包，并通过 `npm run client:installer:verify` 与 `npm run client:installed:verify` 验收；本地检查不代替正式发布。
- 与 `2.1.42` 之前历史记录相关的阶段明细参见 [ADR-008](../architecture/adr/ADR-008-platform-versions-and-local-first.md) 与 [BRANCH-POLICY](BRANCH-POLICY.md)。
