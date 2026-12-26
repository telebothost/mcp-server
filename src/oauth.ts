import OAuthProvider, { AuthorizationError, CimdFetchError, type OAuthHelpers, type ConsentDescription } from "@cloudflare/workers-oauth-provider";
import type { KVNamespace } from "@cloudflare/workers-types";
import { isApiKey } from "../lib/api-key.js";
import { DEFAULT_BASE_URL, TbhClient } from "../lib/client.js";
import { allTools, toolCatalog } from "../lib/tools.js";

export interface Env {
  MCP_API_KEY?: string;
  TELEBOTHOST_API_KEY?: string;
  TELEBOTHOST_API_BASE?: string;
  OAUTH_ORIGIN: string;
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
}

const permissions = {
  "docs:read": "Read documentation and public listings",
  "bots:read": "Read your bots, commands, storage and logs (may contain private data)",
  "bots:secrets": "Read environment variables and export bot files including secrets",
  "bots:write": "Create and modify bots, commands and settings, including executable code",
  "broadcasts:write": "Send and manage broadcasts to subscribers",
  "bots:delete": "Delete, reset, transfer or migrate bot data and remove commands",
  offline_access: "Stay connected using refresh tokens for up to 30 days",
};
type Scope = keyof typeof permissions;
const scopes = Object.keys(permissions) as Scope[];
const readScopes = new Set<Scope>(["docs:read", "bots:read", "offline_access"]);

function scopeFor(name: string, publicTool: boolean, readOnly: boolean): Scope {
  if (publicTool && name !== "download_bot") return "docs:read";
  if (["download_bot", "export_bot", "get_env_var", "list_env_vars"].includes(name)) return "bots:secrets";
  if (readOnly) return "bots:read";
  if (name.includes("broadcast")) return "broadcasts:write";
  if (/^(delete|permanently_delete|reset|clear|purge|transfer|migrate)_/.test(name)) return "bots:delete";
  return "bots:write";
}

const publicTools = new Set(allTools.filter(tool => tool.auth === "public").map(tool => tool.name));
export const oauthTools = toolCatalog.map(tool => {
  const scope = scopeFor(tool.name, publicTools.has(tool.name), tool.annotations.readOnlyHint);
  const securitySchemes = [{ type: "oauth2", scopes: scope === "docs:read" ? [scope] : ["docs:read", scope] }];
  return { ...tool, securitySchemes, _meta: { securitySchemes } };
});
export const toolScopes = new Map(oauthTools.map(tool => [tool.name, tool.securitySchemes[0].scopes]));

