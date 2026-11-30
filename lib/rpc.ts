/**
 * Stateless MCP JSON-RPC dispatcher.
 * Both server.ts and api/mcp.ts call this so auth and tool checks cannot drift.
 */

import { TbhClient } from "./client.js";
import {
  clientIp,
  consumeRate,
  headerValue,
  isApiKey,
  isCrossSite,
  isLoopbackHost,
  isLoopbackPeer,
  mcpAuthorized,
  mcpTokenConfigured,
  requestHost,
  type HeaderBag,
} from "./guard.js";
import { allTools } from "./tools.js";
import { TbhApiError } from "./types.js";
import { SERVER_VERSION } from "./version.js";

const SERVER_NAME = "telebothost-mcp";
const PROTOCOL_VERSION = "2024-11-05";
const SUPPORTED_PROTOCOLS = new Set(["2025-06-18", "2025-03-26", "2024-11-05"]);

const MAX_BODY_BYTES = 12 * 1024 * 1024;

const METHOD_RE = /^(?:notifications\/[a-zA-Z0-9_-]{1,64}|[a-z][a-z0-9/_-]{0,64})$/;

export interface RpcResponse {
  status: number;
  body: unknown | null;
  /** Key used for this call. Never written to the HTTP body. */
  apiKey?: string;
}

export interface McpCallOptions {
  headers: HeaderBag;
  rawBody: string;
  socketIp?: string;
  /** Key remembered for this SSE session. Used only when the request has no key of its own. */
  sessionApiKey?: string;
}

export function logAuthMode(): void {
  const hasServerKey = isApiKey(process.env.TELEBOTHOST_API_KEY);
  if (process.env.TELEBOTHOST_API_KEY && !hasServerKey) {
    console.error("  TELEBOTHOST_API_KEY is set but is not a valid sk_* or pub_* key. It will not be used.");
  }
  if (hasServerKey && mcpTokenConfigured()) {
    console.log("  Server API key is used only after MCP_AUTH_TOKEN authentication, unless the client sends its own key.");
  } else if (hasServerKey && process.env.TBH_TRUST_SERVER_KEY === "1") {
    console.error("  TBH_TRUST_SERVER_KEY=1 — anonymous callers can use the server API key. Do not use this on a public host.");
  } else if (hasServerKey) {
    console.log("  Localhost uses the server API key when the client sends none. Any client can send Authorization: Bearer sk_* or X-Tbh-Api-Key instead.");
  } else {
    console.log("  No server API key. Each user sends their own key: Authorization: Bearer sk_* or X-Tbh-Api-Key.");
  }
  if (mcpTokenConfigured() && (process.env.MCP_AUTH_TOKEN?.length ?? 0) < 16) {
    console.error("  MCP_AUTH_TOKEN is shorter than 16 characters. Use a long random secret.");
  }
}

/** The caller's own TeleBotHost key. Either header is enough on the public server. */
export function ownApiKey(headers: HeaderBag): { apiKey?: string; error?: string } {
  const headerRaw = headerValue(headers["x-tbh-api-key"]);
  const headerKey = headerRaw?.trim();
  if (headerKey && isApiKey(headerKey)) return { apiKey: headerKey };

  const authorization = headerValue(headers.authorization);
  const bearer = authorization?.match(/^Bearer\s+(\S+)\s*$/i)?.[1];
  if (bearer && isApiKey(bearer)) return { apiKey: bearer };

  if (headerRaw !== undefined) return { error: "X-Tbh-Api-Key is not a valid TeleBotHost API key" };
  if (bearer?.startsWith("sk_") || bearer?.startsWith("pub_")) {
    return { error: "Authorization bearer is not a valid TeleBotHost API key" };
  }
  return {};
}

export function resolveApiKey(input: {
  headers: HeaderBag;
  mcpAuthenticated: boolean;
  socketIp?: string;
}): { apiKey?: string; error?: string } {
  const own = ownApiKey(input.headers);
  if (own.error || own.apiKey) return own;

  const serverKey = process.env.TELEBOTHOST_API_KEY?.trim();
  if (!serverKey) return {};
  if (!mayUseServerKey(input)) return {};
  if (!isApiKey(serverKey)) return { error: "TELEBOTHOST_API_KEY is malformed" };
  return { apiKey: serverKey };
}

function mayUseServerKey(input: { headers: HeaderBag; mcpAuthenticated: boolean; socketIp?: string }): boolean {
  // A browser page does not know MCP_AUTH_TOKEN. Authenticated callers may use the server key.
  if (input.mcpAuthenticated) return true;
  if (isCrossSite(input.headers)) return false;
  if (process.env.TBH_TRUST_SERVER_KEY === "1") return true;
  return isLoopbackPeer(input.socketIp) && isLoopbackHost(requestHost(input.headers));
}

