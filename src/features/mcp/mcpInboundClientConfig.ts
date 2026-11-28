/**
 * 入站外部客户端 MCP 配置格式适配（按 blueprint-B5-20261110/report.md 已核实字段）。
 *
 * 事实边界（严格以已核对官方字段为准，未核实字段一律不写入、不臆造）：
 * - Claude Code：project `<项目根>/.mcp.json`、user `~/.claude.json`，顶层
 *   `mcpServers`；远程条目必须显式写 `type`（有 url 无 type 会被当成 stdio 报错）。
 *   已核实字段：type/url/command/args/env/headers/headersHelper/timeout/oauth。
 * - 腾讯云 CodeBuddy / WorkBuddy Enterprise（2026-10-10 文档）：user 推荐
 *   `~/.codebuddy/.mcp.json`、project 推荐 `<项目根>/.mcp.json`；JSONC（注释、
 *   尾逗号）；顶层 `mcpServers`；type 为 stdio|sse|http（可选，建议显式写）；
 *   已核实字段：type/url/headers/command/args/env/description/defer_loading/tools。
 *   客户端按「存在的第一个文件读取、不合并」，引擎只写推荐路径，不碰废弃 /
 *   旧版文件（mcp.json / .codebuddy.json）。
 * - OpenAI Codex CLI：user `~/.codex/config.toml`、project `.codex/config.toml`；
 *   TOML 表 `[mcp_servers.<name>]`；已核实字段：stdio 的 command/args/env/
 *   env_vars/cwd，HTTP 的 url/bearer_token_env_var/http_headers/env_http_headers
 *   等。官方 MCP 页只列 STDIO 与 Streamable HTTP，**不列 SSE**，故 SSE 目标拒绝。
 *
 * 明确的「未核实 → 不实现」项（blueprint §4 / §6）：
 * - 消费级 WorkBuddy 桌面端 `~/.workbuddy/mcp.json`（官方页 504×3，未核对）；
 * - Cherry Studio 磁盘持久化路径（官方只给界面路径）；
 * - ChatGPT 网页版（无本地配置文件，只有网页表单 / Secure MCP Tunnel）；
 * - Windows 上 `~` 的展开路径（CodeBuddy / Codex 官方未单独写出）。
 *   => 引擎不计算 home，所有根目录由调用方注入；测试注入临时目录。
 * - Claude Code / CodeBuddy 的 local 作用域需动态 project 路径与指针格式，
 *   本次不生成；只实现已明确核对的 user / project 作用域。
 *
 * 本模块为纯文本变换：零 I/O、零 node:* import、零跨切片 import。
 */
import { z } from "zod";
import {
  isAllowedStdioCommand,
  type McpStdioServerConfig,
} from "./mcpConfig.ts";
import { parseSecureOutboundEndpoint } from "./mcpOutboundEndpoint.ts";

export const KK_STUDIO_SERVER_KEY = "kk-studio";
export const INBOUND_MCP_TOKEN_ENV = "KK_DESIGN_MCP_TOKEN";

/** 与 mcpConfig.ts / configTools.ts 同源的凭据形态检测；配置里绝不落密钥明文。 */
const CREDENTIAL_PATTERNS = [
  /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password)\s*[:=]/i,
  /sk-[A-Za-z0-9_-]{12,}/,
  /-----BEGIN [A-Z ]+ PRIVATE KEY-----/,
  /(?:Bearer|Basic)\s+[A-Za-z0-9+/._-]{16,}/i,
];
const CREDENTIAL_KEY =
  /^(?:key|api[_-]?keys?|private[_-]?key|credentials?|secret|password|token|authorization|client[_-]?secret)$/i;

/** 返回布尔而非抛错：Zod superRefine 内的异常会冒泡，不能替代 addIssue。 */
function hasSecretText(value: unknown): boolean {
  const text = typeof value === "string" ? value : JSON.stringify(value);
  return CREDENTIAL_PATTERNS.some((pattern) => pattern.test(text));
}

const envKeySchema = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/);

