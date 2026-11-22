import assert from "node:assert/strict";
import test from "node:test";
import {
  MCP_OUTBOUND_TRANSPORTS,
  isIpv4Literal,
  isIpv6Literal,
  isLoopbackAddress,
  isPublicUnicastAddress,
  mcpOutboundEndpointSchema,
  mcpOutboundTransportSchema,
  parseSecureOutboundEndpoint,
  resolveSecureOutboundEndpoint,
} from "../../src/features/mcp/mcpOutboundEndpoint.ts";
import { parseMcpEndpoint } from "../../src/features/mcp/mcpClient.ts";

test("传输白名单只收口现有 v2 契约，拒绝未核实 transport", () => {
  assert.deepEqual(MCP_OUTBOUND_TRANSPORTS, ["streamable_http", "stdio"]);
  assert.equal(
    mcpOutboundTransportSchema.safeParse("streamable_http").success,
    true,
  );
  assert.equal(mcpOutboundTransportSchema.safeParse("stdio").success, true);
  for (const value of ["websocket", "http", "sse", "ws", "grpc", ""])
    assert.equal(mcpOutboundTransportSchema.safeParse(value).success, false);
});

test("IP 字面量识别：拒绝畸形与含 zone/注入形态", () => {
  assert.equal(isIpv4Literal("1.2.3.4"), true);
  assert.equal(isIpv4Literal("256.1.1.1"), false);
  assert.equal(isIpv4Literal("01.2.3.4"), false);
  assert.equal(isIpv4Literal("1.2.3"), false);
  assert.equal(isIpv4Literal("1.2.3.4.evil"), false);
  assert.equal(isIpv6Literal("2001:4860:4860::8888"), true);
  assert.equal(isIpv6Literal("fe80::1%eth0"), false);
  assert.equal(isIpv6Literal("not:an:ip"), false);
});

test("loopback 判定与 assets.ts 同源：::1 与 127.0.0.0/8", () => {
  assert.equal(isLoopbackAddress("127.0.0.1"), true);
  assert.equal(isLoopbackAddress("127.99.3.4"), true);
  assert.equal(isLoopbackAddress("::1"), true);
  assert.equal(isLoopbackAddress("[::1]"), true);
  assert.equal(isLoopbackAddress("0:0:0:0:0:0:0:1"), true);
  assert.equal(isLoopbackAddress("10.0.0.1"), false);
  assert.equal(isLoopbackAddress("::ffff:127.0.0.1"), false);
});

test("同源全局单播策略：私网/保留/文档/过渡段一律 fail closed", () => {
  for (const address of [
    "0.0.0.0",
    "10.1.2.3",
    "127.0.0.1",
    "100.64.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "192.0.0.1",
    "192.0.2.5",
    "192.88.99.7",
    "198.18.0.1",
    "198.19.5.5",
    "198.51.100.7",
    "203.0.113.9",
    "224.0.0.1",
    "255.255.255.255",
  ])
    assert.equal(isPublicUnicastAddress(address), false, address);
  for (const address of ["1.1.1.1", "8.8.8.8", "93.184.216.34"])
    assert.equal(isPublicUnicastAddress(address), true, address);
});

test("IPv6 同源策略：ULA/link-local/doc/6to4/Teredo 拒绝，全局单播放行", () => {
  for (const address of [
    "::",
    "::1",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "2001:db8::1",
    "2002:c000:201::",
    "2001::1",
    "2001:1::1",
    "ff02::1",
    "::ffff:127.0.0.1",
  ])
    assert.equal(isPublicUnicastAddress(address), false, address);
  assert.equal(isPublicUnicastAddress("2001:4860:4860::8888"), true);
  assert.equal(isPublicUnicastAddress("2606:4700:4700::1111"), true);
});

test("字符串层 parseMcpEndpoint 不足以防 SSRF（本测试证明派单卡禁令成立）", () => {
  // 这些地址都能通过旧的字符串校验，正是需要收口的缺口。
  for (const url of [
    "https://10.0.0.1/mcp",
    "https://169.254.169.254/latest/meta-data",
    "https://192.168.1.10/mcp",
    "https://[fd00::1]/mcp",
  ])
    assert.doesNotThrow(() => parseMcpEndpoint(url), url);
});

test("parseSecureOutboundEndpoint 拒绝私网字面量与凭据形态", () => {
  for (const url of [
    "https://10.0.0.1/mcp",
    "https://169.254.169.254/mcp",
    "https://172.16.0.9/mcp",
    "https://192.168.0.2/mcp",
    "https://127.0.0.1/mcp",
    "https://[::1]/mcp",
    "https://[fd00::1]/mcp",
    "http://10.0.0.1/mcp",
    "https://service.internal/mcp",
    "https://printer.local/mcp",
    "ftp://mcp.example.com/mcp",
    "https://user:pass@mcp.example.com/mcp",
    "https://mcp.example.com/mcp?token=secret",
    "https://mcp.example.com/mcp#frag",
    "https://mcp.example.com/sk-abcdefghijklmnop/mcp",
    "https://mcp.example.com/mcp?api_key=sk-abcdefghijklmnop",
  ])
    assert.throws(() => parseSecureOutboundEndpoint(url), undefined, url);
});

