# Scholar Button + BibTeX for Safari

Find papers on Google Scholar, click an author to search for their profile, and copy BibTeX with one click on **Cite**.

[Download Scholar Button for macOS](https://github.com/macos-safari-fixes/safari-scholar-button/releases/latest/download/ScholarButton-macOS.zip) · [Release notes and checksum](https://github.com/macos-safari-fixes/safari-scholar-button/releases/latest)

<p>
  <img src="Screenshots/papers.png" width="48%" alt="Papers in light mode showing clickable author names, Cite and PDF links">
  <img src="Screenshots/people.png" width="48%" alt="People in dark mode showing matches for M Chen with affiliations and links to papers">
</p>

*The screenshots show the release popup and its button in a simulated toolbar with sample results. Clicking M Chen in Papers starts the People search on the right.*

## Install

The standalone download supports Apple silicon and Intel Macs running macOS 14 or later. It includes an independent Safari extension and requires no Firefox installation. The app is signed locally without Apple notarization. If macOS blocks the download, you can build from source below.

1. Unzip the download, move **ScholarButton.app** to Applications and open it once.
2. In **Safari → Settings → Advanced**, enable **Show features for web developers**.
3. Under **Developer**, enable **Allow unsigned extensions**. This setting applies to all unsigned extensions and resets when you quit Safari.
4. Under **Extensions**, enable **Scholar Button + BibTeX** for your Safari profile. Allow access to `scholar.google.com` and `scholar.googleusercontent.com` for search and citation export. If the button is missing, check **View → Customize Toolbar**.

## Papers and citations

- Select a paper title on a webpage or open an article, then click the toolbar button. You can also type a query directly. If Safari restricts access to a PDF, try pasting its title.
- Click **Cite** and leave the popup open until **BibTeX copied** appears. Paste with ⌘V. If the clipboard is unavailable, copy the selected entry manually.
- **Option-click Cite** to browse citation styles and export links.
- Choose **System**, **Light** or **Dark** with the half-circle at the bottom right.

## People

Click an author below a paper title to search for that name. Scholar sometimes shows only initials, so check the affiliations or refine the name. Click the **Papers** tab to restore your original results.

You can also highlight or type a name and choose **People** or press **Option–Return**. Click a profile to open it on Scholar, or click **Papers** beside a profile to run an [author search](https://scholar.google.com/intl/en/scholar/help.html). Researchers with similar names may share results.

People reuses a Scholar tab in the current Safari window when possible. If needed, it opens a temporary background tab. If Google redirects the search or requests verification, use **Show search tab** or **Open profile search** to continue in Safari. Search and citation availability depend on Google Scholar.

## Privacy

Opening the popup can send your selection, paper title and author, or the active web address to Google Scholar. URL lookups omit query parameters and fragments. The standalone popup keeps its navigation history in memory while open and stores the appearance preference locally. It asks for active-tab access, scripting, local storage, clipboard writing and access to the two Scholar sites above.

People sends the chosen name to Scholar. A temporary search may appear in Safari history. The extension leaves existing tabs and tabs you take over open. It never asks for your Google password or reads your clipboard.

## Build and test

Install Apple Command Line Tools and Python 3. From the repository root, choose a fresh build directory and run the following commands.

```sh
python3 -B Source/build.py build
python3 Tests/check.py build/ScholarButton.app
```

The tests check the app signature, extension manifest, popup rendering, author links, tab handling and citation export. They use simulated search results and a mock clipboard. Live Google responses and account access can vary.

### Optional Firefox adapter

To build the older Firefox-based interface for personal use, run `python3 -B Source/build.py personal --firefox` with [Google Scholar Button 3.1](https://addons.mozilla.org/en-US/firefox/addon/google-scholar-button/) installed. You can substitute a path to your own version 3.1 XPI for `--firefox`. The adapter reads your local copy and leaves Firefox unchanged. That interface also uses the original add-on’s local history and account selection.

## License

This independent project is [MIT licensed](LICENSE) and is unaffiliated with Google. The public app contains the standalone implementation. Google’s Firefox add-on and its resources are covered separately by [their own terms](https://addons.mozilla.org/en-US/firefox/addon/google-scholar-button/license/).

[Apple’s Safari extension setup guide](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension) · [WebKit clipboard API](https://webkit.org/blog/10855/async-clipboard-api/)
