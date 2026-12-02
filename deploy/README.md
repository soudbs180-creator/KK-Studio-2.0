# VPS static release preparation

## KK Design 项目包服务

`kkai.plus/project-sync/<文件名>.kkproject` 用于按账号上传和取回项目包。静态页面与客户端安装包仍走已有发布流程。服务目录独立于静态版本目录，网站升级和回滚都可以保留项目数据。

Debian 部署使用系统 Python 3.11 或更高版本、Gunicorn 和现有 Nginx。将 `project_sync.py` 安装到 `/opt/kk-design/services/`，以系统用户 `kk-design-projects` 运行仓库中的 systemd 单元。该单元创建私有数据目录和供 Nginx 连接的 Unix 套接字。把 `kk-design-projects.nginx.conf` 包含在现有的 kkai.plus HTTPS server 中。账号由站点管理员在 `/etc/nginx/kk-design-projects.htpasswd` 中配置散列密码。上线时验证 Nginx 配置、加载服务，再使用两个测试账号检查文件隔离、上传、下载和过期版本冲突。备份持久目录时使用 SQLite 在线备份或停止服务后备份整个目录。

项目包服务处理 GET、HEAD 与带版本前提的 PUT。Nginx 从认证结果传递账号，清除上游密码。每个账号有独立数据库，上传未完成、包格式错误或写入冲突时保留旧版本。桌面项目包恢复时还会校验其清单与素材原件。`python3 tests/deploy/test_project_sync.py` 覆盖中断、并发与隔离。

将同目录的 `published_sites.py` 和 `publish.html` 与 `project_sync.py` 一起安装。用户在客户端的浏览器或系统浏览器打开 `https://kkai.plus/publish/`，登录后选择含首页的静态作品 ZIP，每次发布都会得到独立的公开链接。原账号可在同一页撤下作品。发布内容位于持久目录的 `sites/` 中，需与项目库一起备份。网页运行在浏览器沙箱内，支持相对路径引用的本地静态资源。

This directory is a reviewable deployment preparation package for the KK Studio
browser static **Prototype**. It does not deploy or start a provider, ComfyUI,
generation gateway, database, or API. Desktop remains local-first; this package
is only the Web static entrypoint.

Build the release outside the VPS and inspect the generated hash manifest:

```powershell
npm run build
node deploy/release.mjs package --dist dist --release 2026.09.19-local
```

`package` creates a tar archive plus `manifest.json` and `manifest.sha256` in
`.tmp/deploy`. It also writes `<archive>.sha256` for checking the complete
archive after copying it to off-host storage. Sensitive-looking files (`.env`, private keys, credentials,
secrets, and `id_rsa`) are rejected before packaging. The archive contains the
static `dist` tree and the two verification files; no source checkout, npm
cache, or runtime data is included.

The default deployment action is a dry-run. It prints the exact `ssh`/`scp`
sequence and performs no network operation:

```powershell
node deploy/release.mjs deploy --dist dist --release 2026.09.19-local `
  --host staging.example.invalid --user deploy `
  --path /srv/kk-studio-next
```

Only after the real host, user, path, SSH authentication, and release approval
are known should `--apply` be used. The remote activation script creates an
immutable release directory, verifies every file with SHA-256, and atomically
swaps `current` to the new release. It retains the prior `current` target as
`previous`, refuses to overwrite an existing release, and never removes an
external directory. The current link is only changed after extraction and
verification succeed.

For recovery from an off-host package, use `deploy --archive <path-to-tar.gz>`
with its sibling `<path-to-tar.gz>.sha256` and the matching `--release`. This
mode checks the saved archive locally and uploads those exact bytes and the
sidecar. The remote command checks the complete archive before activation;
it does not rebuild from `dist`. Activation and rollback share the release
root's `.release.lock` so their pointer checks and swaps are serialized.

The health check is intentionally static:

```powershell
node deploy/health-check.mjs https://staging.example.invalid/
```

It checks that the URL returns a successful HTML response. It does not claim
provider readiness, API health, authentication, DNS ownership, TLS issuance,
backup restoration, or production readiness. Those require a separately
authorized staging runbook and real credentials.

For a move to another VPS, including an expiry of the current one, use the
[migration and recovery runbook](MIGRATION.md). `remote-rollback.sh` switches
only this static release root to a named, verified earlier release; it does not
restore PostgreSQL, Gateway data, browser IndexedDB, DNS, or TLS.
