import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import {
  INBOUND_MCP_TARGETS,
  INBOUND_MCP_UNVERIFIED,
  KK_STUDIO_SERVER_KEY,
  inboundMcpEntrySchema,
  joinInboundPath,
  readJsonMember,
  readTomlMember,
  removeJsonMember,
  renderInboundEntry,
  upsertJsonMember,
} from "../../src/features/mcp/mcpInboundClientConfig.ts";
import {
  createFileSnapshotStore,
  createInboundConfigEngine,
  createMemorySnapshotStore,
  listInboundTargets,
  type McpInboundConfigPort,
} from "../../src/features/mcp/mcpInboundConfigWriter.ts";

/** 临时目录夹具：所有读写都在 mkdtemp 目录内，绝不触碰 %USERPROFILE%。 */
function tempPort(t: { after(fn: () => void): void }) {
  const root = mkdtempSync(join(tmpdir(), "kk-onboard-mcp-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const port: McpInboundConfigPort = {
    readText(path) {
      try {
        return readFileSync(path, "utf8");
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
        throw error;
      }
    },
    writeText(path, text) {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text, "utf8");
    },
    removeFile(path) {
      if (existsSync(path)) rmSync(path, { force: true });
    },
  };
  const roots = {
    homeDir: join(root, "home"),
    projectDir: join(root, "project"),
  };
  const snapshotPath = join(root, "state", "inbound-snapshot.json");
  return { root, port, roots, snapshotPath };
}

/** joinInboundPath 统一输出正斜杠；比较前把 Windows 夹具路径规范化。 */
const normalize = (value: string) => value.replace(/\\/g, "/");

