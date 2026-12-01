import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const platforms = ["desktop", "web", "mobile"];
const channels = new Set(["dev", "release"]);
const versionPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const root = fileURLToPath(new URL("..", import.meta.url));

function readText(projectRoot, relativePath) {
  return readFileSync(join(projectRoot, relativePath), "utf8");
}

function versionInRustFile(source, fileKind) {
  const pattern =
    fileKind === "manifest"
      ? /(^\[package\]\r?\nname = "kk-design"\r?\nversion = ")([^"]+)(")/m
      : /(^\[\[package\]\]\r?\nname = "kk-design"\r?\nversion = ")([^"]+)(")/m;
  const match = source.match(pattern);
  if (!match)
    throw new Error(`Cannot locate kk-design version in Cargo ${fileKind}`);
  return { pattern, version: match[2] };
}

function inputs(projectRoot) {
  const paths = {
    versions: "config/platform-versions.json",
    legacyVersion: "VERSION",
    package: "package.json",
    lock: "package-lock.json",
    cargo: "src-tauri/Cargo.toml",
    cargoLock: "src-tauri/Cargo.lock",
    tauri: "src-tauri/tauri.conf.json",
  };
  const mobilePaths = {
    mobilePackage: "mobile/package.json",
    mobileLock: "mobile/package-lock.json",
    mobileApp: "mobile/app.json",
  };
  if (
    Object.values(mobilePaths).some((path) =>
      existsSync(join(projectRoot, path)),
    )
  )
    Object.assign(paths, mobilePaths);
  const texts = Object.fromEntries(
    Object.entries(paths).map(([key, path]) => [
      key,
      readText(projectRoot, path),
    ]),
  );
  return {
    paths,
    texts,
    versions: JSON.parse(texts.versions),
    legacyVersion: texts.legacyVersion.trim(),
    package: JSON.parse(texts.package),
    lock: JSON.parse(texts.lock),
    tauri: JSON.parse(texts.tauri),
    cargo: versionInRustFile(texts.cargo, "manifest"),
    cargoLock: versionInRustFile(texts.cargoLock, "lock"),
    mobile:
      texts.mobilePackage === undefined
        ? null
        : {
            package: JSON.parse(texts.mobilePackage),
            lock: JSON.parse(texts.mobileLock),
            app: JSON.parse(texts.mobileApp),
          },
  };
}

function validateChannelMetadata(versions, errors) {
  if (versions.channel === undefined && versions.released === undefined) return;
  if (!channels.has(versions.channel)) {
    errors.push(
      `config/platform-versions.json: invalid channel ${String(versions.channel)} (expected dev or release)`,
    );
    return;
  }
  const released = versions.released;
  if (!released || typeof released !== "object" || Array.isArray(released)) {
    errors.push("config/platform-versions.json: missing released version map");
    return;
  }
  for (const platform of platforms) {
    const base = released[platform] ?? "";
    if (!versionPattern.test(base)) {
      errors.push(
        `config/platform-versions.json: invalid released.${platform} version`,
      );
      continue;
    }
    const expected =
      versions.channel === "release" ? base : nextVersion(base, "patch");
    if (versions[platform] !== expected) {
      errors.push(
        `config/platform-versions.json: ${versions.channel} ${platform} ${versions[platform]} must equal ${expected} (from released ${base})`,
      );
    }
  }
}

function errorsFor(data) {
  const errors = [];
  if (data.versions.schemaVersion !== 1)
    errors.push("config/platform-versions.json: unsupported schemaVersion");
  for (const platform of platforms) {
    if (!versionPattern.test(data.versions[platform] ?? "")) {
      errors.push(`config/platform-versions.json: invalid ${platform} version`);
    }
  }
  validateChannelMetadata(data.versions, errors);
  const expectedWeb = data.versions.web;
  const expectedDesktop = data.versions.desktop;
  for (const [file, actual, expected] of [
    ["VERSION (Web compatibility)", data.legacyVersion, expectedWeb],
    ["package.json", data.package.version, expectedWeb],
    ["package-lock.json", data.lock.version, expectedWeb],
    [
      "package-lock.json root package",
      data.lock.packages?.[""]?.version,
      expectedWeb,
    ],
    ["src-tauri/Cargo.toml", data.cargo.version, expectedDesktop],
    ["src-tauri/Cargo.lock", data.cargoLock.version, expectedDesktop],
    ["src-tauri/tauri.conf.json", data.tauri.version, expectedDesktop],
    ...(data.mobile
      ? [
          [
            "mobile/package.json",
            data.mobile.package?.version,
            data.versions.mobile,
          ],
          [
            "mobile/package-lock.json",
            data.mobile.lock?.version,
            data.versions.mobile,
          ],
          [
            "mobile/package-lock.json root package",
            data.mobile.lock?.packages?.[""]?.version,
            data.versions.mobile,
          ],
          [
            "mobile/app.json expo",
            data.mobile.app?.expo?.version,
            data.versions.mobile,
          ],
        ]
      : []),
  ]) {
    if (actual !== expected)
      errors.push(`${file}: ${actual ?? "missing"} differs from ${expected}`);
  }
  return errors;
}