/** 写入 KK Studio 入站条目的输入规范；字段均取自已核实清单。 */
export const inboundMcpEntrySchema = z
  .object({
    serverKey: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[a-z0-9][a-z0-9._-]*$/)
      .default(KK_STUDIO_SERVER_KEY),
    transport: z.enum(["http", "sse", "stdio"]),
    url: z.string().trim().min(1).max(2048).optional(),
    bearerTokenEnvVar: z.literal(INBOUND_MCP_TOKEN_ENV).optional(),
    command: z.string().trim().min(1).max(260).optional(),
    args: z.array(z.string().min(1).max(200)).max(32).optional(),
    env: z.record(envKeySchema, z.string().max(200)).optional(),
    headers: z
      .record(z.string().min(1).max(120), z.string().max(1024))
      .optional(),
    /** Claude Code 已核实的单服务器工具超时（毫秒）。 */
    timeout: z.number().int().positive().max(600_000).optional(),
  })
  .strict()
  .superRefine((entry, context) => {
    const fail = (path: string, message: string) =>
      context.addIssue({ code: "custom", path: [path], message });
    if (entry.transport === "stdio") {
      if (!entry.command) fail("command", "stdio 条目必须提供 command");
      else if (!isAllowedStdioCommand(entry.command))
        fail("command", "stdio 命令必须命中白名单或为合法绝对路径");
      if (entry.url) fail("url", "stdio 条目不得带 url");
      if (entry.headers) fail("headers", "stdio 条目不得带 headers");
    } else {
      if (!entry.url) fail("url", "远程条目必须提供 url");
      else
        try {
          // 与出站收口规则同源；入站端点通常是本机，显式允许 loopback。
          parseSecureOutboundEndpoint(entry.url, { allowLoopback: true });
        } catch (error) {
          fail("url", error instanceof Error ? error.message : "地址无效");
        }
      if (entry.command) fail("command", "远程条目不得带 command");
    }
    if (
      entry.bearerTokenEnvVar &&
      (entry.transport !== "http" ||
        !/^http:\/\/127\.0\.0\.1:\d{1,5}\/mcp$/.test(entry.url ?? ""))
    )
      fail("bearerTokenEnvVar", "临时授权只允许用于本机内置 /mcp 地址");
    for (const [key, value] of Object.entries(entry.env ?? {})) {
      if (CREDENTIAL_KEY.test(key) || hasSecretText(value))
        fail("env", `env.${key} 疑似包含密钥或凭据，禁止写入`);
    }
    for (const [key, value] of Object.entries(entry.headers ?? {})) {
      if (CREDENTIAL_KEY.test(key) || hasSecretText(value))
        fail("headers", `headers.${key} 疑似包含密钥或凭据，禁止写入`);
    }
    if ((entry.args ?? []).some(hasSecretText))
      fail("args", "args 疑似包含密钥或凭据，禁止写入");
  });

export type InboundMcpEntry = z.infer<typeof inboundMcpEntrySchema>;

export type InboundClientId =
  "claude-code" | "codebuddy-enterprise" | "codex-cli";
export type InboundConfigFormat = "json" | "jsonc" | "toml";
export type InboundRootKind = "home" | "project";

export interface InboundMcpTarget {
  id: string;
  client: InboundClientId;
  scope: "user" | "project";
  root: InboundRootKind;
  /** 相对注入根目录的路径；引擎不展开 `~` / %USERPROFILE%（未核实）。 */
  relativePath: string;
  format: InboundConfigFormat;
  /** JSON(C) 顶层容器键 / TOML 表前缀。 */
  container: string;
}

