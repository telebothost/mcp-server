/**
 * Local security checks. No network and no real API keys.
 */

import { buildApiUrl } from "../lib/client.js";
import { normalizeOrigin, resolveRequestOrigin } from "../lib/docs.js";
import { secretEqual } from "../lib/guard.js";
import { handleMcpPost, resolveApiKey } from "../lib/rpc.js";
import { allTools } from "../lib/tools.js";
import type { TbhClientLike } from "../lib/types.js";

const KEY = "sk_0123456789ab.aaaaaaaaaaaaaaaa.bbbbbbbbbbbbbbbb";
let failed = 0;

function assert(condition: boolean, message: string): void {
  if (condition) console.log(`  ok ${message}`);
  else {
    console.error(`  FAIL ${message}`);
    failed += 1;
  }
}

function stub(called: { post: boolean }): TbhClientLike {
  const fail = async () => {
    throw new Error("should not reach the network");
  };
  return {
    get: fail,
    post: async () => {
      called.post = true;
      throw new Error("should not send");
    },
    put: fail,
    patch: fail,
    delete: fail,
    getBinary: fail,
    upload: fail,
  };
}

console.log("path safety");
assert(buildApiUrl("https://api.telebothost.com/api/v1", "/status").pathname === "/api/v1/status", "normal path joins the API base");
for (const path of ["/public/user/../../bot", "/public/user/%2e%2e/bot", "/bot/1/../envs", "https://evil.test/bot", "//evil.test/bot"]) {
  let threw = false;
  try {
    buildApiUrl("https://api.telebothost.com/api/v1", path);
  } catch {
    threw = true;
  }
  assert(threw, `rejects ${path}`);
}
let httpRejected = false;
try {
  buildApiUrl("http://api.telebothost.com/api/v1", "/status");
} catch {
  httpRejected = true;
}
assert(httpRejected, "rejects non-local http base URLs");

console.log("server key exposure");
const previousKey = process.env.TELEBOTHOST_API_KEY;
const previousTrust = process.env.TBH_TRUST_SERVER_KEY;
const previousToken = process.env.MCP_AUTH_TOKEN;
process.env.TELEBOTHOST_API_KEY = KEY;
delete process.env.TBH_TRUST_SERVER_KEY;
delete process.env.MCP_AUTH_TOKEN;

const remote = resolveApiKey({
  headers: { host: "mcp.example.com" },
  mcpAuthenticated: false,
  socketIp: "203.0.113.8",
});
assert(remote.apiKey === undefined, "remote anonymous callers do not receive the server key");

const rebound = resolveApiKey({
  headers: { host: "evil.example" },
  mcpAuthenticated: false,
  socketIp: "127.0.0.1",
});
assert(rebound.apiKey === undefined, "loopback peer with a foreign Host does not receive the server key");

const local = resolveApiKey({
  headers: { host: "localhost:3000" },
  mcpAuthenticated: false,
  socketIp: "127.0.0.1",
});
assert(local.apiKey === KEY, "loopback dev still receives the server key");

process.env.TBH_TRUST_SERVER_KEY = "1";
const cross = resolveApiKey({
  headers: { host: "mcp.example.com", "sec-fetch-site": "cross-site" },
  mcpAuthenticated: false,
  socketIp: "203.0.113.8",
});
assert(cross.apiKey === undefined, "cross-site browser calls do not receive the server key");