/** 与实现同源的 JSONC 剥离：跳过字符串/注释/尾逗号后再严格解析。 */
function parseJsonc(text: string): unknown {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length) {
        if (text[j] === "\\") {
          j += 2;
          continue;
        }
        if (text[j] === '"') {
          j += 1;
          break;
        }
        j += 1;
      }
      out += text.slice(i, j);
      i = j;
      continue;
    }
    if (ch === "/" && text[i + 1] === "/") {
      const nl = text.indexOf("\n", i);
      i = nl === -1 ? text.length : nl;
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j += 1;
      if (text[j] === "}" || text[j] === "]") {
        i += 1;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return JSON.parse(out);
}

const httpEntry = {
  transport: "http",
  url: "http://127.0.0.1:1421/mcp",
  headers: { "X-KK-Client": "onboarding" },
};

test("已核实目标清单只含三家 user/project 作用域，未核实项显式留痕", () => {
  assert.equal(INBOUND_MCP_TARGETS.length, 6);
  assert.deepEqual(
    [...new Set(INBOUND_MCP_TARGETS.map((target) => target.client))].sort(),
    ["claude-code", "codebuddy-enterprise", "codex-cli"],
  );
  assert.equal(listInboundTargets(), INBOUND_MCP_TARGETS);
  assert.equal(INBOUND_MCP_UNVERIFIED.length >= 4, true);
  assert.equal(
    INBOUND_MCP_UNVERIFIED.some((line) => line.includes("workbuddy-desktop")),
    true,
  );
  for (const target of INBOUND_MCP_TARGETS) {
    assert.equal(target.relativePath.startsWith("/"), false);
    assert.equal(target.relativePath.includes("USERPROFILE"), false);
    assert.equal(target.relativePath.includes("~"), false);
  }
  // Claude Code 有 url 必须显式 type；Codex 官方只列 STDIO 与 Streamable HTTP。
  assert.equal(
    renderInboundEntry(
      INBOUND_MCP_TARGETS[0],
      inboundMcpEntrySchema.parse(httpEntry),
    ).includes('"type":"http"'),
    true,
  );
  assert.throws(() =>
    renderInboundEntry(
      INBOUND_MCP_TARGETS[4],
      inboundMcpEntrySchema.parse({
        transport: "sse",
        url: "https://mcp.example.com/sse",
      }),
    ),
  );
});

test("路径拼接只依赖注入根目录，不展开真实 home", () => {
  assert.equal(
    joinInboundPath("D:/tmp/kk", ".claude.json"),
    "D:/tmp/kk/.claude.json",
  );
  assert.equal(
    joinInboundPath("D:/tmp/kk/", ".codex/config.toml"),
    "D:/tmp/kk/.codex/config.toml",
  );
});

test("inboundMcpEntrySchema：字段白名单、传输互斥与凭据拒绝", () => {
  assert.equal(
    inboundMcpEntrySchema.parse(httpEntry).serverKey,
    KK_STUDIO_SERVER_KEY,
  );
  assert.equal(
    inboundMcpEntrySchema.safeParse({ transport: "http" }).success,
    false,
  );
  assert.equal(
    inboundMcpEntrySchema.safeParse({
      transport: "stdio",
      command: "npx",
      url: "https://mcp.example.com/mcp",
    }).success,
    false,
  );
  assert.equal(
    inboundMcpEntrySchema.safeParse({
      transport: "stdio",
      command: "bash -c 'id'",
    }).success,
    false,
  );
  for (const secret of [
    {
      transport: "http",
      url: "https://mcp.example.com/mcp",
      headers: { Authorization: "Bearer abcdefghijklmnopqrstuvwxyz" },
    },
    {
      transport: "http",
      url: "https://mcp.example.com/mcp",
      headers: { API_KEY: "x" },
    },
    {
      transport: "stdio",
      command: "npx",
      env: { TOKEN: "sk-abcdefghijklmnop" },
    },
    { transport: "stdio", command: "npx", env: { SECRET: "anything" } },
    { transport: "http", url: "https://10.0.0.1/mcp" },
    { transport: "http", url: "ftp://mcp.example.com/mcp" },
    { transport: "websocket", url: "https://mcp.example.com/mcp" },
  ])
    assert.equal(
      inboundMcpEntrySchema.safeParse(secret).success,
      false,
      JSON.stringify(secret),
    );
  assert.equal(
    inboundMcpEntrySchema.safeParse({
      transport: "stdio",
      command: "npx",
      args: ["-y", "@kk/mcp"],
      env: { REGION: "cn-north" },
    }).success,
    true,
  );
});

test("JSON 定点 upsert：保留注释、尾逗号、其它 server 与格式字节", () => {
  const original = `{
  // 用户自己的备注
  "mcpServers": {
    "stripe": {
      "type": "http",
      "url": "https://mcp.stripe.com",
    },
  },
  "otherTopLevel": true,
}
`;
  const rendered = '{"type":"http","url":"http://127.0.0.1:1421/mcp"}';
  const result = upsertJsonMember(
    original,
    "mcpServers",
    KK_STUDIO_SERVER_KEY,
    rendered,
  );
  assert.equal(result.existingValue, null);
  assert.match(result.text, /\/\/ 用户自己的备注/);
  assert.match(result.text, /"stripe"/);
  assert.match(result.text, /"otherTopLevel": true/);
  assert.match(result.text, /"kk-studio":/);
  // 原有字节片段完全保留
  assert.equal(result.text.includes(`    "stripe": {`), true);
  assert.equal(
    readJsonMember(result.text, "mcpServers", "stripe"),
    '{"type":"http","url":"https://mcp.stripe.com"}',
  );
  assert.equal(
    readJsonMember(result.text, "mcpServers", KK_STUDIO_SERVER_KEY),
    rendered,
  );
});

test("容器不存在时创建 mcpServers，且不破坏其它顶层字段", () => {
  const result = upsertJsonMember(
    '{ "theme": "dark" }\n',
    "mcpServers",
    KK_STUDIO_SERVER_KEY,
    '{"type":"stdio","command":"npx"}',
  );
  assert.equal(result.existingValue, null);
  assert.match(result.text, /"theme": "dark"/);
  assert.equal(
    readJsonMember(result.text, "mcpServers", KK_STUDIO_SERVER_KEY),
    '{"type":"stdio","command":"npx"}',
  );
});

test("向空 JSON 写入首条 MCP 配置时保持严格 JSON", () => {
  const rendered = '{"type":"http","url":"http://127.0.0.1:1421/mcp"}';
  for (const source of ["{}", '{ "mcpServers": {} }']) {
    const written = upsertJsonMember(
      source,
      "mcpServers",
      KK_STUDIO_SERVER_KEY,
      rendered,
    );
    assert.deepEqual(JSON.parse(written.text).mcpServers, {
      [KK_STUDIO_SERVER_KEY]: JSON.parse(rendered),
    });
  }
});

test("引擎：Claude Code user 首次创建 + 幂等重跑字节不变 + 写前快照", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  const snapshots = createFileSnapshotStore(port, snapshotPath);
  const engine = createInboundConfigEngine(
    port,
    snapshots,
    () => "2026-11-12T00:00:00.000Z",
  );
  const request = { entry: httpEntry, targetIds: ["claude-code-user"], roots };
  const first = engine.apply(request);
  assert.equal(first.results[0].status, "created");
  const path = first.results[0].path;
  assert.equal(path.startsWith(normalize(roots.homeDir!)), true);
  const afterFirst = port.readText(path);
  assert.doesNotThrow(() => JSON.parse(afterFirst!));
  assert.equal(
    readJsonMember(afterFirst!, "mcpServers", KK_STUDIO_SERVER_KEY),
    renderInboundEntry(INBOUND_MCP_TARGETS[0], first.entry),
  );
  const snapshotFile = port.readText(snapshotPath);
  assert.equal(snapshotFile !== null, true);
  assert.equal(JSON.parse(snapshotFile!).entries[0].before, null);

  const second = engine.apply(request);
  assert.equal(second.results[0].status, "unchanged");
  assert.equal(port.readText(path), afterFirst, "幂等重跑不得改变文件字节");
});

