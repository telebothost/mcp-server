import OAuthProvider, { AuthorizationError, CimdFetchError, type OAuthHelpers } from "@cloudflare/workers-oauth-provider";
import type { KVNamespace } from "@cloudflare/workers-types";
import { consentPage, errorPage } from "./consent.js";
import { isSecretKey } from "../lib/api-key.js";
import { DEFAULT_BASE_URL, TbhClient } from "../lib/client.js";
import { allTools, toolCatalog } from "../lib/tools.js";

const accessScopes = ["docs:read", "bots:read", "bots:secrets", "bots:write", "broadcasts:write", "bots:delete"] as const;
type Scope = typeof accessScopes[number];
const scopes = [...accessScopes, "offline_access"];

export interface Env {
  MCP_API_KEY?: string;
  TELEBOTHOST_API_KEY?: string;
  TELEBOTHOST_API_BASE?: string;
  OAUTH_ORIGIN: string;
  OAUTH_KV: KVNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
}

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

async function authorize(request: Request, env: Env): Promise<Response> {
  const oauth = env.OAUTH_PROVIDER;
  if (request.method === "GET") {
    const auth = await oauth.parseAuthRequest(request);
    if (!auth.codeChallenge || auth.codeChallengeMethod !== "S256") {
      return errorPage(400, "This app can’t connect", "It did not send the required S256 PKCE challenge. Update the app or contact its developer.");
    }
    const client = await oauth.describeConsent(auth);
    const { handle, headers } = await oauth.beginConsent(auth);
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.set("Referrer-Policy", "no-referrer");
    headers.set("Cache-Control", "no-store");
    headers.set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
    return new Response(consentPage(client, handle), { headers });
  }
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded")) {
    return new Response("Expected a consent form.", { status: 415 });
  }
  const form = await request.formData();
  const handle = String(form.get("handle"));
  // Never interpret a submission from the old, selective form as full consent.
  if (form.get("decision") !== "approve-full") {
    const { headers, redirectTo } = await oauth.denyConsent(request, handle);
    headers.set("Location", redirectTo);
    return new Response(null, { status: 303, headers });
  }
  const key = String(form.get("key")).trim();
  if (!isSecretKey(key)) {
    return errorPage(400, "That is not a secret key", "TeleBotHost secret keys start with sk_. Go back and enter yours.");
  }
  const approved = await oauth.approveConsent(request, handle, { scope: [...scopes] });
  let userId: string;
  try {
    const client = new TbhClient({ apiKey: key, baseUrl: env.TELEBOTHOST_API_BASE || DEFAULT_BASE_URL });
    const { data } = await client.get<{ success: boolean; user: { id: string } }>("/user/me");
    if (!data.success || !data.user?.id || typeof data.user.id !== "string") throw new Error();
    userId = data.user.id;
  } catch {
    return errorPage(401, "We couldn’t verify your account", "Check your secret key, then return to the app and start the connection again.");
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
        if (!isSecretKey(ctx.props.apiKey) || !ctx.auth.scope.includes("docs:read")) {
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
            return errorPage(400, "This request is invalid or expired", "Return to the app and start the connection again.");
          }
          return errorPage(503, "Authorization is unavailable", "Wait a moment, then return to the app and start the connection again.");
        }
      },
    },
    authorizeEndpoint: "/authorize",
    tokenEndpoint: "/oauth/token",
    clientRegistrationEndpoint: "/oauth/register",
    clientIdMetadataDocumentEnabled: true,
    scopesSupported: scopes,
    requiredScopes: [...accessScopes],
    resourceMetadata: { resource: origin + "/mcp", authorization_servers: [origin] },
    accessTokenTTL: 3600,
    refreshTokenTTL: 30 * 86400,
    tokenExchangeCallback: ({ scope }) => scope.includes("offline_access") ? {} : { refreshTokenTTL: 0 },
  });
}
