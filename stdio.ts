/**
 * Claude Desktop stdio transport.
 * One JSON-RPC message per line on stdin, one response per line on stdout.
 * Logs stay on stderr so they do not break the protocol.
 */
import { createInterface } from "node:readline";
import { isApiKey } from "./lib/guard.js";
import { dispatchRpc } from "./lib/rpc.js";

const envKey = process.env.TELEBOTHOST_API_KEY?.trim();
const apiKey = isApiKey(envKey) ? envKey : undefined;

const input = createInterface({ input: process.stdin });
input.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  void dispatchRpc(JSON.parse(trimmed), apiKey).then((result) => {
    if (result.body != null) process.stdout.write(`${JSON.stringify(result.body)}\n`);
  }).catch((err) => {
    const message = err instanceof Error ? err.message : "Invalid message";
    process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message } })}\n`);
  });
});