test("引擎：逐客户端格式适配（JSON / JSONC / TOML）", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  const result = engine.apply({
    entry: httpEntry,
    targetIds: INBOUND_MCP_TARGETS.map((target) => target.id),
    roots,
  });
  assert.equal(result.results.length, INBOUND_MCP_TARGETS.length);
  assert.equal(
    result.results.every((item) => item.status === "created"),
    true,
  );

  const byPath = new Map(result.results.map((item) => [item.path, item]));
  // Claude Code project 与 CodeBuddy project 共用 .mcp.json：字段兼容，仅写一次。
  assert.equal(byPath.size, 5);
  const claudeUser = port.readText(join(roots.homeDir!, ".claude.json"))!;
  assert.match(claudeUser, /"type":"http"/);
  assert.match(claudeUser, /"mcpServers"/);
  const codebuddyUser = port.readText(
    join(roots.homeDir!, ".codebuddy/.mcp.json"),
  )!;
  assert.match(codebuddyUser, /"type":"http"/);
  const codexUser = port.readText(join(roots.homeDir!, ".codex/config.toml"))!;
  assert.match(codexUser, /\[mcp_servers\.kk-studio\]/);
  assert.match(codexUser, /url = "http:\/\/127\.0\.0\.1:1421\/mcp"/);
  assert.match(codexUser, /http_headers = \{/);
  assert.equal(
    readTomlMember(codexUser, KK_STUDIO_SERVER_KEY)?.includes("url ="),
    true,
  );
  const projectMcp = port.readText(join(roots.projectDir!, ".mcp.json"))!;
  assert.equal(
    readJsonMember(projectMcp, "mcpServers", KK_STUDIO_SERVER_KEY) !== null,
    true,
  );
});