/** 已核实目标清单；未核实客户端一律不在此表，apply 会拒绝未知 id。 */
export const INBOUND_MCP_TARGETS: readonly InboundMcpTarget[] = Object.freeze([
  {
    id: "claude-code-user",
    client: "claude-code",
    scope: "user",
    root: "home",
    relativePath: ".claude.json",
    format: "json",
    container: "mcpServers",
  },
  {
    id: "claude-code-project",
    client: "claude-code",
    scope: "project",
    root: "project",
    relativePath: ".mcp.json",
    format: "json",
    container: "mcpServers",
  },
  {
    id: "codebuddy-enterprise-user",
    client: "codebuddy-enterprise",
    scope: "user",
    root: "home",
    relativePath: ".codebuddy/.mcp.json",
    format: "jsonc",
    container: "mcpServers",
  },
  {
    id: "codebuddy-enterprise-project",
    client: "codebuddy-enterprise",
    scope: "project",
    root: "project",
    relativePath: ".mcp.json",
    format: "jsonc",
    container: "mcpServers",
  },
  {
    id: "codex-cli-user",
    client: "codex-cli",
    scope: "user",
    root: "home",
    relativePath: ".codex/config.toml",
    format: "toml",
    container: "mcp_servers",
  },
  {
    id: "codex-cli-project",
    client: "codex-cli",
    scope: "project",
    root: "project",
    relativePath: ".codex/config.toml",
    format: "toml",
    container: "mcp_servers",
  },
]);

/** 未核实项显式留痕：引擎不生成路径、不写字段。 */
export const INBOUND_MCP_UNVERIFIED = Object.freeze([
  "workbuddy-desktop（消费级 ~/.workbuddy/mcp.json，官方页 504 未核对）",
  "cherry-studio（磁盘持久化路径官方未给出）",
  "chatgpt-web（无本地配置文件）",
  "windows-home-expansion（CodeBuddy/Codex 的 ~ 展开路径未核对）",
  "claude-code-local / codebuddy-local（动态 project 路径与指针格式未落地）",
]);

export function findInboundTarget(id: string): InboundMcpTarget | undefined {
  return INBOUND_MCP_TARGETS.find((target) => target.id === id);
}

/** 路径拼接只做字符串规范化，不 import node:path（切片边界门禁）。 */
export function joinInboundPath(root: string, relativePath: string): string {
  const normalizedRoot = root.replace(/\\/g, "/").replace(/\/+$/, "");
  return `${normalizedRoot}/${relativePath.replace(/\\/g, "/")}`;
}

/** 生成写入值（仅已核实字段）。返回值用于幂等比较与冲突判定。 */
export function renderInboundEntry(
  target: InboundMcpTarget,
  entry: InboundMcpEntry,
): string {
  if (entry.bearerTokenEnvVar && target.client !== "codex-cli")
    throw new Error("临时授权环境变量配置仅支持 Codex CLI");
  if (target.format === "toml") {
    if (entry.transport === "sse")
      throw new Error("Codex CLI 官方 MCP 页未列 SSE 传输，拒绝写入 sse 条目");
    return renderTomlEntry(entry);
  }
  return renderJsonEntry(target, entry);
}

function renderJsonEntry(
  target: InboundMcpTarget,
  entry: InboundMcpEntry,
): string {
  const value: Record<string, unknown> = {};
  if (entry.transport === "stdio") {
    // Claude Code 要求显式 type；CodeBuddy 可推断但官方建议显式写，取两家交集。
    value.type = "stdio";
    value.command = entry.command;
    if (entry.args?.length) value.args = entry.args;
    if (entry.env && Object.keys(entry.env).length) value.env = entry.env;
  } else {
    value.type = entry.transport === "sse" ? "sse" : "http";
    value.url = entry.url;
    if (entry.headers && Object.keys(entry.headers).length)
      value.headers = entry.headers;
    // timeout 是 Claude Code 已核实字段；CodeBuddy 文档未列，故只写 Claude Code。
    if (entry.timeout && target.client === "claude-code")
      value.timeout = entry.timeout;
  }
  return JSON.stringify(value);
}

function tomlQuote(value: string): string {
  // TOML basic string 与 JSON 字符串转义兼容（与 providerTargetRenderers 一致）。
  return JSON.stringify(value);
}

