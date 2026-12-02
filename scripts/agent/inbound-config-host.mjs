import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  createInboundConfigEngine,
  createMemorySnapshotStore,
} from "../../src/features/mcp/mcpInboundConfigWriter.ts";
import {
  INBOUND_MCP_TARGETS,
  INBOUND_MCP_TOKEN_ENV,
  KK_STUDIO_SERVER_KEY,
  readJsonMember,
  readTomlMember,
} from "../../src/features/mcp/mcpInboundClientConfig.ts";

const maxConfigSize = 1024 * 1024;
const maxJournalSize = 6 * maxConfigSize;

function stat(file) {
  try {
    return lstatSync(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

function read(file, limit = maxConfigSize) {
  const info = stat(file);
  if (!info) return null;
  if (!info.isFile() || info.nlink !== 1 || info.size > limit)
    throw Error("CONFIG_FILE_UNSAFE");
  const bytes = readFileSync(file);
  if (bytes.length > limit) throw Error("CONFIG_FILE_UNSAFE");
  return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
    bytes,
  );
}

function replace(file, text) {
  if (text === null) {
    rmSync(file, { force: true });
    return;
  }
  const temp = path.join(path.dirname(file), ".kk-mcp-" + randomUUID());
  try {
    writeFileSync(temp, text, { mode: 0o600, flag: "wx", flush: true });
    renameSync(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

function location(root, relative, create = false) {
  if (!root) return null;
  let parent = root;
  const parts = relative.split("/");
  const file = parts.pop();
  for (const part of parts) {
    parent = path.join(parent, part);
    const info = stat(parent);
    if (info && !info.isDirectory()) throw Error("CONFIG_FILE_UNSAFE");
    if (!info && create) mkdirSync(parent, { mode: 0o700 });
  }
  return path.join(parent, file);
}

function root(directory) {
  if (!directory || !path.isAbsolute(directory))
    throw Error("CONFIG_ROOT_UNAVAILABLE");
  const resolved = realpathSync(directory);
  if (!lstatSync(resolved).isDirectory())
    throw Error("CONFIG_ROOT_UNAVAILABLE");
  return resolved;
}

function planPaths(homeDir, projectDir) {
  return INBOUND_MCP_TARGETS.map((target) => {
    const directory = target.scope === "project" ? projectDir : homeDir;
    return {
      target,
      directory,
      file: directory && path.resolve(directory, target.relativePath),
    };
  });
}

function member(text, target) {
  if (text === null) return null;
  if (target.format !== "toml")
    return readJsonMember(text, target.container, KK_STUDIO_SERVER_KEY);
  return (
    readTomlMember(text, KK_STUDIO_SERVER_KEY)
      ?.split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .join("\n") ?? null
  );
}

function endpoint(value) {
  if (typeof value !== "string" || value.length > 512)
    throw Error("CONFIG_ENDPOINT");
  let url;
  try {
    url = new URL(value);
  } catch {
    throw Error("CONFIG_ENDPOINT");
  }
  if (
    !["http:", "https:"].includes(url.protocol) ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.hash ||
    url.search
  )
    throw Error("CONFIG_ENDPOINT");
  if (
    /(?:sk-[a-z\d_-]{12,}|api[_-]?key|access[_-]?token|password)/i.test(
      decodeURIComponent(url.pathname),
    )
  )
    throw Error("CONFIG_ENDPOINT");
  return url.href;
}

function journal(stateDir, hexKey) {
  if (typeof hexKey !== "string" || !/^[0-9a-f]{64}$/i.test(hexKey))
    throw Error("CONFIG_VAULT_UNAVAILABLE");
  mkdirSync(stateDir, { mode: 0o700, recursive: true });
  const file = path.join(root(stateDir), "inbound-mcp.enc");
  const key = Buffer.from(hexKey, "hex");
  const format = "kk-inbound-mcp-v1";
  return {
    read() {
      const raw = read(file, maxJournalSize);
      if (!raw) return { owners: {}, undo: null };
      try {
        const [version, iv, tag, data] = raw.split(".");
        if (version !== format) throw Error();
        const cipher = createDecipheriv(
          "aes-256-gcm",
          key,
          Buffer.from(iv, "hex"),
        );
        cipher.setAAD(Buffer.from(format));
        cipher.setAuthTag(Buffer.from(tag, "hex"));
        return JSON.parse(
          Buffer.concat([
            cipher.update(Buffer.from(data, "base64")),
            cipher.final(),
          ]).toString("utf8"),
        );
      } catch {
        throw Error("CONFIG_JOURNAL_UNREADABLE");
      }
    },
    write(state) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(format));
      const encoded = Buffer.concat([
        cipher.update(JSON.stringify(state), "utf8"),
        cipher.final(),
      ]);
      const text = [
        format,
        iv.toString("hex"),
        cipher.getAuthTag().toString("hex"),
        encoded.toString("base64"),
      ].join(".");
      if (Buffer.byteLength(text) > maxJournalSize)
        throw Error("CONFIG_FILE_UNSAFE");
      replace(file, text);
    },
  };
}

function resolveJournal(store, state) {
  const pending = state.pending;
  if (!pending) return state;
  const file = location(root(pending.directory), pending.relativePath);
  const actual = read(file);
  if (actual !== pending.before && actual !== pending.after)
    throw Error("CONFIG_RECOVERY_CONFLICT");
  const resolved =
    actual === pending.after
      ? pending.next
      : { owners: state.owners, undo: state.undo };
  store.write(resolved);
  return resolved;
}

function commit(store, state, next, edit) {
  const { directory, relativePath, before, after } = edit;
  const file = location(root(directory), relativePath, after !== null);
  if (read(file) !== before) throw Error("CONFIG_EXTERNAL_CHANGE");
  store.write({ ...state, pending: { ...edit, next } });
  if (read(file) !== before) throw Error("CONFIG_EXTERNAL_CHANGE");
  replace(file, after);
  store.write(next);
  return next;
}

function inspect(paths, state, projectDir) {
  return {
    projectDir,
    undoAvailable: Boolean(state.undo),
    targets: paths.map(({ target, directory, file }) => {
      if (!file) return { id: target.id, status: "unavailable" };
      try {
        const actual = member(
          read(location(directory, target.relativePath)),
          target,
        );
        const owned = state.owners[file];
        const status = owned
          ? actual === owned.installedValue
            ? "on"
            : "changed"
          : actual === null
            ? "off"
            : "foreign";
        return { id: target.id, status };
      } catch {
        return { id: target.id, status: "error" };
      }
    }),
  };
}

function stage(paths, request, state, roots) {
  const { targetId, enabled, url, paired } = request;
  const selected = paths.find(({ target }) => target.id === targetId);
  if (!selected) throw Error("CONFIG_TARGET_UNKNOWN");
  const { target, directory, file } = selected;
  if (!file) throw Error("CONFIG_ROOT_UNAVAILABLE");
  const before = read(location(root(directory), target.relativePath));
  const actual = member(before, target);
  const previousOwner = state.owners[file] ?? null;
  if (previousOwner && actual !== previousOwner.installedValue)
    throw Error("CONFIG_EXTERNAL_CHANGE");
  if (!previousOwner && actual !== null) throw Error("CONFIG_FOREIGN_SERVER");
  if (enabled === Boolean(previousOwner) && !(enabled && paired === true))
    return null;

  let after = before;
  const port = {
    readText: () => after,
    writeText: (_file, text) => {
      after = text;
    },
    removeFile: () => {
      after = null;
    },
  };
  const snapshots = createMemorySnapshotStore(
    previousOwner
      ? { version: 1, createdAt: "", entries: [previousOwner] }
      : null,
  );
  const engine = createInboundConfigEngine(port, snapshots);
  if (enabled)
    engine.apply({
      roots,
      targetIds: paths
        .filter((item) => item.file === file)
        .map((item) => item.target.id),
      entry: {
        transport: "http",
        url: endpoint(url),
        ...(paired === true
          ? { bearerTokenEnvVar: INBOUND_MCP_TOKEN_ENV }
          : {}),
      },
    });
  else engine.uninstall();
  if (after === before) return null;
  if (after !== null && Buffer.byteLength(after) > maxConfigSize)
    throw Error("CONFIG_FILE_UNSAFE");
  const owner = engine.inspect()?.entries[0] ?? null;
  const owners = { ...state.owners };
  if (owner) owners[file] = { ...owner, before: null };
  else delete owners[file];
  const edit = { directory, relativePath: target.relativePath, before, after };
  return { edit, next: { owners, undo: { ...edit, file, previousOwner } } };
}

function undo(store, state) {
  const last = state.undo;
  if (!last) return state;
  const { directory, relativePath, before, after, previousOwner, file } = last;
  const current = read(location(root(directory), relativePath));
  if (current !== after) throw Error("CONFIG_EXTERNAL_CHANGE");
  const owners = { ...state.owners };
  if (previousOwner) owners[file] = previousOwner;
  else delete owners[file];
  return commit(
    store,
    state,
    { owners, undo: null },
    { directory, relativePath, before: current, after: before },
  );
}

const messages = {
  CONFIG_ENDPOINT:
    "请输入本机 MCP 服务的 HTTP 地址。地址中不能含凭据、查询参数或片段。",
  CONFIG_EXTERNAL_CHANGE:
    "配置已被其他程序修改，已保留现有内容。请先核对客户端文件。",
  CONFIG_RECOVERY_CONFLICT:
    "上一次写入中断，且文件已被其他程序修改。现有文件和撤销记录已保留。",
  CONFIG_FILE_UNSAFE:
    "配置文件不可安全读取或写入。请检查文件类型、大小与权限。",
  CONFIG_FOREIGN_SERVER: "已有同名 MCP 条目，当前应用保留现有配置。",
  CONFIG_ROOT_UNAVAILABLE: "配置目录不可用。请重新选择项目目录。",
  CONFIG_JOURNAL_UNREADABLE: "配置撤销记录无法读取，当前文件已保留。",
  CONFIG_VAULT_UNAVAILABLE: "系统凭据库不可用，当前文件已保留。",
};

export function runInboundConfig(options, request) {
  try {
    const homeDir = root(options.homeDir);
    const projectDir = options.projectDir ? root(options.projectDir) : null;
    const paths = planPaths(homeDir, projectDir);
    const store = journal(options.stateDir, options.key);
    let state = resolveJournal(store, store.read());
    if (request.action === "set" && typeof request.enabled === "boolean") {
      const change = stage(paths, request, state, { homeDir, projectDir });
      if (change) state = commit(store, state, change.next, change.edit);
    } else if (request.action === "undo") state = undo(store, state);
    else if (request.action !== "inspect") throw Error("CONFIG_REQUEST");
    return { ok: true, ...inspect(paths, state, projectDir) };
  } catch (error) {
    return {
      ok: false,
      error:
        messages[error.message] ||
        "配置操作失败。请检查客户端文件格式、目录权限和撤销状态。",
    };
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const { options, request } = JSON.parse(readFileSync(0, "utf8"));
    process.stdout.write(JSON.stringify(runInboundConfig(options, request)));
  } catch {
    process.stdout.write(
      JSON.stringify({ ok: false, error: "无法读取配置请求。" }),
    );
  }
}