function escape(value: string) {
  return value.replace(/[&<>"']/g, char => "&#" + char.charCodeAt(0) + ";");
}

function page(client: ConsentDescription, handle: string) {
  return `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Connect TeleBotHost</title>
<style>
body{background:#f5f7fa;color:#142338;font:16px/1.5 system-ui;margin:0}
main{background:white;max-width:560px;margin:4vh auto;padding:28px;border-radius:16px;overflow-wrap:anywhere}
h1{font-size:26px}label{display:block;margin:12px 0}small{color:#475569}
input[type=password]{width:100%;box-sizing:border-box;padding:12px;border:1px solid #8996ae;border-radius:6px}
button{border:0;padding:12px 22px;border-radius:8px;font-weight:600;margin-right:10px}
button[value=approve]{background:#1645bd;color:white}
</style>
<main><strong>TeleBotHost MCP</strong><h1>Connect to ${escape(client.clientName)}?</h1>
<p>${client.clientDomain ? "Client domain " + escape(client.clientDomain) : "The client name is self-reported."}
Access will return to <strong>${escape(client.redirectHost)}</strong>.</p>
<small>${escape(client.redirectUri)}</small>
${client.redirectIsLoopback ? "<p>This app is running on your computer.</p>" : ""}
<p>Continue only if you started this connection and trust the destination. Choose the minimum access needed.</p>
<form action="/authorize" method="post">
<input type="hidden" name="handle" value="${escape(handle)}">
<p>Public tools and docs are included. Additional permissions</p>
${scopes.filter(scope => scope !== "docs:read").map(scope =>
    `<label><input type="checkbox" name="scope" value="${scope}" ${scope === "offline_access" && client.scope.includes(scope) ? "checked" : ""}>
    ${permissions[scope]} <small>(${scope}${client.scope.includes(scope) ? ", requested" : ""})</small></label>`).join("")}
<label>TeleBotHost account API key
<input type="password" name="key" maxlength="200" required autocomplete="off" placeholder="pub_… or sk_…"></label>
<p><small>Use a pub_ key for read access. Advanced permissions require sk_. The Worker stores the key encrypted with your grant. Your AI client receives an OAuth token. Never enter the Worker administrator token.</small></p>
<button name="decision" value="approve">Allow</button><button name="decision" value="deny" formnovalidate>Deny</button>
</form></main></html>`;
}

async function authorize(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  if (request.method === "GET") {
    const auth = await oauth.parseAuthRequest(request);
    if (!auth.codeChallenge || auth.codeChallengeMethod !== "S256") {
      return new Response("S256 PKCE is required.", { status: 400 });
    }
    const client = await oauth.describeConsent(auth);
    const { handle, headers } = await oauth.beginConsent(auth);
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Referrer-Policy", "no-referrer");
    headers.set("Cache-Control", "no-store");
    headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
    return new Response(page(client, handle), { headers });
  }
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return new Response("Expected a consent form.", { status: 415 });
  }
  const form = await request.formData();
  const handle = String(form.get("handle"));
  if (form.get("decision") !== "approve") {
    const { headers, redirectTo } = await oauth.denyConsent(request, handle);
    headers.set("Location", redirectTo);
    return new Response(null, { status: 303, headers });
  }
  const key = String(form.get("key")).trim();
  const selected = form.getAll("scope");
  const scope = scopes.filter(s => s === "docs:read" || selected.includes(s));
  if (!isApiKey(key) || (key.startsWith("pub_") && scope.some(s => !readScopes.has(s)))) {
    return new Response("Check your TeleBotHost key and permissions. Go back and try again.", { status: 400 });
  }
  const approved = await oauth.approveConsent(request, handle, { scope });
  let userId: string;
  try {
    const client = new TbhClient({ apiKey: key, baseUrl: env.TELEBOTHOST_API_BASE || DEFAULT_BASE_URL });
    const { data } = await client.get<{ success: boolean; user: { id: string } }>("/user/me");
    if (!data.success || !data.user?.id || typeof data.user.id !== "string") throw new Error();
    userId = data.user.id;
  } catch {
    return new Response("Could not verify your TeleBotHost account. Restart the connection and check your key.", { status: 401 });
  }
  const { redirectTo } = await oauth.completeAuthorization({
    request: approved.request, userId, scope: approved.request.scope,
    metadata: {}, props: { apiKey: key },
  });
  approved.headers.set("Location", redirectTo);
  return new Response(null, { status: 303, headers: approved.headers });
}

type McpHandler = (request: Request, env: Env, key: string, scopes: string[]) => Promise<Response>;

export function oauthProvider(origin: string, mcp: McpHandler) {
  return new OAuthProvider<Env>({
    apiRoute: "/mcp",
    apiHandler: {
      async fetch(request: Request, env: Env, ctx: { props: { apiKey: string }; auth: { scope: string[] } }) {
        if (!isApiKey(ctx.props.apiKey) || !ctx.auth.scope.includes("docs:read")) {
          return new Response("Missing grant", { status: 403 });
        }
        return mcp(request, env, ctx.props.apiKey, ctx.auth.scope);
      },
    },
    defaultHandler: {
      async fetch(request: Request, env: Env) {
        if (new URL(request.url).pathname !== "/authorize") return new Response(null, { status: 404 });
        try {
          return await authorize(request, env);
        } catch (error) {
          if (error instanceof AuthorizationError && error.redirectTo) return Response.redirect(error.redirectTo, 302);
          if (error instanceof AuthorizationError || error instanceof CimdFetchError) {
            return new Response("Invalid or expired authorization request. Restart the connection.", { status: 400 });
          }
          return new Response("Authorization is temporarily unavailable.", { status: 503 });
        }
      },
    },
    authorizeEndpoint: "/authorize",
    tokenEndpoint: "/oauth/token",
    clientRegistrationEndpoint: "/oauth/register",
    clientIdMetadataDocumentEnabled: true,
    scopesSupported: scopes,
    requiredScopes: ["docs:read"],
    resourceMetadata: { resource: origin + "/mcp", authorization_servers: [origin] },
    accessTokenTTL: 3600,
    refreshTokenTTL: 30 * 86400,
    tokenExchangeCallback: ({ scope }) => scope.includes("offline_access") ? {} : { refreshTokenTTL: 0 },
  });
}
