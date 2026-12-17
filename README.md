# Scholar Button + BibTeX for Safari

Search for selected text or the paper in your active tab. **Click Cite** in the toolbar popup to copy the BibTeX entry, or **Option-click** for the original citation formats. Use the half-circle button to select Light, Dark or System appearance.

This unofficial adapter builds a Safari Web Extension from your local copy of [Google Scholar Button 3.1 for Firefox](https://addons.mozilla.org/en-US/firefox/addon/google-scholar-button/). The build reads the add-on without modifying your Firefox installation.

## Build

Use an Apple silicon Mac running macOS 14 or later with current Apple Command Line Tools and Python 3. Install version 3.1 of the original Firefox add-on or supply your own copy of the `.xpi` file. From the repository root, run the following commands.

```sh
python3 -B Source/build.py build
python3 Tests/check.py build/ScholarButton.app
```

To choose a specific package, use `python3 -B Source/build.py build /path/to/addon.xpi` for the first command. Choose a fresh output directory when rebuilding. The adapter checks the add-on version and expected code before applying its changes. A different add-on version may need a new adapter.

## Set up

1. Move **build/ScholarButton.app** to Applications and open it once.
2. In **Safari → Settings → Advanced**, select **Show features for web developers**.
3. Under **Developer**, turn on **Allow unsigned extensions**. This Safari setting applies to all unsigned extensions and resets when you quit Safari. You will need to turn it on again after relaunching Safari.
4. Under **Extensions**, enable **Scholar Button + BibTeX** for the profile you use. Allow access to `scholar.google.com` and `scholar.googleusercontent.com` if Safari asks. If you do not see the toolbar button, look under **View → Customize Toolbar**.

## Use

The popup follows your Mac’s appearance by default. Click the **half-circle** next to the settings gear in the footer to choose **Dark**, **Light** or **System**. The extension remembers this choice locally. It applies to the popup, including the citation formats and BibTeX dialog.

Highlight a title or open a paper, then click the Scholar button in the toolbar. You can also enter a query in the popup.

- **Click Cite** on a result to fetch Google's BibTeX and copy it. Keep the popup open until **BibTeX copied** appears, then paste with ⌘V.
- **Option-click Cite** for the original citation styles and export links.
- If Safari blocks copying, the popup selects the entry for ⌘C. If Scholar has no export or asks for verification, it offers the original formats and a link to open Scholar or the export.
- Safari can restrict access to PDFs. When Safari exposes the web address, the extension can try a URL lookup. If needed, paste a title into the search box.

The click change applies to the toolbar popup. The Google Scholar website keeps its usual Cite controls.

## Data and permissions

Opening the popup can send highlighted text, article metadata, a page title, a search term or a web address to Google Scholar. The extension strips the query and fragment from URL lookups. A previously selected Scholar account number and the original button's recent searches and results can be stored in local extension storage. Scholar sign-in, cookies and availability of exports depend on Google and your Safari settings.

The extension uses temporary active-tab access, scripting, local storage and clipboard writing. It requests persistent website access only for Scholar and its export host. No clipboard read permission, mouse automation or external citation service is involved.

## Tests and licensing

The WebKit and JavaScriptCore tests check the extension package, theme colors, search behavior, clipboard flow and citation fallback with local fixtures. They do not access your clipboard or query a live Scholar account.

The [MIT license](LICENSE) covers the adapter, build tools and tests in this repository. Google’s add-on, scripts, artwork and translations are separate and subject to [their own terms](https://addons.mozilla.org/en-US/firefox/addon/google-scholar-button/license/). The generated app incorporates those resources. Keep the build for personal use.

[Apple’s extension setup guide](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension) · [WebKit clipboard API](https://webkit.org/blog/10855/async-clipboard-api/)
