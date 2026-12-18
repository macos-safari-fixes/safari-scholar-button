/* Nonpersistent background page. Only the extension popup can request a profile search. */
(() => {
  "use strict";
  const origin = "https://scholar.google.com";
  const pattern = origin + "/*";

  // This function runs in a Scholar tab's isolated world. Keep it self-contained.
  function readProfiles(target, useDocument) {
    const wanted = new URL(target);
    const site = "https://scholar.google.com";
    if (location.origin !== site || wanted.origin !== site || wanted.pathname !== "/citations" ||
        wanted.searchParams.get("view_op") !== "search_authors") return {reason: "page"};

    function extract(doc) {
      if (doc.querySelector("#captcha-form, #gs_captcha_ccl, .g-recaptcha, form[action*='/sorry/']"))
        return {reason: "verification"};
      if (doc.querySelector("form[action*='accounts.google.com'], #identifierId"))
        return {reason: "redirect"};
      const items = [], seen = new Set();
      const candidates = [
        ".gs_ai_name a[href]", ".gsc_1usr_name a[href]", ".gs_ai_t h3 a[href]",
        "a.gs_ai_name[href]", "a.gsc_1usr_name[href]",
        "#gsc_sa_ccl h3 a[href*='user=']", "#gsc_sa_ccl_mid h3 a[href*='user=']",
        "#gs_res_ccl_mid h3 a[href*='user=']"
      ];
      for (const link of doc.querySelectorAll(candidates.join(","))) {
        let u;
        try { u = new URL(link.getAttribute("href"), wanted); } catch { continue; }
        const id = u.searchParams.get("user");
        if (u.origin !== site || u.pathname !== "/citations" ||
            !id || !/^[\w-]{4,64}$/.test(id) || seen.has(id)) continue;
        const name = link.textContent.trim().replace(/\s+/g, " ");
        if (!name) continue;
        seen.add(id);
        const card = link.closest(".gs_ai_t, .gs_ai_chpr, .gsc_1usr, .gs_ai, .gs_scl") || link.parentElement?.parentElement;
        const text = selector => (card?.querySelector(selector)?.textContent || "").trim().replace(/\s+/g, " ");
        items.push({id, name, affiliation: text(".gs_ai_aff, .gsc_1usr_aff"), citations: text(".gs_ai_cby, .gsc_1usr_cby")});
        if (items.length === 5) break;
      }
      if (items.length) return {items};
      const list = doc.querySelector("#gsc_sa_ccl, #gsc_sa_ccl_mid, #gsc_sa_res");
      if (list && !list.querySelector("a[href*='user=']")) return {items: []};
      return {reason: "layout"};
    }

    if (useDocument) {
      const here = new URL(location.href);
      if (here.pathname !== "/citations" || here.searchParams.get("view_op") !== "search_authors" ||
          here.searchParams.get("mauthors") !== wanted.searchParams.get("mauthors")) return {reason:"page"};
      return extract(document);
    }
    // Make the request from the existing Scholar page without navigating it.
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    return fetch(wanted.href, {credentials:"same-origin", redirect:"manual", cache:"no-store", signal:controller.signal})
      .then(async response => {
        if (response.status === 429 || response.status === 403) return {reason:"verification"};
        if (!response.ok || response.type === "opaqueredirect") return {reason:"redirect"};
        const template = document.createElement("template");
        template.innerHTML = await response.text();
        return extract(template.content);
      })
      .catch(() => ({reason: controller.signal.aborted ? "timeout" : "network"}))
      .finally(() => clearTimeout(timer));
  }

  function sameSearch(value, target) {
    try {
      const actual = new URL(value);
      return actual.origin === origin && actual.pathname === "/citations" &&
        actual.searchParams.get("view_op") === "search_authors" &&
        actual.searchParams.get("mauthors") === target.searchParams.get("mauthors");
    } catch { return false; }
  }

  async function inspect(tab, url, useDocument) {
    try {
      const result = await browser.scripting.executeScript({
        target: {tabId: tab.id}, func: readProfiles, args: [url.href, useDocument]
      });
      const value = result?.[0]?.result;
      if (value && (Array.isArray(value.items) || value.reason)) return value;
    } catch { /* The tab may have navigated or the extension may not have website access. */ }
    return {reason:"access"};
  }

  // Navigate only a newly created inactive tab. Never close an existing, selected or repurposed tab.
  async function temporarySearch(url, windowId, job) {
    const marker = "#scholar-button-" + crypto.randomUUID();
    const tab = await browser.tabs.create({windowId, url: url.href + marker, active: false});
    if (!Number.isInteger(tab?.id)) return {reason:"network"};
    const id = tab.id;
    let touched = tab.active === true;
    const activated = info => { if (info.tabId === id) touched = true; };
    browser.tabs.onActivated.addListener(activated);
    const deadline = Date.now() + 12000;
    let keep = false;
    try {
      do {
        const current = await browser.tabs.get(id);
        if (touched || current.active || current.windowId !== windowId) return {reason:"opened"};
        if (job.cancelled) return {reason:"cancelled"};
        if (current.status === "complete" && current.url !== "about:blank") {
          if (!sameSearch(current.url, url)) {
            if (!current.url && Date.now() < deadline - 11000) {
              await new Promise(resolve => setTimeout(resolve, 150));
              continue;
            }
            return {reason:"redirect", tabId:id};
          }
          const data = await inspect(current, url, true);
          keep = data.reason === "verification" || data.reason === "redirect";
          if (keep || !current.url.endsWith(marker)) data.tabId = id;
          return data;
        }
        await new Promise(resolve => setTimeout(resolve, 150));
      } while (Date.now() < deadline);
      return {reason:"timeout"};
    } finally {
      try {
        const current = await browser.tabs.get(id);
        if (!keep && !touched && current.active === false && current.windowId === windowId &&
            current.url?.endsWith(marker) && sameSearch(current.url, url)) {
          await browser.tabs.remove(id);
        }
      } catch { /* The user may already have closed the tab. */ }
      browser.tabs.onActivated.removeListener(activated);
    }
  }

  const jobs = new Map();
  async function run(request, job) {
    const url = new URL(request.href);
    if (url.origin !== origin || url.username || url.password || url.pathname !== "/citations" ||
        url.searchParams.get("view_op") !== "search_authors" || !url.searchParams.get("mauthors") ||
        [...url.searchParams.keys()].some(k => !["view_op","mauthors","hl","authuser"].includes(k))) {
      return {reason:"page"};
    }
    const windowId = request.windowId;
    if (!Number.isInteger(windowId) || windowId < 0) return {reason:"window"};
    const tabs = await browser.tabs.query({windowId, url:pattern}).catch(() => []);
    const usable = tabs.filter(t => t.windowId === windowId && t.url?.startsWith(origin + "/") &&
      t.status !== "loading" && !t.discarded && Number.isInteger(t.id));
    const existing = usable.find(t => sameSearch(t.url, url)) || usable.find(t => t.active) || usable[0];
    if (job.cancelled) return {reason:"cancelled"};
    if (existing) {
      const result = await inspect(existing, url, sameSearch(existing.url, url));
      if (result.items || ["layout","verification","timeout"].includes(result.reason)) return result;
    }
    if (job.cancelled) return {reason:"cancelled"};
    if (browser.permissions?.contains) {
      const allowed = await browser.permissions.contains({origins:[pattern]}).catch(() => true);
      if (!allowed) return {reason:"access"};
    }
    if (job.cancelled) return {reason:"cancelled"};
    return temporarySearch(url, windowId, job);
  }

  browser.runtime.onMessage.addListener((request, sender) => {
    if (sender.tab || (sender.id && sender.id !== browser.runtime.id) ||
        (sender.url && sender.url !== browser.runtime.getURL("popup.html")) ||
        typeof request?.key !== "string") return;
    if (request.type === "cancel-profiles") {
      const job = jobs.get(request.key);
      if (job) job.cancelled = true;
      return;
    }
    if (request.type !== "find-profiles") return;
    const job = {cancelled:false};
    jobs.set(request.key, job);
    return run(request, job).catch(() => ({reason:"network"})).finally(() => jobs.delete(request.key));
  });
})();
