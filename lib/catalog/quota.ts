import type { ToolDef } from "../types.js";
import { catalog, json } from "./kit.js";

export const quotaTools = catalog({ group: "Quota", auth: "key" }, [
  {
    name: "get_quota",
    description:
      "Check your current rate-limit quota (daily, per-minute, monthly). Makes a lightweight GET /bot call and returns the X-RateLimit-* headers from the response.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    handler: async (_a, c) => {
      const res = await c.get("/bot");
      const h = res.headers;
      return json({
        daily: {
          limit: h.get("X-RateLimit-Limit"),
          remaining: h.get("X-RateLimit-Remaining"),
          reset: h.get("X-RateLimit-Reset"),
        },
        perMinute: {
          limit: h.get("X-RateLimit-Limit-Minute"),
          remaining: h.get("X-RateLimit-Remaining-Minute"),
          reset: h.get("X-RateLimit-Reset-Minute"),
        },
        perMonth: {
          limit: h.get("X-RateLimit-Limit-Month"),
          remaining: h.get("X-RateLimit-Remaining-Month"),
          reset: h.get("X-RateLimit-Reset-Month"),
        },
      });
    },
  },
]);
