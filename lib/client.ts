/**
 * TeleBotHost Developer API client.
 *
 * Wraps fetch with:
 *   - Bearer token auth (sk_* or pub_*)
 *   - Automatic JSON serialization / parsing
 *   - Binary (ArrayBuffer) response support for file downloads
 *   - Multipart form-data upload support for file imports
 *   - 429 retry with exponential backoff
 *   - Structured error throwing (TbhApiError)
 *   - Rate-limit header capture
 */

import { isApiKey } from "./api-key.js";
import { SERVER_VERSION } from "./version.js";
import { TbhApiError, type TbhResponse } from "./types.js";

export const DEFAULT_BASE_URL = "https://api.telebothost.com/api/v1";
const MAX_RETRIES = 2;
const REQUEST_TIMEOUT_MS = 15_000;
const MAX_RETRY_DELAY_MS = 5_000;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_BINARY_BYTES = 8 * 1024 * 1024;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

export class TbhClient {
  private readonly apiKey: string | undefined;
  private readonly baseUrl: string;

  /**
   * Pass `apiKey: null` to force an unauthenticated client.
   * Omitting `apiKey` keeps the previous env-var fallback for direct SDK use.
   */
  constructor(opts?: { apiKey?: string | null; baseUrl?: string }) {
    const explicit = opts != null && Object.prototype.hasOwnProperty.call(opts, "apiKey");
    const raw = explicit ? opts?.apiKey ?? undefined : process.env.TELEBOTHOST_API_KEY;
    this.apiKey = raw?.trim() || undefined;
    if (this.apiKey && !isApiKey(this.apiKey)) {
      throw new Error("Refusing to send a malformed TeleBotHost API key");
    }
    this.baseUrl =
      opts?.baseUrl ?? process.env.TELEBOTHOST_API_BASE ?? DEFAULT_BASE_URL;
  }

  /** True when an API key is configured. */
  hasKey(): boolean {
    return !!this.apiKey;
  }

  // -----------------------------------------------------------------------
  // Convenience verbs — JSON in / JSON out
  // -----------------------------------------------------------------------

  get<T = unknown>(path: string, query?: Record<string, unknown>): Promise<TbhResponse<T>> {
    return this.request<T>("GET", path, { query });
  }

  post<T = unknown>(path: string, body?: unknown): Promise<TbhResponse<T>> {
    return this.request<T>("POST", path, { body });
  }

  put<T = unknown>(path: string, body?: unknown): Promise<TbhResponse<T>> {
    return this.request<T>("PUT", path, { body });
  }

  patch<T = unknown>(path: string, body?: unknown): Promise<TbhResponse<T>> {
    return this.request<T>("PATCH", path, { body });
  }

  delete<T = unknown>(path: string, body?: unknown): Promise<TbhResponse<T>> {
    return this.request<T>("DELETE", path, { body });
  }

  // -----------------------------------------------------------------------
  // Binary helpers — for file upload / download
  // -----------------------------------------------------------------------

  /** Download a binary resource. Returns raw ArrayBuffer + content-type. */
  getBinary(
    path: string,
    query?: Record<string, unknown>,
  ): Promise<TbhResponse<ArrayBuffer>> {
    return this.request<ArrayBuffer>("GET", path, { query, binary: true });
  }

  /** Upload a binary body using multipart/form-data. */
  upload<T = unknown>(
    path: string,
    formData: FormData,
  ): Promise<TbhResponse<T>> {
    return this.request<T>("POST", path, { body: formData });
  }

  // -----------------------------------------------------------------------
  // Core request engine
  // -----------------------------------------------------------------------

