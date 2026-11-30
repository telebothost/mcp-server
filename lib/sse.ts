/**
 * Stateful SSE sessions for the long-running Node server.
 * Vercel stays stateless JSON. Render and Railway hold these streams open.
 */

import { randomBytes } from "node:crypto";
import type { ServerResponse } from "node:http";

const MAX_SESSIONS = 500;
const IDLE_MS = 30 * 60 * 1000;
const PING_MS = 15_000;

export interface SseSession {
  id: string;
  apiKey?: string;
  lastSeen: number;
  stream?: ServerResponse;
  timer?: ReturnType<typeof setInterval>;
}

const sessions = new Map<string, SseSession>();

export function wantsEventStream(accept: string | undefined): boolean {
  return !!accept?.toLowerCase().includes("text/event-stream");
}

export function isSessionId(id: string | undefined): id is string {
  return typeof id === "string" && /^[a-f0-9]{64}$/.test(id);
}

export function createSession(apiKey: string | undefined): SseSession | undefined {
  pruneSessions();
  if (sessions.size >= MAX_SESSIONS) return undefined;
  const session: SseSession = { id: randomBytes(32).toString("hex"), apiKey, lastSeen: Date.now() };
  sessions.set(session.id, session);
  return session;
}

export function getSession(id: string | undefined): SseSession | undefined {
  if (!isSessionId(id)) return undefined;
  const session = sessions.get(id);
  if (!session) return undefined;
  if (Date.now() - session.lastSeen > IDLE_MS) {
    deleteSession(id);
    return undefined;
  }
  session.lastSeen = Date.now();
  return session;
}

export function deleteSession(id: string | undefined): boolean {
  if (!isSessionId(id)) return false;
  const session = sessions.get(id);
  if (!session) return false;
  if (session.timer) clearInterval(session.timer);
  if (session.stream && !session.stream.writableEnded) session.stream.end();
  sessions.delete(id);
  return true;
}

export function rememberSessionKey(session: SseSession, apiKey: string | undefined): void {
  if (apiKey) session.apiKey = apiKey;
  session.lastSeen = Date.now();
}

export function openSessionStream(session: SseSession, res: ServerResponse, headers: Record<string, string>): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
    ...headers,
  });
  res.setTimeout(0);
  res.write(": connected\n\n");
  const timer = setInterval(() => {
    if (res.writableEnded) return;
    res.write(": ping\n\n");
    session.lastSeen = Date.now();
  }, PING_MS);
  timer.unref();
  session.stream = res;
  session.timer = timer;
  const done = () => {
    clearInterval(timer);
    if (session.timer === timer) session.timer = undefined;
    if (session.stream === res) session.stream = undefined;
  };
  res.on("close", done);
  res.on("error", done);
}

export function writeSseResponse(res: ServerResponse, body: unknown, headers: Record<string, string>): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
    ...headers,
  });
  res.end(`event: message\ndata: ${JSON.stringify(body)}\n\n`);
}

function pruneSessions(): void {
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (now - session.lastSeen > IDLE_MS) deleteSession(id);
  }
}

/** Test hook. */
export function sessionCount(): number {
  return sessions.size;
}