test("引擎：绝不覆盖用户既有 server；同名冲突明确报错且文件字节不变", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  mkdirSync(roots.homeDir!, { recursive: true });
  const path = join(roots.homeDir!, ".claude.json");
  const original = `{
  "mcpServers": {
    "kk-studio": { "type": "stdio", "command": "my-own-server" }
  },
  "userSetting": 42
}
`;
  writeFileSync(path, original, "utf8");
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  assert.throws(
    () =>
      engine.apply({
        entry: httpEntry,
        targetIds: ["claude-code-user"],
        roots,
      }),
    /INBOUND_EXISTING_SERVER_CONFLICT/,
  );
  assert.equal(port.readText(path), original, "冲突后文件字节必须与写入前一致");
});

test("引擎：保留用户既有 server 并只增改 KK Studio 条目", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  mkdirSync(roots.homeDir!, { recursive: true });
  const path = join(roots.homeDir!, ".claude.json");
  const original = `{
  "mcpServers": {
    "stripe": { "type": "http", "url": "https://mcp.stripe.com" }
  },
  "projects": { "/work": { "enabled": true } }
}
`;
  writeFileSync(path, original, "utf8");
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  const result = engine.apply({
    entry: httpEntry,
    targetIds: ["claude-code-user"],
    roots,
  });
  assert.equal(result.results[0].status, "created");
  const text = port.readText(path)!;
  assert.match(text, /"stripe"/);
  assert.match(text, /"projects"/);
  assert.equal(
    readJsonMember(text, "mcpServers", "stripe"),
    '{"type":"http","url":"https://mcp.stripe.com"}',
  );
  assert.equal(
    readJsonMember(text, "mcpServers", KK_STUDIO_SERVER_KEY) !== null,
    true,
  );
  // 后续允许更新自己写的条目（不视为用户既有配置）
  const updated = engine.apply({
    entry: { ...httpEntry, url: "http://127.0.0.1:1422/mcp" },
    targetIds: ["claude-code-user"],
    roots,
  });
  assert.equal(updated.results[0].status, "updated");
  assert.match(port.readText(path)!, /1422\/mcp/);
  assert.match(port.readText(path)!, /"stripe"/);
});

test("引擎：一键还原按快照恢复字节，含原本不存在则删除", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  mkdirSync(roots.homeDir!, { recursive: true });
  const existing = join(roots.homeDir!, ".claude.json");
  const original =
    '{\r\n  "mcpServers": {\r\n    "stripe": { "type": "http", "url": "https://mcp.stripe.com" }\r\n  }\r\n}\r\n';
  writeFileSync(existing, original, "utf8");
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  engine.apply({
    entry: httpEntry,
    targetIds: ["claude-code-user", "codex-cli-user"],
    roots,
  });
  const codexPath = join(roots.homeDir!, ".codex/config.toml");
  assert.equal(port.readText(codexPath) !== null, true);
  assert.notEqual(port.readText(existing), original);

  const restored = engine.restore();
  assert.deepEqual(restored.restored, [normalize(existing)]);
  assert.deepEqual(restored.removed, [normalize(codexPath)]);
  assert.equal(
    port.readText(existing),
    original,
    "还原后必须与写入前字节完全一致",
  );
  assert.equal(port.readText(codexPath), null, "原本不存在的目标须被删除");
  assert.equal(port.readText(snapshotPath), null, "快照须清理");
  assert.equal(engine.inspect(), null);
});

test("引擎：卸载只移除 KK Studio 条目，保留用户既有与后续新增配置", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  mkdirSync(roots.homeDir!, { recursive: true });
  const path = join(roots.homeDir!, ".claude.json");
  writeFileSync(
    path,
    '{ "mcpServers": { "stripe": { "type": "http", "url": "https://mcp.stripe.com" } } }\n',
    "utf8",
  );
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  engine.apply({ entry: httpEntry, targetIds: ["claude-code-user"], roots });
  // 模拟用户后续新增自己的 server
  const withLater = port
    .readText(path)!
    .replace(
      '"stripe":',
      '"later": { "type": "stdio", "command": "npx" },\n    "stripe":',
    );
  port.writeText(path, withLater);

  const result = engine.uninstall();
  assert.deepEqual(result.restored, [normalize(path)]);
  const final = port.readText(path)!;
  assert.equal(readJsonMember(final, "mcpServers", KK_STUDIO_SERVER_KEY), null);
  assert.equal(readJsonMember(final, "mcpServers", "stripe") !== null, true);
  assert.equal(readJsonMember(final, "mcpServers", "later") !== null, true);
});

