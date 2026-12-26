const paths = {
  layers: "M2 8l10-5 10 5-10 5z M2 12l10 5 10-5 M2 16l10 5 10-5",
  bot: "M12 7V3h-2 M7 7h10a4 4 0 014 4v6a3 3 0 01-3 3H6a3 3 0 01-3-3v-6a4 4 0 014-4z M8 13v2 M16 13v2 M1 12v3 M23 12v3",
  code: "M7 7l-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16",
  link: "M9 15l6-6 M7 11l-3 3a4.95 4.95 0 007 7l3-3 M17 13l3-3a4.95 4.95 0 00-7-7l-3 3",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 018 0v3",
  key: "M15 3a6 6 0 00-5.5 8.5L3 18v3h4v-3h3v-2l2-2A6 6 0 1015 3z M16 7h.1",
  copy: "M9 9h12v12H9z M15 6V3H3v12h3",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  external: "M5 19 19 5 M7 5h12v12",
  down: "M6 9l6 6 6-6",
  terminal: "M2 5l7 7-7 7 M12 19h10",
};
export function icon(name: keyof typeof paths) {
  return `<svg aria-hidden="true" class="icon ${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`;
}

const mark = `<svg aria-hidden="true" viewBox="0 0 34 36" fill="currentColor"><path d="M1 9 16 0h17v4l-9 5h-5L5 17l-4-3zM11.5 16 21 10.5V30l-9.5 6z"/></svg>`;
const connection = `<div class="connection" aria-hidden="true">
<svg viewBox="0 0 300 140" fill="none">
  <defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M0 20V0h20" stroke="#cbd0fb"/></pattern></defs>
  <path fill="url(#grid)" d="M0 0h300v140H0z"/>
  <path stroke="#9598fe" d="M0 6h12M6 0v12M288 6h12m-6-6v12M0 134h12m-6-6v12m282-6h12m-6-6v12"/>
  <path d="M92 54C170 54 130 86 209 86" stroke="#4939ef" stroke-linecap="round" stroke-dasharray=".1 8" stroke-width="4"/>
  <circle cx="150" cy="70" r="7" fill="white" stroke="#4939ef" stroke-width="3"/>
</svg><span>${mark}</span><span>${icon("terminal")}</span></div>`;