function renderTomlEntry(entry: InboundMcpEntry): string {
  const lines: string[] = [];
  if (entry.transport === "stdio") {
    lines.push(`command = ${tomlQuote(entry.command ?? "")}`);
    if (entry.args?.length)
      lines.push(`args = [${entry.args.map(tomlQuote).join(", ")}]`);
    if (entry.env && Object.keys(entry.env).length)
      lines.push(
        `env = { ${Object.entries(entry.env)
          .map(([key, value]) => `${key} = ${tomlQuote(value)}`)
          .join(", ")} }`,
      );
  } else {
    lines.push(`url = ${tomlQuote(entry.url ?? "")}`);
    if (entry.bearerTokenEnvVar)
      lines.push(
        `bearer_token_env_var = ${tomlQuote(entry.bearerTokenEnvVar)}`,
      );
    if (entry.headers && Object.keys(entry.headers).length)
      lines.push(
        `http_headers = { ${Object.entries(entry.headers)
          .map(([key, value]) => `${tomlQuote(key)} = ${tomlQuote(value)}`)
          .join(", ")} }`,
      );
  }
  return lines.join("\n");
}

/* ---------------- JSON / JSONC 文本级定点编辑 ---------------- */

function skipTrivia(text: string, start: number): number {
  let i = start;
  for (;;) {
    while (i < text.length && /\s/.test(text[i])) i += 1;
    if (text[i] === "/" && text[i + 1] === "/") {
      const nl = text.indexOf("\n", i);
      i = nl === -1 ? text.length : nl + 1;
      continue;
    }
    if (text[i] === "/" && text[i + 1] === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
      continue;
    }
    return i;
  }
}

function skipString(text: string, start: number): number {
  const quote = text[start];
  let i = start + 1;
  while (i < text.length) {
    if (text[i] === "\\") {
      i += 2;
      continue;
    }
    if (text[i] === quote) return i + 1;
    i += 1;
  }
  return text.length;
}

function matchingBrace(text: string, open: number, closeChar: string): number {
  const openChar = text[open];
  let depth = 0;
  let i = open;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i = skipString(text, i);
      continue;
    }
    if (ch === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) {
      i = skipTrivia(text, i);
      continue;
    }
    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
    i += 1;
  }
  return -1;
}

function valueEnd(text: string, start: number): number {
  const i = skipTrivia(text, start);
  const ch = text[i];
  if (ch === "{" || ch === "[")
    return matchingBrace(text, i, ch === "{" ? "}" : "]");
  if (ch === '"' || ch === "'") return skipString(text, i);
  let j = i;
  while (
    j < text.length &&
    text[j] !== "," &&
    text[j] !== "}" &&
    text[j] !== "]"
  )
    j += 1;
  return j;
}

interface MemberRange {
  keyStart: number;
  valueStart: number;
  valueEnd: number;
  nextStart: number;
}

