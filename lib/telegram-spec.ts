/**
 * Shared Telegram Bot API spec.
 * Downloaded once into data/telegram-bot-api.json and reused by every tool call.
 * Tool results only include the matched method or type, never this file.
 */

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fetchDocs } from "./catalog/kit.js";

import { indexSpec, TG_SPEC_URL, type TgSpec } from "./telegram.js";

const DATA_DIR = process.env.TBH_DATA_DIR
  ?? (process.env.VERCEL ? path.join("/tmp", "telebothost-mcp") : path.join(process.cwd(), "data"));
const SPEC_FILE = path.join(DATA_DIR, "telegram-bot-api.json");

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