const css = `
*{box-sizing:border-box}
:root{font-family:Inter,"Segoe UI",system-ui,sans-serif;color:#141420;background:#f9f9fb;--ink:#141420;--accent:#4231df;--line:#dedee9;--muted:#53556b}
body{margin:0;min-height:100vh;background:radial-gradient(#dadbe7 .75px,transparent 1px) center/16px 16px;font-size:15px;line-height:1.48}
header,header a,.row,.actions,.field,.destination,.notice,.btn{display:flex;align-items:center;gap:12px}
header{height:68px;background:white;border-bottom:1px solid var(--line);justify-content:space-between;padding:0 5vw}
a{color:var(--accent);text-underline-offset:3px}header a{color:var(--ink);font-weight:600;text-decoration:none;gap:6px}header a:hover{text-decoration:underline}
.brand{font-size:21px;font-weight:750;letter-spacing:-.8px;gap:9px}.brand svg{width:26px}.brand span{font-size:16px;letter-spacing:0;font-weight:500;border-left:1px solid #bbbccc;margin-left:6px;padding-left:15px}
.icon{width:20px;height:20px;flex:none}.external{width:16px}
main{margin:auto;max-width:1090px;padding:clamp(26px,6vh,80px) 26px}
article{background:white;border:1px solid #d5d6df;border-radius:22px;box-shadow:0 10px 28px #14142c0c,0 2px 5px #14142c08;overflow:hidden;display:grid;grid-template-columns:39% 61%}
aside,section{padding:36px;min-width:0;overflow-wrap:anywhere}
aside{display:flex;flex-direction:column;background:#f2f3ff;border-right:1px solid #dcdff7}
.connection{position:relative;margin:0 auto 26px;width:100%;max-width:318px}
.connection>svg{display:block;width:100%}
.connection span{position:absolute;display:grid;place-items:center;width:31%;aspect-ratio:1;border-radius:23%;top:8%;left:7%;background:linear-gradient(135deg,#323238,#111115);color:white;box-shadow:inset 0 1px 3px #ffffff73,0 7px 12px #24203d38,0 2px 3px #12112533}
.connection span:last-child{left:63%;top:28%;width:29%;background:linear-gradient(150deg,white,#f5f5ff);color:var(--accent);border:1px solid #d4d3fb}
.connection span svg{width:54%;height:auto;stroke-width:2.8}
h1,h2,h3,p{margin:0}h1{text-wrap:balance;font-size:clamp(34px,3.5vw,44px);letter-spacing:-.05em;line-height:1.07;font-weight:750}
h2{font-size:26px;line-height:1.18;letter-spacing:-.8px;margin-bottom:10px}
h3,.keylabel{font-size:19px;letter-spacing:-.35px;font-weight:700}
p,small,.notice{color:var(--muted)}p{margin-top:14px}small,.notice{font-size:14px;line-height:1.45;display:block}
.identity,.notice{border-top:1px solid #cdd0ed;padding-top:18px;margin-top:22px}
.identity{padding-bottom:20px}.destination{margin:6px 0;gap:8px;font-size:17px;font-weight:650}
.notice{display:flex;align-items:flex-start;margin-top:auto}.notice svg{margin-top:2px}
summary{list-style:none;cursor:pointer}summary::-webkit-details-marker{display:none}
details[open]>summary .down{transform:rotate(180deg)}
.identity summary{display:flex;align-items:center;gap:5px;color:var(--accent);min-height:40px;font-size:14px}
code,input{font:inherit}code{font-family:Consolas,monospace;font-size:.94em;overflow-wrap:anywhere}
.row{padding:13px 0;min-height:65px;gap:14px;cursor:pointer}
.row+.row,details+.row,.row+details,section details[open] .row{border-top:1px solid var(--line)}
.row>span{flex:1}.row>svg:first-child{width:41px;height:41px;background:#f5f5fc;border:1px solid #ebebf5;border-radius:11px;padding:9px}
.row strong{display:block;font-weight:650;font-size:16px;letter-spacing:-.2px}.row small{margin-top:2px}
.row:hover strong,summary:hover{color:var(--accent)}
input[type=checkbox]{width:21px;height:21px;margin:0;accent-color:var(--accent);cursor:pointer;flex:none}
input:disabled{cursor:default}
.keylabel{display:block;border-top:1px solid var(--line);margin-top:10px;padding-top:20px}
.field{border:1px solid #aaaabe;border-radius:9px;padding:0 14px;height:46px;margin:9px 0;color:var(--muted)}
.field input{border:0;outline:none;background:transparent;color:var(--ink);min-width:0;width:100%;font-size:16px}
:focus-visible,.field:focus-within{outline:3px solid #7568fe;outline-offset:3px}
.actions{justify-content:flex-end;margin-top:24px}
.btn{justify-content:center;min-height:44px;border:1px solid #aaaabe;border-radius:9px;padding:9px 25px;background:white;color:var(--ink);font:inherit;font-weight:600;cursor:pointer}
.primary{background:var(--accent);border-color:var(--accent);color:white}
.btn:hover{background:#f2f2fa}.primary:hover{background:#3021bc}
.endpoint{background:#f6f6fc;border-radius:10px;border:1px solid var(--line);padding:7px 7px 7px 13px;display:flex;align-items:center;justify-content:space-between;gap:12px;margin:18px 0 26px}
.endpoint code{user-select:all;min-width:0}.endpoint button{padding:8px 12px;gap:7px}
ol{padding-left:23px;margin:12px 0 22px}li{padding-left:4px;margin:9px 0}li::marker{color:var(--accent);font-weight:650}
.help{border-top:1px solid var(--line);padding:15px 0}.help summary{display:flex;align-items:center;justify-content:space-between;font-weight:600;min-height:32px}
@media(max-width:900px){aside,section{padding:25px}main{padding:24px 16px}}
@media(max-width:730px){
header{height:58px;font-size:13px;padding:0 16px}.brand{font-size:17px;gap:5px}.brand svg{width:21px}.brand span{font-size:13px;padding-left:8px;margin-left:3px}
main{max-width:570px;padding:14px 10px}article{display:block;border-radius:16px}aside,section{padding:21px}
aside{display:block;border:0;border-bottom:1px solid var(--line)}.connection{float:right;width:34%;margin:4px 0 6px 10px}
h1{font-size:30px}h2{font-size:23px}.identity{clear:both;padding:12px 0 6px;margin-top:14px}.notice{padding-top:12px;clear:both;margin-top:10px}
.row{gap:10px}.row>svg:first-child{width:34px;height:34px;padding:6px}.actions .btn{padding:10px 14px;flex:1}.actions .primary{flex:1.6}
.endpoint{flex-wrap:wrap;padding:12px}.endpoint button{width:100%}
}
@media(max-width:375px){.brand span{display:none}.row>svg:first-child{display:none}aside,section{padding:16px}}
.chosen{display:none}details:has(input:checked) .chosen{display:block;color:var(--accent);font-weight:600}
.row>span,.destination bdi{min-width:0}
`;

export function layout(title: string, intro: string, content: string) {
  return `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · TeleBotHost MCP</title><style>${css}</style></head>
<body><header><a class="brand" href="/">${mark}TeleBotHost<span>MCP</span></a>
<a href="https://docs.telebothost.com/" target="_blank" rel="noopener noreferrer">Documentation ${icon("external")}</a></header>
<main><article><aside>${connection}${intro}</aside><section>${content}</section></article></main></body></html>`;
}