test("远程公网 HTTPS 放行；loopback 默认拒绝、显式 opt-in 才允许", () => {
  assert.equal(
    parseSecureOutboundEndpoint("https://mcp.example.com/mcp").hostname,
    "mcp.example.com",
  );
  assert.throws(() => parseSecureOutboundEndpoint("http://127.0.0.1:3000/mcp"));
  assert.throws(() => parseSecureOutboundEndpoint("https://localhost/mcp"));
  const local = parseSecureOutboundEndpoint("http://127.0.0.1:3000/mcp", {
    allowLoopback: true,
  });
  assert.equal(local.hostname, "127.0.0.1");
  assert.equal(
    parseSecureOutboundEndpoint("http://localhost:3000/mcp", {
      allowLoopback: true,
    }).hostname,
    "localhost",
  );
  // 即便 opt-in，非 loopback 的私网仍被拒绝
  assert.throws(() =>
    parseSecureOutboundEndpoint("https://10.1.1.1/mcp", {
      allowLoopback: true,
    }),
  );
});

test("Zod 收口 schema：端点与传输一起校验，非法配置拒收", () => {
  const ok = mcpOutboundEndpointSchema.parse({
    endpoint: "https://mcp.example.com/mcp",
    transport: "streamable_http",
  });
  assert.equal(ok.transport, "streamable_http");
  for (const endpoint of [
    "https://10.0.0.1/mcp",
    "http://8.8.8.8/mcp",
    "https://[::1]/mcp",
    "not-a-url",
  ])
    assert.equal(
      mcpOutboundEndpointSchema.safeParse({
        endpoint,
        transport: "streamable_http",
      }).success,
      false,
      endpoint,
    );
  assert.equal(
    mcpOutboundEndpointSchema.safeParse({
      endpoint: "https://mcp.example.com/mcp",
      transport: "websocket",
    }).success,
    false,
  );
  assert.equal(
    mcpOutboundEndpointSchema.safeParse({
      endpoint: "https://mcp.example.com/mcp",
      transport: "streamable_http",
      extra: 1,
    }).success,
    false,
  );
});

test("DNS 注入解析：解析到私网一律拒绝（防 DNS rebinding 第一层）", async () => {
  const resolver = (addresses: readonly string[]) => ({
    lookup: async () => addresses,
  });
  const pinned = await resolveSecureOutboundEndpoint(
    "https://mcp.example.com/mcp",
    resolver(["93.184.216.34", "1.1.1.1"]),
  );
  assert.equal(pinned.address, "93.184.216.34");
  assert.equal(pinned.family, 4);
  assert.equal(pinned.port, 443);
  assert.equal(pinned.protocol, "https:");

  for (const addresses of [
    ["10.0.0.5"],
    ["93.184.216.34", "192.168.1.1"],
    ["127.0.0.1"],
    ["::1"],
    ["fd00::1"],
    [],
    ["not-an-ip"],
  ])
    await assert.rejects(
      () =>
        resolveSecureOutboundEndpoint(
          "https://mcp.example.com/mcp",
          resolver(addresses),
        ),
      undefined,
      JSON.stringify(addresses),
    );
});

test("DNS 注入解析：IPv6 公网可 pin，字面 IP 无需 DNS", async () => {
  const failIfCalled = {
    lookup: async () => {
      throw new Error("字面 IP 不应触发 DNS");
    },
  };
  const v4 = await resolveSecureOutboundEndpoint(
    "https://8.8.8.8:8443/mcp",
    failIfCalled,
  );
  assert.equal(v4.address, "8.8.8.8");
  assert.equal(v4.port, 8443);
  const v6 = await resolveSecureOutboundEndpoint(
    "https://[2001:4860:4860::8888]/mcp",
    failIfCalled,
  );
  assert.equal(v6.family, 6);
  assert.equal(v6.address, "2001:4860:4860::8888");
});

test("本地 MCP 端点显式 opt-in 时才 pin loopback", async () => {
  const resolver = { lookup: async () => ["127.0.0.1"] };
  await assert.rejects(() =>
    resolveSecureOutboundEndpoint("http://localhost:3000/mcp", resolver),
  );
  const pinned = await resolveSecureOutboundEndpoint(
    "http://localhost:3000/mcp",
    resolver,
    { allowLoopback: true },
  );
  assert.equal(pinned.address, "127.0.0.1");
  assert.equal(pinned.port, 3000);
});
