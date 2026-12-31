# Nocturne

A private Windows x64 experiment in TV-style browsing, small local classifiers and embedded video playback. Read Start-Here.txt for user controls and limitations. No feature film, browser profile, cookie, API key or viewing history is distributed.

## Build

Use .NET Framework 4.8 on Windows with the Evergreen WebView2 Runtime. The PowerShell build accepts the root of the extracted Microsoft.Web.WebView2 1.0.2365.46 NuGet package, or a folder containing its x64 WebView2Loader.dll and matching Core and WinForms assemblies. It can also locate the installed copies in the development machine's Office installation. The build does not download software or install anything.

    .\build.ps1 -Sdk 'C:\path\to\Microsoft.Web.WebView2.1.0.2365.46'

The executable and assets are in build\Nocturne. The C# shell presents a trusted local view and an isolated browser view. It rejects external top-level redirects, new windows, permission requests, downloads and application protocol handlers. Nocturne does not extract stream URLs, change network settings, or authorise accounts. The browser view loads third-party content, so these controls cannot guarantee a site's safety or permissions. The user can stop an attempt or take manual control. All model inference takes place on the device. The app has no telemetry or inference endpoint.

## Verification

The normal build always uses the online directory. The verification build alone maps reserved test hosts to local fixtures. It uses the original 16-second Umbra clip for both test players, with title labels for disambiguation checks. It never claims to have the feature film. A separate mode checks only the online directory and does not open any destination.

    node model/test.cjs
    .\build.ps1 -TestBuild -Sdk 'C:\path\to\Microsoft.Web.WebView2.1.0.2365.46'
    Start-Process -FilePath .\build\Test\Nocturne.exe -WindowStyle Hidden -Wait
    Get-Content .\build\Test\report.txt
    Start-Process -FilePath .\build\Test\Nocturne.exe -ArgumentList '--directory-check' -WindowStyle Hidden -Wait

The test suite exercises selecting the correct year, rejecting decoys, skipping an unavailable site, a form with page navigation, an inline search, fullscreen recovery, playback progress, watchlist changes and returning home. An explicit check compares the actual video element dimensions with the player viewport. The tests cannot establish the success rate on live sites. See model/README.md for training and the classifier tests. Run node model/train.cjs to recreate the bundled weights.

## Portability

The arrow-key interface, ranking model and page inspection routines are plain HTML, CSS and JavaScript. A Fire TV port needs a separate host for the device OS, a replacement for the WebView2 message bridge, a TV keyboard, remote key dispatch, profile isolation, and real-device playback, memory and codec tests. The current executable is Windows-only. Two WebViews can be memory-intensive on small devices.

## Assets

The hero artwork is original generated hotel corridor artwork. The silent Umbra clip was rendered procedurally with Windows Media Foundation. Its generator is in demo. The vector application icon can be rebuilt with Icon.ps1. The source archive includes a Git bundle. To recover history from the extracted source folder, use git clone Nocturne.bundle ..\Nocturne-history.

