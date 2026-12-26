/**
 * TeleBotHost MCP Server — Vercel Serverless Endpoint.
 *
 * POST /api/mcp → JSON-RPC 2.0. The dispatch logic lives in lib/rpc.ts
 * and is shared with the standalone Node server.
 */

import type { VercelRequest, VercelResponse } from "../lib/vercel.js";
import { JSON_HEADERS } from "../lib/guard.js";
import { handleMcpPost } from "../lib/rpc.js";

export const config = { maxDuration: 60 };

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  const extra = corsHeaders(req.headers.origin);

  if (req.method === "OPTIONS") {
    for (const [key, value] of Object.entries({ Allow: "POST, OPTIONS", ...extra })) res.setHeader(key, value);
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    for (const [key, value] of Object.entries({ ...JSON_HEADERS, Allow: "POST, OPTIONS", ...extra })) {
      res.setHeader(key, value);
    }
    res.status(405).json({
      error: "Method not allowed",
      hint: "This serverless endpoint is POST JSON. SSE sessions are served by the Node server on Render or Railway.",
    });
    return;
  }

  try {
    const rawBody = rawJson(req.body);
    if (Buffer.byteLength(rawBody) > 12 * 1024 * 1024) {
      res.status(413).json({ error: "Request body is too large" });
      return;
    }
    const result = await handleMcpPost({
      headers: req.headers,
      rawBody,
      socketIp: req.socket.remoteAddress,
    });
    for (const [key, value] of Object.entries({ ...JSON_HEADERS, ...extra })) res.setHeader(key, value);
    if (result.body == null) {
      res.status(result.status).end();
      return;
    }
    res.status(result.status).send(JSON.stringify(result.body));
  } catch {
    if (!res.headersSent) res.status(500).json({ error: "Internal error" });
  }
}

function rawJson(body: unknown): string {
  if (typeof body === "string") return body;
  if (Buffer.isBuffer(body)) return body.toString("utf8");
  if (body == null) return "";
  return JSON.stringify(body);
}

function corsHeaders(origin: string | string[] | undefined): Record<string, string> {
  const allowed = process.env.MCP_ALLOWED_ORIGIN;
  const requestOrigin = typeof origin === "string" ? origin : undefined;
  if (!allowed || !requestOrigin || requestOrigin !== allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, Authorization, X-Tbh-Api-Key, MCP-Session-Id, MCP-Protocol-Version",
    Vary: "Origin",
  };
}
