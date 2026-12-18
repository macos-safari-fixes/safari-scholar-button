"""Verify the macOS app and run the popup tests entirely offline."""
from pathlib import Path
import subprocess
import sys
import tempfile

tests = Path(__file__).resolve().parent
app = Path(sys.argv[1]).resolve()
appex = app / "Contents/PlugIns/ScholarButtonExtension.appex"
web = appex / "Contents/Resources"
jsc = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"


def run(*args):
    subprocess.run([str(arg) for arg in args], check=True)


run("/usr/bin/codesign", "--verify", "--deep", "--strict", "--verbose=2", app)
for bundle in (app, appex):
    run("/usr/bin/plutil", "-lint", bundle / "Contents/Info.plist")
with tempfile.TemporaryDirectory() as folder:
    validator = Path(folder) / "Validate"
    run("/usr/bin/clang", "-fobjc-arc", "-framework", "Foundation", "-framework", "WebKit",
        tests / "Validate.m", "-o", validator)
    run(validator, appex)
    run(validator, web)
    styletest = Path(folder) / "StyleTest"
    run("/usr/bin/clang", "-fobjc-arc", "-Wno-deprecated-declarations", "-framework", "AppKit",
        "-framework", "WebKit", tests / "StyleTest.m", "-o", styletest)
    run(styletest, web, tests / "Fixtures.js")
run(jsc, tests / "Popup.js", "--", web, "standalone" if (web / "popup.js").exists() else "adapter")
