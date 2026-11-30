/**
 * MCP HTTP routes for the long-running Node server.
 * POST stays JSON unless the client asks for SSE. GET opens a session stream.
 */

import type { IncomingMessage, ServerResponse } from "node:http";
import { JSON_HEADERS } from "./guard.js";
import { handleMcpPost } from "./rpc.js";
import {
  createSession,
  deleteSession,
  getSession,
  isSessionId,
  openSessionStream,
  rememberSessionKey,
  wantsEventStream,
  writeSseResponse,
} from "./sse.js";

const MAX_BODY_BYTES = 12 * 1024 * 1024;

export async function routeMcp(
  req: IncomingMessage,
  res: ServerResponse,
  cors: Record<string, string>,
): Promise<void> {
  const allow = { Allow: "GET, POST, DELETE, OPTIONS", ...cors };
  if (req.method === "OPTIONS") {
    write(res, 204, allow);
    return;
  }
  if (req.method === "GET") {
    openGetStream(req, res, cors);
    return;
  }
  if (req.method === "DELETE") {
    const id = sessionHeader(req);
    write(res, deleteSession(id) ? 204 : 404, { ...cors });
    return;
  }
  if (req.method !== "POST") {
    write(res, 405, { ...JSON_HEADERS, ...allow }, JSON.stringify({ error: "Method not allowed" }));
    return;
  }
  await postJsonRpc(req, res, cors);
}

function openGetStream(req: IncomingMessage, res: ServerResponse, cors: Record<string, string>): void {
  const accept = typeof req.headers.accept === "string" ? req.headers.accept : undefined;
  if (!wantsEventStream(accept)) {
    write(
      res,
      405,
      { ...JSON_HEADERS, Allow: "GET, POST, DELETE, OPTIONS", ...cors },
      JSON.stringify({
        error: "Method not allowed",
        hint: "Send Accept: text/event-stream to open an SSE session, or POST JSON-RPC.",
      }),
    );
    return;
  }

  const id = sessionHeader(req);
  if (!isSessionId(id)) {
    write(res, 400, { ...JSON_HEADERS, ...cors }, JSON.stringify({ error: "Mcp-Session-Id is required" }));
    return;
  }
  const session = getSession(id);
  if (!session) {
    write(res, 404, { ...JSON_HEADERS, ...cors }, JSON.stringify({ error: "Unknown session" }));
    return;
  }
  if (session.stream && !session.stream.writableEnded) {
    write(res, 409, { ...JSON_HEADERS, ...cors }, JSON.stringify({ error: "Session stream is already open" }));
    return;
  }
  req.setTimeout(0);
  openSessionStream(session, res, { ...cors, "Mcp-Session-Id": session.id });
}

async function postJsonRpc(req: IncomingMessage, res: ServerResponse, cors: Record<string, string>): Promise<void> {
  const rawBody = await readBody(req);
  const requestedId = sessionHeader(req);
  const session = requestedId ? getSession(requestedId) : undefined;
  if (requestedId && !session) {
    write(res, 404, { ...JSON_HEADERS, ...cors }, JSON.stringify({ error: "Unknown session" }));
    return;
  }

  const result = await handleMcpPost({
    headers: req.headers,
    rawBody,
    socketIp: req.socket.remoteAddress,
    sessionApiKey: session?.apiKey,
  });
  if (session) rememberSessionKey(session, result.apiKey);

  const accept = typeof req.headers.accept === "string" ? req.headers.accept : undefined;
  let sessionId = session?.id;
  if (
    !sessionId
    && wantsEventStream(accept)
    && isInitialize(rawBody)
    && result.status === 200
    && result.body
    && !("error" in (result.body as object))
  ) {
    const created = createSession(result.apiKey);
    if (!created) {
      write(res, 503, { ...JSON_HEADERS, ...cors }, JSON.stringify({ error: "Too many sessions" }));
      return;
    }
    sessionId = created.id;
  }

  const headers: Record<string, string> = { ...cors };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  if (result.body == null) {
    write(res, result.status, headers);
    return;
  }
  if (wantsEventStream(accept)) {
    writeSseResponse(res, result.body, headers);
    return;
  }
  write(res, result.status, { ...JSON_HEADERS, ...headers }, JSON.stringify(result.body));
}

function sessionHeader(req: IncomingMessage): string | undefined {
  const value = req.headers["mcp-session-id"];
  return typeof value === "string" ? value.trim() : undefined;
}

function isInitialize(rawBody: string): boolean {
  try {
    const msg = JSON.parse(rawBody) as { method?: unknown };
    return msg.method === "initialize";
  } catch {
    return false;
  }
}

async function readBody(req: IncomingMessage): Promise<string> {
  const declared = Number(req.headers["content-length"] ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    req.resume();
    throw new Error("body_too_large");
  }
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > MAX_BODY_BYTES) {
      req.destroy();
      throw new Error("body_too_large");
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function write(res: ServerResponse, status: number, headers: Record<string, string>, body?: string): void {
  res.writeHead(status, headers);
  res.end(body);
}