export async function handleMcpPost(opts: McpCallOptions): Promise<RpcResponse> {
  const ip = clientIp(opts.headers, opts.socketIp);
  if (!consumeRate(`mcp:${ip}`, 240, 60_000)) {
    return { status: 429, body: { error: "Too many requests" } };
  }

  const byteLength = Buffer.byteLength(opts.rawBody);
  if (byteLength > MAX_BODY_BYTES) {
    return { status: 413, body: { error: "Request body is too large" } };
  }

  const own = ownApiKey(opts.headers);
  const mcpAuthenticated = mcpTokenConfigured() && mcpAuthorized(headerValue(opts.headers.authorization));
  const loopbackOwn = isLoopbackPeer(opts.socketIp) && isLoopbackHost(requestHost(opts.headers)) && isApiKey(process.env.TELEBOTHOST_API_KEY);
  // A caller's key is enough. Localhost can also use TELEBOTHOST_API_KEY with no header.
  if (mcpTokenConfigured() && !mcpAuthenticated && !own.apiKey && !own.error && !loopbackOwn) {
    if (!consumeRate(`authfail:${ip}`, 30, 5 * 60_000)) {
      return { status: 429, body: { error: "Too many authentication failures" } };
    }
    return { status: 401, body: { error: "Unauthorized" } };
  }

  let msg: unknown;
  try {
    msg = opts.rawBody ? JSON.parse(opts.rawBody) : null;
  } catch {
    return rpcError(null, -32700, "Parse error: invalid JSON");
  }

  const key = resolveApiKey({
    headers: opts.headers,
    mcpAuthenticated,
    socketIp: opts.socketIp,
  });
  if (key.error) {
    return rpcError(messageId(msg), -32602, key.error);
  }

  const apiKey = key.apiKey ?? (opts.sessionApiKey && isApiKey(opts.sessionApiKey) ? opts.sessionApiKey : undefined);
  const response = await dispatchRpc(msg, apiKey);
  return { ...response, apiKey };
}

export async function dispatchRpc(msg: unknown, apiKey: string | undefined): Promise<RpcResponse> {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    return rpcError(null, -32600, "Invalid Request: jsonrpc must be '2.0' and method is required");
  }
  const record = msg as Record<string, unknown>;
  if (record.jsonrpc !== "2.0" || typeof record.method !== "string" || !METHOD_RE.test(record.method)) {
    return rpcError(normalizeId(record.id), -32600, "Invalid Request: jsonrpc must be '2.0' and method is required");
  }
  if (record.params !== undefined && (!record.params || typeof record.params !== "object" || Array.isArray(record.params))) {
    return rpcError(normalizeId(record.id), -32602, "Invalid params");
  }

  const method = record.method;
  const id = normalizeId(record.id);
  const params = (record.params ?? {}) as Record<string, unknown>;

  // A notification has no id member. "id": null is still a request.
  if (method.startsWith("notifications/") && !Object.prototype.hasOwnProperty.call(record, "id")) {
    return { status: 202, body: null };
  }

  if (method === "initialize") {
    const requested = params.protocolVersion;
    const protocolVersion = typeof requested === "string" && SUPPORTED_PROTOCOLS.has(requested)
      ? requested
      : PROTOCOL_VERSION;
    return rpcResult(id, {
      protocolVersion,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
    });
  }

  if (method === "ping") return rpcResult(id, {});

  if (method === "tools/list") {
    return rpcResult(id, {
      tools: allTools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: tool.inputSchema,
      })),
    });
  }

  if (method === "tools/call") {
    const name = params.name;
    const args = params.arguments ?? {};
    if (typeof name !== "string" || !/^[a-z][a-z0-9_]{0,64}$/.test(name)) {
      return rpcError(id, -32602, "Invalid tool name");
    }
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      return rpcError(id, -32602, "Tool arguments must be an object");
    }

    const tool = allTools.find((entry) => entry.name === name);
    if (!tool) return rpcError(id, -32602, `Unknown tool: ${name}`);

    if (tool.auth !== "public" && !apiKey) {
      return rpcResult(id, {
        content: [{
          type: "text",
          text: "This tool needs your TeleBotHost API key. Send Authorization: Bearer sk_* or X-Tbh-Api-Key.",
        }],
        isError: true,
      });
    }

    const client = new TbhClient({ apiKey: apiKey ?? null });
    try {
      const result = await tool.handler(args as Record<string, unknown>, client);
      return rpcResult(id, result);
    } catch (err) {
      if (err instanceof TbhApiError) {
        const detail = err.data ? `\n${truncate(JSON.stringify(err.data), 2000)}` : "";
        return rpcResult(id, {
          content: [{ type: "text", text: `TeleBotHost API error ${err.status}: ${truncate(err.message, 500)}${detail}` }],
          isError: true,
        });
      }
      const message = err instanceof Error ? err.message : "Tool failed";
      return rpcResult(id, {
        content: [{ type: "text", text: `Error: ${truncate(message, 500)}` }],
        isError: true,
      });
    }
  }

  return rpcError(id, -32601, `Method not found: ${method}`);
}

function messageId(msg: unknown): string | number | null {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return null;
  return normalizeId((msg as { id?: unknown }).id);
}

function normalizeId(id: unknown): string | number | null {
  if (typeof id === "string") return id.slice(0, 256);
  if (typeof id === "number" && Number.isFinite(id)) return id;
  return null;
}

function rpcResult(id: string | number | null, result: unknown): RpcResponse {
  return { status: 200, body: { jsonrpc: "2.0", id, result } };
}

function rpcError(id: string | number | null, code: number, message: string): RpcResponse {
  return { status: 200, body: { jsonrpc: "2.0", id, error: { code, message } } };
}

function truncate(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max)}... (truncated)`;
}
