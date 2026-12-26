/**
 * Vercel serverless endpoint: GET /  →  Documentation page.
 *
 * Serves a beautiful, responsive HTML docs page at the root URL.
 * Pre-fills the deployed origin from the request's Host header.
 */

import type { VercelRequest, VercelResponse } from "../lib/vercel.js";
import { generateDocsHtml, htmlHeaders, resolveRequestOrigin } from "../lib/docs.js";

export default function handler(req: VercelRequest, res: VercelResponse): void {
  const origin = resolveRequestOrigin(req.headers);
  for (const [key, value] of Object.entries(htmlHeaders())) res.setHeader(key, value);
  res.status(200).send(generateDocsHtml(origin));
}
