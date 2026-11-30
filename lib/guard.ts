/**
 * Request guards shared by the Node server and the Vercel handler.
 * Header values, API keys, and hostnames are treated as attacker-controlled.
 */

import { createHash, timingSafeEqual } from "node:crypto";

export type HeaderBag = Record<string, string | string[] | undefined>;

/** Single header value. Duplicate headers are rejected instead of joined. */
export function headerValue(value: string | string[] | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  return value;
}

/**
 * TeleBotHost keys look like `sk_<id>.<secret>.<sig>` or `pub_...`.
 * The charset is base64url plus dots. Length matches utils/apiKeyUtil.js.
 */
const API_KEY_RE = /^(sk_|pub_)[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}$/;

export function isApiKey(value: string | undefined | null): boolean {
  if (typeof value !== "string") return false;
  const key = value.trim();
  return key.length >= 40 && key.length <= 200 && API_KEY_RE.test(key);
}

/** Hash both sides so the comparison does not leak the secret's length. */
export function secretEqual(left: string, right: string): boolean {
  if (typeof left !== "string" || typeof right !== "string") return false;
  if (!left || !right) return false;
  const a = createHash("sha256").update(left).digest();
  const b = createHash("sha256").update(right).digest();
  return timingSafeEqual(a, b);
}

export function mcpTokenConfigured(): boolean {
  return typeof process.env.MCP_AUTH_TOKEN === "string" && process.env.MCP_AUTH_TOKEN.length > 0;
}

export function mcpAuthorized(authorization: string | undefined): boolean {
  const expected = process.env.MCP_AUTH_TOKEN;
  if (!expected) return false;
  if (!authorization?.startsWith("Bearer ")) return false;
  const presented = authorization.slice("Bearer ".length).trim();
  return secretEqual(presented, expected);
}

/** Browsers send this on cross-origin fetch. MCP desktop clients do not. */
export function isCrossSite(headers: HeaderBag): boolean {
  const site = headerValue(headers["sec-fetch-site"]);
  return site === "cross-site" || site === "same-site";
}

const HOST_RE =
  /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(?:\.(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?))*(?::\d{1,5})?$/;
const LOOPBACK_HOST_RE = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i;

export function trustProxy(): boolean {
  return (
    process.env.TRUST_PROXY === "1" ||
    process.env.VERCEL === "1" ||
    process.env.RENDER === "true"
  );
}

export function isLoopbackHost(host: string | undefined): boolean {
  if (!host) return false;
  return LOOPBACK_HOST_RE.test(host.trim());
}

export function isLoopbackPeer(ip: string | undefined): boolean {
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

/** First forwarded value, only when this process is actually behind a proxy. */
export function requestHost(headers: HeaderBag): string | undefined {
  const raw = trustProxy()
    ? headerValue(headers["x-forwarded-host"]) ?? headerValue(headers.host)
    : headerValue(headers.host);
  if (!raw) return undefined;
  const host = raw.split(",")[0]?.trim() ?? "";
  if (!host || host.length > 253) return undefined;
  if (!HOST_RE.test(host) && !LOOPBACK_HOST_RE.test(host)) return undefined;
  return host;
}

export function clientIp(headers: HeaderBag, socketIp?: string): string {
  if (trustProxy()) {
    const xff = headerValue(headers["x-forwarded-for"]);
    const first = xff?.split(",")[0]?.trim();
    if (first && /^[A-Za-z0-9.:]{1,64}$/.test(first)) return first;
  }
  if (socketIp && /^[A-Za-z0-9.:]{1,64}$/.test(socketIp)) return socketIp;
  return "unknown";
}

interface Bucket {
  count: number;
  reset: number;
}

const buckets = new Map<string, Bucket>();

/** Fixed window. Returns false when the caller is over the limit. */
export function consumeRate(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const id = key.slice(0, 80);
  let bucket = buckets.get(id);
  if (!bucket || now >= bucket.reset) {
    bucket = { count: 0, reset: now + windowMs };
    buckets.set(id, bucket);
  }
  bucket.count += 1;
  if (buckets.size > 20_000) {
    for (const [name, entry] of buckets) {
      if (now >= entry.reset) buckets.delete(name);
    }
  }
  return bucket.count <= limit;
}

export const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'unsafe-inline'; img-src data:; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'none'; connect-src 'none'",
};

export const JSON_HEADERS: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};
