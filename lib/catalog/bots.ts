import type { ToolDef } from "../types.js";
import { catalog, json, binary, arg, id, pick, safeFileLabel, safeZipName } from "./kit.js";

export const botsTools = catalog({ group: "Bot Lifecycle", auth: "key" }, [
  {
    name: "list_bots",
    description:
      "List all bots belonging to the authenticated user, with statistics. Requires API key.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    handler: async (_a, c) => json((await c.get("/bot")).data),
  },
  {
    name: "register_bot",
    description:
      "Register a new bot under your account. Requires sk_* (write) key. Subject to plan-based creation rate limits (e.g. 1 request per 5 min on FREE).",
    inputSchema: {
      type: "object",
      properties: {
        bot_token: { type: "string", description: "Telegram bot token from @BotFather, e.g. 123456789:ABCdef..." },
        bot_name: { type: "string", description: "Optional bot name. Defaults to the Telegram bot first name." },
        run_now: { type: "boolean", description: "Whether to start the bot immediately.", default: false },
      },
      required: ["bot_token"],
    },
    handler: async (a, c) =>
      json(
        (
          await c.post("/bot", {
            bot_token: arg(a, "bot_token"),
            bot_name: a.bot_name,
            run_now: a.run_now,
          })
        ).data,
      ),
  },
  {
    name: "delete_bots",
    description:
      "Soft-delete one or more bots (moved to 10-day backup during which they can be recovered). Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        ids: {
          type: "array",
          items: { type: "integer" },
          description: "A single bot ID or an array of bot IDs to delete.",
        },
      },
      required: ["ids"],
    },
    handler: async (a, c) => json((await c.delete("/bot", { ids: arg(a, "ids") })).data),
  },
  {
    name: "list_deleted_bots",
    description: "List all soft-deleted bots in your 10-day backup window.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    handler: async (_a, c) => json((await c.get("/bot/deleted")).data),
  },
  {
    name: "recover_deleted_bot",
    description:
      "Restore a soft-deleted bot from backup. The bot is recovered with status 0 (disabled) for safety.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID to recover." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.post(`/bot/deleted/${id(a, "botid")}/recover`)).data),
  },
  {
    name: "purge_deleted_bot",
    description:
      "Permanently delete a soft-deleted bot and all associated logs, users, and session records from backup. Irreversible.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID to permanently delete." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.delete(`/bot/deleted/${id(a, "botid")}/permanent`)).data),
  },
  {
    name: "pin_bots",
    description: "Pin or unpin one or more bots. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        ids: { type: "array", items: { type: "integer" }, description: "Bot ID(s) to pin/unpin." },
        pin: { type: "boolean", description: "True to pin, false to unpin." },
      },
      required: ["ids", "pin"],
    },
    handler: async (a, c) => json((await c.patch("/bot/pin", { ids: arg(a, "ids"), pin: arg(a, "pin") })).data),
  },
  {
    name: "get_bot",
    description: "Get detailed profile of a specific bot by ID.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}`)).data),
  },
  {
    name: "update_bot",
    description: "Update bot configuration (name, token, pin, status). Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        name: { type: "string", description: "New display name for this bot." },
        bot_token: { type: "string", description: "Replacement Telegram bot token from BotFather. Omit to keep the current token." },
        pin: { type: "boolean", description: "Pin or unpin the bot in your list." },
        status: { type: "integer", enum: [0, 1], description: "0 = disabled, 1 = enabled." },
      },
      required: ["botid"],
    },
    handler: async (a, c) =>
      json((await c.patch(`/bot/${id(a, "botid")}`, pick(a, ["name", "bot_token", "pin", "status"]))).data),
  },
  {
    name: "export_bot",
    description:
      "Generate a temporary JWT token and download URL for exporting a bot configuration as ZIP (bot.yaml, .env, commands/). The URL is time-limited. Use download_bot with the returned token to fetch the actual ZIP.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}/export`)).data),
  },
  {
    name: "download_bot",
    auth: "public",
    description:
      "Download a bot configuration ZIP package (bot.yaml, .env, commands/) using a temporary JWT token from export_bot. Returns the ZIP as base64-encoded binary. Save the base64 field to a file and decode it to get the ZIP. No API key required (uses JWT).",
    inputSchema: {
      type: "object",
      properties: {
        token: {
          type: "string",
          description: "The temporary download JWT token (from export_bot response).",
        },
        filename: {
          type: "string",
          description: "Optional filename to include in the response metadata.",
        },
      },
      required: ["token"],
    },
    handler: async (a, c) => {
      const res = await c.getBinary("/bot/download", { token: arg(a, "token") });
      const contentType = res.headers.get("Content-Type") ?? "application/zip";
      return binary(res.data, contentType, safeFileLabel(a.filename));
    },
  },
  {
    name: "import_bot",
    description:
      "Import a bot from a ZIP package. The ZIP must contain bot.yaml, .env, and commands/ directory (same structure as exported by export_bot/download_bot). Provide the ZIP as base64-encoded string. Requires sk_* key. Subject to plan-based creation rate limits (e.g. 1 request per 5 min on FREE).",
    inputSchema: {
      type: "object",
      properties: {
        base64: {
          type: "string",
          description: "Base64-encoded ZIP file content (the bot configuration package).",
        },
        filename: {
          type: "string",
          description: "Filename for the upload (default: bot-import.zip).",
          default: "bot-import.zip",
        },
      },
      required: ["base64"],
    },
    handler: async (a, c) => {
      const base64 = a.base64;
      if (typeof base64 !== "string" || base64.length === 0 || base64.length > 8_000_000) {
        throw new Error("Invalid base64");
      }
      const cleaned = base64.replace(/\s/g, "");
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) throw new Error("Invalid base64");

      // Match the original decoder's tolerance for omitted padding and trailing sextets.
      const unpadded = cleaned.replace(/=+$/, "");
      const data = unpadded.length % 4 === 1 ? unpadded.slice(0, -1) : unpadded;
      const bytes: Uint8Array<ArrayBuffer> = "fromBase64" in Uint8Array && typeof Uint8Array.fromBase64 === "function"
        ? Uint8Array.fromBase64(data)
        : Uint8Array.from(atob(data), char => char.charCodeAt(0));
      if (bytes.length === 0 || bytes.length > 6_000_000) throw new Error("Import ZIP is empty or too large");

      const form = new FormData();
      form.append("file", new Blob([bytes], { type: "application/zip" }), safeZipName(a.filename));
      return json((await c.upload("/bot/import", form)).data);
    },
  },
  {
    name: "clone_bot",
    description:
      "Clone an owned bot or a public template bot under your account. Subject to cloning rate limits (1/sec, 5/min, 20/hr). Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID to clone." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.post(`/bot/${id(a, "botid")}/clone`)).data),
  },
  {
    name: "clone_bot_as_child",
    description:
      "Clone a bot as a child bot. Child bots dynamically inherit environment variables and commands/folders from the parent without copying. Requires sk_* key. Subject to cloning rate limits.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric parent bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.post(`/bot/${id(a, "botid")}/clone-child`)).data),
  },
  {
    name: "list_bot_children",
    description: "List all child bots registered under the specified parent bot.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric parent bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}/children`)).data),
  },
  {
    name: "transfer_bot",
    description:
      "Transfer a bot to another user (by email or user ID). The bot is actually cloned into the target's account with blank credentials and reset env vars; the original is preserved.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        target: { type: "string", description: "The target user's email or user ID." },
      },
      required: ["botid", "target"],
    },
    handler: async (a, c) =>
      json((await c.post(`/bot/${id(a, "botid")}/transfer`, { target: arg(a, "target") })).data),
  },
  {
    name: "reset_bot",
    description: "Reset bot logs, sessions, and flag all bot users as just-created. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.post(`/bot/${id(a, "botid")}/reset`)).data),
  },
  {
    name: "toggle_bot_template",
    description: "Toggle the is_template flag for a bot. Templates can be shared publicly and cloned by others.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        is_template: { type: "boolean", description: "True to mark as template, false to unmark." },
      },
      required: ["botid", "is_template"],
    },
    handler: async (a, c) =>
      json(
        (
          await c.patch(`/bot/${id(a, "botid")}/template`, {
            is_template: arg(a, "is_template"),
          })
        ).data,
      ),
  },
  {
    name: "get_bot_readme",
    description: "Get the description and README markdown for a bot (owner-only).",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}/readme`)).data),
  },
  {
    name: "update_bot_readme",
    description:
      "Update bot description and README markdown. Only allowed if the bot is marked as a template. Description max 500 chars, README max 50000 chars.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        description: { type: "string", description: "Short description (max 500 chars)." },
        readme: { type: "string", description: "README markdown (max 50000 chars)." },
      },
      required: ["botid"],
    },
    handler: async (a, c) =>
      json((await c.put(`/bot/${id(a, "botid")}/readme`, pick(a, ["description", "readme"]))).data),
  },
]);