test("引擎：失败可回滚（写入抛错后所有目标恢复写前状态）", (t) => {
  const { port, roots } = tempPort(t);
  mkdirSync(roots.homeDir!, { recursive: true });
  const firstPath = join(roots.homeDir!, ".claude.json");
  const original = '{ "mcpServers": {} }\n';
  writeFileSync(firstPath, original, "utf8");
  let calls = 0;
  const failingPort: McpInboundConfigPort = {
    ...port,
    writeText(path, text) {
      calls += 1;
      if (calls === 2) throw new Error("EIO simulated");
      port.writeText(path, text);
    },
  };
  const engine = createInboundConfigEngine(
    failingPort,
    createMemorySnapshotStore(),
  );
  assert.throws(
    () =>
      engine.apply({
        entry: httpEntry,
        targetIds: ["claude-code-user", "codebuddy-enterprise-user"],
        roots,
      }),
    /EIO simulated/,
  );
  assert.equal(failingPort.readText(firstPath), original, "已写目标须回滚");
  assert.equal(
    failingPort.readText(join(roots.homeDir!, ".codebuddy/.mcp.json")),
    null,
  );
  assert.equal(engine.inspect(), null, "失败不得留下已安装快照");
});

test("引擎：拒绝未知/未核实客户端、缺失根目录与共用路径字段冲突", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  for (const id of [
    "workbuddy-desktop",
    "cherry-studio",
    "chatgpt-web",
    "unknown",
  ])
    assert.throws(
      () => engine.apply({ entry: httpEntry, targetIds: [id], roots }),
      /INBOUND_TARGET_UNVERIFIED/,
    );
  assert.throws(
    () => engine.apply({ entry: httpEntry, targetIds: [], roots }),
    /INBOUND_TARGET_EMPTY/,
  );
  assert.throws(
    () =>
      engine.apply({
        entry: httpEntry,
        targetIds: ["claude-code-user", "claude-code-user"],
        roots,
      }),
    /INBOUND_TARGET_DUPLICATE/,
  );
  assert.throws(
    () =>
      engine.apply({
        entry: httpEntry,
        targetIds: ["claude-code-user"],
        roots: {},
      }),
    /INBOUND_ROOT_MISSING/,
  );
  // timeout 是 Claude Code 已核实字段，共用 .mcp.json 时与 CodeBuddy 渲染不同 -> 明确冲突
  assert.throws(
    () =>
      engine.apply({
        entry: { ...httpEntry, timeout: 5000 },
        targetIds: ["claude-code-project", "codebuddy-enterprise-project"],
        roots,
      }),
    /INBOUND_TARGET_CONFLICT/,
  );
  assert.equal(port.readText(join(roots.projectDir!, ".mcp.json")), null);
});

test("引擎：stdio 条目写入三家格式且 env/args 不落密钥", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  const entry = {
    transport: "stdio",
    command: "npx",
    args: ["-y", "@kk/mcp-server"],
    env: { REGION: "cn-north" },
  };
  const result = engine.apply({
    entry,
    targetIds: [
      "claude-code-user",
      "codebuddy-enterprise-user",
      "codex-cli-user",
    ],
    roots,
  });
  assert.equal(
    result.results.every((item) => item.status === "created"),
    true,
  );
  const codex = port.readText(join(roots.homeDir!, ".codex/config.toml"))!;
  assert.match(codex, /command = "npx"/);
  assert.match(codex, /args = \["-y", "@kk\/mcp-server"\]/);
  assert.match(codex, /env = \{ REGION = "cn-north" \}/);
  const claude = port.readText(join(roots.homeDir!, ".claude.json"))!;
  assert.match(claude, /"type":"stdio"/);
  assert.match(claude, /"env":\{"REGION":"cn-north"\}/);
  const restored = engine.restore();
  assert.equal(restored.removed.length, 3);
});

