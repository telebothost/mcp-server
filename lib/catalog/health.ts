import type { ToolDef } from "../types.js";
import { catalog, json } from "./kit.js";

export const healthTools = catalog({ group: "Health", auth: "public" }, [
  {
    name: "get_status",
    description:
      "Get TeleBotHost API health and status. Returns version, health status, and active environment. No authentication required.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    handler: async (_args, c) => json((await c.get("/status")).data),
  },
]);
