import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export async function writeDesktopRelease(dist, repo, version, signatureFile) {
  if (
    !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo) ||
    !/^\d+\.\d+\.\d+$/.test(version)
  ) {
    throw new Error("无效的发布仓库或版本号");
  }
  const signature = (await readFile(signatureFile, "utf8")).trim();
  const trusted = Buffer.from(signature, "base64")
    .toString("utf8")
    .split(/\r?\n/)
    .find((line) => line.startsWith("trusted comment:"));
  if (!trusted?.split("\t").includes("version:" + version))
    throw new Error("签名未绑定当前发布版本");
  const release = "https://github.com/" + repo + "/releases/tag/v" + version;
  const url =
    "https://github.com/" +
    repo +
    "/releases/download/v" +
    version +
    "/KK.Design_x64-setup.exe";
  const manifest = {
    version,
    platforms: {
      "windows-x86_64": { signature, url },
      "windows-x86_64-nsis": { signature, url },
    },
  };
  const downloads = path.join(dist, "download");
  const updates = path.join(dist, "updates");
  await Promise.all([
    mkdir(downloads, { recursive: true }),
    mkdir(updates, { recursive: true }),
  ]);
  await writeFile(
    path.join(updates, "latest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  await writeFile(
    path.join(downloads, "index.html"),
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>KK Design 下载</title><main><h1>KK Design</h1><p>Windows x64 · ${version}</p><p><a href="${url}">下载 Windows 安装包</a></p><p><a href="/">打开网页版</a> · <a href="/publish/">发布静态作品</a> · <a href="${release}">查看发布记录</a></p></main></html>\n`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  await writeDesktopRelease(...process.argv.slice(2));
}
