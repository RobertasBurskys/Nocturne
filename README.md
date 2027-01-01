# Nocturne

Nocturne is a Windows x64 video player with a TV-style library, keyboard navigation and a local model that recognises browser controls. It supports local files and online title searches through the [FMHY video directory](https://fmhy.net/video#stream-aggregators).

## Browse movies and TV

On first launch Nocturne loads up to three pages of popular movies and three pages of series from [Cinemeta](https://v3-cinemeta.strem.io/manifest.json). It keeps a local copy for seven days. Later launches show the saved catalogue while a due refresh runs. A failed refresh leaves the last successful data in place. Open **Settings → Movies & TV → Refresh now** to update early.

- Browse Home or open **Movies** or **TV Shows**. Filter by genre, sort loaded titles and choose **Load more** to request another page. Each genre has a separate cache.
- Type a title in the search field. After a short pause, Nocturne searches both live catalogues for titles beyond the saved pages. Add the release year in parentheses to narrow the results.
- Select a poster to see the synopsis, runtime, genres and rating when available. Save a title with **My list**. A series also shows released seasons, episode titles and descriptions. The app remembers the most recently selected episode for each series.
- The catalogue provides metadata. Nocturne checks playback availability separately when you press **Play**. The TV player checks for the requested season and episode before opening fullscreen. If no player confirms the episode, use **View site** during the search to take control.

![Nocturne featured film and local library in the original Windows build](docs/home.png)

## Recommendations, trailers and reviews

Open a title and browse **More like this** below the playback buttons. Choose **Movies** or **TV Shows** to switch between formats. Use the arrows or scroll sideways, then select another title. **Back** or Backspace restores the previous title, carousel position and episode selection. **×** closes the detail window.

For same-format suggestions, Nocturne reads the recommendation cards on [TMDB](https://www.themoviedb.org/) using the title’s TMDB ID. No API key is needed. Opening details can send title IDs and image requests to TMDB, which can see your IP address. For cross-format suggestions or a missing feed, the app ranks titles already in the catalogue by shared genres, title and synopsis words, release year and rating. There may be fewer matches if the catalogue is still loading.

Select **Surprise me** on Home for a movie or series, or open Movies or TV Shows and choose a genre first. **Another** picks a different title when possible. Switch between Movies and TV Shows in the recommendation window. Picks come from saved titles in the catalogue and additional popular or IMDb-rated pages from Cinemeta. The app stores up to 60 recent pick IDs locally to reduce repeats. Only **Play** starts a search for a playable source.

**Trailer** prioritises entries labelled official and offers a YouTube search and the IMDb video gallery. **Reviews** shows attributed TMDB excerpts and links to IMDb and TMDB review pages. Nocturne requests these extras on demand using title IDs. Each service can see your IP address. Trailer availability, reviews and page layouts can change. **Back** returns from a site to the same title.

## Live sports

Choose **Sports** to browse events in progress and the next 24 hours in your local time. Filter by sport, choose **Live now**, **Next 2 hours** or **Later**, or type a team or league. Select a card to see the start time, venue and live score when supplied. Missing crests fall back to team initials.

The guide combines [SportsBite](https://sportsbite.org/api) and [StreamFree](https://strmfree.pk/api) from [FMHY’s Live Sports section](https://fmhy.net/video#live-sports) with [ESPN scoreboards](https://www.espn.com/). It checks active feeds every two minutes while the guide is open. Inactive feeds can take up to 15 minutes to refresh. Use the circular arrow to check all feeds immediately. After five minutes without a fresh live update, an event loses its live badge. Cached results expire after 30 minutes.

A broadcast icon means a provider lists an event player. Choose the provider in the details to open its controls in the separate InPrivate view. Choose **Back** to return to the guide. Coverage varies by sport, feed and region. The schedule includes events without a player, and a listed player can still be offline.

## Run on Windows

1. Install the [WebView2 Evergreen Runtime](https://developer.microsoft.com/microsoft-edge/webview2/) if it is missing. The app also needs .NET Framework 4.8 on Windows 10 or 11 x64.
2. Build from source using the instructions below, or extract the entire portable build. Keep the app folder and three WebView2 DLLs beside `Nocturne.exe`.
3. Launch `Nocturne.exe`. Select **Umbra** to check local playback. For web playback, search by title, optionally adding a year in parentheses, then select **Play**. The first browser playback displays a privacy notice.

Use arrow keys to move, Enter to select and **/** to search. **Esc** exits fullscreen and reveals the controls while playback continues. Choose **Fullscreen** to expand the same player again or **Back** to leave it. **View site** gives you manual control during a search. In the browser, F7 tries the next site and F8 toggles the toolbar. See [Start-Here.txt](Start-Here.txt) for local video controls.

## How playback works

Nocturne reads the first five distinct primary sites in the directory's Stream Aggregators section. The [local model](model/README.md) ranks visible search, result, play and fullscreen controls. There is no hosted AI service or API key. The browser stays muted while connecting.

When a year is specified, the result or title page must confirm it. Nocturne checks for advancing video in the page or a visible, direct child frame. The featured title has an additional runtime check of 90 to 120 minutes. The app switches to fullscreen once playback advances. If a player stalls during startup, it tries the next site after up to 42 seconds. You can skip sooner.

The app uses each site's player. Providers, catalogues, runtimes, access requirements and availability can change. An advancing video and matching metadata cannot establish the identity of every frame or uninterrupted playback. Some sites require manual interaction or use unsupported player designs.

### Privacy and permissions

- Only use content you have permission to watch. The project includes the original 16-second silent short **Umbra**. No feature film, stream links, account data or browser profile is bundled.
- Catalogue refreshes, genre requests, title searches and episode lookups use Cinemeta. Search text goes to Cinemeta after a short pause while typing. Artwork loads from MetaHub and uses the browser image cache. Both services can see your IP address.
- The Sports tab requests schedules and team images from SportsBite, StreamFree and ESPN. These providers can see your IP address. Sports searches filter the schedule locally. Nocturne stores the latest schedule in its local WebView2 profile.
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

Run `node tests/related.cjs` to test match ranking, ID resolution and thumbnail validation. The Windows test build accepts `--related-check` for live checks of related movies and shows, nested navigation, the compact layout and episode restoration.

Use `--discovery-check` with the test executable to exercise recommendation controls, reviews, trailer links and the return to title details. This check visits external services and keeps the player muted.

Node.js 18 or newer runs the model tests with no package installation. The Windows verification build uses its own profile and local test sites by default. Tests cover title and year matching, decoys, unavailable sites, stalled players, cross-origin video progress, fullscreen, watchlists and returning home.

```powershell
node model/test.cjs
node tests/catalogue.cjs
node tests/sports.cjs
.\build.ps1 -TestBuild
Start-Process -FilePath .\build\Test\Nocturne.exe -WindowStyle Hidden -Wait
Get-Content .\build\Test\report.txt -Tail 25
```

The test executable also has opt-in network checks. `--directory-check` reads the live directory only. `--live-check` searches for the featured film on third-party sites, starts a muted player, measures time and decoded frames, then closes the app. `--catalogue-check` exercises live movie and TV browsing, search, filters, saved titles and episode selection. `--episode-check` uses that selection to test muted playback of a specific episode. `--sports-check` tests live schedules, card details, filters, refresh and compact layout. Add `--sports-player-check` to open a listed live player page when available and check the return to the guide. All checks append results to `build\Test\report.txt`.

```powershell
Start-Process -FilePath .\build\Test\Nocturne.exe -ArgumentList '--directory-check' -WindowStyle Hidden -Wait
Start-Process -FilePath .\build\Test\Nocturne.exe -ArgumentList '--live-check' -WindowStyle Hidden -Wait
Start-Process -FilePath .\build\Test\Nocturne.exe -ArgumentList '--catalogue-check' -WindowStyle Hidden -Wait
Start-Process -FilePath .\build\Test\Nocturne.exe -ArgumentList '--episode-check' -WindowStyle Hidden -Wait
```

## Project files

- [Shell.cs](Shell.cs) hosts the library, isolated web player and session controls.
- [app/catalogue.js](app/catalogue.js) handles metadata, pagination and caching. [app/browse.js](app/browse.js) controls the shelves, poster grid, search, title details and episode selection.
- [app/navigate.js](app/navigate.js) handles directory parsing and visible page controls. [app/player.js](app/player.js) checks video progress without extracting media URLs.
- [Verify.cs](Verify.cs) and [fixtures](fixtures) provide integration tests.
- [model](model) contains the classifier, training script and tests. [demo](demo) includes the procedural short and its generator. The hotel corridor artwork is original generated artwork.
