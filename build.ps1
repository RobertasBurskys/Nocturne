param([string]$Sdk = $env:WEBVIEW2_SDK, [switch]$TestBuild)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!$Sdk) {
    $Sdk = 'C:\Program Files\Microsoft Office\root\Office16\ADDINS\Microsoft Power Query for Excel Integrated\bin'
}
$bin = if ($TestBuild) { 'build\Test' } else { 'build\Nocturne' }
New-Item -Type Directory -Force -Path "$bin\app" | Out-Null
foreach ($file in @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll','WebView2Loader.dll')) {
    $f = Join-Path $Sdk $file
    if (!(Test-Path $f)) {
        if ($file -eq 'WebView2Loader.dll') { $f=Join-Path $Sdk "runtimes\win-x64\native\$file" }
        else { $f=Join-Path $Sdk "lib\net462\$file" }
    }
    Copy-Item -LiteralPath $f -Destination $bin -Force
}
Copy-Item app\* "$bin\app" -Force
Copy-Item model\agent-model.js "$bin\app" -Force
Copy-Item demo\umbra.mp4,demo\umbra.jpg "$bin\app" -Force
Copy-Item Start-Here.txt $bin -Force
$opt=@()
if($TestBuild) {
    New-Item -ItemType Directory -Force -Path "$bin\fixtures" | Out-Null
    Copy-Item fixtures\* "$bin\fixtures" -Force
    Copy-Item demo\umbra.mp4 "$bin\fixtures" -Force
    $opt+= '/define:VERIFY'
}
if (Test-Path "nocturne.ico") { $opt+='/win32icon:nocturne.ico' }
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /utf8output /codepage:65001 /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll /r:System.Net.Http.dll /r:"$bin\Microsoft.Web.WebView2.Core.dll" /r:"$bin\Microsoft.Web.WebView2.WinForms.dll" /out:"$bin\Nocturne.exe" @opt Shell.cs Extras.cs Verify.cs
if ($LASTEXITCODE) { throw 'Failed to compile' }
