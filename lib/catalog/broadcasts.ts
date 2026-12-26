import type { ToolDef } from "../types.js";
import { catalog, json, id, pick } from "./kit.js";

export const broadcastsTools = catalog({ group: "Broadcasts", auth: "key" }, [
  {
    name: "start_broadcast",
    description:
      "Start a broadcast job that sends a message to all bot subscribers matching the given filters. ⚠️ This sends real Telegram messages to many users — use with caution.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "The numeric bot ID." },
        method: { type: "string", description: "Telegram API method, e.g. sendMessage.", default: "sendMessage" },
        body: {
          type: "object",
          properties: { text: { type: "string", description: "Message text to broadcast." } },
          description: "Message body sent to each subscriber.",
        },
        filters: {
          description: "Restrict recipients. Review the audience and message before confirming.",
          type: "object",
          properties: {
            chatType: {
              oneOf: [
                { type: "string", enum: ["all", "private", "group", "channel"] },
                { type: "array", items: { type: "string", enum: ["all", "private", "group", "channel"] } },
              ],
              description: "Target specific chat types.",
            },
            premiumOnly: { type: "boolean", description: "Only send to Telegram Premium subscribers." },
          },
        },
        confirm: {
          type: "boolean",
          description: "Must be true to actually send. Safety gate to prevent accidental broadcasts.",
        },
      },
      required: ["botid", "body", "confirm"],
    },
    handler: async (a, c) => {
      if (a.confirm !== true) {
        return {
          content: [
            {
              type: "text",
              text: "Broadcast not sent: set confirm to boolean true to actually send messages to all subscribers.",
            },
          ],
          isError: true,
        };
      }
      return json(
        (await c.post(`/bot/${id(a, "botid")}/broadcast`, pick(a, ["method", "body", "filters"]))).data,
      );
    },
  },
  {
    name: "get_broadcast_stats",
    description: "Get real-time progress metrics and status of a broadcast job.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "Bot ID from list_bots, as a string." },
        broadcastId: { type: "string", description: "The broadcast job ID." },
      },
      required: ["botid", "broadcastId"],
    },
    handler: async (a, c) =>
      json(
        (await c.get(`/bot/${id(a, "botid")}/broadcast/stats/${id(a, "broadcastId")}`)).data,
      ),
  },
  {
    name: "stop_broadcast",
    description: "Stop an actively processing broadcast job immediately.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "Bot ID from list_bots, as a string." },
        broadcastId: { type: "string", description: "Job ID returned by start_broadcast or list_broadcasts." },
      },
      required: ["botid", "broadcastId"],
    },
    handler: async (a, c) =>
      json((await c.post(`/bot/${id(a, "botid")}/broadcast/stop/${id(a, "broadcastId")}`)).data),
  },
  {
    name: "modify_broadcast",
    description: "Modify the message body for pending batches of an active broadcast mid-run.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "Bot ID from list_bots, as a string." },
        broadcastId: { type: "string", description: "Job ID returned by start_broadcast or list_broadcasts." },
        body: {
          type: "object",
          properties: { text: { type: "string", description: "Replacement message text." } },
          description: "Updated message body.",
        },
      },
      required: ["botid", "broadcastId", "body"],
    },
    handler: async (a, c) =>
      json(
        (
          await c.put(`/bot/${id(a, "botid")}/broadcast/modify/${id(a, "broadcastId")}`, {
            body: a.body,
          })
        ).data,
      ),
  },
  {
    name: "delete_broadcast",
    description: "Delete a completed or stopped broadcast tracking record and clean Redis keys.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "Bot ID from list_bots, as a string." },
        broadcastId: { type: "string", description: "Job ID returned by start_broadcast or list_broadcasts." },
      },
      required: ["botid", "broadcastId"],
    },
    handler: async (a, c) =>
      json(
        (await c.delete(`/bot/${id(a, "botid")}/broadcast/delete/${id(a, "broadcastId")}`)).data,
      ),
  },
  {
    name: "list_broadcasts",
    description: "List all broadcasts queued or run for a specific bot. Optional status filter.",
    inputSchema: {
      type: "object",
      properties: {
        botid: { type: "string", description: "Bot ID from list_bots, as a string." },
        status: {
          type: "string",
          description: "Comma-separated statuses: pending,processing,completed,failed,stopped",
        },
        all: { type: "string", description: "Set to 'true' to retrieve broadcasts across all statuses." },
      },
      required: ["botid"],
    },
    handler: async (a, c) =>
      json(
        (await c.get(`/bot/${id(a, "botid")}/broadcast/list`, { status: a.status, all: a.all })).data,
      ),
  },
]);
