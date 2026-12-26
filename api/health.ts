/**
 * Vercel serverless endpoint: GET /api/health  →  JSON health probe.
 *
 * Lightweight JSON endpoint for uptime monitoring, load balancer checks,
 * and programmatic introspection.
 */

import type { VercelRequest, VercelResponse } from "../lib/vercel.js";
import { generateHealthJson, healthHeaders, resolveRequestOrigin } from "../lib/docs.js";

export default function handler(req: VercelRequest, res: VercelResponse): void {
  const origin = resolveRequestOrigin(req.headers);
  for (const [key, value] of Object.entries(healthHeaders())) res.setHeader(key, value);
  res.status(200).send(generateHealthJson(origin));
}
