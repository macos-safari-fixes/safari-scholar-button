// Independent toolbar UI. Keep paper navigation in memory for this popup only.
(async () => {
  "use strict";
  const byId = id => document.getElementById(id);
  const main = byId("main"), message = byId("message"), input = byId("search-box");
  const form = byId("search-form"), expand = byId("full-screen");
  const back = byId("back"), forward = byId("forward");
  const origin = "https://scholar.google.com/";
  const prefs = await browser.storage.local.get(["popupTheme", "authuser"]).catch(() => ({}));
  byId("footer").append(ScholarBridge.appearance(prefs.popupTheme));
  const lang = browser.i18n.getUILanguage().replace("_","-");
  const locale = /^(pt-BR|pt-PT|zh-CN|zh-TW)$/.test(lang) ? lang : lang.split("-")[0];
  const args = "hl=" + encodeURIComponent(locale) +
    (/^[1-9]\d*$/.test(prefs.authuser) ? "&authuser=" + prefs.authuser : "");
  const linkAuthors = ScholarPeople.mount(byId("header"), byId("middle"), form, input, expand, args);
  const history = [];
  let cursor = -1, pending;

  function element(tag, cls, text = "") {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    return el;
  }
  // Rebuild just the supported formatting. Never insert server nodes or attributes.
  function formatted(el, value) {
    const template = document.createElement("template");
    template.innerHTML = String(value || "");
    function append(parent, source) {
      for (const child of source.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) parent.append(child.data);
        else if (["B","I","EM","BR"].includes(child.nodeName)) {
          const span = document.createElement(child.nodeName);
          append(span, child);
          parent.append(span);
        } else if (!["SCRIPT","STYLE"].includes(child.nodeName)) parent.append(child.textContent);
      }
    }
    append(el, template.content);
    return el;
  }
  function link(url, title, cls = "") {
    if (!url || typeof url !== "string" || url.startsWith("#")) return null;
    try {
      const href = new URL(url.replace(/&amp;/g, "&"), origin);
      if (!/^https?:$/.test(href.protocol) || href.username || href.password) return null;
      const a = element("a", cls, title);
      a.href = href.href;
      return a;
    } catch { return null; }
  }
  document.body.addEventListener("click", event => {
    const a = event.target.closest("a[href]");
    if (a && !event.defaultPrevented) {
      event.preventDefault();
      ScholarBridge.open(a.href);
    }
  });
  function actions(container, data, keys) {
    for (const key of keys) {
      const item = data?.[key];
      const a = item?.l && link(item.u, item.l, key);
      if (a) container.append(a);
    }
  }
  function paper(record, single) {
    const item = element("article", "result");
    const title = element("h3", "result-title");
    const article = link(record.u, "");
    if (article) title.append(article);
    formatted(article || title, record.t);
    item.append(title);
    if (record.m) {
      const metadata = formatted(element("div","result-metadata"), record.m);
      linkAuthors(metadata);
      item.append(metadata);
    }
    if (single && record.s) item.append(formatted(element("div","result-snippet"), record.s));
    const row = element("div","result-links");
    const id = /^#f([A-Za-z0-9_-]+)$/.exec(record.l?.f?.u)?.[1];
    if (id) {
      const button = element("a", "f", "Cite");
      button.href = "#cite";
      button.setAttribute("role","button");
      button.title = "Copy BibTeX · Option-click for citation formats";
      button.setAttribute("aria-label",button.title);
      const formats = () => visit("scholar?q=info:" + encodeURIComponent(id) + ":scholar.google.com/", true);
      button.addEventListener("click", event => {
        event.preventDefault();
        if (event.altKey) formats();
        else ScholarBridge.copy(id, args, button, formats);
      });
      button.addEventListener("keydown", event => {
        if (event.key === " ") { event.preventDefault(); button.click(); }
      });
      row.append(button);
    }
    actions(row,record.l,["c","r","v"]);
    if (row.childElementCount) item.append(row);
    const access = element("div","result-access");
    actions(access,record.l,["g","l"]);
    if (access.childElementCount) item.append(access);
    return item;
  }
  function formats(data) {
    const table = document.createElement("table");
    table.id = "cite";
    for (const entry of data.l.slice(0,5)) {
      if (!entry?.l || !entry.h) continue;
      const row = table.insertRow();
      row.tabIndex = 0;
      const label = formatted(document.createElement("th"), entry.l);
      label.scope = "row";
      row.append(label);
      const value = formatted(row.insertCell(), entry.h);
      row.addEventListener("focus", () => window.getSelection().selectAllChildren(value));
    }
    if (table.rows.length) main.append(table);
    const imports = document.createElement("div");
    imports.id = "import";
    for (const entry of Array.isArray(data.i) ? data.i : []) {
      const a = entry?.l && link(entry.u, entry.l);
      if (a) imports.append(a);
    }
    if (imports.childElementCount) main.append(imports);
  }
  function show() {
    const state = history[cursor];
    back.disabled = cursor <= 0;
    forward.disabled = cursor >= history.length-1;
    main.replaceChildren();
    message.textContent = "";
    const visible = new URL(state.path || "",origin);
    visible.searchParams.set("hl",locale);
    if (state.path) visible.searchParams.set("lookup","0");
    expand.href = visible.href;
    if (!document.body.classList.contains("people-mode")) {
      input.value = state.cite ? "" : (visible.searchParams.get("q") || visible.searchParams.get("title") || "");
      window.scrollTo(0,0);
    }
    if (!state.path) { message.textContent = "Search for a paper or select a title on a webpage."; return; }
    if (state.busy) { message.textContent = "Searching Scholar…"; return; }
    const data = state.data;
    if (!data || data.L || !Array.isArray(state.cite ? data.l : data.r)) {
      message.textContent = "Scholar couldn’t return results here. Use Open in Scholar to continue in Safari.";
      return;
    }
    if (state.cite) formats(data);
    else {
      const papers = data.r.filter(r => typeof r?.t === "string" && r.t).slice(0,3);
      for (const record of papers) main.append(paper(record,papers.length===1));
    }
    if (!main.childElementCount) message.textContent = state.cite ? "No citation formats available." : "No matching papers found.";
  }
  function visit(path, cite = false) {
    if (pending) pending.abort();
    const state = {path,cite,busy:!!path};
    history.splice(cursor+1,history.length,state);
    if (history.length>20) history.shift();
    cursor = history.length-1;
    show();
    if (!path) return;
    const request = pending = new XMLHttpRequest();
    request.open("GET",origin+path+"&output="+(cite?"gsb-cite":"gsb")+"&"+args);
    request.withCredentials = true;
    request.timeout = 20000;
    request.onreadystatechange = () => {
      if (request.readyState!==4) return;
      if (pending===request) pending = null;
      state.busy = false;
      if (request.status===200 && (!request.responseURL || request.responseURL.startsWith(origin))) {
        try { state.data = JSON.parse(request.responseText); } catch { /* Show the direct link. */ }
      }
      if (history[cursor]===state) show();
    };
    request.send();
  }
  form.addEventListener("submit", event => {
    event.preventDefault();
    const q = input.value.trim();
    if (q) visit("scholar?oi=gsb95&q="+encodeURIComponent(q));
    else input.focus();
  });
  back.addEventListener("click", () => { if (cursor>0) { cursor--; show(); } });
  forward.addEventListener("click", () => { if (cursor<history.length-1) { cursor++; show(); } });
  input.focus();
  const initial = await ScholarBridge.lookup().catch(() => "");
  if (!history.length && !input.value && !document.body.classList.contains("people-mode")) visit(initial);
  else if (!history.length) { back.disabled = forward.disabled = true; }
})();
