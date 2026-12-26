import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { layout, icon } from "./ui.js";

const permissions = {
  "docs:read": "Read documentation and public listings",
  "bots:read": "View bots, commands, storage and logs that may contain private data",
  "bots:secrets": "Read environment variables and export bot files including secrets",
  "bots:write": "Create and modify bots, commands and settings, including executable code",
  "broadcasts:write": "Send and manage broadcasts to subscribers",
  "bots:delete": "Delete, reset, transfer or migrate bot data and remove commands",
  offline_access: "Refresh access automatically for up to 30 days",
};
type Scope = keyof typeof permissions;
export const scopes = Object.keys(permissions) as Scope[];
const readScopes = new Set<Scope>(["docs:read", "bots:read", "offline_access"]);

function escape(value: string) {
  return value.replace(/[&<>"']/g, char => "&#" + char.charCodeAt(0) + ";");
}

export function consentPage(client: ConsentDescription, handle: string) {
  const advanced = scopes.filter(scope => !readScopes.has(scope));
  const option = (scope: Scope, label: string, symbol?: "link" | "bot") => {
    const requested = client.scope.includes(scope);
    return `<label class="row">${symbol ? icon(symbol) : ""}
      <span><strong>${label}</strong><small>${permissions[scope]}.</small>
      ${requested ? `<small>Requested by the app</small>` : ""}</span>
      <input type="checkbox" name="scope" value="${scope}" ${scope === "offline_access" && requested ? "checked" : ""}></label>`;
  };
  const labels: Record<Scope, string> = {
    "docs:read": "Public tools",
    "bots:read": "Read bots",
    "bots:secrets": "Access secrets",
    "bots:write": "Edit bots",
    "broadcasts:write": "Manage broadcasts",
    "bots:delete": "Delete or transfer data",
    offline_access: "Stay connected",
  };
  const intro = `<h1>Connect to<br><bdi>${escape(client.clientName)}</bdi>?</h1>
  <p>${client.clientDomain ? `Client domain <strong>${escape(client.clientDomain)}</strong>.` : "The app supplied this name. Check the destination before continuing."}</p>
  <div class="identity"><small>Return destination</small>
  <div class="destination">${icon("link")}<bdi>${escape(client.redirectHost)}</bdi></div>
  ${client.redirectIsLoopback ? "<strong>Access will go to an app on this computer.</strong>" : ""}
  <details><summary>${icon("down")} View full URL</summary><code dir="ltr">${escape(client.redirectUri)}</code></details></div>
  <div class="notice">${icon("lock")}<span>Your key is stored encrypted. The app receives an OAuth token with the permissions you approve.</span></div>`;
  return layout("Authorize access", intro, `<form action="/authorize" method="post">
    <input type="hidden" name="handle" value="${escape(handle)}">
    <h2>Permissions</h2>
    <label class="row">${icon("layers")}<span><strong>Public tools</strong><small>Search documentation and public listings. Always included.</small></span>
      <input type="checkbox" checked disabled></label>
    ${option("bots:read", labels["bots:read"], "bot")}
    <details ${advanced.some(s => client.scope.includes(s)) ? "open" : ""}>
      <summary class="row">${icon("code")}<span><strong>Advanced access</strong><small>Choose individual permissions for sensitive actions.</small><small class="chosen">Advanced permissions selected</small></span>${icon("down")}</summary>
      ${advanced.map(s => option(s, labels[s])).join("")}
    </details>
    ${option("offline_access", labels.offline_access, "link")}
    <label for="key" class="keylabel">TeleBotHost secret API key</label>
    <div class="field">${icon("key")}<input type="password" name="key" id="key" aria-describedby="hint" required
      pattern="sk_.+" title="Enter a TeleBotHost secret key starting with sk_" maxlength="200" autocomplete="off" placeholder="sk_…"></div>
    <small id="hint">Use your account’s <code>sk_</code> key. Never enter the Worker administrator token.</small>
    <div class="actions"><button class="btn" name="decision" value="deny" formnovalidate>Deny</button>
    <button class="btn primary" name="decision" value="approve">Allow access ${icon("arrow")}</button></div>
  </form>`);
}
