import { toolCatalog } from "../lib/tools.js";
import { SERVER_VERSION } from "../lib/version.js";

export function home(url: URL, head: boolean, oauth: boolean): Response {
  const endpoint = new URL("/mcp", url).href.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
  return new Response(head ? null : `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Connect to TeleBotHost MCP</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f5f7fa;color:#142338;font:16px/1.55 system-ui,sans-serif}
main{max-width:760px;margin:auto;padding:clamp(28px,7vw,82px) 20px}
header,footer,.row{display:flex;align-items:center;justify-content:space-between;gap:12px}
header{font-weight:700}small,footer{font-size:14px;color:#536478;font-weight:400}
b{background:#1645bd;color:white;border-radius:10px;padding:7px 10px;margin-right:8px}
h1{font-size:clamp(32px,6vw,48px);line-height:1.12;letter-spacing:-.045em;margin:48px 0 14px}
p{color:#46576b;margin:8px 0 20px}
section{background:white;border:1px solid #d8e0eb;padding:clamp(16px,4vw,28px);border-radius:18px;margin:28px 0}
h2{font-size:18px;margin:0 0 12px}
.row{background:#102039;color:#e0edff;border-radius:10px;padding:12px 14px}
code{overflow-wrap:anywhere;font-size:.92em;user-select:all}
button{background:#d7e8ff;color:#12366f;border:0;border-radius:7px;font-weight:600;padding:9px 14px;cursor:pointer}
ol{padding-left:22px;margin:22px 0 0}li+li{margin-top:12px}
aside{border-left:3px solid #3565d8;padding-left:16px;margin:28px 0}
footer{border-top:1px solid #d8e0eb;padding-top:20px;flex-wrap:wrap}a{color:#1645bd}
</style>
<main>
<header><span><b aria-hidden="true">/&gt;</b> TeleBotHost MCP</span><small>v${SERVER_VERSION}</small></header>
<h1>Connect your AI assistant</h1>
<p>Use ${toolCatalog.length} tools to inspect Telegram bots, write TBL commands and search official documentation.</p>
<section>
<h2>Streamable HTTP endpoint</h2>
<div class="row"><code id="endpoint">${endpoint}</code><button type="button" aria-live="polite">Copy</button></div>
<ol>
<li>Add a remote MCP server in your client and paste the URL above.</li>
${oauth ? `<li>For ChatGPT, select OAuth and connect. Check the destination on the consent page, select permissions and enter your TeleBotHost account key there. A <code>pub_</code> key supports read access.</li>
<li>Ask for <code>get_status</code> first. To list bots, grant <code>bots:read</code>.</li>` : ""}
</ol>
<h2>Manual Bearer clients</h2>
<ol>
<li>Choose Bearer authentication and enter the Worker’s <code>MCP_API_KEY</code> in the secure token field. If your client accepts custom headers, use <code>Authorization: Bearer &lt;token&gt;</code>.</li>
<li>Connect and ask your assistant to run <code>get_status</code>. Account tools also need <code>X-Tbh-Api-Key</code> unless the Worker has a shared TeleBotHost key.</li>
</ol>
</section>
<aside><strong>Seeing “Unauthorized” in your browser?</strong>
<p>Opening <code>/mcp</code> directly sends no Bearer token. A 401 response is expected. Keep tokens out of URLs and chat messages.</p></aside>
<h2>Try a TBL lesson</h2>
<p>“Search the TBL docs for need_reply and show me a command that asks for my favorite color. Leave my bot unchanged.”</p>
<footer><a href="https://docs.telebothost.com/">TBL documentation</a><a href="https://github.com/telebothost/mcp-server">GitHub repository</a></footer>
</main>
<script>
const button = document.querySelector("button");
button.onclick = async () => {
  const code = document.getElementById("endpoint");
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.textContent = "Copied";
  } catch {
    window.getSelection().selectAllChildren(code);
    button.textContent = "Selected";
  }
  setTimeout(() => button.textContent = "Copy", 2000);
};
</script>
</html>`, { headers: {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    "X-Content-Type-Options": "nosniff",
  } });
}
