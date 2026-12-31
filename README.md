# Nocturne

Nocturne is a Windows x64 video player with a TV-style library, keyboard navigation and a local model that recognises browser controls. It supports local files and online title searches through the [FMHY video directory](https://fmhy.net/video#stream-aggregators).

![Nocturne home screen with the featured film, watchlist and local library](docs/home.png)

## Run on Windows

1. Install the [WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if it is missing. The app also needs .NET Framework 4.8 on Windows 10 or 11 x64.
2. Build from source using the instructions below, or extract the entire portable build. Keep the app folder and three WebView2 DLLs beside `Nocturne.exe`.
3. Launch `Nocturne.exe`. Select **Umbra** to check local playback. For web playback, search by title, optionally adding a year in parentheses, then select **Play**. The first web search displays a privacy notice.

Use arrow keys to move, Enter to select, **/** to search and Esc to return home. **View site** gives you manual control during a search. In the browser, F7 tries the next site and F8 toggles the toolbar. See [Start-Here.txt](Start-Here.txt) for local video controls.

## How playback works

Nocturne reads the first five distinct primary sites in the directory's Stream Aggregators section. The [local model](model/README.md) ranks visible search, result, play and fullscreen controls. There is no hosted AI service or API key. The browser stays muted while connecting.

When a year is specified, the result or title page must confirm it. Nocturne checks for advancing video in the page or a visible, direct child frame. The featured title has an additional runtime check of 90 to 120 minutes. The app switches to fullscreen once playback advances. If a player stalls during startup, it tries the next site after up to 42 seconds. You can skip sooner.

The app uses each site's player. Providers, catalogues, runtimes, access requirements and availability can change. An advancing video and matching metadata cannot establish the identity of every frame or uninterrupted playback. Some sites require manual interaction or use unsupported player designs.

### Privacy and permissions

- Only use content you have permission to watch. The project includes the original 16-second silent short **Umbra**. No feature film, stream links, account data or browser profile is bundled.
- Web playback sends your search to third-party sites, which can see your IP address. These sites operate independently. Avoid entering personal or payment information.
- The library and the InPrivate web player have separate WebView2 views. The player blocks downloads, new windows, permission prompts, external app launches and cross-site top-level navigation. Embedded content still loads from third parties.
- Watchlist entries, local file paths and local resume points are stored under your Windows profile. Use **Settings → Check live directory** to check connectivity without searching for a title.

## Build from source

Run PowerShell at the repository root. Pass the extracted [Microsoft.Web.WebView2 1.0.2365.46 NuGet package](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.2365.46) directory or a folder containing its matching Core, WinForms and x64 loader DLLs. You can also set `WEBVIEW2_SDK`. If omitted, the build checks the Microsoft Office Power Query add-in folder.

```powershell
$env:WEBVIEW2_SDK = 'C:\SDK\Microsoft.Web.WebView2.1.0.2365.46'
.\build.ps1
.\build\Nocturne\Nocturne.exe
```

The build uses the .NET Framework compiler. The Windows executable is unsigned. Fire TV would need a separate native host and device testing.

## Verify

Node.js 18 or newer runs the model tests with no package installation. The Windows verification build uses its own profile and local test sites by default. Tests cover title and year matching, decoys, unavailable sites, stalled players, cross-origin video progress, fullscreen, watchlists and returning home.

```powershell
node model/test.cjs
.\build.ps1 -TestBuild
Start-Process -FilePath .\build\Test\Nocturne.exe -WindowStyle Hidden -Wait
Get-Content .\build\Test\report.txt -Tail 25
```

The test executable also has two opt-in network checks. `--directory-check` reads the live directory only. `--live-check` searches for the featured film on third-party sites, starts a muted player, measures time and decoded frames, then closes the app. Both append results to `build\Test\report.txt`.

```powershell
Start-Process -FilePath .\build\Test\Nocturne.exe -ArgumentList '--directory-check' -WindowStyle Hidden -Wait
Start-Process -FilePath .\build\Test\Nocturne.exe -ArgumentList '--live-check' -WindowStyle Hidden -Wait
```

## Project files

- [Shell.cs](Shell.cs) hosts the library, isolated web player and session controls.
- [app/navigate.js](app/navigate.js) handles directory parsing and visible page controls. [app/player.js](app/player.js) checks video progress without extracting media URLs.
- [Verify.cs](Verify.cs) and [fixtures](fixtures) provide integration tests.
- [model](model) contains the classifier, training script and tests. [demo](demo) includes the procedural short and its generator. The hotel corridor artwork is original generated artwork.
