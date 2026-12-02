import express, { type Express } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { CanvasSession } from "../canvas/session.js";
import type { CanvasAgentConfig } from "../config.js";
import { createMcpServer } from "./mcp.js";

/** A local external client uses a revocable inspect grant from an attached workspace. */
export function mountInboundMcp(app: Express, config: CanvasAgentConfig, session: CanvasSession) {
    app.use("/mcp", (req, res, next) => {
        const { port } = new URL(config.url);
        const host = req.headers.host?.toLowerCase();
        if (req.headers.origin || (host !== "127.0.0.1:" + port && host !== "localhost:" + port))
            return void res.status(403).json({ error: "MCP_HOST_DENIED" });
        res.setHeader("Cache-Control", "no-store");
        if (req.method !== "POST") {
            res.setHeader("Allow", "POST");
            return void res.status(405).end();
        }
        next();
    });
    app.post("/mcp", (req, res, next) => {
        const token = /^Bearer ([a-z0-9-]{36})$/i.exec(req.get("authorization") ?? "")?.[1];
        try {
            if (!token) throw new Error("Missing MCP grant");
            res.locals.inboundMcp = session.assertInboundMcp(token);
            next();
        } catch {
            res.setHeader("WWW-Authenticate", 'Bearer realm="KK Design MCP"');
            res.status(401).json({ error: "MCP_GRANT_REQUIRED" });
        }
    }, express.json({ limit: "128kb", inflate: false }), async (req, res, next) => {
        const binding: ReturnType<CanvasSession["assertInboundMcp"]> = res.locals.inboundMcp;
        const server = createMcpServer(config, "inspect", {
            path: "/api/tools",
            headers: {
                "x-canvas-agent-client": binding.clientId,
                "x-canvas-agent-scope": JSON.stringify(binding.scope),
                "x-kk-tool-token": binding.token,
            },
        });
        const transport = new StreamableHTTPServerTransport({
            sessionIdGenerator: undefined,
            enableJsonResponse: true,
        });
        res.once("close", () => { void server.close().catch(() => undefined); });
        try {
            await server.connect(transport);
            await transport.handleRequest(req, res, req.body);
        } catch (error) { next(error); }
    });
}
