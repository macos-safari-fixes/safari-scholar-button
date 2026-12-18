/* Safari integration shared by the standalone popup and the optional Firefox adapter. */
const ScholarBridge = (() => {
  "use strict";
  const scholar = "https://scholar.google.com/";
  const bibOrigins = new Set([new URL(scholar).origin, "https://scholar.googleusercontent.com"]);
  const styles = ["BibTeX", "APA", "MLA", "Chicago", "Harvard", "Vancouver"];
  let citationStyle = styles[0];
  let copying = false;
  let toastTimer;

  function appearance(saved) {
    const sheet = document.getElementById("dark-theme");
    const control = document.createElement("label");
    control.id = "appearance";
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Appearance");
    const modes = {system: "(prefers-color-scheme: dark)", light: "not all", dark: "all"};
    for (const mode of Object.keys(modes)) {
      const option = document.createElement("option");
      option.value = mode;
      option.textContent = mode[0].toUpperCase() + mode.slice(1);
      select.append(option);
    }
    function apply() {
      sheet.media = modes[select.value];
      select.title = "Appearance · " + select.value;
    }
    select.value = saved === "dark" || saved === "light" ? saved : "system";
    apply();
    select.addEventListener("change", () => {
      apply();
      browser.storage.local.set({popupTheme: select.value})
        .catch(() => notice("Couldn’t save appearance"));
    });
    control.append(select);
    return control;
  }

  function labelCite(button) {
    button.title = "Copy " + citationStyle + " · Option-click for citation formats";
    button.setAttribute("aria-label", button.title);
  }

  function settings(gear, saved, parameters) {
    citationStyle = styles.includes(saved) ? saved : styles[0];
    gear.setAttribute("aria-haspopup", "dialog");
    gear.setAttribute("aria-label", "Settings");
    gear.title = "Settings";
    gear.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      const box = document.createElement("dialog");
      box.id = "citation-settings";
      box.setAttribute("aria-labelledby", "settings-heading");
      box.innerHTML = '<h2 id="settings-heading">Settings</h2>' +
        '<label for="citation-style">Default citation style<select id="citation-style"></select></label>' +
        '<p>Click Cite to copy this style. Option-click to see all formats.</p>' +
        '<footer><button type="button" class="scholar-settings">Google Scholar settings ↗</button>' +
        '<button type="button" class="done">Done</button></footer>';
      const select = box.querySelector("select");
      for (const style of styles) select.add(new Option(style, style));
      select.value = citationStyle;
      select.addEventListener("change", () => {
        if (!styles.includes(select.value)) return;
        citationStyle = select.value;
        document.querySelectorAll(".result a.f").forEach(labelCite);
        browser.storage.local.set({citationStyle}).catch(() => {
          const error = "Couldn’t save this setting. It applies only to this popup.";
          if (box.open) box.querySelector("p").textContent = error;
          else notice(error);
        });
      });
      box.querySelector(".scholar-settings").onclick = () => open(scholar + "scholar_settings?oi=gsb&" + parameters);
      box.querySelector(".done").onclick = () => box.close();
      box.onclose = () => { box.remove(); gear.focus(); };
      document.body.append(box);
      box.showModal();
    });
  }

  function message(key, replacement) {
    if (key === "@@ui_locale") return browser.i18n.getUILanguage().replace(/_/g, "-");
    if (key === "@@bidi_dir") return /^(ar|fa|he|iw|ur)\b/i.test(message("@@ui_locale")) ? "rtl" : "ltr";
    return replacement === undefined ? browser.i18n.getMessage(key) : browser.i18n.getMessage(key, replacement);
  }

  function webURL(input) {
    try {
      const u = new URL(input);
      if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
      return u;
    } catch { return null; }
  }

  function open(input) {
    const u = webURL(input);
    if (u) browser.tabs.create({url: u.href}).then(() => window.close(), () => notice("Safari couldn't open this link."));
  }

  async function lookup() {
    const [tab] = await browser.tabs.query({active: true, currentWindow: true});
    if (!tab || !Number.isInteger(tab.id)) return "";
    const url = webURL(tab.url);
    if (tab.url && !url) return "";
    try {
      const frames = await browser.scripting.executeScript({
        target: {tabId: tab.id}, files: ["lookup.js"]
      });
      const query = frames[0]?.result;
      if (typeof query === "string" && /^scholar(?:_lookup)?\?oi=gsb\d{2}&/.test(query)) {
        return query.replace(/([?&]lookup_url=)([^&]*)/g, (all, prefix, value) => {
          const page = webURL(decodeURIComponent(value));
          if (!page) return "";
          page.search = page.hash = "";
          return prefix + encodeURIComponent(page.href);
        });
      }
      if (query === "") return "";
    } catch { /* Safari may deny script injection into its built-in PDF viewer. */ }
    if (!url || /^(localhost|127\.|\[::1\]|.*\.local$)/i.test(url.hostname)) return "";
    url.search = url.hash = "";
    return "scholar?oi=gsb01&lookup_url=" + encodeURIComponent(url.href);
  }

  function bibLink(entry) {
    if (typeof entry?.u !== "string") return null;
    try {
      const u = new URL(entry.u.replace(/&amp;/g, "&"), scholar);
      if (bibOrigins.has(u.origin) && !u.username && !u.password && u.pathname === "/scholar.bib") return u.href;
    } catch { /* Ignore invalid export links. */ }
    return null;
  }

  async function request(url, signal) {
    const response = await fetch(url, {credentials: "include", cache: "no-store", signal});
    if (!response.ok || (response.url && !bibOrigins.has(new URL(response.url).origin))) throw new Error("Scholar unavailable");
    return response;
  }

  // Rebuild the formatting in an inert template. Never copy server attributes,
  // URLs or executable markup to the clipboard or the popup.
  function formatted(el, value) {
    const template = document.createElement("template");
    template.innerHTML = String(value || "");
    function append(parent, source) {
      for (const child of source.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) parent.append(child.data);
        else if (["B", "I", "EM", "STRONG", "BR"].includes(child.nodeName)) {
          const span = document.createElement(child.nodeName);
          append(span, child);
          parent.append(span);
        } else if (child.nodeType === Node.ELEMENT_NODE && !["SCRIPT", "STYLE", "SVG", "IFRAME"].includes(child.nodeName)) {
          append(parent, child);
        }
      }
    }
    append(el, template.content);
    return el;
  }

  async function citation(id, parameters, state) {
    const control = new AbortController();
    const timeout = setTimeout(() => control.abort(), 20000);
    try {
      const url = scholar + "scholar?q=info:" + encodeURIComponent(id) + ":scholar.google.com/&output=gsb-cite&";
      const load = async args => {
        const cite = await (await request(url + args, control.signal)).json();
        if (!cite || cite.L) throw new Error("No citation");
        return cite;
      };
      const cite = await load(parameters);
      if (state.style !== "BibTeX") {
        const match = response => Array.isArray(response.l) && response.l.find(row =>
          typeof row?.l === "string" && row.l.trim().toLowerCase() === state.style.toLowerCase());
        let row = match(cite);
        // Scholar's localized lists differ. Keep the same account if a style
        // needs to be looked up in the English list.
        const english = parameters.replace(/(^|&)hl=[^&]+/, "$1hl=en");
        if (!row && Array.isArray(cite.l) && cite.l.length && english !== parameters) {
          row = match(await load(english));
        }
        if (!row || typeof row.h !== "string" || /<(!doctype|html|body|script|form)\b/i.test(row.h)) {
          state.missing = true;
          throw new Error("Style unavailable");
        }
        const fragment = formatted(document.createElement("div"), row.h);
        const html = fragment.innerHTML.trim();
        fragment.querySelectorAll("br").forEach(br => br.replaceWith("\n"));
        const text = fragment.textContent.trim();
        if (!text) throw new Error("Empty citation");
        return {text, html};
      }
      if (!Array.isArray(cite.i)) throw new Error("No citation");
      state.link = cite.i.map(bibLink).find(Boolean);
      if (!state.link) throw new Error("No export");
      const text = (await (await request(state.link, control.signal)).text()).trim();
      // Never put a sign-in page, challenge or error response on the clipboard.
      const match = /^@[a-z][\w-]*\s*([{(])\s*[^\s,{}()]+\s*,\s*\w+\s*=/i.exec(text);
      if (!match || !text.endsWith(match[1] === "{" ? "}" : ")") || /<(!doctype|html|script|body)\b/i.test(text)) {
        throw new Error("Invalid BibTeX");
      }
      return {text};
    } finally { clearTimeout(timeout); }
  }

  function notice(text, busy = false) {
    clearTimeout(toastTimer);
    let toast = document.getElementById("bib-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "bib-toast";
      toast.setAttribute("role", "status");
      document.body.append(toast);
    }
    toast.textContent = text;
    toast.hidden = !text;
    if (!busy) toastTimer = setTimeout(() => toast.remove(), 2300);
  }

  function fallback(text, state, formats, trigger) {
    const {style, link, missing} = state;
    const box = document.createElement("dialog");
    box.id = "bib-dialog";
    box.setAttribute("aria-labelledby", "bib-title");
    const heading = document.createElement("h2");
    heading.id = "bib-title";
    heading.textContent = text ? "Copy " + style : style + " unavailable";
    const hint = document.createElement("p");
    hint.textContent = text ? "Press ⌘C to copy the selected entry." :
      missing ? "Scholar did not provide this style for this paper. Choose another citation format." :
      "Check Safari’s website permissions or open Scholar to check for a sign-in or verification request.";
    box.append(heading, hint);
    const entry = document.createElement("textarea");
    if (text) {
      entry.readOnly = true;
      entry.value = text;
      entry.dir = "ltr";
      entry.setAttribute("aria-label", style + " entry");
      box.append(entry);
    }
    const actions = document.createElement("div");
    function button(label, handle) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.onclick = e => { e.stopPropagation(); handle(); };
      actions.append(button);
    }
    button("Close", () => box.close());
    button("Citation formats", () => { box.close(); formats(); });
    if (text) {
      button("Copy", async () => {
        try {
          await navigator.clipboard.writeText(text);
          box.close();
          notice(style + " copied");
        } catch { entry.focus(); entry.select(); }
      });
    } else {
      button(link ? "Open BibTeX" : "Open Scholar", () => open(link || scholar));
    }
    box.append(actions);
    box.onclose = () => { box.remove(); if (trigger.isConnected) trigger.focus(); };
    document.body.append(box);
    box.showModal();
    if (text) { entry.focus(); entry.select(); }
  }

  async function copy(id, parameters, trigger, formats) {
    if (copying) return;
    copying = true;
    trigger.setAttribute("aria-busy", "true");
    const state = {style: citationStyle};
    notice("Fetching " + state.style + "…", true);
    try {
      const pending = citation(id, parameters, state);
      let written = false;
      // WebKit requires write() inside the click. Let the ClipboardItem await the network.
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const types = {};
        function add(type, key) {
          const data = pending.then(item => new Blob([item[key]], {type}));
          data.catch(() => {}); // A denied write may never consume its blobs.
          types[type] = data;
        }
        if (state.style !== "BibTeX" && ClipboardItem.supports?.("text/html") !== false) {
          add("text/html", "html");
        }
        add("text/plain", "text");
        try {
          written = navigator.clipboard.write([new ClipboardItem(types)])
            .then(() => true, () => false);
        } catch { /* Provide the selected text for manual copy below. */ }
      }
      const {text} = await pending;
      if (await written) {
        notice(state.style + " copied");
      } else {
        notice("");
        fallback(text, state, formats, trigger);
      }
    } catch {
      notice("");
      fallback("", state, formats, trigger);
    } finally {
      trigger.removeAttribute("aria-busy");
      copying = false;
    }
  }

  return {lookup, open, copy, message, appearance, settings, labelCite, formatted};
})();
