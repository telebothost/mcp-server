import type { ToolDef } from "../types.js";
import { catalog, json, arg, id, pick } from "./kit.js";

const commandTools: ToolDef[] = [
  {
    name: "list_commands",
    description: "List all commands and command folders registered for a bot.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}/commands`)).data),
  },
  {
    name: "create_command",
    description:
      "Create a TBL command. Check list_commands first. Use answer for a static reply or code for logic. Subject to creation rate limits (10/sec, 30/min, 200/hr) and bot capacity cap (1000 commands, 10MB total).",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        name: { type: "string", description: "Command trigger, e.g. /start" },
        code: { type: "string", maxLength: 100000, description: "TBL Logic field. Supply JavaScript for the hosted command runtime, without a command header. Verify helpers with read_tbl_doc.", default: "" },
        answer: { type: "string", maxLength: 10000, description: "Static reply text (max 10K chars).", default: "" },
        parse_mode: { type: "string", description: "Telegram parse mode: Markdown, HTML, etc." },
        keyboard: { type: "string", description: "Keyboard identifier, e.g. main_menu" },
        aliases: { type: "array", items: { type: "string" }, description: "Alternative triggers." },
        allow_only_group: { type: "boolean", description: "Restrict the command to group chats.", default: false },
        need_reply: { type: "boolean", description: "Send answer first, then run code with the next reply in message.", default: false },
        is_web: { type: "integer", description: "Use 1 to enable public web access or 0 to disable it.", minimum: 0, maximum: 1, default: 0 },
        folder: { type: ["string", "null"], description: "Existing folder name or null for no folder." },
      },
      required: ["botid", "name"],
    },
    handler: async (a, c) =>
      json(
        (await c.post(
          `/bot/${id(a, "botid")}/commands`,
          pick(a, ["name", "code", "answer", "parse_mode", "keyboard", "aliases", "allow_only_group", "need_reply", "is_web", "folder"]),
        )).data,
      ),
  },
  {
    name: "delete_commands",
    description: "Delete one or more commands from a bot in a single batch operation.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        ids: { type: "array", items: { type: "integer" }, description: "Array of command database IDs to delete." },
      },
      required: ["botid", "ids"],
    },
    handler: async (a, c) =>
      json((await c.delete(`/bot/${id(a, "botid")}/commands`, { ids: arg(a, "ids") })).data),
  },
  {
    name: "list_deleted_commands",
    description: "List all soft-deleted commands for a bot (recoverable for 7 days).",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/bot/${id(a, "botid")}/commands/deleted`)).data),
  },
  {
    name: "recover_deleted_command",
    description: "Restore a soft-deleted command by its deletion record ID back into the bot's active commands.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        deletedid: { type: "string", description: "The ObjectId of the soft-deleted command record." },
      },
      required: ["botid", "deletedid"],
    },
    handler: async (a, c) =>
      json(
        (await c.post(`/bot/${id(a, "botid")}/commands/deleted/${id(a, "deletedid")}/recover`)).data,
      ),
  },
];

const moreCommandTools: ToolDef[] = [
  {
    name: "get_command",
    description: "Get the full details of a single command by its ID, including code, answer, keyboard, and aliases.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        commandid: { type: "string", description: "The numeric command ID." },
      },
      required: ["botid", "commandid"],
    },
    handler: async (a, c) =>
      json((await c.get(`/bot/${id(a, "botid")}/commands/${id(a, "commandid")}`)).data),
  },
  {
    name: "update_command",
    description: "Edit an existing TBL command. Read get_command first and send only the fields to change. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        commandid: { type: "string", description: "The numeric command ID." },
        name: { type: "string", description: "New command trigger, e.g. /start" },
        code: { type: "string", maxLength: 100000, description: "TBL Logic field. Supply JavaScript for the hosted command runtime, without a command header. Verify helpers with read_tbl_doc." },
        answer: { type: "string", maxLength: 10000, description: "Static reply text (max 10K chars)." },
        parse_mode: { type: "string", description: "Telegram parse mode: Markdown, HTML, etc." },
        keyboard: { type: "string", description: "Keyboard configuration for this command." },
        aliases: { type: "array", description: "Alternative triggers for this command.", items: { type: "string" } },
        allow_only_group: { type: "boolean", description: "Restrict the command to group chats." },
        need_reply: { type: "boolean", description: "Send answer first, then run code with the next reply in message." },
        is_web: { type: "integer", description: "Use 1 to enable public web access or 0 to disable it.", minimum: 0, maximum: 1 },
        folder: { type: ["string", "null"], description: "Folder name (null to remove from folder)." },
      },
      required: ["botid", "commandid"],
    },
    handler: async (a, c) =>
      json(
        (await c.patch(
          `/bot/${id(a, "botid")}/commands/${id(a, "commandid")}`,
          pick(a, ["name", "code", "answer", "parse_mode", "keyboard", "aliases", "allow_only_group", "need_reply", "is_web", "folder"]),
        )).data,
      ),
  },
  {
    name: "delete_command",
    description: "Soft-delete a single command by its ID (recoverable for 7 days). Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        commandid: { type: "string", description: "The numeric command ID." },
      },
      required: ["botid", "commandid"],
    },
    handler: async (a, c) =>
      json((await c.delete(`/bot/${id(a, "botid")}/commands/${id(a, "commandid")}`)).data),
  },
  {
    name: "permanently_delete_command",
    description: "Permanently delete a soft-deleted command record. Irreversible. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        deletedid: { type: "string", description: "The ObjectId of the soft-deleted command record." },
      },
      required: ["botid", "deletedid"],
    },
    handler: async (a, c) =>
      json((await c.delete(`/bot/${id(a, "botid")}/commands/deleted/${id(a, "deletedid")}`)).data),
  },
  {
    name: "list_command_folders",
    description: "List all command folders for a bot.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) =>
      json((await c.get(`/bot/${id(a, "botid")}/commands/folders`)).data),
  },
  {
    name: "create_command_folder",
    description: "Create a new command folder to organise commands. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        name: { type: "string", description: "Folder name." },
      },
      required: ["botid", "name"],
    },
    handler: async (a, c) =>
      json((await c.post(`/bot/${id(a, "botid")}/commands/folders`, { name: arg(a, "name") })).data),
  },
  {
    name: "update_command_folder",
    description: "Rename a command folder. Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        folderid: { type: "string", description: "The folder ID." },
        name: { type: "string", description: "New folder name." },
      },
      required: ["botid", "folderid", "name"],
    },
    handler: async (a, c) =>
      json((await c.patch(`/bot/${id(a, "botid")}/commands/folders/${id(a, "folderid")}`, { name: arg(a, "name") })).data),
  },
  {
    name: "delete_command_folder",
    description: "Delete a command folder. Commands inside are unassigned (not deleted). Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        folderid: { type: "string", description: "The folder ID." },
      },
      required: ["botid", "folderid"],
    },
    handler: async (a, c) =>
      json((await c.delete(`/bot/${id(a, "botid")}/commands/folders/${id(a, "folderid")}`)).data),
  },
];
export const commandsTools = catalog({ group: "Commands", auth: "key" }, [...commandTools, ...moreCommandTools]);
