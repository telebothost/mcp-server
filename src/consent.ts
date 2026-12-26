import type { ConsentDescription } from "@cloudflare/workers-oauth-provider";
import { layout, disclosure } from "./ui.js";

function escape(value: string) {
  return value.replace(/[&<>"']/g, char => "&#" + char.charCodeAt(0) + ";");
}

export function consentPage(client: ConsentDescription, handle: string) {
  // Allow comes first in the markup: Enter in the key field uses the first submit button.
  return layout("Authorize access", "ask", `<h1>Give <bdi>${escape(client.clientName)}</bdi> full access to your bots?</h1>
  <p>Only continue if you started this connection and trust the app.</p>`, `
  <div class="group"><div><h2>Where access goes</h2><dl>
    <div><dt>App domain</dt><dd>${client.clientDomain ? `<bdi>${escape(client.clientDomain)}</bdi>` : "Not provided. The app chose its own name."}</dd></div>
    <div><dt>Returns to</dt><dd><bdi>${escape(client.redirectHost)}</bdi></dd></div></dl>
    ${client.redirectIsLoopback ? "<p><strong>Access will go to an app on this computer.</strong></p>" : ""}
    ${disclosure("Full return URL", `<code dir="ltr">${escape(client.redirectUri)}</code>`)}</div>
  <div><h2>It can manage bots and data</h2>
    <p>Read logs and storage, change code, send broadcasts, transfer or delete bots.</p></div>
  <div><h2>It can read secrets</h2>
    <p>View environment variables and download bot exports that may contain credentials.</p></div>
  <div><h2>It stays connected</h2>
    <p>The app can refresh its access for up to 30 days.</p></div></div>
  <form action="/authorize" method="post">
    <input type="hidden" name="handle" value="${escape(handle)}">
    <label for="key">Your TeleBotHost secret key</label>
    <input type="password" name="key" id="key" aria-describedby="hint" required
      pattern="\\s*sk_.+" title="Enter a TeleBotHost secret key starting with sk_" maxlength="200" autocomplete="off" spellcheck="false" placeholder="sk_…">
    <p class="note" id="hint">Use your account key, not the Worker administrator token. It is stored encrypted, and the app receives an access token instead of the key.</p>
    <div class="actions"><button class="primary" name="decision" value="approve-full">Allow full access</button>
    <button class="plain" name="decision" value="deny" formnovalidate>Deny</button></div>
  </form>`);
}

export function errorPage(status: number, title: string, message: string) {
  return new Response(layout(title, "failed", `<h1>${title}</h1><p>${message}</p>`), { status, headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  } });
}
