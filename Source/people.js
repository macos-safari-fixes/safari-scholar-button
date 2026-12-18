/* Profile lookup is opt-in. The original popup retains ownership of paper and citation history. */
const ScholarPeople = (() => {
  "use strict";
  const base = "https://scholar.google.com/citations";
  const node = (tag, cls, text = "") => {
    const item = document.createElement(tag);
    item.className = cls;
    item.textContent = text;
    return item;
  };

  const errors = {
    access: "Safari couldn’t read the Scholar page. Check that this extension has access to scholar.google.com.",
    verification: "Google restricted this search. Open Scholar to check for a verification request.",
    redirect: "The search was redirected. Continue in the Safari tab.",
    layout: "Scholar returned a page the popup couldn’t read. You can still view it in Safari.",
    opened: "The search is open in Safari.",
    timeout: "Scholar took too long to respond. Try again or open the search in Safari.",
    network: "Couldn’t reach Scholar from this window. You can open the search directly.",
    window: "Safari couldn’t identify the current window. Open this search in Safari."
  };

  async function searchSession(href, signal) {
    const key = crypto.randomUUID();
    const cancel = () => browser.runtime.sendMessage({type:"cancel-profiles", key}).catch(() => {});
    const [tab] = await browser.tabs.query({active:true, currentWindow:true});
    if (!tab || !Number.isInteger(tab.windowId)) return {reason:"window"};
    if (signal.aborted) return {reason:"cancelled"};
    signal.addEventListener("abort", cancel, {once:true});
    try {
      const response = await browser.runtime.sendMessage({type:"find-profiles", key, href, windowId:tab.windowId});
      return response || {reason:"network"};
    } finally { signal.removeEventListener("abort", cancel); }
  }

  // Scholar supplies one formatted line, sometimes with a highlight spanning
  // multiple authors. Keep the existing nodes for emphasis and publication details.
  function linkAuthors(metadata, choose) {
    const walk = document.createTreeWalker(metadata, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    const spans = [];
    let line = "";
    for (let part = walk.nextNode(); part; part = walk.nextNode()) {
      if (part.nodeName === "BR") break;
      if (part.nodeType !== Node.TEXT_NODE || !part.length) continue;
      spans.push({part, offset:line.length});
      line += part.data;
    }
    const byline = line.split(/(?:^|\s)[-–—−·•|]\s|…|\.{3}|\bet\s+al\b|\r?\n/i, 1)[0];
    const authors = [];
    let cursor = 0;
    for (const piece of byline.split(/[,;，；、،]|\s+(?:and|&)\s+/i)) {
      const name = piece.trim();
      if (!name) continue;
      if (!/\p{L}/u.test(name) || /[\d@/:=]|\p{L}{2,}\.[a-z]{2,}\b/u.test(name)) break;
      const start = byline.indexOf(name, cursor);
      cursor = start + name.length;
      if (/^(?:jr|sr|ii|iii|iv)\.?$/i.test(name) && authors.length) {
        authors.at(-1).end = cursor;
      } else {
        authors.push({start, end:cursor});
      }
    }

    // Work backwards so splitting a text node never shifts a pending name.
    for (const {start, end} of authors.reverse()) {
      const first = spans.findLast(s => s.offset <= start);
      const last = spans.findLast(s => s.offset < end);
      const range = document.createRange();
      range.setStart(first.part, start - first.offset);
      range.setEnd(last.part, end - last.offset);
      const name = byline.slice(start, end).replace(/[\u200b\u200e\u200f]/g, "").replace(/\s+/g, " ").trim();
      const button = node("button", "paper-author");
      button.type = "button";
      button.title = "Search People for " + name;
      button.setAttribute("aria-label", button.title);
      button.append(range.extractContents());
      button.addEventListener("click", event => {
        event.stopPropagation();
        choose(name);
      });
      range.insertNode(button);
    }
  }

  function mount(header, middle, form, field, fullScreen, extra) {
    const modes = node("div", "search-modes");
    modes.setAttribute("role", "group");
    modes.setAttribute("aria-label", "Search in Google Scholar");
    const papers = node("button", "mode-papers", "Papers");
    const people = node("button", "mode-people", "People");
    papers.type = people.type = "button";
    papers.setAttribute("aria-pressed", "true");
    people.setAttribute("aria-pressed", "false");
    people.title = "Search researcher profiles (⌥ Return)";
    people.setAttribute("aria-keyshortcuts", "Alt+Enter");
    modes.append(papers, people);
    header.append(modes);
    const panel = node("section", "people-panel");
    panel.setAttribute("aria-label", "Researcher profiles");
    panel.setAttribute("aria-live", "polite");
    panel.hidden = true;
    middle.append(panel);
    field.setAttribute("aria-label", "Search papers");
    let pending, lastPaperText = "", currentName = "", paperScroll = 0;
    const clean = value => value.trim().replace(/^author:\s*/i, "").replace(/^["“]|["”]$/g, "").trim();
    const searchURL = name => base + "?view_op=search_authors&mauthors=" + encodeURIComponent(name) + "&" + extra;
    const stop = () => {
      if (pending) pending.abort();
      pending = null;
      panel.removeAttribute("aria-busy");
    };
    function setMode(active) {
      if (active) paperScroll = window.scrollY;
      document.body.classList.toggle("people-mode", active);
      panel.hidden = !active;
      papers.setAttribute("aria-pressed", String(!active));
      people.setAttribute("aria-pressed", String(active));
      field.placeholder = active ? "Search by name" : "";
      field.setAttribute("aria-label", active ? "Search by name" : "Search papers");
      if (active) {
        lastPaperText = field.value;
        field.value = clean(lastPaperText);
      } else {
        stop();
        field.value = lastPaperText;
        panel.replaceChildren();
      }
      field.focus();
      window.scrollTo(0, active ? 0 : paperScroll);
    }

    function papersBy(name, label) {
      const button = node("button", "papers-by", label);
      button.type = "button";
      button.title = "Find papers by " + name;
      button.setAttribute("aria-label", button.title);
      button.addEventListener("click", event => {
        event.stopPropagation();
        setMode(false);
        field.value = 'author:"' + name.replace(/"/g, "") + '"';
        form.requestSubmit();
      });
      return button;
    }

    function result(person) {
      const row = node("div", "person-row");
      const link = node("a", "profile-link");
      link.href = base + "?user=" + encodeURIComponent(person.id) + "&" + extra;
      link.title = "Open " + person.name + " on Google Scholar";
      const details = node("span", "person-details");
      details.append(node("span", "person-name", person.name));
      if (person.affiliation) details.append(node("span", "person-affiliation", person.affiliation));
      if (person.citations) details.append(node("span", "person-citations", person.citations));
      const letters = person.name.split(/\s+/);
      const initials = [letters[0], ...(letters.length > 1 ? [letters.at(-1)] : [])]
        .map(word => Array.from(word)[0]).join("").toUpperCase();
      const badge = node("span", "person-initials", initials);
      badge.setAttribute("aria-hidden", "true");
      link.append(badge, details);
      row.append(link, papersBy(person.name, "Papers"));
      return row;
    }

    async function search() {
      stop();
      const name = clean(field.value);
      currentName = name;
      if (!name) {
        panel.replaceChildren(node("p", "people-status", "Type a researcher’s name and press Return."));
        return;
      }
      const href = searchURL(name);
      const link = node("a", "all-profiles", "All profiles on Scholar ↗");
      link.href = href;
      const actions = node("div", "people-actions");
      actions.append(link);
      const listing = node("div", "people-list");
      listing.append(node("p", "people-status", "Searching profiles…"));
      panel.replaceChildren(listing, actions);
      panel.setAttribute("aria-busy", "true");
      const controller = pending = new AbortController();
      let timer;
      try {
        const data = await Promise.race([
          searchSession(href, controller.signal),
          new Promise(resolve => {
            timer = setTimeout(() => { controller.abort(); resolve({reason:"timeout"}); }, 22000);
          })
        ]);
        if (pending !== controller) return;
        if (!Array.isArray(data.items)) throw data;
        if (data.items.length) {
          listing.replaceChildren(...data.items.map(result));
        } else {
          listing.replaceChildren(node("p", "people-status", "No matching public profiles found."));
          actions.append(papersBy(name, "Find papers by name"));
        }
      } catch (error) {
        if (pending !== controller) return;
        listing.replaceChildren(node("p", "people-status", errors[error?.reason] || errors.network));
        link.textContent = "Open profile search ↗";
        if (Number.isInteger(error?.tabId)) {
          link.textContent = "Show search tab ↗";
          link.addEventListener("click", event => {
            event.stopPropagation();
            event.preventDefault();
            browser.tabs.update(error.tabId, {active:true}).then(() => window.close(), () => ScholarBridge.open(href));
          });
        }
        actions.append(papersBy(name, "Find papers by name"));
      } finally {
        clearTimeout(timer);
        if (pending === controller) {
          pending = null;
          panel.removeAttribute("aria-busy");
        }
      }
    }

    function enterPeople(name) {
      if (panel.hidden) setMode(true);
      if (name !== undefined) field.value = name;
      field.focus();
      field.select();
      search();
    }
    papers.addEventListener("click", () => { if (!panel.hidden) setMode(false); });
    people.addEventListener("click", () => enterPeople());
    field.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.altKey && event.key === "Enter") {
        event.preventDefault();
        enterPeople();
      }
    });
    form.addEventListener("submit", event => {
      if (panel.hidden) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      search();
    }, true);
    fullScreen.addEventListener("click", event => {
      if (panel.hidden) return;
      event.preventDefault();
      event.stopPropagation();
      ScholarBridge.open(searchURL(clean(field.value) || currentName));
    });
    return metadata => linkAuthors(metadata, enterPeople);
  }
  return {mount};
})();
