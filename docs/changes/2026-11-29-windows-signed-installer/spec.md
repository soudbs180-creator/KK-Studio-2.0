# Windows 签名工件与 GitHub 配置

独立的 `windows-signed-installer` 工作流只接受手动触发。签名作业从 GitHub 默认分支检出触发提交，并核对实际桌面版本，计划出包版本为 2.1.89。普通 PR 和标签继续走原有 `windows-release` 流程。

先创建 GitHub Environment `windows-signing`。将部署策略设为仅允许指定分支 `main`，并将签名私钥存放在该环境内。

| 位置 | 名称 | 内容 |
| --- | --- | --- |
| 仓库 Actions Variable | `KK_UPDATER_PUBLIC_KEY` | 与签名私钥配对的 Tauri public key 文件内容 |
| `windows-signing` Environment Secret | `TAURI_SIGNING_PRIVATE_KEY` | Tauri 更新签名私钥内容 |
| `windows-signing` Environment Secret | `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` | 私钥有密码时配置 |

有效产物包含 NSIS 安装器、对应的 `.sig`、安装收据与实际签名配置收据。独立 Linux 作业核对源码、版本和文件哈希，以配置的公钥使用 minisign 验签，通过后上传 `signed-desktop-<commit>`。该签名用于 Tauri 更新验证。Windows 发布者 Authenticode 另由证书或签名服务提供。
