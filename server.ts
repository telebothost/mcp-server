/**
 * Generic Node.js HTTP server entry point.
 *
 * Used for self-hosting on platforms that aren't Vercel — Render, Railway,
 * Fly.io, DigitalOcean App Platform, or any plain Node host.
 *
 * Listens on $PORT (defaults to 3000). MCP is JSON-RPC 2.0.
 * POST returns JSON, or SSE when the client asks for it.
 * GET with Accept: text/event-stream holds a session open.
 */

import http from "node:http";
import { generateDocsHtml, generateHealthJson, healthHeaders, htmlHeaders, resolveRequestOrigin } from "./lib/docs.js";
import { JSON_HEADERS } from "./lib/guard.js";
import { routeMcp } from "./lib/mcp-http.js";
import { logAuthMode } from "./lib/rpc.js";
import { startTelegramSpecSync } from "./lib/telegram-spec.js";
import { SERVER_VERSION } from "./lib/version.js";

const PORT = Number(process.env.PORT ?? "3000");

const server = http.createServer(async (req, res) => {
  try {
    const path = requestPath(req.url);
    if (!path) {
      write(res, 400, JSON_HEADERS, JSON.stringify({ error: "Bad request" }));
      return;
    }
    const origin = resolveRequestOrigin(req.headers);

    if (isMcpPath(path)) {
      await routeMcp(req, res, corsHeaders(req.headers.origin));
      return;
    }

    if (req.method === "GET") {
      if (path === "/api/health" || path === "/health") {
        write(res, 200, healthHeaders(), generateHealthJson(origin));
        return;
      }
      if (path === "/" || path === "/docs" || path === "/index.html") {
        write(res, 200, htmlHeaders(), generateDocsHtml(origin));
        return;
      }
      write(res, 404, JSON_HEADERS, JSON.stringify({ error: "Not found", hint: "POST /api/mcp for MCP, GET / for docs" }));
      return;
    }

    write(res, 405, { ...JSON_HEADERS, Allow: "GET, POST, OPTIONS" }, JSON.stringify({ error: "Method not allowed" }));
  } catch (err) {
    const tooLarge = err instanceof Error && err.message === "body_too_large";
    if (!res.headersSent) {
      const status = tooLarge ? 413 : 500;
      const message = tooLarge ? "Request body is too large" : "Internal error";
      write(res, status, JSON_HEADERS, JSON.stringify({ error: message }));
    }
    if (!tooLarge) console.error("MCP request failed", err instanceof Error ? err.message : err);
  }
});

server.requestTimeout = 30_000;
server.headersTimeout = 10_000;
server.keepAliveTimeout = 5_000;
server.maxHeadersCount = 100;
server.on("clientError", (_err, socket) => {
  socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
});

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error("PORT must be an integer from 1 to 65535");
}

server.listen(PORT, () => {
  console.log(`[telebothost-mcp v${SERVER_VERSION}] MCP server listening on :${PORT}`);
  logAuthMode();
  startTelegramSpecSync();
});

function isMcpPath(path: string): boolean {
  return path === "/api/mcp" || path === "/mcp";
}

/** Path only. Rejects scheme-relative and backslash URLs before any routing. */
function requestPath(url: string | undefined): string | null {
  const raw = url ?? "/";
  const query = raw.indexOf("?");
  const path = query === -1 ? raw : raw.slice(0, query);
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || path.includes("\0")) return null;
  return path;
}

function corsHeaders(origin: string | string[] | undefined): Record<string, string> {
  const allowed = process.env.MCP_ALLOWED_ORIGIN;
  const requestOrigin = typeof origin === "string" ? origin : undefined;
  if (!allowed || !requestOrigin || requestOrigin !== allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Accept, Authorization, X-Tbh-Api-Key, Mcp-Session-Id, MCP-Protocol-Version",
    Vary: "Origin",
  };
}

function write(
  res: http.ServerResponse,
  status: number,
  headers: Record<string, string>,
  body?: string,
): void {
  res.writeHead(status, headers);
  res.end(body);
}