/** 在对象（[start,end)）的直接成员里找 key；支持 JSONC 注释与尾逗号。 */
function findMember(
  text: string,
  start: number,
  end: number,
  key: string,
): MemberRange | null {
  let i = skipTrivia(text, start + 1);
  while (i < end) {
    if (text[i] === "}") return null;
    if (text[i] === ",") {
      i = skipTrivia(text, i + 1);
      continue;
    }
    if (text[i] !== '"' && text[i] !== "'") return null;
    const keyStart = i;
    const keyEnd = skipString(text, i);
    let memberKey: string;
    try {
      memberKey = JSON.parse(
        text.slice(keyStart, keyEnd).replace(/^'/, '"').replace(/'$/, '"'),
      );
    } catch {
      return null;
    }
    const colon = skipTrivia(text, keyEnd);
    if (text[colon] !== ":") return null;
    const valueStart = skipTrivia(text, colon + 1);
    const endOfValue = valueEnd(text, valueStart);
    if (endOfValue < 0 || endOfValue > end) return null;
    const after = skipTrivia(text, endOfValue);
    if (memberKey === key)
      return { keyStart, valueStart, valueEnd: endOfValue, nextStart: after };
    i = text[after] === "," ? skipTrivia(text, after + 1) : after;
  }
  return null;
}

/** 去掉 JSONC 注释与尾逗号后解析，仅用于规范化比较，不改变原文字节。 */
function canonicalizeJsonValue(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length;) {
    const ch = raw[i];
    if (ch === '"' || ch === "'") {
      const end = skipString(raw, i);
      out += raw.slice(i, end);
      i = end;
      continue;
    }
    if (ch === "/" && raw[i + 1] === "/") {
      const nl = raw.indexOf("\n", i);
      i = nl === -1 ? raw.length : nl;
      continue;
    }
    if (ch === "/" && raw[i + 1] === "*") {
      const e = raw.indexOf("*/", i + 2);
      i = e === -1 ? raw.length : e + 2;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < raw.length && /\s/.test(raw[j])) j += 1;
      if (raw[j] === "}" || raw[j] === "]") {
        i += 1;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  try {
    return JSON.stringify(JSON.parse(out));
  } catch {
    return out.trim();
  }
}

export interface JsonUpsertResult {
  text: string;
  /** 该 key 当前的值（规范化后）；null 表示原本不存在。 */
  existingValue: string | null;
}

/** 文本级定点 upsert：只替换/插入目标 key，其余字节（注释、其它 server）原样保留。 */
export function upsertJsonMember(
  text: string,
  container: string,
  key: string,
  rendered: string,
): JsonUpsertResult {
  const rootStart = skipTrivia(text, 0);
  if (text[rootStart] !== "{") throw new Error("配置文件根节点不是 JSON 对象");
  const rootEnd = matchingBrace(text, rootStart, "}");
  if (rootEnd < 0) throw new Error("配置文件 JSON 结构不完整");
  const containerMember = findMember(text, rootStart, rootEnd, container);
  if (!containerMember) {
    // 容器不存在：在根对象开头插入容器与本条目，其余字节不动。
    const insertAt = rootStart + 1;
    const separator = text[skipTrivia(text, insertAt)] === "}" ? "" : ",";
    const addition = `\n  ${JSON.stringify(container)}: { ${JSON.stringify(key)}: ${rendered} }${separator}`;
    return {
      text: text.slice(0, insertAt) + addition + text.slice(insertAt),
      existingValue: null,
    };
  }
  const objectStart = skipTrivia(text, containerMember.valueStart);
  if (text[objectStart] !== "{") throw new Error("MCP 配置容器不是 JSON 对象");
  const objectEnd = containerMember.valueEnd;
  const member = findMember(text, objectStart, objectEnd, key);
  if (!member) {
    const insertAt = objectStart + 1;
    const separator = text[skipTrivia(text, insertAt)] === "}" ? "" : ",";
    const addition = `\n    ${JSON.stringify(key)}: ${rendered}${separator}`;
    return {
      text: text.slice(0, insertAt) + addition + text.slice(insertAt),
      existingValue: null,
    };
  }
  const existingValue = canonicalizeJsonValue(
    text.slice(member.valueStart, member.valueEnd),
  );
  return {
    text:
      text.slice(0, member.valueStart) + rendered + text.slice(member.valueEnd),
    existingValue,
  };
}

/**
 * 在容器对象内、目标 key 之前寻找最近的顶层分隔逗号。
 * 正向扫描并跳过字符串/注释/嵌套括号，避免把值内部的逗号误判为分隔符。
 */
function precedingCommaBefore(
  text: string,
  objectStart: number,
  before: number,
): number {
  let depth = 0;
  let lastComma = -1;
  let i = skipTrivia(text, objectStart + 1);
  while (i < before) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i = skipString(text, i);
      continue;
    }
    if (ch === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) {
      i = skipTrivia(text, i);
      continue;
    }
    if (ch === "{" || ch === "[") depth += 1;
    else if (ch === "}" || ch === "]") depth -= 1;
    else if (ch === "," && depth === 0) lastComma = i;
    i += 1;
  }
  return lastComma;
}

/**
 * 从文本中移除目标 key，并删除恰好一个分隔逗号，其余字节原样保留。
 *
 * P1 修复：目标为最后一个成员时不存在后继逗号，必须改为删除前驱逗号；
 * 否则残留 `{"other":{...},}` 使严格 JSON（.claude.json / .mcp.json）解析抛
 * SyntaxError。前驱逗号之后的空白与注释保留，不破坏用户既有内容。
 */
