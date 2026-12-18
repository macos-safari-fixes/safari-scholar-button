#!/usr/bin/env python3
"""Build the host application and its embedded Safari web extension."""
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys
import tempfile
from prepare import prepare, version
from standalone import standalone

source = Path(__file__).resolve().parent
product = "ScholarButton"
identifier = "local.personal.ScholarButtonBibTeX"


def run(*cmd):
    subprocess.run(list(map(str, cmd)), check=True)


def plist(path, obj):
    path.write_bytes(plistlib.dumps(obj))


def bundle(parent, extension=False):
    executable = product + ("Extension" if extension else "")
    target = parent / (executable + (".appex" if extension else ".app")) / "Contents"
    (target / "MacOS").mkdir(parents=True)
    (target / "Resources").mkdir()
    info = dict(CFBundleDevelopmentRegion="en", CFBundleExecutable=executable,
                CFBundleDisplayName="Scholar Button + BibTeX", CFBundleInfoDictionaryVersion="6.0",
                CFBundleIdentifier=identifier + (".Extension" if extension else ""),
                CFBundleName=executable, CFBundlePackageType="XPC!" if extension else "APPL",
                CFBundleShortVersionString=version, CFBundleVersion="323", LSMinimumSystemVersion="14.0",
                CFBundleSupportedPlatforms=["MacOSX"])
    flags = ["/usr/bin/clang", "-arch", "arm64", "-arch", "x86_64", "-mmacosx-version-min=14.0", "-fobjc-arc", "-Os"]
    if extension:
        info["NSExtension"] = {"NSExtensionPointIdentifier": "com.apple.Safari.web-extension",
                               "NSExtensionPrincipalClass": "ScholarHandler"}
        flags.extend(["-fapplication-extension", "-Wl,-e,_NSExtensionMain", "-framework", "Foundation",
                      "-lextension", source / "Handler.m"])
    else:
        info.update(CFBundleIconFile="Scholar.icns", NSPrincipalClass="NSApplication",
                    NSHighResolutionCapable=True, LSApplicationCategoryType="public.app-category.productivity")
        flags.extend(["-framework", "AppKit", "-framework", "SafariServices", source / "App.m"])
    plist(target / "Info.plist", info)
    run(*flags, "-o", target / "MacOS" / executable)
    return target


def build(destination, xpi=None):
    out = Path(destination).resolve()
    out.mkdir(parents=True, exist_ok=True)
    if (out / "ScholarButton.app").exists():
        raise RuntimeError("Choose an output directory without an existing ScholarButton build.")
    with tempfile.TemporaryDirectory(prefix="build-", dir=out) as temp:
        work = Path(temp)
        app = bundle(work)
        ext = bundle(app / "PlugIns", True)
        web = ext / "Resources"
        if xpi:
            prepare(web, None if xpi == "--firefox" else xpi)
        else:
            standalone(web, version)
        shutil.copyfile(source.parent / "LICENSE", app / "Resources/LICENSE")
        run("/usr/bin/swiftc", "-module-cache-path", work / "cache", source / "Icon.swift", "-o", work / "icon")
        run(work / "icon", app / "Resources" / "Scholar.icns", *([] if xpi else [web]))
        entitlements = work / "sandbox.plist"
        plist(entitlements, {"com.apple.security.app-sandbox": True})
        for target in (ext.parent, app.parent):
            run("/usr/bin/codesign", "--force", "--sign", "-", "--timestamp=none", "--options", "runtime",
                "--entitlements", entitlements, target)
        run("/usr/bin/codesign", "--verify", "--deep", "--strict", "--verbose=2", app.parent)
        shutil.move(str(app.parent), str(out / app.parent.name))
    print("Built in", out)


if __name__ == "__main__":
    build(*sys.argv[1:])