export function checkVersions(projectRoot = root) {
  return errorsFor(inputs(projectRoot));
}

export function nextVersion(version, kind = "patch") {
  const match = version.match(versionPattern);
  if (!match) throw new Error(`Invalid version: ${version}`);
  const [major, minor, patch] = match.slice(1).map(Number);
  if (![major, minor, patch].every(Number.isSafeInteger))
    throw new Error(`Invalid version: ${version}`);
  if (kind === "patch") return `${major}.${minor}.${patch + 1}`;
  if (kind === "minor") return `${major}.${minor + 1}.0`;
  if (kind === "major") return `${major + 1}.0.0`;
  throw new Error(`Invalid version kind: ${kind}`);
}

function writeMirrors(projectRoot, data, selectedPlatforms) {
  const updates = new Map();
  updates.set(
    data.paths.versions,
    JSON.stringify(data.versions, null, 2) + "\n",
  );
  if (selectedPlatforms.includes("web")) {
    data.legacyVersion = `${data.versions.web}\n`;
    data.package.version = data.versions.web;
    data.lock.version = data.versions.web;
    data.lock.packages[""].version = data.versions.web;
    updates.set(data.paths.legacyVersion, data.legacyVersion);
    updates.set(
      data.paths.package,
      JSON.stringify(data.package, null, 2) + "\n",
    );
    updates.set(data.paths.lock, JSON.stringify(data.lock, null, 2) + "\n");
  }
  if (selectedPlatforms.includes("desktop")) {
    data.tauri.version = data.versions.desktop;
    updates.set(data.paths.tauri, JSON.stringify(data.tauri, null, 2) + "\n");
    updates.set(
      data.paths.cargo,
      data.texts.cargo.replace(
        data.cargo.pattern,
        (_, start, _old, end) => `${start}${data.versions.desktop}${end}`,
      ),
    );
    updates.set(
      data.paths.cargoLock,
      data.texts.cargoLock.replace(
        data.cargoLock.pattern,
        (_, start, _old, end) => `${start}${data.versions.desktop}${end}`,
      ),
    );
  }
  if (selectedPlatforms.includes("mobile") && data.mobile) {
    data.mobile.package.version = data.versions.mobile;
    data.mobile.lock.version = data.versions.mobile;
    data.mobile.lock.packages[""].version = data.versions.mobile;
    data.mobile.app.expo.version = data.versions.mobile;
    for (const [key, content] of [
      ["mobilePackage", data.mobile.package],
      ["mobileLock", data.mobile.lock],
      ["mobileApp", data.mobile.app],
    ])
      updates.set(data.paths[key], JSON.stringify(content, null, 2) + "\n");
  }
  for (const [filePath, content] of updates)
    writeFileSync(join(projectRoot, filePath), content);
}

function assertValidInputs(projectRoot) {
  const data = inputs(projectRoot);
  const errors = errorsFor(data);
  if (errors.length > 0)
    throw new Error(`Inconsistent platform versions:\n${errors.join("\n")}`);
  return data;
}

export function syncVersions(projectRoot = root) {
  const data = inputs(projectRoot);
  const baseErrors = [];
  if (data.versions.schemaVersion !== 1)
    baseErrors.push("config/platform-versions.json: unsupported schemaVersion");
  for (const platform of platforms) {
    if (!versionPattern.test(data.versions[platform] ?? "")) {
      baseErrors.push(
        `config/platform-versions.json: invalid ${platform} version`,
      );
    }
  }
  validateChannelMetadata(data.versions, baseErrors);
  if (baseErrors.length > 0)
    throw new Error(`Invalid platform versions:\n${baseErrors.join("\n")}`);
  writeMirrors(projectRoot, data, platforms);
  return Object.fromEntries(
    platforms.map((platform) => [platform, data.versions[platform]]),
  );
}