  private async request<T>(
    method: string,
    path: string,
    opts: {
      query?: Record<string, unknown>;
      body?: unknown;
      binary?: boolean;
    } = {},
  ): Promise<TbhResponse<T>> {
    if (method !== "GET" && method !== "HEAD" && this.apiKey?.startsWith("pub_")) {
      throw new TbhApiError(
        "This action needs a secret sk_* key. A pub_* key is read-only.",
        403,
        null,
      );
    }

    const url = buildApiUrl(this.baseUrl, path, opts.query);
    const headers: Record<string, string> = {
      Accept: opts.binary ? "*/*" : "application/json",
      "User-Agent": `telebothost-mcp/${SERVER_VERSION} (https://github.com/telebothost/mcp-server)`,
    };
    if (this.apiKey) headers.Authorization = `Bearer ${this.apiKey}`;

    let body: string | FormData | undefined;
    if (opts.body !== undefined) {
      if (opts.body instanceof FormData) {
        body = opts.body;
      } else {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(opts.body);
      }
    }

    const idempotent = method === "GET" || method === "HEAD";
    let lastErr: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await fetch(url.toString(), {
          method,
          headers,
          body,
          redirect: "manual",
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
        if (res.status >= 300 && res.status < 400 && res.headers.has("location")) {
          await res.body?.cancel();
          throw new Error("Upstream redirect refused");
        }

        if (res.status === 429 && attempt < MAX_RETRIES) {
          const delayMs = retryDelay(res.headers.get("retry-after"), attempt);
          await res.body?.cancel();
          await sleep(delayMs);
          continue;
        }

        const limit = res.ok
          ? (opts.binary ? MAX_BINARY_BYTES : MAX_JSON_BYTES)
          : 65_536;
        const bytes = await readLimited(res, limit);
        if (opts.binary && res.ok) {
          const copy = new Uint8Array(bytes);
          return { data: copy.buffer as T, status: res.status, headers: res.headers };
        }
        const text = new TextDecoder().decode(bytes);
        if (opts.binary) throw errorFromUpstream(res.status, text);

        let data: unknown;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          data = text;
        }

        if (!res.ok) throw errorFromUpstream(res.status, text, data);
        return { data: data as T, status: res.status, headers: res.headers };
      } catch (err) {
        if (err instanceof TbhApiError) throw err;
        lastErr = err;
        if (idempotent && attempt < MAX_RETRIES) {
          await sleep(Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY_MS));
          continue;
        }
        break;
      }
    }

    throw lastErr ?? new Error("Request failed after retries");
  }
}

/** Build an upstream URL and refuse path traversal, encoding tricks, and off-host targets. */
export function buildApiUrl(baseUrl: string, path: string, query?: Record<string, unknown>): URL {
  let base: URL;
  try {
    base = new URL(baseUrl);
  } catch {
    throw new Error("TELEBOTHOST_API_BASE is not a valid URL");
  }
  if (base.username || base.password) {
    throw new Error("TELEBOTHOST_API_BASE must not include credentials");
  }
  const local = LOCAL_HOSTS.has(base.hostname);
  if (base.protocol !== "https:" && !(base.protocol === "http:" && local)) {
    throw new Error("TELEBOTHOST_API_BASE must use https");
  }
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("%") ||
    /[?#\s\u0000-\u001f\u007f]/.test(path)
  ) {
    throw new Error("Refusing unsafe API path");
  }

  const basePath = base.pathname.replace(/\/$/, "");
  const joined = `${base.origin}${basePath}${path}`;
  const url = new URL(joined);
  if (url.origin !== base.origin || url.pathname !== `${basePath}${path}`) {
    throw new Error("Refusing unsafe API path");
  }
  const segments = url.pathname.slice(basePath.length).split("/").slice(1);
  if (segments.length === 0 || segments.some((seg) => seg === "" || seg === "." || seg === "..")) {
    throw new Error("Refusing unsafe API path");
  }

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (!/^[A-Za-z_][A-Za-z0-9_-]{0,40}$/.test(key)) throw new Error("Invalid query parameter");
      if (value === undefined || value === null || value === "") continue;
      if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
        throw new Error("Invalid query parameter");
      }
      const text = String(value);
      if (text.length > 8192 || /[\u0000-\u001f\u007f]/.test(text)) throw new Error("Invalid query parameter");
      url.searchParams.set(key, text);
    }
  }
  return url;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function retryDelay(retryAfter: string | null, attempt: number): number {
  const parsed = Number(retryAfter);
  const fromHeader = Number.isFinite(parsed) && parsed > 0 ? parsed * 1000 : 0;
  const backoff = Math.min(1000 * 2 ** attempt, MAX_RETRY_DELAY_MS);
  return Math.min(fromHeader > 0 ? fromHeader : backoff, MAX_RETRY_DELAY_MS);
}

async function readLimited(res: Response, max: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > max) {
    await res.body?.cancel();
    throw new Error("Upstream response is too large");
  }
  if (!res.body) {
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.byteLength > max) throw new Error("Upstream response is too large");
    return buf;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel();
      throw new Error("Upstream response is too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function errorFromUpstream(status: number, text: string, data?: unknown): TbhApiError {
  let parsed = data;
  if (parsed === undefined) {
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = text;
    }
  }
  let errMsg =
    (parsed as { message?: string; reason?: string } | null)?.message ||
    (parsed as { reason?: string } | null)?.reason ||
    `HTTP ${status}`;
  if (typeof parsed === "string" && parsed.length > 200) {
    errMsg = `${parsed.slice(0, 200)}... (truncated)`;
  }
  if (status === 403 && typeof parsed === "string" && parsed.includes("cf_chl")) {
    errMsg = "Cloudflare is blocking requests from this server's IP. For authenticated tools, pass your sk_* key via X-Tbh-Api-Key. For public endpoints, run the MCP locally (npm start).";
  }
  const safeData = typeof parsed === "string" ? errMsg : parsed;
  return new TbhApiError(String(errMsg).slice(0, 500), status, safeData);
}
