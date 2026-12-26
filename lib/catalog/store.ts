import type { ToolDef } from "../types.js";
import { catalog, json, id } from "./kit.js";

export const storeTools = catalog({ group: "Community Store", auth: "key" }, [
  {
    name: "list_store_bots",
    description:
      "List bots in the community store, sorted by popularity (install count). Authenticated endpoint.",
    inputSchema: {
      type: "object",
      properties: {
        category: { type: "string", description: "Filter by store category." },
        search: { type: "string", description: "Search name, description, username, or tags (2-64 chars)." },
        page: { type: "string", description: "Page number as a string.", default: "1" },
        limit: { type: "string", description: "Results per page (default 20, max 50)." },
      },
    },
    handler: async (a, c) =>
      json(
        (await c.get("/store/bots", {
          category: a.category,
          search: a.search,
          page: a.page,
          limit: a.limit,
        })).data,
      ),
  },
  {
    name: "install_store_bot",
    description:
      "Install a community store bot into your account. Environment values are cleared and must be configured after install. Subject to store install rate limits (1/sec, 5/min, 20/hr). Requires sk_* key.",
    inputSchema: {
      type: "object",
      properties: {
        botMetaId: { type: "string", description: "The store listing _id from the list endpoint." },
      },
      required: ["botMetaId"],
    },
    handler: async (a, c) => json((await c.post(`/store/install/${id(a, "botMetaId")}`)).data),
  },
  {
    name: "list_store_categories",
    description: "List community store categories (name and display name). Requires an API key.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    handler: async (_a, c) => json((await c.get("/store/categories")).data),
  },
]);
