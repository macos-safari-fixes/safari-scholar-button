// Read only the active document when the user opens the toolbar popup.
(() => {
  if (!/^https?:$/.test(location.protocol)) return "";
  const selection = String(window.getSelection() || "").trim().replace(/\s+/g, " ").slice(0, 500);
  if (selection) return "scholar?oi=gsb90&q=" + encodeURIComponent(selection);
  const meta = Array.from(document.getElementsByTagName("meta"));
  function value(key) {
    return meta.find(m => m.name?.toLowerCase() === key)?.content?.trim().slice(0, 500);
  }
  const title = value("citation_title") || value("dc.title");
  if (title) {
    const author = value("citation_author") || value("dc.creator");
    return "scholar_lookup?oi=gsb80&title=" + encodeURIComponent(title)
      + (author ? "&author=" + encodeURIComponent(author) : "");
  }
  const page = new URL(location.href);
  if (/^(localhost|127\.|\[::1\]|.*\.local$)/i.test(page.hostname) || page.username || page.password) return "";
  page.search = page.hash = "";
  return "scholar?oi=gsb01&lookup_url=" + encodeURIComponent(page.href);
})();