process.env.MCP_AUTH_TOKEN = "public-server-token-value";
const userOnPublic = resolveApiKey({
  headers: { host: "mcp.example.com", authorization: `Bearer ${KEY}` },
  mcpAuthenticated: false,
  socketIp: "203.0.113.8",
});
assert(userOnPublic.apiKey === KEY, "a public caller uses their own bearer key");
const headerKey = resolveApiKey({
  headers: { host: "mcp.example.com", "x-tbh-api-key": KEY },
  mcpAuthenticated: false,
  socketIp: "203.0.113.8",
});
assert(headerKey.apiKey === KEY, "a public caller uses X-Tbh-Api-Key");
const otherKey = "pub_0123456789ab.cccccccccccccccc.dddddddddddddddd";
const both = resolveApiKey({
  headers: { host: "mcp.example.com", authorization: `Bearer ${KEY}`, "x-tbh-api-key": otherKey },
  mcpAuthenticated: false,
  socketIp: "203.0.113.8",
});
assert(both.apiKey === otherKey, "X-Tbh-Api-Key wins when both headers are valid");
const listed = await handleMcpPost({
  headers: { host: "mcp.example.com", authorization: `Bearer ${KEY}` },
  rawBody: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  socketIp: "203.0.113.8",
});
assert(listed.status === 200, "a public caller with their key is not rejected");
const listedByHeader = await handleMcpPost({
  headers: { host: "mcp.example.com", "x-tbh-api-key": KEY },
  rawBody: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  socketIp: "203.0.113.8",
});
assert(listedByHeader.status === 200, "a public caller with X-Tbh-Api-Key is not rejected");
const rejected = await handleMcpPost({
  headers: { host: "mcp.example.com" },
  rawBody: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  socketIp: "203.0.113.8",
});
assert(rejected.status === 401, "a caller without a key is rejected when the server token is set");
const localOwn = await handleMcpPost({
  headers: { host: "localhost:3000" },
  rawBody: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
  socketIp: "127.0.0.1",
});
assert(localOwn.status === 200, "localhost uses the server key without a header");
const localPublic = resolveApiKey({
  headers: { host: "localhost:3000", authorization: `Bearer ${otherKey}` },
  mcpAuthenticated: false,
  socketIp: "127.0.0.1",
});
assert(localPublic.apiKey === otherKey, "localhost uses a caller key instead of the server key");

if (previousKey === undefined) delete process.env.TELEBOTHOST_API_KEY;
else process.env.TELEBOTHOST_API_KEY = previousKey;
if (previousTrust === undefined) delete process.env.TBH_TRUST_SERVER_KEY;
else process.env.TBH_TRUST_SERVER_KEY = previousTrust;
if (previousToken === undefined) delete process.env.MCP_AUTH_TOKEN;
else process.env.MCP_AUTH_TOKEN = previousToken;

console.log("tool arguments");
const userTool = allTools.find((tool) => tool.name === "get_public_user");
let traversalBlocked = false;
try {
  await userTool?.handler({ username: "../../bot" }, stub({ post: false }));
} catch (err) {
  traversalBlocked = err instanceof Error && err.message === "Invalid username";
}
assert(traversalBlocked, "username cannot walk out of its path segment");

const broadcast = allTools.find((tool) => tool.name === "start_broadcast");
const called = { post: false };
const blocked = await broadcast?.handler({ botid: "1", confirm: "true", body: { text: "hi" } }, stub(called));
assert(called.post === false && blocked?.isError === true, "string confirm does not send a broadcast");

console.log("origin");
const poisoned = resolveRequestOrigin({ host: "evil.test/\"><script>", "x-forwarded-host": "evil.test/\"><script>" });
assert(!poisoned.includes("<") && !poisoned.includes('"'), "spoofed host is not reflected raw");
assert(normalizeOrigin("javascript:alert(1)") === "http://127.0.0.1:3000" || normalizeOrigin("javascript:alert(1)").startsWith("http://127.0.0.1:"), "javascript origin is discarded");

console.log("secret compare");
assert(secretEqual("same-token-value", "same-token-value"), "equal secrets match");
assert(!secretEqual("same-token-value", "same-token-other"), "different secrets do not match");
assert(!secretEqual("short", "a-much-longer-secret"), "different lengths do not match");

if (failed > 0) {
  console.error(`${failed} security check(s) failed`);
  process.exit(1);
}
console.log("security checks passed");
