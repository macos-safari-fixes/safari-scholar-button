"""Build a personal Safari port from the local Firefox installation, leaving it intact."""
import json
from pathlib import Path
import re
import shutil
import sys
import zipfile

source = Path(__file__).resolve().parent
version = "3.2.3"


def patch(text, before, after):
    if text.count(before) != 1:
        raise RuntimeError("The installed Firefox code differs from the tested 3.1 release: " + before)
    return text.replace(before, after)


def prepare(destination, xpi=None):
    if xpi is None:
        profiles = Path.home() / "Library/Application Support/Firefox/Profiles"
        xpi = next(profiles.glob("*/extensions/button@scholar.google.com.xpi"), None)
    if not xpi:
        raise RuntimeError("Provide an installed Google Scholar Button 3.1 .xpi as the last argument.")
    destination = Path(destination)
    destination.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(xpi) as package:
        def read(name):
            return package.read(name).decode("utf-8")
        upstream = json.loads(read("manifest.json"))
        if (upstream.get("version") != "3.1" or
                upstream["applications"]["gecko"]["id"] != "button@scholar.google.com"):
            raise RuntimeError("This patch needs the Google Scholar Button 3.1 Firefox package.")
        action = upstream["browser_action"]
        action.pop("browser_style", None)
        action["default_title"] = "Scholar Button + BibTeX"
        manifest = {
            "manifest_version": 3, "name": "Scholar Button + BibTeX",
            "description": "Search papers and researcher profiles. Choose the default citation style in Settings. Option-click Cite to browse other formats.",
            "version": version, "default_locale": "en", "icons": upstream["icons"],
            "permissions": ["activeTab", "scripting", "storage", "clipboardWrite"],
            "host_permissions": ["https://scholar.google.com/*", "https://scholar.googleusercontent.com/*"],
            "background": {"scripts": ["profile-session.js"], "persistent": False},
            "content_scripts": [{"matches": ["https://scholar.google.com/*"], "js": ["authuserscript-compiled.js"]}],
            "action": action,
        }
        for name in package.namelist():
            if re.fullmatch(r"(?:[a-zA-Z0-9_-]+\.(?:png|svg)|_locales/[a-zA-Z0-9_-]+/messages\.json|authuserscript-compiled\.js)", name):
                target = destination / name
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(package.read(name))
        page = patch(read("popup.html"), '<meta charset="utf-8">',
                     '<meta charset="utf-8">\n <meta name="color-scheme" content="light dark">')
        page = patch(page, '<script src="popup-compiled.js" defer>',
                     '<link rel="stylesheet" href="safari.css">\n '
                     '<link rel="stylesheet" id="dark-theme" href="dark.css" media="(prefers-color-scheme: dark)">\n '
                     '<script src="safari.js" defer></script>\n <script src="people.js" defer></script>\n <script src="popup-compiled.js" defer>')
        # Keep the color logo intact and brighten just the gray wordmark for dark backgrounds.
        dark_logo = patch(read("scholar_logo_230x36px.svg"), "#5F6368", "#c7cbd2")
        (destination / "scholar_logo_dark.svg").write_text(dark_logo, encoding="utf-8")
        css = read("popup.css").replace(":-moz-focusring", ":focus-visible")
        css = css.replace("  -moz-user-select: none;\n", "").replace("-moz-appearance", "-webkit-appearance")
        css = re.sub(r'#search-button::-moz-focus-inner\s*\{[^}]*\}', '', css)
        # Safari returns the evaluated expression directly to scripting.executeScript.
        content = patch(read("contentscript-compiled.js"), "browser.runtime.sendMessage(", "return (")
        content = patch(content, "a=a||location.href;", 'if(!/^https?:$/.test(location.protocol))return "";a=a||location.href;')
        # Preserve compound surnames in a highlighted name, keeping the original selection limit.
        content = patch(content, '"scholar?oi=gsb90&q="+encodeURIComponent(G(a))',
                        '"scholar?oi=gsb90&q="+encodeURIComponent(a.replace(/[+":]/g," ").slice(0,500))')
        popup = read("popup-compiled.js")
        popup = patch(popup, 'a.S.get(["authuser","history"', 'a.S.get(["popupTheme","citationStyle","authuser","history"')
        popup = patch(popup, 'b=b||{};a.J=b.authuser', 'b=b||{};const theme=ScholarBridge.appearance(b.popupTheme),savedStyle=b.citationStyle;a.J=b.authuser')
        popup = patch(popup, "E(h,[a.o,a.B,a.C,a.O,a.R])", "E(h,[a.o,a.B,a.C,a.O,theme,a.R])")
        popup = patch(popup, "E(c,[e,b,f]);", "E(c,[e,b,f]);ScholarBridge.settings(a.R,savedStyle,Q(a));a.linkAuthors=ScholarPeople.mount(e,b,a.P,a.I,a.C,Q(a));")
        # Use the original sanitized metadata, including on history navigation.
        popup = patch(popup, 'r=A("div","result-metadata"),r.innerHTML=t,f.appendChild(r)',
                      'r=A("div","result-metadata"),r.innerHTML=t,this.linkAuthors(r),f.appendChild(r)')
        popup = patch(popup, "browser.i18n.getMessage(a,b)", "ScholarBridge.message(a,b)")
        popup = patch(popup, "browser.tabs.create({url:a});window.close()", "ScholarBridge.open(a)")
        popup = patch(popup, "d.onreadystatechange=", "d.withCredentials=true;d.onreadystatechange=")
        popup = patch(popup, "if(t=c.f)t.innerHTML=",
                      'if(t=c.f)ScholarBridge.labelCite(t),t.innerHTML=')
        popup = patch(popup, "ua(this,d.substr(2));break",
                      "if(a.altKey){ua(this,d.substr(2))}else{ScholarBridge.copy(d.substr(2),Q(this),c,()=>ua(this,d.substr(2)))}break")
        marker = ";let Ba=0;function Z(a)"
        if popup.count(marker) != 1 or not popup.rstrip().endswith("}).call(this);"):
            raise RuntimeError("Unexpected popup initialization code.")
        popup = popup.split(marker)[0] + ';function Z(a){a=(a||"")+"";Y.J?S(Y,a):Y.Y=a}ScholarBridge.lookup().then(Z,()=>Z(""));}).call(this);\n'
        for name, data in [("manifest.json", json.dumps(manifest, indent=2) + "\n"), ("popup.html", page),
                           ("popup.css", css), ("lookup.js", content), ("popup-compiled.js", popup)]:
            (destination / name).write_text(data, encoding="utf-8")
        for name in ("safari.js", "people.js", "profile-session.js", "safari.css", "dark.css"):
            shutil.copyfile(source / name, destination / name)


if __name__ == "__main__":
    prepare(*sys.argv[1:])
