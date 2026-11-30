import type { ToolDef } from "../types.js";
import { catalog, json, id } from "./kit.js";

export const logsTools = catalog({ group: "Logs & Analytics", auth: "key" }, [
  {
    name: "get_bot_logs",
    description: "Retrieve runtime and error logs for a bot.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}/logs`)).data),
  },
  {
    name: "clear_bot_logs",
    description: "Clear all logs for a bot. Irreversible. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.delete(`/bot/${id(a, "botid")}/logs`)).data),
  },
  {
    name: "get_bot_analytics",
    description: "Get user growth, activity, and chat-type stats for a bot. Returns total users, active users in 24h/month, new users, and chat type breakdown.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}/analytics`)).data),
  },
]);
