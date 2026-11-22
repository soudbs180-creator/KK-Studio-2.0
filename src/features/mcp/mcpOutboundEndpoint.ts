/**
 * 出站 MCP Server URL / 传输校验与 SSRF 防护（收口入口）。
 *
 * 边界与来源：
 * - 字符串层复用同切片公开函数 parseMcpEndpoint，仅作第一道拦截；它**不能**
 *   代替 SSRF 防护（不解析 DNS、不判定私网地址），见本文件 parseSecure 与
 *   resolveSecure 两层。派单卡 ONBOARD-MCP 明确禁止把该字符串校验当 SSRF。
 * - 地址策略与 src/features/generation-server/assets.ts 的 loopback /
 *   publicAddress（保守全局单播、transition/private/documentation 一律 fail
 *   closed）逐位同源。import-boundaries 门禁禁止 src/** 跨切片 import
 *   generation-server（连公开 index.ts 也不允许），且该出口并未导出任何
 *   地址判定符号，故此处按用户授权的第二选项实现「同源 Zod 规则」：同策略、
 *   独立实现、零跨切片私有 import。
 * - DNS 解析通过注入的 McpDnsResolver Port 完成（src 侧禁止 node:* builtin），
 *   返回可 pin 的地址，避免连接时二次解析造成 DNS rebinding。
 * - 本模块不做任何 I/O、不读取本机配置、不写文件。
 */
import { z } from "zod";
import { parseMcpEndpoint } from "./mcpClient.ts";

/** 出站传输契约沿用 mcpServerConfigV2Schema，不引入未核实的新 transport。 */
export const MCP_OUTBOUND_TRANSPORTS = ["streamable_http", "stdio"] as const;
export type McpOutboundTransport = (typeof MCP_OUTBOUND_TRANSPORTS)[number];

export const mcpOutboundTransportSchema = z.enum(MCP_OUTBOUND_TRANSPORTS);

/** 解析结果：地址已判定，连接层应把 address 固定到 socket，禁止再次解析。 */
export interface McpPinnedAddress {
  hostname: string;
  port: number;
  address: string;
  family: 4 | 6;
  protocol: "http:" | "https:";
}

/** 注入式 DNS Port：实现由 Node/宿主层提供，本切片不 import node:dns。 */
export interface McpDnsResolver {
  lookup(hostname: string): Promise<readonly string[]>;
}

export interface McpOutboundEndpointOptions {
  /** 是否允许目标解析到 loopback；默认 false（远程出站不允许指向本机）。 */
  allowLoopback?: boolean;
}

const CREDENTIAL_PATTERNS = [
  /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password)\s*[:=]/i,
  /sk-[A-Za-z0-9_-]{12,}/,
  /-----BEGIN [A-Z ]+ PRIVATE KEY-----/,
  /(?:Bearer|Basic)\s+[A-Za-z0-9+/._-]{16,}/i,
];

const LOOPBACK_HOSTNAMES = new Set(["localhost", "::1"]);
/** 明显指向内网/本机的名称后缀；域名形态无法靠字符串判定，仍需 DNS 层。 */
const INTERNAL_HOST_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".localdomain",
  ".home.arpa",
];

function unwrapIpv6(hostname: string): string {
  return hostname.replace(/^\[|\]$/g, "").toLowerCase();
}

/** 与 assets.ts loopback 同源：::1 或 127.0.0.0/8。 */
export function isLoopbackAddress(address: string): boolean {
  const host = unwrapIpv6(address);
  if (host === "::1" || host === "0:0:0:0:0:0:0:1") return true;
  if (isIpv4Literal(host)) return host.startsWith("127.");
  return false;
}

export function isIpv4Literal(value: string): boolean {
  const parts = value.split(".");
  if (parts.length !== 4) return false;
  return parts.every(
    (part) =>
      /^\d{1,3}$/.test(part) &&
      Number(part) <= 255 &&
      (part === "0" || !part.startsWith("0")),
  );
}

export function isIpv6Literal(value: string): boolean {
  return value.includes(":") && /^[0-9a-f:.]+$/i.test(value);
}

/** 拒绝规则与 assets.ts publicAddress 逐条同源；表驱动以保持低复杂度。 */
type AddressOctets = readonly [number, number, number];
const BLOCKED_IPV4: ReadonlyArray<(o: AddressOctets) => boolean> = [
  ([a]) => a === 0,
  ([a]) => a === 10,
  ([a]) => a === 127,
  ([a]) => a >= 224,
  ([a, b]) => a === 100 && b >= 64 && b <= 127,
  ([a, b]) => a === 169 && b === 254,
  ([a, b]) => a === 172 && b >= 16 && b <= 31,
  ([a, b]) => a === 192 && b === 168,
  ([a, b, c]) => a === 192 && b === 0 && (c === 0 || c === 2),
  ([a, b, c]) => a === 192 && b === 88 && c === 99,
  ([a, b]) => a === 198 && (b === 18 || b === 19),
  ([a, b, c]) => a === 198 && b === 51 && c === 100,
  ([a, b, c]) => a === 203 && b === 0 && c === 113,
];

/**
 * 与 assets.ts publicAddress 同源的保守全局单播判定。
 * 私网 / 环回 / 链路本地 / 多播 / 保留 / 文档段 / 过渡段一律 fail closed。
 */
