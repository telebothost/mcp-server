import type { ToolDef } from "../types.js";
import { catalog, json, id, pick } from "./kit.js";

export const storageTools = catalog({ group: "Bot Storage", auth: "key" }, [
  {
    name: "get_bot_storage_stats",
    description: "Get sync and async storage size and key metrics for a bot and its users.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        refresh: { type: "boolean", description: "Bypass cache if true." },
      },
      required: ["botid"],
    },
    handler: async (a, c) =>
      json((await c.get(`/bot/${id(a, "botid")}/storage/stats`, { refresh: a.refresh })).data),
  },
  {
    name: "get_bot_storage_keys",
    description: "List bot storage keys (without values) for sync and async storage.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        refresh: { type: "boolean", description: "Bypass cache if true." },
      },
      required: ["botid"],
    },
    handler: async (a, c) =>
      json((await c.get(`/bot/${id(a, "botid")}/storage/data`, { refresh: a.refresh })).data),
  },
  {
    name: "clear_bot_storage",
    description:
      "Permanently delete all sync and async props for the bot and its user props. Irreversible. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.delete(`/bot/${id(a, "botid")}/storage/data`)).data),
  },
  {
    name: "migrate_bot_storage",
    description:
      "Migrate sync Bot.setProp data to async db.xx storage. Start with dryRun=true to preview. Confirm before migrating, overwriting or deleting source data.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        scope: { type: "string", description: "Migrate bot properties, user properties, or both.", enum: ["bot", "user", "both"], default: "both" },
        dryRun: { type: "boolean", default: false, description: "Preview without making changes." },
        overwrite: { type: "boolean", description: "Replace existing destination values when keys conflict.", default: false },
        deleteSource: { type: "boolean", default: false, description: "Delete source data after migration." },
      },
      required: ["botid"],
    },
    handler: async (a, c) =>
      json(
        (await c.post(
          `/bot/${id(a, "botid")}/storage/migrate`,
          pick(a, ["scope", "dryRun", "overwrite", "deleteSource"]),
        )).data,
      ),
  },
]);
