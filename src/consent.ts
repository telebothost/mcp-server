import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { layout, icon } from "./ui.js";

function escape(value: string) {
  return value.replace(/[&<>"']/g, char => "&#" + char.charCodeAt(0) + ";");
}

export function consentPage(client: ConsentDescription, handle: string) {
  const intro = `<h1>Connect to<br><bdi>${escape(client.clientName)}</bdi>?</h1>
  <p>${client.clientDomain ? `Client domain <strong>${escape(client.clientDomain)}</strong>.` : "The app supplied this name. Check the destination before continuing."}</p>
  <div class="identity"><small>Return destination</small>
  <div class="destination">${icon("link")}<bdi>${escape(client.redirectHost)}</bdi></div>
  ${client.redirectIsLoopback ? "<strong>Access will go to an app on this computer.</strong>" : ""}
  <details><summary>${icon("down")} View full URL</summary><code dir="ltr">${escape(client.redirectUri)}</code></details></div>
  <div class="notice">${icon("lock")}<span>Your key is stored encrypted. The app receives an OAuth token with full MCP access.</span></div>`;
  return layout("Authorize access", intro, `<form action="/authorize" method="post">
    <input type="hidden" name="handle" value="${escape(handle)}">
    <h2>Full access to your bots</h2>
    <p>Only connect an app you trust. It can use every MCP tool available to your secret key.</p>
    <div class="row">${icon("bot")}<span><strong>Manage bots and data</strong>
      <small>Read logs and storage, change code, send broadcasts, transfer or delete bots.</small></span></div>
    <div class="row">${icon("key")}<span><strong>Read secrets</strong>
      <small>View environment variables and download bot exports that may contain credentials.</small></span></div>
    <div class="row">${icon("link")}<span><strong>Stay connected</strong>
      <small>The app can refresh access for up to 30 days.</small></span></div>
    <label for="key" class="keylabel">TeleBotHost secret API key</label>
    <div class="field">${icon("key")}<input type="password" name="key" id="key" aria-describedby="hint" required
      pattern="sk_.+" title="Enter a TeleBotHost secret key starting with sk_" maxlength="200" autocomplete="off" placeholder="sk_…"></div>
    <small id="hint">Use your account’s <code>sk_</code> key. Never enter the Worker administrator token.</small>
    <div class="actions"><button class="btn" name="decision" value="deny" formnovalidate>Deny</button>
    <button class="btn primary" name="decision" value="approve-full">Allow full access ${icon("arrow")}</button></div>
  </form>`);
}
