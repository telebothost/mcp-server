import type { ToolDef } from "../types.js";
import { fetchTelegramSpec, telegramFields, TG_DOCS_URL, TG_SPEC_URL, type TgEntry } from "../telegram.js";
import { decodeHTML } from "entities";
import { catalog, fetchDocs, json, resultLimit, searchQuery, snippets } from "./kit.js";

const DOCS_ORIGIN = "https://docs.telebothost.com";
const DOCS_INDEX = `${DOCS_ORIGIN}/llms.txt`;
const PAGE_TEXT_MAX = 12_000;

type DocPage = { section: string; path: string };

let indexCache: { at: number; pages: DocPage[] } | null = null;

async function loadDocIndex(): Promise<DocPage[]> {
  if (indexCache && Date.now() - indexCache.at < 10 * 60 * 1000) return indexCache.pages;
  let doc: { status: number; ok: boolean; text: string };
  try {
    doc = await fetchDocs(DOCS_INDEX, "text/plain");
  } catch (e) {
    throw new Error(`Network error fetching TeleBotHost docs: ${(e as Error).message}`);
  }
  if (!doc.ok) {
    if (doc.status === 403) {
      throw new Error(`Cloudflare is blocking this request from the server's IP. Open ${DOCS_ORIGIN}/for-agents/ manually.`);
    }
    throw new Error(`Failed to fetch TeleBotHost docs index: ${doc.status}`);
  }
  const pages: DocPage[] = [];
  let section = "Docs";
  for (const raw of doc.text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("# ")) continue;
    if (line.startsWith("## ")) {
      section = line.slice(3).trim();
      continue;
    }
    if (line.startsWith("/") && isDocPath(line)) pages.push({ section, path: line });
  }
  if (pages.length === 0) throw new Error("TeleBotHost docs index was empty");
  indexCache = { at: Date.now(), pages };
  return pages;
}

function isDocPath(path: string): boolean {
  return path === "/" || /^\/[a-z0-9][a-z0-9/_-]*\/$/.test(path);
}

function normalizeDocPath(value: unknown): string {
  if (typeof value !== "string") throw new Error("Invalid path");
  let path = value.trim();
  if (!path.startsWith("/")) path = `/${path}`;
  if (path.length > 1 && !path.endsWith("/")) path = `${path}/`;
  if (!isDocPath(path) || path.includes("..") || path.includes("//")) throw new Error("Invalid path");
  return path;
}

function articleText(html: string): string {
  const start = html.search(/<article\b/i);
  const slice = start >= 0 ? html.slice(start) : html;
  const end = slice.search(/<\/article>/i);
  const article = end >= 0 ? slice.slice(0, end) : slice;
  // Highlighted JS wraps tokens in spans. Inserting spaces between them
  // changes strings and operators, and collapsing newlines breaks // comments.
  return decodeHTML(article
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<pre\b[^>]*>/gi, "\n~~~\n")
    .replace(/<\/pre>/gi, "\n~~~\n")
    .replace(/<br\b[^>]*>|<\/(?:p|li|tr|h[1-6]|div)>/gi, "\n")
    .replace(/<\/(?:td|th)>/gi, "\t")
    .replace(/<[^>]+>/g, "")).trim();
}

async function readDocPage(path: string, offset = 0) {
  const url = `${DOCS_ORIGIN}${path}`;
  const doc = await fetchDocs(url, "text/html");
  if (!doc.ok) throw new Error(`Failed to fetch ${url}: ${doc.status}`);
  const text = articleText(doc.text);
  const next = offset + PAGE_TEXT_MAX;
  return { url, text: text.slice(offset, next), truncated: text.length > next,
    nextOffset: text.length > next ? next : undefined };
}

// Rank known helper names against the live index, never fetch an unlisted path.
const topics = new Map([
  ["tbl", "/learning-tbl/"], ["learntbl", "/learning-tbl/"],
  ["firstcommand", "/start-here/write-your-first-command/"],
  ["botsendmessage", "/bot-instance/sending-messages/"],
  ["apisendmessage", "/api-instance/sending-messages/"],
  ["botruncommand", "/bot-instance/running-commands/"],
  ["needreply", "/getting-started-with-tbl/handle-need-reply/"],
  ["inlinekeyboard", "/api-instance/inline-keyboards/"],
  ["httpget", "/http-instance/making-requests/"], ["httppost", "/http-instance/making-requests/"],
  ["storage", "/db-instance/"], ["dbuser", "/db-instance/user/"], ["dbbot", "/db-instance/bot/"],
]);

function scoreDocPage(page: DocPage, query: string): number {
  const tokens = query.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length >= 2);
  const path = page.path.toLowerCase();
  const section = page.section.toLowerCase();
  const segments = path.split("/").filter(Boolean);
  let score = 0;
  const compact = query.toLowerCase().replace(/[^a-z0-9]+/g, "");
  if (topics.get(compact) === path) score += 100;
  if (compact.length >= 3 && path.replace(/[^a-z0-9]+/g, "").includes(compact)) score += 8;
  if (section.includes(query.toLowerCase())) score += 6;
  for (const token of tokens) {
    if (segments.includes(token)) score += 5;
    else if (segments.some((segment) => segment.includes(token) || token.startsWith(segment.slice(0, 4)))) score += 2;
    if (section.includes(token)) score += 3;
  }
  return score;
}

