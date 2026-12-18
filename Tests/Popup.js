// Offline integration tests for JavaScriptCore. No browser, pasteboard or network access.
"use strict";
const root = arguments[0] + "/";
const standalone = arguments[1] === "standalone";
const strings = standalone ? {} : JSON.parse(read(root + "_locales/en/messages.json"));
const injected = read(root + "lookup.js");
const paper = "Latent distribution matching";
const entry = "@inproceedings{sample2026latent,\n  title={Latent distribution matching},\n  year={2026}\n}";
let status = "ok", value = "", attempts = 0, calls = [], selected = paper;
let metas = [], queried = [], tabURL = "https://example.org/abstract?token=test";
const check = (condition, message) => { if (!condition) throw new Error(message); print("OK " + message); };
class Element {
  constructor(tag) {
    this.tagName = this.nodeName = tag.toUpperCase();
    this.nodeType = 1; this.children = []; this.events = {}; this.className = ""; this.textContent = "";
    const set = new Set();
    this.classList = {
      toggle: (key, on) => on ? set.add(key) : set.delete(key),
      add: key => set.add(key), remove: key => set.delete(key), contains: key => set.has(key)
    };
  }
  set innerHTML(s) { this.textContent = s; this.children = []; }
  get innerHTML() { return this.textContent; }
  append(...children) { for (const child of children) this.appendChild(child); }
  appendChild(child) { child.parentElement = this; this.children.push(child); return child; }
  get firstChild() { return this.children[0]; }
  setAttribute(k,v) { this[k] = v; }
  getAttribute(k) { return this[k] || null; }
  removeAttribute(k) { delete this[k]; }
  addEventListener(k,f) { this.events[k] = f; }
  focus() {}
  select() { this.selected = true; }
  showModal() { this.opened = true; }
  close() { this.onclose(); }
  remove() { this.parentElement.children = this.parentElement.children.filter(x => x !== this); }
  insertRow() { return this.appendChild(new Element("tr")); }
  insertCell() { return this.appendChild(new Element("td")); }
}
function all(e) { return [e].concat(...e.children.map(all)); }
const darkSheet = new Element("link");
const prefs = {authuser:"2"};
const document = {
  body: new Element("body"), documentElement: {innerText: ""},
  getElementById: id => id === "dark-theme" ? darkSheet : all(document.body).find(e => e.id === id),
  createElement: t => new Element(t), createTextNode: s => Object.assign(new Element("span"), {textContent:s}),
  getElementsByTagName: t => t === "meta" ? metas : [], querySelectorAll: () => []
};
const window = {getSelection: () => selected, close: () => {}};
const location = {hostname:"example.org", protocol:"https:", href:tabURL};
const browser = {
  tabs: {query: async () => [{id:12, url:tabURL}]},
  scripting: {executeScript: async () => {
    if (status === "pdf") throw new Error("PDF viewer");
    return [{result:eval(injected)}];
  }},
  storage: {local:{get:async () => ({...prefs}), set:async obj => {Object.assign(prefs, obj);}, remove:async () => {}}},
  i18n:{getUILanguage:()=>"en-US",getMessage:k=>strings[k]?.message || ""}
};
// Only the URL forms used by these fixtures are needed in the standalone JS shell.
class URL {
  constructor(s, base) {
    if (base && s.startsWith("//")) s = "https:" + s;
    if (base && s.startsWith("/")) s = base + s.slice(1);
    const m = /^(https?:)\/\/([^\/?#]+)([^?#]*)(\?[^#]*)?(#.*)?$/.exec(s);
    if (!m) throw new Error("bad URL");
    this.protocol = m[1]; this.hostname = m[2]; this.origin = m[1]+"//"+m[2]; this.pathname = m[3]||"/";
    this.search = m[4]||""; this.hash = m[5]||"";
  }
  get href() { return this.origin + this.pathname + this.search + this.hash; }
}
class Blob { constructor(parts, opts) { this.type=opts.type; this.source=parts.join(""); } }
class ClipboardItem { constructor(types) { this.types=types; } }
class AbortController { abort() {} }
function clearTimeout() {}
const navigator = {clipboard: {
  write: async ([item]) => {
    attempts++;
    if (status === "blocked") throw new Error("denied");
    const data = await item.types["text/plain"];
    if (data.type !== "text/plain") throw new Error("bad MIME");
    value = data.source;
  }
}};
const cite = () => ({l:[{l:"MLA",h:"Mock citation"}], i:[
  {l:"EndNote",u:"/scholar.enw?q=abc"},
  {l:"BibTeX",u:status==="foreign" ? "https://example.com/scholar.bib" : status==="relative" ?
  "/scholar.bib?q=info:mock" : "https://scholar.googleusercontent.com/scholar.bib?q=info:mock&amp;output=citation"}
]});
async function fetch(url, options) {
  calls.push(url);
  if (options.credentials !== "include") throw new Error("wrong credentials");
  return {url, ok:status !== "rate", json:async () => status==="empty" ? {i:[]} : cite(),
    text:async () => status==="html" ? "<html>Challenge</html>" : entry+"\n"};
}
class XMLHttpRequest {
  open(method,url) { this.url=url; queried.push(url); }
  send() {
    this.readyState=4; this.status=200;
    this.responseText = JSON.stringify(this.url.includes("gsb-cite") ? cite() :
      {r:[{t:paper,u:"https://example.org/paper",l:{f:{u:"#fmock",l:"Cite"}}}]});
    this.onreadystatechange();
  }
}
load(root+"safari.js");
load(root+"people.js");
if (standalone) {
  document.body.append(ScholarBridge.appearance());
  const citeButton = new Element("a");
  citeButton.className = "f";
  document.body.append(citeButton);
  ScholarBridge.lookup().then(query => queried.push(query));
} else load(root+"popup-compiled.js");
drainMicrotasks();
check(queried[0].includes("gsb90&q=Latent%20distribution%20matching"), "Selected title reaches the Scholar search request");
const menu = document.getElementById("appearance").firstChild;
check(menu.value==="system" && darkSheet.media==="(prefers-color-scheme: dark)", "Initial theme follows macOS");
for (const mode of ["dark","light","system"]) {
  menu.value=mode; menu.events.change(); drainMicrotasks();
  const expected = {dark:"all", light:"not all", system:"(prefers-color-scheme: dark)"}[mode];
  check(prefs.popupTheme===mode && darkSheet.media===expected, "Switches to "+mode+" and persists the choice");
  check(ScholarBridge.appearance(prefs.popupTheme).firstChild.value===mode, "Restores "+mode+" on next popup");
}
check(queried.length===1 && !attempts, "Changing theme does not refetch or touch the clipboard");
const button = all(document.body).find(e => e.className === "f");
if (!standalone) check(button?.title.startsWith("Copy BibTeX"), "Rendered Cite action points to BibTeX");
function click(altKey = false) {
  if (standalone) ScholarBridge.copy("mock", "hl=en&authuser=2", button, () => {});
  else document.body.events.click({target:button, altKey, button:0, preventDefault(){}});
}
click();
check(attempts===1 && !value, "Clipboard write starts during the click, before the network finishes");
click();
drainMicrotasks();
check(attempts===1 && calls.length===2, "Double click does not start competing writes");
check(calls[0]==="https://scholar.google.com/scholar?q=info:mock:scholar.google.com/&output=gsb-cite&hl=en&authuser=2", "Scholar citation request uses the result ID, locale and account");
check(calls[1].endsWith("mock&output=citation") && value === entry, "Original key and multiline BibTeX copied from the export");
check(document.getElementById("bib-toast").textContent === "BibTeX copied", "Success shown after clipboard write completes");
status="relative"; value=""; click(); drainMicrotasks();
check(value===entry && calls.at(-1).startsWith("https://scholar.google.com/scholar.bib?"), "Relative BibTeX export link works");
for (const mode of ["blocked","html","foreign","rate","empty"]) {
  status=mode; value="unchanged"; calls=[]; click(); drainMicrotasks();
  const dialog = document.getElementById("bib-dialog");
  const field = all(dialog).find(e=>e.tagName==="TEXTAREA");
  check(value==="unchanged" && dialog.opened && (mode==="blocked" ? field?.value===entry && field.selected : !field),
        mode+" response leaves clipboard intact and shows appropriate fallback");
  if (mode==="foreign" || mode==="empty") check(calls.length===1,"No extraneous export request for "+mode);
  dialog.close();
}
status="ok";
selected="Zoë García-Smith";
check(eval(injected)==="scholar?oi=gsb90&q="+encodeURIComponent(selected),"Preserves a highlighted hyphenated surname");
selected=""; metas=[{name:"citation_title",content:paper},{name:"citation_author",content:"Sample Author"}];
let query;
ScholarBridge.lookup().then(q=>query=q); drainMicrotasks();
check(query.startsWith("scholar_lookup?oi=gsb80&title=") && query.includes("&author=Sample%20Author"),"Reads title and author metadata");
status="pdf"; tabURL="https://arxiv.org/pdf/1234.56789?token=private#page=3";
ScholarBridge.lookup().then(q=>query=q); drainMicrotasks();
check(query.endsWith(encodeURIComponent("https://arxiv.org/pdf/1234.56789")),"PDF fallback removes query and fragment");
tabURL="file:///local/private.pdf";
ScholarBridge.lookup().then(q=>query=q); drainMicrotasks();
check(query==="","Local file paths are not sent");
status="ok"; const n = attempts;
if (!standalone) {
click(true); drainMicrotasks();
check(attempts===n && document.getElementById("cite") && document.getElementById("import"),"Option-click uses original format menu without touching clipboard");
}
print("PASS offline popup tests");
quit(0);
