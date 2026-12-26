import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { Miniflare } from "miniflare";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { allTools, toolCatalog } from "../lib/tools.ts";

const token = randomUUID();
const key = "pub_" + Array.from({ length: 3 }, () => randomUUID()).join(".");
const url = new URL("https://mcp-server.test-account.workers.dev/mcp");
const worker = new Miniflare({
  workers: [{
    config: {
      name: "worker-test",
      compatibilityDate: "2026-12-01",
      compatibilityFlags: ["nodejs_compat"],
      manifest: {
        mainModule: "index.js",
        modules: { "index.js": { type: "esm", contents: readFileSync(".wrangler/test-bundle/index.js", "utf8") } },
      },
      env: { MCP_API_KEY: { type: "text", value: token } },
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
try {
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
