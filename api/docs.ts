/**
 * Vercel serverless endpoint: GET /docs  →  Documentation page (alias for /).
 */

import type { VercelRequest, VercelResponse } from "@vercel/node";
import { generateDocsHtml, htmlHeaders, resolveRequestOrigin } from "../lib/docs.js";

export default function handler(req: VercelRequest, res: VercelResponse): void {
  const origin = resolveRequestOrigin(req.headers);
  for (const [key, value] of Object.entries(htmlHeaders())) res.setHeader(key, value);
  res.status(200).send(generateDocsHtml(origin));
}