function scoreTelegramEntry(entry: TgEntry, query: string): number {
  const q = query.toLowerCase();
  const slug = q.replace(/[^a-z0-9]+/g, "");
  const name = entry.name.toLowerCase();
  if (name === q || name.replace(/[^a-z0-9]+/g, "") === slug) return 100;
  if (entry.fieldNames.some((field) => field.toLowerCase() === q)) return 70;
  if (slug.length >= 3 && name.startsWith(q)) return 60;
  if (slug.length >= 4 && (name.includes(slug) || entry.summary.toLowerCase().includes(q))) return 20;
  return 0;
}

function telegramName(value: unknown): string {
  if (typeof value !== "string") throw new Error("Invalid name");
  const name = value.trim().replace(/^#/, "");
  if (!/^[A-Za-z][A-Za-z0-9_]{0,80}$/.test(name)) throw new Error("Invalid name");
  return name;
}

export const docsSearchTools = catalog({ group: "Docs Search", auth: "public" }, [
  {
    name: "search_tbh_api_docs",
    description:
      "Search the TeleBotHost Developer API (REST) documentation. Fetches the live OpenAPI spec and returns matching endpoints with method, path, summary, description, and parameters. Use this to find what API endpoints exist, their required params, and authentication requirements.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, maxLength: 120, description: "Keyword or phrase to search (e.g. 'broadcast', 'clone bot', 'env var')." },
        limit: { type: "integer", minimum: 1, maximum: 20, description: "Max results to return (default 10).", default: 10 },
      },
      required: ["query"],
    },
    handler: async (a, _c) => {
      const query = searchQuery(a);
      const limit = resultLimit(a.limit, 10, 20);

      let doc: { status: number; ok: boolean; text: string };
      try {
        doc = await fetchDocs("https://api.telebothost.com/api/v1/docs/openapi.json", "application/json");
      } catch (e) {
        throw new Error(`Network error fetching API docs: ${(e as Error).message}`);
      }
      if (!doc.ok) {
        if (doc.status === 403) {
          return json({ query, count: 0, results: [], error: "Cloudflare is blocking this request from the server's IP. Run the MCP locally (npm start) for docs search to work, or open https://api.telebothost.com/api/v1/docs manually." });
        }
        throw new Error(`Failed to fetch API docs: ${doc.status}`);
      }
      const spec = JSON.parse(doc.text) as Record<string, unknown>;
      const paths = (spec.paths ?? {}) as Record<string, Record<string, unknown>>;

      const results: unknown[] = [];
      const q = query.toLowerCase();

      for (const [path, methods] of Object.entries(paths)) {
        if (results.length >= limit) break;
        for (const [method, op] of Object.entries(methods)) {
          if (!["get", "post", "put", "patch", "delete"].includes(method)) continue;
          const o = op as Record<string, unknown>;
          const searchable = [
            o.operationId, o.summary, o.description, path,
            ...(((o.tags) as string[]) ?? []),
          ].filter(Boolean).join(" ").toLowerCase();

          if (searchable.includes(q)) {
            const params = (o.parameters as Array<Record<string, unknown>> | undefined) ?? [];
            const body = o.requestBody as Record<string, unknown> | undefined;
            results.push({
              method: method.toUpperCase(),
              path,
              operationId: o.operationId,
              summary: o.summary,
              description: typeof o.description === "string" ? o.description.slice(0, 300) : undefined,
              tags: o.tags,
              parameters: params.map(p => ({ name: p.name, in: p.in, required: p.required, description: p.description })),
              hasRequestBody: !!body,
            });
          }
          if (results.length >= limit) break;
        }
      }

      return json({ query, count: results.length, results });
    },
  },
  {
    name: "search_tbl_docs",
    description:
      "Learn TBL or look up a helper before writing bot code. Search the official TeleBotHost index for one topic such as need_reply or Bot.sendMessage. Returns ranked paths and excerpts. Pass a path to read_tbl_doc for syntax and examples.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, maxLength: 120, description: "Topic or keyword (e.g. 'user', 'HTTP.post', 'need_reply', 'modules.lodash', 'inline keyboard')." },
        limit: { type: "integer", minimum: 1, maximum: 8, description: "Max pages to return (default 5).", default: 5 },
      },
      required: ["query"],
    },
    handler: async (a, _c) => {
      const query = searchQuery(a);
      const limit = resultLimit(a.limit, 5, 8);
      const pages = await loadDocIndex();
      const ranked = pages
        .map((page) => ({ page, score: scoreDocPage(page, query) }))
        .filter((hit) => hit.score >= 4)
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      const bodies = await Promise.all(ranked.slice(0, 2).map(async (hit) => {
        try {
          const page = await readDocPage(hit.page.path);
          const found = snippets(page.text, query, 2);
          return {
            path: hit.page.path,
            excerpt: found.length > 0 ? found : [page.text.slice(0, 700)].filter(Boolean),
          };
        } catch {
          return { path: hit.page.path, excerpt: [] as string[] };
        }
      }));
      const byPath = new Map(bodies.map((body) => [body.path, body.excerpt]));

      return json({
        query,
        source: DOCS_ORIGIN,
        index: DOCS_INDEX,
        count: ranked.length,
        results: ranked.map((hit) => ({
          path: hit.page.path,
          url: `${DOCS_ORIGIN}${hit.page.path}`,
          section: hit.page.section,
          excerpts: byPath.get(hit.page.path) ?? [],
        })),
        tip: ranked.length === 0
          ? `No page matched. Open ${DOCS_ORIGIN}/for-agents/ or try a shorter term such as user, webhook, or modules.`
          : "Call read_tbl_doc with the best path for the full page. Open one page at a time.",
      });
    },
  },
  {
    name: "read_tbl_doc",
    description:
      "Read official TBL documentation with code examples. Start at /start-here/how-tbl-runs/ or use a path from search_tbl_docs. If truncated, repeat with offset set to nextOffset.",
    inputSchema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Docs path, e.g. /globals/user/." },
        offset: { type: "integer", minimum: 0, default: 0, description: "Use the previous result's nextOffset to continue the same page." },
      },
      required: ["path"],
    },
    handler: async (a, _c) => {
      const path = normalizeDocPath(a.path);
      const offset = a.offset ?? 0;
      if (typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0) throw new Error("Invalid offset");
      const pages = await loadDocIndex();
      const page = pages.find((item) => item.path === path);
      if (!page) throw new Error(`Unknown docs path. Search with search_tbl_docs first. Index: ${DOCS_INDEX}`);
      const body = await readDocPage(path, offset);
      return json({
        path,
        url: body.url,
        section: page.section,
        truncated: body.truncated,
        nextOffset: body.nextOffset,
        text: body.text,
      });
    },
  },
  {
    name: "search_telegram_docs",
    description:
      "Look up one Telegram Bot API method or type from the shared local spec (data/telegram-bot-api.json, refreshed from corefork.telegram.org at startup). Returns only the match, not the spec. An exact name includes that method's current fields. Use read_telegram_doc for the full field list.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 1, maxLength: 120, description: "Method, object, or topic (e.g. 'sendMessage', 'InlineKeyboardButton', 'chat_id'). Matching is case-insensitive." },
        limit: { type: "integer", minimum: 1, maximum: 5, description: "Max sections to return (default 3).", default: 3 },
      },
      required: ["query"],
    },
    handler: async (a, _c, loadTelegramSpec = fetchTelegramSpec) => {
      const query = searchQuery(a);
      const limit = resultLimit(a.limit, 3, 5);
      const spec = await loadTelegramSpec();
      const ranked = spec.entries
        .map((entry) => ({ entry, score: scoreTelegramEntry(entry, query) }))
        .filter((hit) => hit.score > 0)
        .sort((left, right) => right.score - left.score || left.entry.name.length - right.entry.name.length)
        .slice(0, limit);
      return json({
        query,
        source: TG_SPEC_URL,
        version: spec.version,
        count: ranked.length,
        results: ranked.map((hit) => ({
          kind: hit.entry.kind,
          name: hit.entry.name,
          url: `${TG_DOCS_URL}#${hit.entry.name.toLowerCase()}`,
          summary: hit.entry.summary,
          fields: hit.score === 100 ? telegramFields(hit.entry.schemaName, spec) : undefined,
        })),
        tip: ranked.length === 0
          ? "No section matched. Try the exact method or type name, such as sendMessage or InlineKeyboardMarkup."
          : "Exact matches include the current field list. Call read_telegram_doc with the section name for the full table.",
      });
    },
  },
  {
    name: "read_telegram_doc",
    description:
      "Read one method or type from the Telegram Bot API specification. Returns that section only. Pass a name from search_telegram_docs, such as sendMessage or Message.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Method or type name, e.g. sendMessage or InlineKeyboardButton." },
      },
      required: ["name"],
    },
    handler: async (a, _c, loadTelegramSpec = fetchTelegramSpec) => {
      const name = telegramName(a.name);
      const spec = await loadTelegramSpec();
      const needle = name.toLowerCase();
      const entry = spec.entries.find((item) => item.kind === "method" && item.name.toLowerCase() === needle)
        ?? spec.entries.find((item) => item.name.toLowerCase() === needle);
      if (!entry) throw new Error(`Unknown Telegram API name "${name}". Search with search_telegram_docs first.`);
      const fields = telegramFields(entry.schemaName, spec);
      return json({
        kind: entry.kind,
        name: entry.name,
        url: `${TG_DOCS_URL}#${entry.name.toLowerCase()}`,
        source: TG_SPEC_URL,
        version: spec.version,
        summary: entry.summary,
        field_count: fields.length,
        fields,
      });
    },
  },
]);