test("快照存储：损坏快照拒绝加载，内存与文件实现等价", (t) => {
  const { port, snapshotPath } = tempPort(t);
  port.writeText(snapshotPath, '{"version":2,"entries":[]}');
  assert.throws(
    () => createFileSnapshotStore(port, snapshotPath).load(),
    /INBOUND_SNAPSHOT_INVALID/,
  );
  const memory = createMemorySnapshotStore();
  assert.equal(memory.load(), null);
  memory.save({ version: 1, createdAt: "x", entries: [] });
  assert.equal(memory.load()!.version, 1);
  memory.clear();
  assert.equal(memory.load(), null);
});

test("回归 P1：removeJsonMember 删除末位成员后仍是合法严格 JSON", () => {
  // Antigravity REVIEW_FAIL 场景：目标键是 mcpServers 的最后一个成员，
  // 前方已有其它 server；删除后不得残留前驱逗号。
  const cases: Array<{ label: string; input: string }> = [
    {
      label: "单行末位成员",
      input:
        '{"mcpServers":{"other":{"type":"stdio","command":"npx"},"kk-studio":{"type":"http","url":"https://mcp.example.com/mcp"}}}',
    },
    {
      label: "多行末位成员带缩进与尾换行",
      input: `{
  "mcpServers": {
    "other": { "type": "stdio", "command": "npx" },
    "kk-studio": { "type": "http", "url": "https://mcp.example.com/mcp" }
  },
  "otherTopLevel": true
}
`,
    },
    {
      label: "多个既有 server 且目标在末位",
      input: `{
  "mcpServers": {
    "a": { "type": "stdio", "command": "npx" },
    "b": { "type": "stdio", "command": "uvx" },
    "kk-studio": { "type": "http", "url": "https://mcp.example.com/mcp" }
  }
}
`,
    },
    {
      label: "目标为唯一成员",
      input:
        '{"mcpServers":{"kk-studio":{"type":"http","url":"https://mcp.example.com/mcp"}}}',
    },
    {
      label: "目标为中间成员（回归保护：后继逗号路径）",
      input:
        '{"mcpServers":{"kk-studio":{"type":"http","url":"https://mcp.example.com/mcp"},"other":{"type":"stdio","command":"npx"}}}',
    },
  ];
  for (const { label, input } of cases) {
    const output = removeJsonMember(input, "mcpServers", KK_STUDIO_SERVER_KEY);
    assert.doesNotThrow(
      () => JSON.parse(output),
      `${label}: 严格 JSON 解析失败 -> ${output}`,
    );
    const parsed = JSON.parse(output) as {
      mcpServers: Record<string, unknown>;
    };
    assert.equal(
      "kk-studio" in parsed.mcpServers,
      false,
      `${label}: 目标条目未移除`,
    );
    assert.equal(
      readJsonMember(output, "mcpServers", KK_STUDIO_SERVER_KEY),
      null,
      label,
    );
  }
});

test("回归 P1：末位成员移除保留其它 server 与顶层字段字节", () => {
  const input = `{
  // 用户备注
  "mcpServers": {
    "stripe": { "type": "http", "url": "https://mcp.stripe.com" },
    "kk-studio": { "type": "http", "url": "https://mcp.example.com/mcp" }
  },
  "theme": "dark"
}
`;
  const output = removeJsonMember(input, "mcpServers", KK_STUDIO_SERVER_KEY);
  assert.doesNotThrow(() => parseJsonc(output), `JSONC 解析失败: ${output}`);
  assert.match(output, /\/\/ 用户备注/);
  assert.match(output, /"stripe"/);
  assert.match(output, /"theme": "dark"/);
  assert.equal(
    readJsonMember(output, "mcpServers", "stripe"),
    '{"type":"http","url":"https://mcp.stripe.com"}',
  );
  assert.equal(output.includes('"kk-studio"'), false);
});