export function isPublicUnicastAddress(address: string): boolean {
  const host = unwrapIpv6(address);
  if (isIpv4Literal(host)) {
    const octets = host.split(".").map(Number) as unknown as AddressOctets;
    return !BLOCKED_IPV4.some((blocked) => blocked(octets));
  }
  if (!isIpv6Literal(host)) return false;
  const groups = expandIpv6(host);
  if (!groups) return false;
  const [first, second] = groups;
  if (first < 0x2000 || first > 0x3ffe || first === 0x2002) return false;
  return !(first === 0x2001 && (second < 0x200 || second === 0xdb8));
}

/** 展开 IPv6 为 8 组；不支持 zone id / 非规范写法，一律返回 null（fail closed）。 */
function expandIpv6(value: string): number[] | null {
  const halves = value.split("::");
  if (halves.length > 2) return null;
  const parseHalf = (half: string): number[] | null => {
    if (!half) return [];
    const out: number[] = [];
    for (const part of half.split(":")) {
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(part)) {
        const octets = part.split(".").map(Number);
        if (octets.some((n) => n > 255)) return null;
        out.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
        continue;
      }
      if (!/^[0-9a-f]{1,4}$/i.test(part)) return null;
      out.push(parseInt(part, 16));
    }
    return out;
  };
  const head = parseHalf(halves[0]);
  const tail = halves.length === 2 ? parseHalf(halves[1]) : [];
  if (!head || !tail) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  const missing = 8 - head.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...Array<number>(missing).fill(0), ...tail];
}

function assertNoCredentialText(value: string): void {
  if (CREDENTIAL_PATTERNS.some((pattern) => pattern.test(value)))
    throw new Error("MCP 地址疑似包含密钥或凭据");
}

/**
 * 同步层：URL 结构 + 字面 IP 的 SSRF 判定。不解析 DNS，因此域名形态
 * 必须继续走 resolveSecureOutboundEndpoint 才算完成防护。
 */
export function parseSecureOutboundEndpoint(
  value: string,
  options: McpOutboundEndpointOptions = {},
): URL {
  const raw = value.trim();
  assertNoCredentialText(raw);
  const url = parseMcpEndpoint(raw);
  const hostname = unwrapIpv6(url.hostname);
  const loopback =
    LOOPBACK_HOSTNAMES.has(hostname) || isLoopbackAddress(hostname);
  const internal = INTERNAL_HOST_SUFFIXES.some((suffix) =>
    hostname.endsWith(suffix),
  );
  // 与 assets.ts 一致：非 local 连接一律拒绝 loopback；本机 MCP 须显式 opt-in。
  if ((loopback || internal) && !options.allowLoopback)
    throw new Error("远程 MCP 不得指向本机或内网地址，疑似 SSRF");
  const literal = isIpv4Literal(hostname) || isIpv6Literal(hostname);
  if (literal) {
    const permitted = options.allowLoopback
      ? isLoopbackAddress(hostname) || isPublicUnicastAddress(hostname)
      : isPublicUnicastAddress(hostname);
    if (!permitted)
      throw new Error("MCP 地址解析为私网或保留地址，疑似 SSRF，已拒绝");
  }
  if (url.port && (Number(url.port) === 0 || Number(url.port) > 65535))
    throw new Error("MCP 地址端口无效");
  return url;
}

/** Zod 收口 schema：配置写入前统一走 parseSecureOutboundEndpoint。 */
export const mcpOutboundEndpointSchema = z
  .object({
    endpoint: z.string().trim().min(1).max(2048),
    transport: mcpOutboundTransportSchema,
  })
  .strict()
  .superRefine((value, context) => {
    try {
      parseSecureOutboundEndpoint(value.endpoint);
    } catch (error) {
      context.addIssue({
        code: "custom",
        path: ["endpoint"],
        message: error instanceof Error ? error.message : "MCP 地址无效",
      });
    }
  });

/** 字面 IP 直接 pin；域名需注入 DNS 解析，全部解析结果必须公网（或允许环回）。 */
export async function resolveSecureOutboundEndpoint(
  value: string,
  resolver: McpDnsResolver,
  options: McpOutboundEndpointOptions = {},
): Promise<McpPinnedAddress> {
  const url = parseSecureOutboundEndpoint(value, options);
  const hostname = unwrapIpv6(url.hostname);
  const base = {
    hostname,
    port: url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80,
    protocol: url.protocol as "http:" | "https:",
  };
  if (isIpv4Literal(hostname)) return { ...base, address: hostname, family: 4 };
  if (isIpv6Literal(hostname)) return { ...base, address: hostname, family: 6 };
  if (LOOPBACK_HOSTNAMES.has(hostname)) {
    if (!options.allowLoopback) throw new Error("远程 MCP 不得指向本机地址");
    return { ...base, address: "127.0.0.1", family: 4 };
  }
  const addresses = await resolver.lookup(hostname);
  if (!addresses.length) throw new Error("MCP 域名解析无结果，已拒绝连接");
  for (const address of addresses) {
    const permitted = options.allowLoopback
      ? isLoopbackAddress(address) || isPublicUnicastAddress(address)
      : isPublicUnicastAddress(address);
    if (!permitted)
      throw new Error("MCP 域名解析到私网或保留地址，疑似 SSRF，已拒绝");
  }
  const pinned = addresses[0];
  if (isIpv4Literal(pinned)) return { ...base, address: pinned, family: 4 };
  if (isIpv6Literal(pinned)) return { ...base, address: pinned, family: 6 };
  throw new Error("DNS 解析结果不是合法 IP 地址，已拒绝连接");
}
