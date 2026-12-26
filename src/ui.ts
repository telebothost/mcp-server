const chevron = `<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>`;

export function disclosure(summary: string, content: string) {
  return `<details><summary>${summary} ${chevron}</summary>${content}</details>`;
}

// The drawing shows the app's plug and the socket for the user's bots. They stay
// apart on the consent page until the key field holds a key.
const cable = `<div class="cable" aria-hidden="true">
<svg class="plug" width="980" height="133" viewBox="0 0 1400 190" fill="none">
  <path class="cord" d="M-2000 146H930C1090 146 1176 22 1082 22"/>
  <path class="gap" d="M1082 22C988 22 1062 104 1180 104H1290"/>
  <path class="cord" d="M1082 22C988 22 1062 104 1180 104H1290"/>
  <path class="metal" d="M1360 92h36M1360 116h36"/>
  <path class="shell" d="M1274 96a8 8 0 018-8h16v32h-16a8 8 0 01-8-8zM1298 86a14 14 0 0114-14h46a6 6 0 016 6v52a6 6 0 01-6 6h-46a14 14 0 01-14-14z"/>
</svg>
<svg class="socket" width="980" height="133" viewBox="0 0 1400 190" fill="none">
  <path class="cord" d="M100 104H190C330 104 330 50 470 50H3400"/>
  <path class="shell" d="M0 70a6 6 0 016-6h8a6 6 0 016 6v68a6 6 0 01-6 6H6a6 6 0 01-6-6zM20 74h48a18 18 0 0118 18v24a18 18 0 01-18 18H20zM86 90h12a8 8 0 018 8v12a8 8 0 01-8 8H86z"/>
</svg></div>`;

const css = `
*,::before,::after{box-sizing:border-box}
:root{color-scheme:light;--serif:Lora,Georgia,"Times New Roman",serif;--ink:#0f172a;--text:#475569;--muted:#5b6a80;--accent:#2563eb;--link:#1d4ed8;--page:#f7f9fc;font-family:Inter,"Segoe UI",system-ui,sans-serif;color:var(--text);background:var(--page)}
body{margin:0;overflow-x:clip;font-size:14px;line-height:20px;-webkit-font-smoothing:antialiased}
header,.lead,.columns{max-width:1120px;margin:0 auto;padding:0 40px}
header{display:flex;align-items:center;justify-content:space-between;height:64px}
h1,h2,p,ol,dl,dd{margin:0;padding:0}
h1,h2,strong,dd,label{color:var(--ink)}
h1{font:500 clamp(28px,3.4vw,40px)/1.15 var(--serif);letter-spacing:-.015em;text-wrap:balance}
h2,label{display:block;font-size:15px;line-height:20px;font-weight:600}
strong,dd{font-weight:500}
p{text-wrap:pretty}
a{color:var(--link);text-underline-offset:3px}
header a{color:var(--text);text-decoration:none}
header a:hover{color:var(--ink);text-decoration:underline}
header .brand{color:var(--ink);font-size:16px;font-weight:600}
main{overflow-wrap:anywhere}
.lead{padding-top:8px}
.lead p{margin-top:8px;max-width:72ch;font-size:15px;line-height:24px}
.cable{position:relative;height:112px;margin:8px 0 20px;overflow:clip}
.cable svg{position:absolute;top:0;overflow:visible;transition:transform .45s cubic-bezier(.22,1,.36,1)}
.plug{right:50%;color:var(--accent);transform:translateX(-16px)}
.socket{left:50%;color:var(--ink);transform:translateX(16px)}
.cord{stroke:currentColor;stroke-width:12;stroke-linecap:round}
.gap{stroke:var(--page);stroke-width:26}
.shell{fill:currentColor}
.metal{stroke:#94a3b8;stroke-width:8}
.joined .plug,main:has(#key:valid) .plug{transform:translateX(12.6px)}
.joined .socket,main:has(#key:valid) .socket{transform:translateX(-12.6px)}
.failed .plug{transform:translateX(-48px)}
.failed .socket{transform:translateX(48px)}
.columns{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:32px 80px;padding-bottom:40px}
.group>*+*{margin-top:16px}
dl>div{display:flex;gap:12px}
dt{flex:0 0 88px}
dd{min-width:0}
code,input,button{font:inherit}
code{font-family:ui-monospace,"Cascadia Mono",Consolas,Menlo,monospace;font-size:.92em;color:var(--ink)}
summary{display:flex;align-items:center;gap:4px;width:max-content;max-width:100%;min-height:32px;cursor:pointer;list-style:none;border-radius:4px}
summary::-webkit-details-marker{display:none}
summary:hover{color:var(--ink)}
.icon{width:16px;height:16px;flex:none;transition:transform .16s cubic-bezier(.22,1,.36,1)}
details[open]>summary .icon{transform:rotate(180deg)}
input[type=password]{display:block;width:100%;height:44px;margin-bottom:8px;padding:0;border:0;border-bottom:2px solid var(--ink);border-radius:0;background:transparent;color:var(--ink);font-size:18px;outline:none}
input[type=password]:focus{border-color:var(--accent);box-shadow:0 1px 0 var(--accent)}
input::placeholder{color:var(--muted)}
.note{font-size:13px;line-height:20px;color:var(--muted)}
.actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px 24px;margin-top:20px}
button{border:0;cursor:pointer;transition:background-color .14s,color .14s,transform .14s}
button:active{transform:scale(.98)}
.primary{min-height:44px;padding:0 24px;border-radius:22px;background:var(--ink);color:#fff;font-weight:600}
.primary:hover{background:#273449}
.plain{min-height:44px;padding:0;background:none;color:var(--ink);font-weight:500;text-decoration:underline;text-decoration-color:#0f172a59;text-underline-offset:5px}
.plain:hover{color:var(--link);text-decoration-color:currentColor}
:focus-visible{outline:2px solid var(--link);outline-offset:4px}
.endpoint{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 24px}
.endpoint code{font-size:16px;line-height:24px;user-select:all}
ol{padding-left:20px;margin-top:8px}
li+li{margin-top:4px}
li::marker{color:var(--muted)}
.help summary{min-height:36px;color:var(--ink);font-weight:500}
.help details>:not(summary){margin:0 0 16px}
@media(max-width:800px){
header,.lead,.columns{padding-left:20px;padding-right:20px}header{height:52px}
.lead{padding-top:4px}
.columns{display:block;padding-bottom:32px}.columns>*+*{margin-top:24px}
/* Keep the drawing beside the key field, where it reacts. */
.ask{display:flex;flex-direction:column}.ask .lead{order:-2}.ask .columns{display:contents}
.ask .group{order:-1;padding:0 20px;margin-top:16px}.ask form{padding:0 20px 24px}
}
/* The loop does not fit on a phone, so only the plug and socket show. */
@media(max-width:480px){.cable{height:72px;margin:8px 0 12px}.cable svg{top:-37px}.plug .cord:first-child{display:none}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
`;

type State = "ask" | "joined" | "failed";
export function layout(title: string, state: State, lead: string, columns = "") {
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · TeleBotHost MCP</title><style>${css}</style></head>
<body><header><a class="brand" href="/">TeleBotHost</a>
<a href="https://docs.telebothost.com/" target="_blank" rel="noopener noreferrer">Docs</a></header>
<main class="${state}"><div class="lead">${lead}</div>${cable}${columns && `<div class="columns">${columns}</div>`}</main></body></html>`;
}
