import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { Miniflare } from "miniflare";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { allTools, toolCatalog } from "../lib/tools.ts";

const token = randomUUID();
const key = "sk_" + Array.from({ length: 3 }, () => randomUUID()).join(".");
const url = new URL("https://mcp-server.test-account.workers.dev/mcp");
const worker = new Miniflare({
  workers: [{
    config: {
      name: "worker-test",
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat", "global_fetch_strictly_public"],
      manifest: {
        mainModule: "index.js",
        modules: { "index.js": { type: "esm", contents: readFileSync(".wrangler/test-bundle/index.js", "utf8") } },
      },
      env: {
        MCP_API_KEY: { type: "text", value: token },
        OAUTH_ORIGIN: { type: "text", value: "https://mcp.telebothost.com" },
        OAUTH_KV: { type: "kv" },
      },
    },
    dev: {
      outboundService: {
        type: "fetcher",
        handler(request) {
          if (new URL(request.url).hostname === "docs.telebothost.com") {
            const path = new URL(request.url).pathname;
            if (path === "/llms.txt") return new Response("## Bot helpers\n/bot-instance/\n/bot-instance/sending-messages/");
            if (path !== "/bot-instance/sending-messages/") return new Response(null, { status: 404 });
            return new Response('<article><pre><code>// comment\n<span>Bot</span>.<span>sendMessage</span>(&quot;a &amp; b&quot;);</code></pre>' + "x".repeat(12000) + "END</article>");
          }
          if (new URL(request.url).hostname === "corefork.telegram.org") {
            return Response.json({ paths: { "/sendMessage": { post: { operationId: "sendMessage" } } } });
          }
          if (new URL(request.url).pathname === "/api/v1/user/me") {
            assert.equal(request.headers.get("authorization"), "Bearer " + key);
            return Response.json({ success: true, user: { id: "test-user" } });
          }
          if (new URL(request.url).pathname === "/api/v1/bot") {
            assert.equal(request.headers.get("authorization"), "Bearer " + key);
            return Response.json({ bots: [] });
          }
          assert.equal(new URL(request.url).pathname, "/api/v1/status");
          assert.equal(request.headers.get("authorization"), null);
          return Response.json({ healthy: true });
        },
      },
    },
  }],
});
const client = new Client({ name: "worker-smoke", version: "1" });
async function oauthTest() {
  const origin = "https://mcp.telebothost.com";
  const resource = origin + "/mcp";
  const fetchLocal = (url, init) => worker.dispatchFetch(url, { ...init, redirect: "manual" });
  const challenge = await fetchLocal(resource);
  assert.match(challenge.headers.get("www-authenticate"), /resource_metadata=/);
  const meta = await (await fetchLocal(origin + "/.well-known/oauth-protected-resource/mcp")).json();
  assert.equal(meta.resource, resource);
  const issuer = await (await fetchLocal(origin + "/.well-known/oauth-authorization-server")).json();
  assert.equal(issuer.issuer, origin);
  const redirect_uri = "https://client.example/callback";
  const registration = await fetchLocal(issuer.registration_endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ client_name: "<Test>", redirect_uris: [redirect_uri], token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"] }),
  });
  assert.equal(registration.status, 201);
  const { client_id } = await registration.json();
  const verifier = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    response_type: "code", client_id, redirect_uri, resource, state: "test-state",
    scope: "docs:read bots:read offline_access", code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  });
  const page = await fetchLocal(issuer.authorization_endpoint + "?" + params);
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(!html.includes("<Test>") && html.includes("client.example"));
  const handle = html.match(/name="handle" value="([^"]+)"/)[1];
  const cookie = page.headers.get("set-cookie").split(";")[0];
  const cancelPage = await fetchLocal(issuer.authorization_endpoint + "?" + params);
  const cancelHandle = (await cancelPage.text()).match(/name="handle" value="([^"]+)"/)[1];
  const cancel = await fetchLocal(issuer.authorization_endpoint, {
    method: "POST", headers: { origin, cookie: cancelPage.headers.get("set-cookie").split(";")[0] },
    body: new URLSearchParams({ handle: cancelHandle, decision: "deny" }),
  });
  assert.equal(new URL(cancel.headers.get("location")).searchParams.get("error"), "access_denied");
  assert.doesNotMatch(html, /checkbox|name="scope"/);
  assert.match(html, /Allow full access/);
  // Enter in the key field activates the first submit button.
  assert.ok(html.indexOf('value="approve-full"') < html.indexOf('value="deny"'));
  const consent = new URLSearchParams({ handle, decision: "approve-full", key });
  const publicKeyConsent = new URLSearchParams(consent);
  publicKeyConsent.set("key", key.replace("sk_", "pub_"));
  assert.ok(html.includes("sk_") && !html.includes("pub_"));
  assert.equal((await fetchLocal(issuer.authorization_endpoint, {
    method: "POST", headers: { cookie, origin }, body: publicKeyConsent,
  })).status, 400);
  const approve = await fetchLocal(issuer.authorization_endpoint, {
    method: "POST", headers: { cookie, origin }, body: consent,
  });
  assert.equal(approve.status, 303, await approve.text());
  const callback = new URL(approve.headers.get("location"));
  assert.equal(callback.searchParams.get("state"), "test-state");
  const exchange = (fields, endpoint = issuer.token_endpoint) => fetchLocal(endpoint, {
    method: "POST", body: new URLSearchParams({ client_id, ...fields }),
  });
  const code = callback.searchParams.get("code");
  const response = await exchange({ grant_type: "authorization_code", redirect_uri, resource, code, code_verifier: verifier });
  assert.equal(response.status, 200);
  const tokens = await response.json();
  assert.ok(tokens.access_token && tokens.refresh_token && !JSON.stringify(tokens).includes(key));
  const linked = new Client({ name: "oauth-test", version: "1" });
  const transport = new StreamableHTTPClientTransport(new URL(resource), {
    requestInit: { headers: { Authorization: "Bearer " + tokens.access_token, "X-Tbh-Api-Key": "invalid" } },
    fetch: fetchLocal,
  });
  await linked.connect(transport);
  const discovered = (await linked.listTools()).tools;
  for (const tool of discovered) {
    for (const scope of tool._meta.securitySchemes[0].scopes) {
      assert.ok(tokens.scope.split(" ").includes(scope), tool.name + " missing " + scope);
    }
  }
  const deletion = discovered.find(tool => tool.name === "delete_bots");
  assert.deepEqual(deletion._meta.securitySchemes[0].scopes, ["docs:read", "bots:delete"]);
  assert.deepEqual((await linked.callTool({ name: "list_bots" })).structuredContent, { bots: [] });
  await linked.close();
  const refreshed = await exchange({ grant_type: "refresh_token", refresh_token: tokens.refresh_token, resource, scope: "docs:read bots:read" });
  assert.equal(refreshed.status, 200);
  const next = await refreshed.json();
  assert.ok(next.refresh_token && next.refresh_token !== tokens.refresh_token);
  const restricted = new Client({ name: "restricted-test", version: "1" });
  await restricted.connect(new StreamableHTTPClientTransport(new URL(resource), {
    requestInit: { headers: { Authorization: "Bearer " + next.access_token } }, fetch: fetchLocal,
  }));
  const denied = await restricted.callTool({ name: "delete_bots", arguments: { ids: [1] } });
  assert.equal(denied.isError, true);
  assert.match(denied._meta["mcp/www_authenticate"][0], /insufficient_scope/);
  assert.match(denied.content[0].text, /bots:delete/);
  await restricted.close();
  const revoke = await exchange({ token: next.refresh_token, token_type_hint: "refresh_token" }, issuer.revocation_endpoint);
  assert.equal(revoke.status, 200);
  assert.equal((await fetchLocal(resource, { headers: { Authorization: "Bearer " + next.access_token } })).status, 401);
  console.log("OAuth discovery, consent, PKCE, permissions, refresh and revocation passed");
}
try {
  await oauthTest();
  for (const origin of [url.origin, "https://mcp.telebothost.com"]) {
    const page = await worker.dispatchFetch(origin + "/?ignored=123");
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.ok(html.includes(origin + "/mcp"));
    assert.ok(!html.includes(token) && !html.includes("ignored=123"));
    assert.equal((await worker.dispatchFetch(origin + "/mcp")).status, 401);
  }
  for (const authorization of ["", "Bearer wrong", "Basic " + token]) {
    const response = await worker.dispatchFetch(url, { method: "POST", headers: { authorization } });
    assert.equal(response.status, 401);
  }
  const invalidKey = await worker.dispatchFetch(url, {
    headers: { Authorization: "Bearer " + token, "X-Tbh-Api-Key": key.replace("sk_", "pub_") },
  });
  assert.equal(invalidKey.status, 400);
  let accountKey;
  const transport = new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { Authorization: "Bearer " + token, Origin: "https://client.example" } },
    fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (accountKey) headers.set("X-Tbh-Api-Key", accountKey);
      return worker.dispatchFetch(input, { ...init, headers });
    },
  });
  await client.connect(transport);
  assert.equal(transport.sessionId, undefined);
  const { tools } = await client.listTools();
  assert.deepEqual(tools, toolCatalog);
  assert.equal(tools.length, allTools.length);
  assert.match(client.getInstructions(), /search_tbl_docs/);
  for (const tool of tools) {
    assert.ok(tool.title && tool.description && tool.annotations);
    const { required = [], properties } = tool.inputSchema;
    for (const key of required) assert.ok(Object.hasOwn(properties, key), tool.name + "." + key);
    for (const [key, schema] of Object.entries(properties)) {
      assert.ok(schema.description && schema.type, tool.name + "." + key);
    }
  }
  for (const name of ["start_broadcast", "reset_bot", "clear_bot_storage", "delete_command", "update_command"]) {
    const hints = tools.find(t => t.name === name).annotations;
    assert.equal(hints.readOnlyHint, false);
    assert.equal(hints.destructiveHint, true);
  }
  const large = await client.callTool({ name: "import_bot", arguments: { base64: "A".repeat(4 * 1024 * 1024) } });
  assert.match(large.content[0].text, /X-Tbh-Api-Key/);
  const { resources } = await client.listResources();
  assert.equal(resources.length, 3);
  for (const { uri } of resources) assert.ok((await client.readResource({ uri })).contents[0].text);
  assert.equal((await client.listPrompts()).prompts.length, 3);
  await client.getPrompt({ name: "diagnose_bot", arguments: { botid: "123" } });
  await client.getPrompt({ name: "telegram_reference", arguments: { name: "sendMessage" } });
  assert.equal((await client.callTool({ name: "list_bots" })).isError, true);
  const lesson = await client.getPrompt({ name: "learn_tbl", arguments: { topic: "need_reply" } });
  assert.match(lesson.messages[0].content.text, /need_reply/);
  const search = await client.callTool({ name: "search_tbl_docs", arguments: { query: "Bot.sendMessage" } });
  const path = search.structuredContent.results[0].path;
  assert.equal(path, "/bot-instance/sending-messages/");
  const read = offset => client.callTool({ name: "read_tbl_doc", arguments: { path, offset } });
  const first = (await read(0)).structuredContent;
  assert.ok(first.text.includes('// comment\nBot.sendMessage("a & b");'));
  assert.equal(first.nextOffset, 12000);
  assert.ok((await read(first.nextOffset)).structuredContent.text.endsWith("END"));
  assert.equal((await read(-1)).isError, true);
  const status = await client.callTool({ name: "get_status" });
  assert.deepEqual(JSON.parse(status.content[0].text), { healthy: true });
  const docs = await client.callTool({ name: "read_telegram_doc", arguments: { name: "sendMessage" } });
  assert.equal(JSON.parse(docs.content[0].text).name, "sendMessage");
  accountKey = key;
  const bots = await client.callTool({ name: "list_bots" });
  assert.deepEqual(JSON.parse(bots.content[0].text), { bots: [] });
  const blocked = await client.callTool({
    name: "start_broadcast",
    arguments: { botid: "1", confirm: "true", body: { text: "test" } },
  });
  assert.equal(blocked.isError, true);
  assert.match(blocked.content[0].text, /Broadcast not sent/);
  accountKey = undefined;
  assert.equal((await client.callTool({ name: "list_bots" })).isError, true);
  console.log("Worker MCP checks passed");
} finally {
  await client.close();
  await worker.dispose();
}
