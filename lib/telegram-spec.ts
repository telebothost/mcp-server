/**
 * Shared Telegram Bot API spec.
 * Downloaded once into data/telegram-bot-api.json and reused by every tool call.
 * Tool results only include the matched method or type, never this file.
 */

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fetchDocs } from "./catalog/kit.js";

export const TG_SPEC_URL = "https://corefork.telegram.org/bots/api.json";
export const TG_DOCS_URL = "https://core.telegram.org/bots/api";

const DATA_DIR = process.env.TBH_DATA_DIR
  ?? (process.env.VERCEL ? path.join("/tmp", "telebothost-mcp") : path.join(process.cwd(), "data"));
const SPEC_FILE = path.join(DATA_DIR, "telegram-bot-api.json");

export type TgField = { name: string; type: string; required: string; description: string };
type JsonSchema = {
  description?: string;
  type?: string;
  $ref?: string;
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
};
export type TgEntry = { kind: "method" | "type"; name: string; summary: string; schemaName: string; fieldNames: string[] };
export type TgSpec = { version: string; entries: TgEntry[]; schemas: Record<string, JsonSchema> };

let memory: TgSpec | null = null;
let refreshTask: Promise<void> | null = null;

export function startTelegramSpecSync(): void {
  if (!refreshTask) {
    refreshTask = refreshTelegramSpec()
      .catch((err) => {
        console.error("[telebothost-mcp] Telegram spec download failed:", err instanceof Error ? err.message : err);
      })
      .finally(() => {
        refreshTask = null;
      });
  }
}

export async function refreshTelegramSpec(): Promise<void> {
  const doc = await fetchDocs(TG_SPEC_URL, "application/json");
  if (!doc.ok) throw new Error(`Telegram spec HTTP ${doc.status}`);
  const parsed = JSON.parse(doc.text) as { paths?: unknown; info?: { version?: string } };
  if (!parsed.paths || typeof parsed.paths !== "object") throw new Error("Telegram spec has no paths");
  await mkdir(DATA_DIR, { recursive: true });
  const temp = `${SPEC_FILE}.tmp`;
  await writeFile(temp, doc.text);
  await rename(temp, SPEC_FILE);
  memory = indexSpec(doc.text);
  console.log(`[telebothost-mcp] Saved Telegram spec ${parsed.info?.version ?? ""} to ${SPEC_FILE}`);
}

export async function loadTelegramSpec(): Promise<TgSpec> {
  if (memory) return memory;
  try {
    const text = await readFile(SPEC_FILE, "utf8");
    memory = indexSpec(text);
    return memory;
  } catch {
    if (refreshTask) await refreshTask;
    if (memory) return memory;
    await refreshTelegramSpec();
    if (!memory) throw new Error("Telegram spec is not available");
    return memory;
  }
}

function schemaRefName(ref: string | undefined): string | undefined {
  const prefix = "#/components/schemas/";
  return ref?.startsWith(prefix) ? ref.slice(prefix.length) : undefined;
}

function typeLabel(schema: JsonSchema, schemas: Record<string, JsonSchema>, depth = 0): string {
  if (schema.$ref) {
    const name = schemaRefName(schema.$ref);
    const target = name ? schemas[name] : undefined;
    if (target && depth < 2 && !target.properties) return typeLabel(target, schemas, depth + 1);
    return name ?? "object";
  }
  const union = schema.anyOf ?? schema.oneOf;
  if (union && union.length > 0) return union.map((item) => typeLabel(item, schemas, depth + 1)).join(" or ");
  if (schema.type === "array" && schema.items) return `Array of ${typeLabel(schema.items, schemas, depth + 1)}`;
  return schema.type ?? "object";
}

export function telegramFields(schemaName: string, spec: TgSpec): TgField[] {
  const schema = spec.schemas[schemaName];
  if (!schema?.properties) return [];
  const required = new Set(schema.required ?? []);
  return Object.entries(schema.properties).map(([name, prop]) => ({
    name,
    type: typeLabel(prop, spec.schemas),
    required: required.has(name) ? "Yes" : "Optional",
    description: (prop.description ?? "").replace(/\s+/g, " ").trim().slice(0, 400),
  }));
}

function plainSummary(text: string | undefined): string {
  return (text ?? "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\s+/g, " ").trim().slice(0, 500);
}

function indexSpec(text: string): TgSpec {
  const parsed = JSON.parse(text) as {
    info?: { version?: string };
    paths?: Record<string, { post?: { operationId?: string; description?: string; requestBody?: { content?: Record<string, { schema?: JsonSchema }> } } }>;
    components?: { schemas?: Record<string, JsonSchema> };
  };
  const schemas = parsed.components?.schemas ?? {};
  const entries: TgEntry[] = [];
  for (const [apiPath, item] of Object.entries(parsed.paths ?? {})) {
    const op = item.post;
    if (!op) continue;
    const content = op.requestBody?.content ?? {};
    const schema = content["application/json"]?.schema ?? Object.values(content)[0]?.schema;
    const schemaName = schemaRefName(schema?.$ref) ?? "";
    entries.push({
      kind: "method",
      name: op.operationId || apiPath.replace(/^\//, ""),
      summary: plainSummary(op.description),
      schemaName,
      fieldNames: Object.keys(schemas[schemaName]?.properties ?? {}),
    });
  }
  for (const [name, schema] of Object.entries(schemas)) {
    if (name.endsWith("Params") || (!schema.properties && !schema.description)) continue;
    entries.push({
      kind: "type",
      name,
      summary: plainSummary(schema.description),
      schemaName: name,
      fieldNames: Object.keys(schema.properties ?? {}),
    });
  }
  if (entries.length === 0) throw new Error("Telegram spec had no methods");
  return {
    version: parsed.info?.version ? `Bot API ${parsed.info.version}` : "Bot API",
    entries,
    schemas,
  };
}
