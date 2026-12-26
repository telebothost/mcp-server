import { layout, icon } from "./ui.js";
import { toolCatalog } from "../lib/tools.js";
import { SERVER_VERSION } from "../lib/version.js";

export function home(url: URL, head: boolean, oauth: boolean): Response {
  const endpoint = new URL("/mcp", url).href.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  const intro = `<h1>Connect your AI assistant</h1>
    <p>Use ${toolCatalog.length} tools to manage Telegram bots, write TBL commands and search official documentation.</p>
    <div class="identity"><small>TeleBotHost MCP · v${SERVER_VERSION}</small>
      <a class="destination" href="https://github.com/telebothost/mcp-server">${icon("code")} View on GitHub ${icon("external")}</a></div>
    <div class="notice">${icon("lock")}<span>Keep API keys out of chat and URLs. Only enter your account key on the TeleBotHost consent page or in your client’s secure settings.</span></div>`;
  const manual = `<ol>
    <li>Choose Bearer authentication. Enter the Worker’s <code>MCP_API_KEY</code> in the token field.</li>
    <li>For account tools, set <code>X-Tbh-Api-Key</code> to your TeleBotHost <code>sk_</code> key unless the Worker provides one.</li>
    <li>Connect and ask your assistant to run <code>get_status</code>.</li></ol>`;
  const content = `<h2>Server endpoint</h2>
    <p>Paste this URL into a remote MCP client using Streamable HTTP.</p>
    <div class="endpoint"><code id="endpoint">${endpoint}</code><button type="button" class="btn primary">${icon("copy")}<span aria-live="polite">Copy</span></button></div>
    ${oauth ? `<h3>Connect with ChatGPT</h3>
    <ol><li>Select OAuth in the connection settings and choose Connect.</li>
    <li>Check the return destination, choose permissions and enter your TeleBotHost <code>sk_</code> key. Select <strong>Read bots</strong> to list your bots.</li>
    <li>Choose <strong>Allow access</strong>, then ask ChatGPT to run <code>get_status</code>.</li></ol>
    <details class="help"><summary>Manual Bearer setup ${icon("down")}</summary>${manual}</details>`
    : `<h3>Manual Bearer setup</h3>${manual}`}
    <details class="help"><summary>Why do I see “Unauthorized”? ${icon("down")}</summary>
    <p>Opening <code>/mcp</code> in a browser sends no token. A 401 response is expected. Connect from your MCP client instead.</p></details>
    <details class="help"><summary>Try a TBL lesson ${icon("down")}</summary>
    <p>“Search the TBL docs for need_reply and show me a command that asks for my favorite color. Leave my bot unchanged.”</p></details>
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
  return new Response(head ? null : layout("Connect your AI assistant", intro, content), { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
  } });
}
