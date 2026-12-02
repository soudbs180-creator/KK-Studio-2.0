import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { inspectDesktopRelease } from "./desktop-release.mjs";
import { writeDesktopReleaseReceipt } from "./desktop-release-identity.mjs";

export async function fileIdentity(filename) {
  const bytes = await fs.readFile(filename);
  return {
    size: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
}

async function checkIdentity(filename, expected) {
  const actual = await fileIdentity(filename);
  if (actual.size !== expected.size || actual.sha256 !== expected.sha256) {
    throw new Error(`File verification failed: ${path.basename(filename)}`);
  }
}

function containedFile(root, relative) {
  if (
    typeof relative !== "string" ||
    !relative ||
    relative.includes("\\") ||
    relative
      .split("/")
      .some((part) => !part || part === "." || part === "..") ||
    relative.includes(":") ||
    path.isAbsolute(relative)
  ) {
    throw new Error("Invalid receipt file path");
  }
  return path.join(root, relative);
}

async function checkRegularFile(root, relative) {
  const filename = containedFile(root, relative);
  let current = root;
  for (const segment of relative.split("/")) {
    current = path.join(current, segment);
    if ((await fs.lstat(current)).isSymbolicLink()) {
      throw new Error("Receipt files must not be symbolic links");
    }
  }
  if (!(await fs.stat(filename)).isFile()) {
    throw new Error("Receipt entry is not a regular file");
  }
  return filename;
}

export async function mediaRuntimeFiles(root) {
  const directory = path.join(root, "src-tauri/media-runtime");
  const destinations = {
    "ffmpeg-lgpl": "ffmpeg",
    "app-crt": "",
    whisper: "whisper",
  };
  const required = new Set([
    "ffmpeg/bin/ffmpeg.exe",
    "vcruntime140.dll",
    "vcruntime140_1.dll",
    "whisper/vcruntime140.dll",
    "whisper/vcruntime140_1.dll",
    "whisper/msvcp140.dll",
    "ffmpeg/bin/ffprobe.exe",
    ...[
      "avcodec-63",
      "avdevice-63",
      "avfilter-12",
      "avformat-63",
      "avutil-61",
      "swresample-7",
      "swscale-10",
    ].map((name) => `ffmpeg/bin/${name}.dll`),
    "ffmpeg/LICENSE.txt",
    "ffmpeg/ffmpeg-sources.txt",
    "whisper/whisper-cli.exe",
    "whisper/LICENSE",
    "whisper/ggml-base.bin",
  ]);
  const files = [];
  for (const [source, destination] of Object.entries(destinations)) {
    const folder = path.join(directory, source);
    if ((await fs.lstat(folder)).isSymbolicLink())
      throw Error("Unexpected media runtime link");
    for (const file of (await fs.readdir(folder, { recursive: true })).sort()) {
      const relative = file.split(path.sep).join("/");
      const name = destination ? destination + "/" + relative : relative;
      if (
        name === "ffmpeg/bin" &&
        (await fs.lstat(path.join(folder, file))).isDirectory()
      )
        continue;
      if (!required.delete(name))
        throw Error("Unexpected media runtime file: " + name);
      const identity = await fileIdentity(
        await checkRegularFile(folder, relative),
      );
      if (!identity.size) throw Error("Empty media runtime file: " + name);
      if (
        name === "whisper/ggml-base.bin" &&
        identity.sha256 !==
          "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe"
      )
        throw Error("Incorrect bundled transcription model");
      files.push({ path: name, ...identity });
    }
  }
  if (required.size)
    throw Error("Missing media runtime files: " + [...required].join(", "));
  return files;
}

export async function verifyInstaller(receipt, releaseDirectory) {
  const filename = await checkRegularFile(
    releaseDirectory,
    receipt.installer.path,
  );
  await checkIdentity(filename, receipt.installer);
  return filename;
}

export async function verifyInstalledFiles(receipt, installDirectory) {
  for (const file of receipt.installedFiles) {
    await checkIdentity(
      await checkRegularFile(installDirectory, file.path),
      file,
    );
  }
  return receipt.installedFiles.length;
}

const GIT_OBJECT_ID = /^[a-f0-9]{40,64}$/;

function assertReceiptProvenance(receipt) {
  if (!receipt || receipt.schemaVersion !== 1) {
    throw new Error("Unsupported installer receipt schema");
  }
  if (
    !GIT_OBJECT_ID.test(receipt.commit ?? "") ||
    !GIT_OBJECT_ID.test(receipt.sourceTree ?? "")
  ) {
    throw new Error("Installer receipt is missing source provenance");
  }
  if (receipt.platform !== "windows-x64") {
    throw new Error("Installer receipt platform is not windows-x64");
  }
  if (!/^\d+\.\d+\.\d+$/.test(receipt.versions?.desktop ?? "")) {
    throw new Error("Installer receipt is missing the desktop version");
  }
}

export async function verifyInstallerReceipt({ receipt, receiptDirectory }) {
  assertReceiptProvenance(receipt);
  const installer = await verifyInstaller(receipt, receiptDirectory);
  return {
    commit: receipt.commit,
    sourceTree: receipt.sourceTree,
    installer,
    versions: receipt.versions ?? null,
  };
}

/**
 * Verify an installed tree against a published installer receipt. The receipt
 * is treated as untrusted input: every path is contained and every file is
 * checked by size and SHA-256 before the caller can use the installation.
 */
export async function verifyInstalledRelease({
  receipt,
  receiptDirectory,
  installDirectory,
}) {
  const packageIdentity = await verifyInstallerReceipt({
    receipt,
    receiptDirectory,
  });
  const installedFiles = await verifyInstalledFiles(receipt, installDirectory);
  return {
    ...packageIdentity,
    installedFiles,
  };
}

export async function assertInstallerFresh(installer, inputs) {
  const installerTime = (await fs.stat(installer)).mtimeMs;
  for (const input of inputs) {
    if ((await fs.stat(input)).mtimeMs > installerTime) {
      throw new Error(`Installer is older than input: ${path.basename(input)}`);
    }
  }
}

// Tauri 2.11 patches this unique bundle marker before NSIS compression and
// restores the original executable afterwards. Its final mtime and hash are
// therefore not the installed binary's identity. Bind both before bundling.
export function nsisExecutableIdentity(bytes) {
  const original = Buffer.from("__TAURI_BUNDLE_TYPE_VAR_UNK");
  const index = bytes.indexOf(original);
  if (index < 0 || bytes.indexOf(original, index + 1) >= 0) {
    throw new Error("Expected one Tauri bundle marker; review the toolchain");
  }
  const patched = Buffer.from(bytes);
  patched.set(Buffer.from("__TAURI_BUNDLE_TYPE_VAR_NSS"), index);
  return {
    size: patched.length,
    sha256: createHash("sha256").update(patched).digest("hex"),
  };
}

export function verifyEmbeddedFrontend(executable, html) {
  const entries = [
    ...html.matchAll(/\b(?:src|href)="\/(assets\/[^"?#]+\.(?:js|css))"/g),
  ].map((match) => match[1]);
  if (
    !entries.some((entry) => entry.endsWith(".js")) ||
    !entries.some((entry) => entry.endsWith(".css"))
  )
    throw new Error("Missing desktop frontend entries in dist/index.html");
  for (const entry of entries) {
    if (!executable.includes(entry))
      throw new Error(
        `Desktop executable does not contain current frontend entry: ${entry}`,
      );
  }
  return entries;
}

const installerHooksPath = "src-tauri/windows/installer-hooks.nsh";

export async function recordInstallerInputs(root) {
  // Tauri invokes this hook after it has built the release executable and just
  // before bundling. Refresh the desktop receipt here so a first build or a
  // source change is accepted only after the new executable is present.
  const release = path.join(root, "src-tauri/target/release");
  const exe = path.join(release, "kk-design.exe");
  const executable = await fs.readFile(exe);
  const frontendEntries = verifyEmbeddedFrontend(
    executable,
    await fs.readFile(path.join(root, "dist/index.html"), "utf8"),
  );
  writeDesktopReleaseReceipt(root);
  const releaseInspection = inspectDesktopRelease(root);
  if (releaseInspection.needsBuild)
    throw new Error("Desktop build is not aligned with current inputs");
  const inputs = {
    frontendEntries,
    createdAt: new Date().toISOString(),
    buildCommit: execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
    }).trim(),
    sourceTree: execFileSync("git", ["rev-parse", "HEAD^{tree}"], {
      cwd: root,
      encoding: "utf8",
    }).trim(),
    releaseInputSha256: releaseInspection.inputSha256,
    releaseExecutableSha256: releaseInspection.executableSha256,
    executable: await fileIdentity(exe),
    bundledExecutable: nsisExecutableIdentity(executable),
    mediaFiles: await mediaRuntimeFiles(root),
    installerConfig: await fileIdentity(
      path.join(root, "src-tauri/tauri.installer.conf.json"),
    ),
    installerHooks: await fileIdentity(path.join(root, installerHooksPath)),
    runtimeManifest: await fileIdentity(
      path.join(root, "src-tauri/agent-runtime/runtime-manifest.json"),
    ),
  };
  await fs.writeFile(
    path.join(release, "installer-inputs.json"),
    JSON.stringify(inputs, null, 2) + "\n",
  );
}

