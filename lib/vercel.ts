import type { IncomingMessage, ServerResponse } from "node:http";

// Only the Vercel HTTP helpers used by api/*.ts are needed at compile time.
export interface VercelRequest extends IncomingMessage {
  body: unknown;
}

export interface VercelResponse extends ServerResponse {
  status(code: number): this;
  send(body: string): void;
  json(body: unknown): void;
}
