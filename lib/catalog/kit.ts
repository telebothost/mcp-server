/**
 * Shared helpers for MCP tool modules.
 * Path segments are validated here so a tool argument cannot retarget the API.
 */

import type { ToolDef, ToolResult } from "../types.js";
import { SERVER_VERSION } from "../version.js";

export function json(data: unknown): ToolResult {
  const text = JSON.stringify(data, null, 2) ?? "null";
  const result: ToolResult = { content: [{ type: "text", text }] };
  // Keep the original text for older clients. Avoid duplicating large responses.
  if (text.length <= 64_000) {
    result.structuredContent = data && typeof data === "object" && !Array.isArray(data)
      ? data : { data: data ?? null };
  }
  return result;
}

// Older Node runtimes lack the native Uint8Array base64 methods.
function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function binary(data: ArrayBuffer, contentType: string, filename?: string): ToolResult {
  const bytes = new Uint8Array(data);
  const base64 = "toBase64" in bytes && typeof bytes.toBase64 === "function"
    ? bytes.toBase64()
    : encodeBase64(bytes);
  return {
    content: [{
      type: "text",
      text: JSON.stringify({
        success: true,
        content_type: contentType,
        filename: filename ?? null,
        size_bytes: bytes.length,
        size_kb: Math.round((bytes.length / 1024) * 100) / 100,
        encoding: "base64",
        base64,
      }, null, 2),
    }],
  };
}

export function arg<T>(args: Record<string, unknown>, key: string): T {
  return args[key] as T;
}

const PATH_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,128}$/;

export function id(args: Record<string, unknown>, key: string): string {
  const value = args[key];
  const text =
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0
      ? String(value)
      : value;
  if (typeof text !== "string" || !PATH_ID.test(text)) throw new Error(`Invalid ${key}`);
  return text;
}

export function pick(args: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(args, key) && args[key] !== undefined) out[key] = args[key];
  }
  return out;
}

export function safeFileLabel(name: unknown): string | undefined {
  if (typeof name !== "string") return undefined;
  const base = name.split(/[/\\]/).pop() ?? "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$/.test(base) || base.includes("..")) return undefined;
  return base;
}

export function safeZipName(name: unknown): string {
  if (typeof name !== "string") return "bot-import.zip";
  const base = name.split(/[/\\]/).pop() ?? "";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.zip$/i.test(base) || base.includes("..")) return "bot-import.zip";
  return base;
}

export function snippets(text: string, query: string, count = 5): string[] {
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  const results: string[] = [];
  let pos = 0;
  while (results.length < count) {
    const idx = lower.indexOf(q, pos);
    if (idx === -1) break;
    const start = Math.max(0, idx - 200);
    const end = Math.min(text.length, idx + q.length + 200);
    results.push(text.slice(start, end).trim());
    pos = idx + q.length;
  }
  return results;
}

export function searchQuery(args: Record<string, unknown>): string {
  const query = args.query;
  if (typeof query !== "string") throw new Error("Invalid query");
  const trimmed = query.trim();
  if (!trimmed || trimmed.length > 120) throw new Error("Invalid query");
  return trimmed;
}

export function resultLimit(value: unknown, fallback: number, max: number): number {
  const n = typeof value === "number" ? value : fallback;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(1, Math.floor(n)));
}

const DOCS_MAX_BYTES = 4 * 1024 * 1024;

export async function fetchDocs(url: string, accept: string): Promise<{ status: number; ok: boolean; text: string }> {
  const res = await fetch(url, {
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: accept, "User-Agent": `telebothost-mcp/${SERVER_VERSION}` },
  });
  if (res.status >= 300 && res.status < 400 && res.headers.has("location")) {
    await res.body?.cancel();
    throw new Error("Upstream redirect refused");
  }
  const declared = Number(res.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > DOCS_MAX_BYTES) {
    await res.body?.cancel();
    throw new Error("Docs response is too large");
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > DOCS_MAX_BYTES) throw new Error("Docs response is too large");
  return { status: res.status, ok: res.ok, text: new TextDecoder().decode(buf) };
}

/** Stamp every tool with its docs group and default auth. A tool may override either. */
export function catalog(
  meta: { group: string; auth?: "public" | "key" },
  tools: ToolDef[],
): ToolDef[] {
  return tools.map((tool) => ({
    auth: meta.auth ?? "key",
    group: meta.group,
    ...tool,
  }));
}