export async function writeInstallerReceipt({ root, installer, output }) {
  if (process.platform !== "win32" || process.arch !== "x64") {
    throw new Error("Installer receipts require Windows x64");
  }
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8" }).trimEnd();
  const sourceChanges = git(
    "status",
    "--porcelain",
    "--untracked-files=normal",
  );
  if (sourceChanges) {
    throw new Error(
      `Commit source changes before creating an installer receipt:\n${sourceChanges}`,
    );
  }
  const versions = JSON.parse(
    await fs.readFile(path.join(root, "config/platform-versions.json"), "utf8"),
  );
  const releaseInspection = inspectDesktopRelease(root);
  if (releaseInspection.needsBuild) {
    throw new Error(
      "Desktop executable is missing or older than source inputs",
    );
  }
  const exe = path.join(root, "src-tauri/target/release/kk-design.exe");
  const runtimeRoot = path.join(root, "src-tauri/agent-runtime");
  const runtimeManifestPath = path.join(runtimeRoot, "runtime-manifest.json");
  const runtimeManifest = JSON.parse(
    await fs.readFile(runtimeManifestPath, "utf8"),
  );
  if (runtimeManifest.platform !== "win32" || runtimeManifest.arch !== "x64") {
    throw new Error("Agent runtime does not match the installer platform");
  }
  await verifyInstalledFiles(
    { installedFiles: runtimeManifest.files },
    runtimeRoot,
  );
  const inputSnapshotPath = path.join(
    root,
    "src-tauri/target/release/installer-inputs.json",
  );
  const inputSnapshot = JSON.parse(
    await fs.readFile(inputSnapshotPath, "utf8"),
  );
  if (
    inputSnapshot.releaseInputSha256 !== releaseInspection.inputSha256 ||
    inputSnapshot.releaseExecutableSha256 !== releaseInspection.executableSha256
  ) {
    throw new Error(
      "Installer inputs do not match the current desktop release",
    );
  }
  await checkIdentity(exe, inputSnapshot.executable);
  await checkIdentity(
    path.join(root, "src-tauri/tauri.installer.conf.json"),
    inputSnapshot.installerConfig,
  );
  await checkIdentity(
    path.join(root, installerHooksPath),
    inputSnapshot.installerHooks,
  );
  await checkIdentity(runtimeManifestPath, inputSnapshot.runtimeManifest);
  if (
    JSON.stringify(await mediaRuntimeFiles(root)) !==
    JSON.stringify(inputSnapshot.mediaFiles)
  )
    throw Error(
      "Bundled media tools changed after installer input verification",
    );
  if (
    nsisExecutableIdentity(await fs.readFile(exe)).sha256 !==
    inputSnapshot.bundledExecutable.sha256
  )
    throw new Error(
      "Bundled executable identity does not match input snapshot",
    );
  await assertInstallerFresh(installer, [
    inputSnapshotPath,
    path.join(root, "src-tauri/tauri.installer.conf.json"),
    path.join(root, installerHooksPath),
    runtimeManifestPath,
    ...runtimeManifest.files.map((file) =>
      containedFile(runtimeRoot, file.path),
    ),
  ]);
  const installedFiles = [
    { path: "kk-design.exe", ...inputSnapshot.bundledExecutable },
    ...inputSnapshot.mediaFiles,
    {
      path: "agent-runtime/runtime-manifest.json",
      ...(await fileIdentity(runtimeManifestPath)),
    },
    ...runtimeManifest.files.map((file) => ({
      ...file,
      path: `agent-runtime/${file.path}`,
    })),
  ];
  const installerName = path.basename(installer);
  const receipt = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    commit: git("rev-parse", "HEAD"),
    sourceTree: git("rev-parse", "HEAD^{tree}"),
    buildInputs: inputSnapshot,
    versions,
    platform: "windows-x64",
    installer: { path: installerName, ...(await fileIdentity(installer)) },
    installerConfig: await fileIdentity(
      path.join(root, "src-tauri/tauri.installer.conf.json"),
    ),
    installedFiles,
    signing: "NOT VERIFIED; inspect Authenticode before formal distribution",
    acceptance: "Receipt is file identity only; see installer runtime evidence",
  };
  await fs.mkdir(output, { recursive: false });
  await fs.copyFile(installer, path.join(output, installerName));
  await fs.writeFile(
    path.join(output, "installer-receipt.json"),
    JSON.stringify(receipt, null, 2) + "\n",
  );
  await fs.writeFile(
    path.join(output, "SHA256SUMS.txt"),
    `${receipt.installer.sha256}  ${installerName}\n`,
  );
  await verifyInstaller(receipt, output);
  return receipt;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const [installer, output] = process.argv.slice(2);
  if (!installer || !output) {
    throw new Error(
      "Usage: installer-receipt.mjs <installer.exe> <new-output-dir>",
    );
  }
  const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../..",
  );
  const receipt = await writeInstallerReceipt({
    root,
    installer: path.resolve(installer),
    output: path.resolve(output),
  });
  console.log(
    `Installer receipt: ${receipt.commit.slice(0, 7)}, ${receipt.installedFiles.length} installed files`,
  );
}