test("回归 P1：引擎 uninstall 末位条目后 .claude.json 仍是合法严格 JSON", (t) => {
  const { port, roots, snapshotPath } = tempPort(t);
  mkdirSync(roots.homeDir!, { recursive: true });
  const path = join(roots.homeDir!, ".claude.json");
  // 目标条目位于 mcpServers 末位，且前方已有用户既有 server。
  const original = `{
  "mcpServers": {
    "stripe": { "type": "http", "url": "https://mcp.stripe.com" },
    "kk-studio": { "type": "http", "url": "http://127.0.0.1:1421/mcp", "headers": { "X-KK-Client": "onboarding" } }
  },
  "userSetting": 42
}
`;
  writeFileSync(path, original, "utf8");
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  // 已存在的同名条目与本次渲染值一致时，apply 视为 unchanged（幂等），仍写入快照。
  const applied = engine.apply({
    entry: httpEntry,
    targetIds: ["claude-code-user"],
    roots,
  });
  assert.equal(applied.results[0].status, "unchanged");
  const result = engine.uninstall();
  assert.deepEqual(result.restored, [normalize(path)]);
  const final = port.readText(path)!;
  // 关键断言：严格 JSON 解析不得抛 SyntaxError（残留前驱逗号会在此暴露）。
  assert.doesNotThrow(
    () => JSON.parse(final),
    `uninstall 产物非法 JSON: ${final}`,
  );
  const parsed = JSON.parse(final) as {
    mcpServers: Record<string, unknown>;
    userSetting: number;
  };
  assert.deepEqual(Object.keys(parsed.mcpServers), ["stripe"]);
  assert.equal(parsed.userSetting, 42);
  assert.equal(readJsonMember(final, "mcpServers", KK_STUDIO_SERVER_KEY), null);
});

test("回归 P1：JSONC 注释 + 真末位成员移除后仍可解析", () => {
  const input = `{
  "mcpServers": {
    // 用户自己的备注
    "other": { "type": "stdio", "command": "npx" }, // 既有 server
    "kk-studio": { "type": "http", "url": "https://mcp.example.com/mcp" }
  }
}
`;
  const output = removeJsonMember(input, "mcpServers", KK_STUDIO_SERVER_KEY);
  assert.equal(output.includes('"kk-studio"'), false);
  assert.match(output, /\/\/ 用户自己的备注/);
  assert.match(output, /\/\/ 既有 server/);
  assert.doesNotThrow(() => parseJsonc(output), `JSONC 解析失败: ${output}`);
  assert.deepEqual(
    Object.keys(
      (parseJsonc(output) as { mcpServers: Record<string, unknown> })
        .mcpServers,
    ),
    ["other"],
  );
});

test("回归 P1：JSONC 尾逗号（目标后带逗号）移除后仍可解析", () => {
  const input = `{
  "mcpServers": {
    "other": { "type": "stdio", "command": "npx" },
    "kk-studio": { "type": "http", "url": "https://mcp.example.com/mcp" },
  },
}
`;
  const output = removeJsonMember(input, "mcpServers", KK_STUDIO_SERVER_KEY);
  assert.equal(output.includes('"kk-studio"'), false);
  assert.match(output, /"other"/);
  assert.doesNotThrow(() => parseJsonc(output), `JSONC 解析失败: ${output}`);
  assert.deepEqual(
    Object.keys(
      (parseJsonc(output) as { mcpServers: Record<string, unknown> })
        .mcpServers,
    ),
    ["other"],
  );
});

test("引擎：无快照时 restore/uninstall 为幂等空操作", (t) => {
  const { port, snapshotPath } = tempPort(t);
  const engine = createInboundConfigEngine(
    port,
    createFileSnapshotStore(port, snapshotPath),
  );
  assert.deepEqual(engine.restore(), {
    restored: [],
    removed: [],
    skipped: [],
  });
  assert.deepEqual(engine.uninstall(), {
    restored: [],
    removed: [],
    skipped: [],
  });
});