export function promoteRelease(projectRoot = root) {
  const data = assertValidInputs(projectRoot);
  if (data.versions.channel !== "dev") {
    throw new Error(
      `promoteRelease requires channel "dev", found "${String(data.versions.channel)}"`,
    );
  }
  data.versions.channel = "release";
  data.versions.released = Object.fromEntries(
    platforms.map((platform) => [platform, data.versions[platform]]),
  );
  writeMirrors(projectRoot, data, platforms);
  return {
    channel: data.versions.channel,
    released: data.versions.released,
    ...Object.fromEntries(
      platforms.map((platform) => [platform, data.versions[platform]]),
    ),
  };
}

export function startDevCycle(
  projectRoot = root,
  selectedPlatforms = platforms,
  kind = "patch",
) {
  if (kind !== "patch") {
    throw new Error(
      `startDevCycle requires kind "patch" under single-step dev track, got "${kind}"`,
    );
  }
  const data = assertValidInputs(projectRoot);
  if (data.versions.channel !== "release") {
    throw new Error(
      `startDevCycle requires channel "release", found "${String(data.versions.channel)}"`,
    );
  }
  data.versions.channel = "dev";
  for (const platform of selectedPlatforms) {
    const base = data.versions.released?.[platform] ?? data.versions[platform];
    data.versions[platform] = nextVersion(base, "patch");
  }
  writeMirrors(projectRoot, data, selectedPlatforms);
  return {
    channel: data.versions.channel,
    released: data.versions.released,
    ...Object.fromEntries(
      platforms.map((platform) => [platform, data.versions[platform]]),
    ),
  };
}

export function bumpVersions(projectRoot, selectedPlatforms, kind = "patch") {
  if (
    !Array.isArray(selectedPlatforms) ||
    selectedPlatforms.length === 0 ||
    selectedPlatforms.some((platform) => !platforms.includes(platform)) ||
    new Set(selectedPlatforms).size !== selectedPlatforms.length
  ) {
    throw new Error(
      "Invalid platform selection: choose unique desktop, web, or mobile values",
    );
  }
  if (!["patch", "minor", "major"].includes(kind))
    throw new Error(`Invalid version kind: ${kind}`);
  const data = assertValidInputs(projectRoot);
  if (
    data.versions.channel !== undefined ||
    data.versions.released !== undefined
  ) {
    throw new Error(
      "Direct bump is disabled under dev/release track; use promoteRelease or startDevCycle instead.",
    );
  }
  for (const platform of selectedPlatforms)
    data.versions[platform] = nextVersion(data.versions[platform], kind);
  writeMirrors(projectRoot, data, selectedPlatforms);
  return Object.fromEntries(
    platforms.map((platform) => [platform, data.versions[platform]]),
  );
}

function handleCli(argv) {
  const [command, ...args] = argv;
  if (command === "check" && args.length === 0) {
    const errors = checkVersions();
    if (errors.length) throw new Error(errors.join("\n"));
    process.stdout.write("Platform versions are consistent.\n");
    return;
  }
  if (command === "sync" && args.length === 0) {
    process.stdout.write(JSON.stringify(syncVersions(root)) + "\n");
    return;
  }
  if (command === "release" && args.length === 0) {
    process.stdout.write(JSON.stringify(promoteRelease(root)) + "\n");
    return;
  }
  if (command === "dev" && args.length === 0) {
    process.stdout.write(JSON.stringify(startDevCycle(root)) + "\n");
    return;
  }
  if (command === "bump") {
    let selected;
    let kind = "patch";
    for (let index = 0; index < args.length; index += 2) {
      const option = args[index];
      const value = args[index + 1];
      if (!value) throw new Error(`Missing value for ${option}`);
      if (option === "--platform") selected = value.split(",");
      else if (option === "--kind") kind = value;
      else throw new Error(`Unknown option: ${option}`);
    }
    process.stdout.write(
      JSON.stringify(bumpVersions(root, selected, kind)) + "\n",
    );
    return;
  }
  throw new Error(
    "Usage: node scripts/platform-versions.mjs check | sync | release | dev | bump --platform desktop,web,mobile [--kind patch|minor|major]",
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    handleCli(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
