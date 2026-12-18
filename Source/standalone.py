"""Package the independent Safari popup. Only files listed here enter the extension."""
import json
from pathlib import Path
import shutil


def standalone(destination, version):
    root = Path(__file__).resolve().parent
    icons = {str(size): f"quotes-{size}.png" for size in (16, 32, 128)}
    toolbar = {str(size): f"cap-{size}.png" for size in (16, 32, 64, 128)}
    manifest = {
        "manifest_version": 3,
        "name": "Scholar Button + BibTeX",
        "version": version,
        "description": "Find papers and authors on Google Scholar and copy citations in your preferred style.",
        "permissions": ["activeTab", "scripting", "storage", "clipboardWrite"],
        "host_permissions": ["https://scholar.google.com/*", "https://scholar.googleusercontent.com/*"],
        "background": {"scripts": ["profile-session.js"], "persistent": False},
        "icons": icons,
        "action": {"default_title": "Scholar Button + BibTeX", "default_icon": toolbar, "default_popup": "popup.html"},
    }
    destination.mkdir(parents=True, exist_ok=True)
    (destination / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    for name in ("popup.html", "popup.js", "lookup.js", "popup.css", "safari.js", "safari.css",
                 "night.css", "people.js", "profile-session.js"):
        shutil.copyfile(root / name, destination / name)


if __name__ == "__main__":
    import sys
    from prepare import version
    standalone(Path(sys.argv[1]), version)
