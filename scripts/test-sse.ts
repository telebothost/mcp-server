/**
 * SSE session checks for the Node server.
 * A plain GET stays 405. A stream stays open only with a real session id.
 */

import http from "node:http";
import { routeMcp } from "../lib/mcp-http.js";
import { handleMcpPost } from "../lib/rpc.js";
import { getSession } from "../lib/sse.js";

const KEY = "sk_0123456789ab.aaaaaaaaaaaaaaaa.bbbbbbbbbbbbbbbb";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const server = http.createServer(async (req, res) => {
  try {
    await routeMcp(req, res, {});
  } catch (err) {
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err instanceof Error ? err.message : "error" }));
    }
  }
});

await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
const address = server.address();
if (!address || typeof address === "string") throw new Error("no port");
const base = `http://127.0.0.1:${address.port}/api/mcp`;

const init = await fetch(base, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
  },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "sse-test", version: "1" } },
  }),
});
const session = init.headers.get("mcp-session-id") ?? "";
assert(/^[a-f0-9]{64}$/.test(session), "initialize returns a session id");
assert(init.headers.get("content-type")?.includes("text/event-stream"), "initialize can answer as SSE");
const event = await init.text();
assert(event.startsWith("event: message\ndata: "), "one message event");
assert(event.includes('"protocolVersion":"2025-03-26"'), "echoes the client protocol");

const jsonInit = await fetch(base, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "sse-test", version: "1" } },
  }),
});
const jsonBody = await jsonInit.json() as { result?: { protocolVersion?: string } };
assert(jsonInit.headers.get("content-type")?.includes("application/json"), "plain initialize stays JSON");
assert(jsonBody.result?.protocolVersion === "2024-11-05", "old clients still get 2024-11-05");
const jsonSession = jsonInit.headers.get("mcp-session-id");
if (jsonSession) await fetch(base, { method: "DELETE", headers: { "mcp-session-id": jsonSession } });

const plain = await fetch(base);
assert(plain.status === 405, "GET without Accept: text/event-stream is 405");

const stream = await fetch(base, {
  headers: { accept: "text/event-stream", "mcp-session-id": session },
});
assert(stream.status === 200, "session stream opens");
const reader = stream.body?.getReader();
assert(reader, "stream body");
const first = await reader.read();
assert(new TextDecoder().decode(first.value).includes(": connected"), "stream starts with a comment");

const second = await fetch(base, {
  headers: { accept: "text/event-stream", "mcp-session-id": session },
});
assert(second.status === 409, "a session has one open stream");

const listed = await fetch(base, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json", "mcp-session-id": session },
  body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
});
const tools = await listed.json() as { result?: { tools?: unknown[] } };
assert(listed.headers.get("content-type")?.includes("application/json"), "POST without SSE stays JSON");
assert((tools.result?.tools?.length ?? 0) >= 76, "session POST still lists tools");

const removed = await fetch(base, { method: "DELETE", headers: { "mcp-session-id": session } });
assert(removed.status === 204, "DELETE closes the session");
await reader.cancel().catch(() => undefined);

const after = await fetch(base, {
  headers: { accept: "text/event-stream", "mcp-session-id": session },
});
assert(after.status === 404, "a closed session cannot be reopened");

const unknown = "ab".repeat(32);
const missing = await fetch(base, {
  method: "POST",
  headers: { "content-type": "application/json", "mcp-session-id": unknown },
  body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "ping" }),
});
assert(missing.status === 404, "an unknown session id is rejected");

process.env.TELEBOTHOST_API_KEY = KEY;
const owned = await fetch(base, {
  method: "POST",
  headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
  body: JSON.stringify({
    jsonrpc: "2.0",
    id: 6,
    method: "initialize",
    params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "local", version: "1" } },
  }),
});
const ownedId = owned.headers.get("mcp-session-id") ?? "";
await owned.text();
assert(getSession(ownedId)?.apiKey === KEY, "a localhost session remembers the server key");
await fetch(base, { method: "DELETE", headers: { "mcp-session-id": ownedId } });

const remote = await handleMcpPost({
  headers: { host: "mcp.example.com" },
  rawBody: JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/list" }),
  socketIp: "8.8.8.8",
});
assert(remote.apiKey === undefined, "a remote caller does not receive the server key");

const reused = await handleMcpPost({
  headers: { host: "mcp.example.com" },
  rawBody: JSON.stringify({ jsonrpc: "2.0", id: 5, method: "tools/list" }),
  socketIp: "8.8.8.8",
  sessionApiKey: KEY,
});
assert(reused.apiKey === KEY, "a later request can reuse the session key");
delete process.env.TELEBOTHOST_API_KEY;

server.close();
console.log("sse checks passed");
