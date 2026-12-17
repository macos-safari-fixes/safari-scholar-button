/* Local Safari integration for the user's Google Scholar Button 3.1 installation. */
const ScholarBridge = (() => {
  "use strict";
  const scholar = "https://scholar.google.com/";
  const bibOrigins = new Set([new URL(scholar).origin, "https://scholar.googleusercontent.com"]);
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
        target: {tabId: tab.id}, files: ["contentscript-compiled.js"]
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

  async function bibtex(id, parameters, state) {
    const control = new AbortController();
    const timeout = setTimeout(() => control.abort(), 20000);
    try {
      const url = scholar + "scholar?q=info:" + encodeURIComponent(id) + ":scholar.google.com/&output=gsb-cite&" + parameters;
      const cite = await (await request(url, control.signal)).json();
      if (cite?.L || !Array.isArray(cite?.i)) throw new Error("No citation");
      state.link = cite.i.map(bibLink).find(Boolean);
      if (!state.link) throw new Error("No export");
      const text = (await (await request(state.link, control.signal)).text()).trim();
      // Never put a sign-in page, challenge or error response on the clipboard.
      const match = /^@[a-z][\w-]*\s*([{(])\s*[^\s,{}()]+\s*,\s*\w+\s*=/i.exec(text);
      if (!match || !text.endsWith(match[1] === "{" ? "}" : ")") || /<(!doctype|html|script|body)\b/i.test(text)) {
        throw new Error("Invalid BibTeX");
      }
      return text;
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

  function fallback(text, link, formats, trigger) {
    const box = document.createElement("dialog");
    box.id = "bib-dialog";
    box.setAttribute("aria-labelledby", "bib-title");
    const heading = document.createElement("h2");
    heading.id = "bib-title";
    heading.textContent = text ? "Copy BibTeX" : "BibTeX unavailable";
    const hint = document.createElement("p");
    hint.textContent = text ? "Press ⌘C to copy the selected entry." :
      "Check Safari’s website permissions or open Scholar to check for a sign-in or verification request.";
    box.append(heading, hint);
    const entry = document.createElement("textarea");
    if (text) {
      entry.readOnly = true;
      entry.value = text;
      entry.dir = "ltr";
      entry.setAttribute("aria-label", "BibTeX entry");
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
          notice("BibTeX copied");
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
    notice("Fetching BibTeX…", true);
    const state = {};
    try {
      const pending = bibtex(id, parameters, state);
      let written = false;
      // WebKit requires write() inside the click. Let the ClipboardItem await the network.
      if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        const data = pending.then(text => new Blob([text], {type: "text/plain"}));
        data.catch(() => {}); // The clipboard may reject the write without consuming the blob.
        try {
          written = navigator.clipboard.write([new ClipboardItem({"text/plain": data})])
            .then(() => true, () => false);
        } catch { /* Provide the selected text for manual copy below. */ }
      }
      const text = await pending;
      if (await written) {
        notice("BibTeX copied");
      } else {
        notice("");
        fallback(text, null, formats, trigger);
      }
    } catch {
      notice("");
      fallback("", state.link, formats, trigger);
    } finally {
      trigger.removeAttribute("aria-busy");
      copying = false;
    }
  }

  return {lookup, open, copy, message, appearance};
})();
