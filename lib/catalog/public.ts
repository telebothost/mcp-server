import type { ToolDef } from "../types.js";
import { catalog, json, id } from "./kit.js";

export const publicTools = catalog({ group: "Public Discovery", auth: "public" }, [
  {
    name: "get_public_user",
    description:
      "Get a user's public profile (fullname, username, location, bio, avatar). No authentication required.",
    inputSchema: {
      type: "object",
      properties: { username: { type: "string", description: "The user's public username." } },
      required: ["username"],
    },
    handler: async (a, c) => json((await c.get(`/public/user/${id(a, "username")}`)).data),
  },
  {
    name: "list_public_user_bots",
    description:
      "List a user's published bots (bot templates + community store listings). Each item includes listing_type to distinguish them. No authentication required.",
    inputSchema: {
      type: "object",
      properties: {
        username: { type: "string", description: "The owner's username." },
        page: { type: "string", description: "Page number (default 1)." },
        limit: { type: "string", description: "Results per page." },
        listing_type: {
          type: "string",
          enum: ["all", "bot_template", "community_store"],
          description: "Filter: bot_template, community_store, or all.",
        },
        q: { type: "string", description: "Filter by name, username, description, ai_description, ai_tags, or ai_category." },
      },
      required: ["username"],
    },
    handler: async (a, c) =>
      json(
        (
          await c.get(`/public/user/${id(a, "username")}/bots`, {
            page: a.page,
            limit: a.limit,
            listing_type: a.listing_type,
            q: a.q,
          })
        ).data,
      ),
  },
  {
    name: "get_public_user_bot",
    description:
      "Get full details for one published bot by its Telegram username. Includes description, README, commands, and env placeholders. No authentication required.",
    inputSchema: {
      type: "object",
      properties: {
        username: { type: "string", description: "The owner's username." },
        botUsername: { type: "string", description: "Telegram bot username without @." },
      },
      required: ["username", "botUsername"],
    },
    handler: async (a, c) =>
      json(
        (await c.get(`/public/user/${id(a, "username")}/bots/${id(a, "botUsername")}`)).data,
      ),
  },
  {
    name: "get_public_user_bot_readme",
    description:
      "Get only the description and README markdown for a published bot. No authentication required.",
    inputSchema: {
      type: "object",
      properties: {
        username: { type: "string", description: "Public username of the bot owner." },
        botUsername: { type: "string", description: "Telegram bot username without @." },
      },
      required: ["username", "botUsername"],
    },
    handler: async (a, c) =>
      json(
        (
          await c.get(
            `/public/user/${id(a, "username")}/bots/${id(a, "botUsername")}/readme`,
          )
        ).data,
      ),
  },
  {
    name: "list_templates",
    description:
      "Browse shareable bot blueprints (listing_type: bot_template). No authentication required.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "string", description: "Page number as a string, e.g. 1." },
        limit: { type: "string", description: "Results per page as a string." },
        search: { type: "string", description: "Search term for template name or description." },
      },
    },
    handler: async (a, c) =>
      json((await c.get("/public/templates", { page: a.page, limit: a.limit, search: a.search })).data),
  },
  {
    name: "get_template",
    description:
      "Get one shareable bot template by ID, including description, README, commands, and env placeholders. No authentication required.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) => json((await c.get(`/public/templates/${id(a, "botid")}`)).data),
  },
  {
    name: "get_template_readme",
    description:
      "Get the public description and README markdown for a template bot. No authentication required.",
    inputSchema: {
      type: "object",
      properties: { botid: { type: "string", description: "The numeric bot ID." } },
      required: ["botid"],
    },
    handler: async (a, c) =>
      json((await c.get(`/public/templates/${id(a, "botid")}/readme`)).data),
  },
  {
    name: "list_public_store_bots",
    description:
      "Browse the community bot store (public). Same data as the authenticated store list but requires no login. No authentication required.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string", description: "Store category to filter by." },
        search: { type: "string", description: "Search name, description, username, or tags (2-64 chars)." },
        page: { type: "string", description: "Page number as a string, e.g. 1." },
        limit: { type: "string", description: "Max 50." },
      },
    },
    handler: async (a, c) =>
      json(
        (await c.get("/public/store/bots", {
          category: a.category,
          search: a.search,
          page: a.page,
          limit: a.limit,
        })).data,
      ),
  },
  {
    name: "get_public_store_bot",
    description:
      "Get one community store listing by its store meta ID. No authentication required.",
    inputSchema: {
      type: "object",
      properties: { botMetaId: { type: "string", description: "The store listing _id." } },
      required: ["botMetaId"],
    },
    handler: async (a, c) => json((await c.get(`/public/store/bots/${id(a, "botMetaId")}`)).data),
  },
  {
    name: "search_public",
    description:
      "Search public user profiles and published bots by name, username, description, AI description, AI tags, or AI category. No authentication required. Prefer bot_id from the results over Telegram usernames when several bots share a username.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Search query." },
        type: { type: "string", enum: ["all", "users", "bots"], description: "Limit results to users, bots, or both." },
        limit: { type: "string", description: "Max results per group (1-30, default 10)." },
      },
      required: ["q"],
    },
    handler: async (a, c) => {
      const q = a.q;
      if (typeof q !== "string" || q.trim().length < 1 || q.length > 64) throw new Error("Invalid q");
      return json((await c.get("/public/search", { q: q.trim(), type: a.type, limit: a.limit })).data);
    },
  },
  {
    name: "get_public_bot",
    description:
      "Get a published bot by its numeric bot_id. This is the canonical public lookup. Username routes can return 409 when several published bots share a Telegram username. No authentication required.",
    inputSchema: {
      type: "object",
      properties: { botId: { type: "string", description: "Numeric bot_id." } },
      required: ["botId"],
    },
    handler: async (a, c) => json((await c.get(`/public/bots/${id(a, "botId")}`)).data),
  },
  {
    name: "get_public_bot_readme",
    description: "Get the description and README markdown for a published bot by numeric bot_id. No authentication required.",
    inputSchema: {
      type: "object",
      properties: { botId: { type: "string", description: "Numeric bot_id." } },
      required: ["botId"],
    },
    handler: async (a, c) => json((await c.get(`/public/bots/${id(a, "botId")}/readme`)).data),
  },
  {
    name: "list_related_public_bots",
    description:
      "List other published bots from the same owner as the given bot_id. Only AI-passed listings are included. No authentication required.",
    inputSchema: {
      type: "object",
      properties: {
        botId: { type: "string", description: "Numeric bot_id." },
        limit: { type: "string", description: "Max related bots (1-20, default 6)." },
      },
      required: ["botId"],
    },
    handler: async (a, c) =>
      json((await c.get(`/public/bots/${id(a, "botId")}/related`, { limit: a.limit })).data),
  },
  {
    name: "get_public_ads",
    description: "Fetch all active, non-expired ads from the TeleBotHost public ads feed. No authentication required.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    handler: async (_a, c) => json((await c.get("/public/ads")).data),
  },
  {
    name: "get_public_ad_slots",
    description: "List ad placement slots, how many active ads each slot allows, and which fields are required. No authentication required.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    handler: async (_a, c) => json((await c.get("/public/ads/slots")).data),
  },
]);