export function removeJsonMember(
  text: string,
  container: string,
  key: string,
): string {
  const rootStart = skipTrivia(text, 0);
  if (text[rootStart] !== "{") return text;
  const rootEnd = matchingBrace(text, rootStart, "}");
  if (rootEnd < 0) return text;
  const containerMember = findMember(text, rootStart, rootEnd, container);
  if (!containerMember) return text;
  const objectStart = skipTrivia(text, containerMember.valueStart);
  const member = findMember(text, objectStart, containerMember.valueEnd, key);
  if (!member) return text;
  const after = skipTrivia(text, member.valueEnd);
  if (text[after] === ",") {
    // 存在后继逗号：删除成员与该逗号（前驱逗号保留为合法分隔）。
    const cutEnd = after + 1;
    return (
      text.slice(0, member.keyStart) +
      text.slice(cutEnd).replace(/^[ \t]*\n/, "")
    );
  }
  // 末位成员：删除前驱逗号而非残留它。
  const comma = precedingCommaBefore(text, objectStart, member.keyStart);
  if (comma < 0)
    return text.slice(0, member.keyStart) + text.slice(member.valueEnd);
  return (
    text.slice(0, comma) +
    text.slice(comma + 1, member.keyStart) +
    text.slice(member.valueEnd)
  );
}

/** 读取目标 key 的规范化值（用于卸载前的归属判定）。 */
export function readJsonMember(
  text: string,
  container: string,
  key: string,
): string | null {
  const rootStart = skipTrivia(text, 0);
  if (text[rootStart] !== "{") return null;
  const rootEnd = matchingBrace(text, rootStart, "}");
  if (rootEnd < 0) return null;
  const containerMember = findMember(text, rootStart, rootEnd, container);
  if (!containerMember) return null;
  const objectStart = skipTrivia(text, containerMember.valueStart);
  const member = findMember(text, objectStart, containerMember.valueEnd, key);
  if (!member) return null;
  return canonicalizeJsonValue(text.slice(member.valueStart, member.valueEnd));
}

/* ---------------- TOML 表级定点编辑 ---------------- */

function tomlHeader(key: string): string {
  return `[mcp_servers.${key}]`;
}

export function readTomlMember(text: string, key: string): string | null {
  const lines = text.split("\n");
  const header = tomlHeader(key);
  const index = lines.findIndex((line) => line.trim() === header);
  if (index < 0) return null;
  const body: string[] = [];
  for (let i = index + 1; i < lines.length; i += 1) {
    if (/^\s*\[/.test(lines[i])) break;
    if (lines[i].trim()) body.push(lines[i].trim());
  }
  return body.join("\n");
}

export function upsertTomlMember(
  text: string,
  key: string,
  rendered: string,
): string {
  const lines = text.split("\n");
  const header = tomlHeader(key);
  const index = lines.findIndex((line) => line.trim() === header);
  if (index < 0) {
    const prefix = text.endsWith("\n") || text === "" ? "" : "\n";
    return `${text}${prefix}\n${header}\n${rendered}\n`;
  }
  let end = index + 1;
  while (end < lines.length && !/^\s*\[/.test(lines[end])) end += 1;
  return [...lines.slice(0, index + 1), rendered, ...lines.slice(end)].join(
    "\n",
  );
}

export function removeTomlMember(text: string, key: string): string {
  const lines = text.split("\n");
  const header = tomlHeader(key);
  const index = lines.findIndex((line) => line.trim() === header);
  if (index < 0) return text;
  let end = index + 1;
  while (end < lines.length && !/^\s*\[/.test(lines[end])) end += 1;
  return [...lines.slice(0, index), ...lines.slice(end)]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

/** 供测试与宿主做 stdio 白名单复用校验（避免重复实现）。 */
export function assertStdioCommandAllowed(
  config: Pick<McpStdioServerConfig, "command">,
): void {
  if (!isAllowedStdioCommand(config.command))
    throw new Error("stdio 命令未命中白名单");
}
