import { layout, disclosure } from "./ui.js";
import { toolCatalog } from "../lib/tools.js";
import { SERVER_VERSION } from "../lib/version.js";

export function home(url: URL, head: boolean, oauth: boolean): Response {
  const endpoint = new URL("/mcp", url).href.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  const manual = `<ol>
    <li>Choose Bearer authentication. Enter the Worker’s <code>MCP_API_KEY</code> in the token field.</li>
    <li>For account tools, set <code>X-Tbh-Api-Key</code> to your TeleBotHost <code>sk_</code> key unless the Worker provides one.</li>
    <li>Connect and ask your assistant to run <code>get_status</code>.</li></ol>`;
  const lead = `<h1>Connect any AI assistant to your bots</h1>
    <p>Use ${toolCatalog.length} tools to manage Telegram bots, write TBL commands and search the official docs. Works with any AI app that supports remote MCP servers.</p>`;
  const columns = `<div class="group"><div><h2>Server endpoint</h2>
    <div class="endpoint"><code id="endpoint">${endpoint}</code><button type="button" class="plain"><span aria-live="polite">Copy</span></button></div>
    <p>Add this URL to your AI app as a remote MCP server using Streamable HTTP.</p></div>
    <p class="note">Keep API keys out of chat and URLs. Only enter your account key on the TeleBotHost consent page or in your client’s secure settings.</p>
    <p class="note">Version ${SERVER_VERSION} · <a href="https://github.com/telebothost/mcp-server">View on GitHub</a></p></div>
    <div class="group">${oauth ? `<div><h2>Connect your AI app</h2>
    <ol><li>Choose OAuth in the app’s connection settings, then connect.</li>
    <li>Check the return destination. Only enter your TeleBotHost <code>sk_</code> key if you trust the app with full access to your bots.</li>
    <li>Choose <strong>Allow full access</strong>, then ask your assistant to run <code>get_status</code>.</li></ol></div>`
    : `<div><h2>Manual Bearer setup</h2>${manual}</div>`}
    <div class="help">
    ${oauth ? disclosure("Manual Bearer setup", manual) : ""}
    ${disclosure("Why do I see “Unauthorized”?", "<p>Opening <code>/mcp</code> in a browser sends no token. A 401 response is expected. Connect from your MCP client instead.</p>")}
    ${disclosure("Try a TBL lesson", "<p>“Search the TBL docs for need_reply and show me a command that asks for my favorite color. Leave my bot unchanged.”</p>")}</div></div>
    <script>
    const button = document.querySelector(".endpoint button");
    const label = button.querySelector("span");
    button.onclick = async () => {
      const code = document.getElementById("endpoint");
      try {
        await navigator.clipboard.writeText(code.textContent);
        label.textContent = "Copied";
      } catch {
        window.getSelection().selectAllChildren(code);
        label.textContent = "Selected";
      }
      setTimeout(() => label.textContent = "Copy", 2000);
    };
    </script>`;
  return new Response(head ? null : layout("Connect any AI assistant", "joined", lead, columns), { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
  } });
}
