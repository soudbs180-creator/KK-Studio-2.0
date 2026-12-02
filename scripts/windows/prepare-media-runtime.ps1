param(
  [string]$Output = (Join-Path $PSScriptRoot '../../src-tauri/media-runtime'),
  [string]$Cache = (Join-Path ([System.IO.Path]::GetTempPath()) 'kk-design-media-build')
)
$ErrorActionPreference = 'Stop'
$Output = [System.IO.Path]::GetFullPath($Output)
$Cache = [System.IO.Path]::GetFullPath($Cache)
$ff = Join-Path $Output 'ffmpeg-lgpl'
$whisper = Join-Path $Output 'whisper'
New-Item -ItemType Directory -Force -Path $Cache,(Join-Path $ff 'bin'),$whisper | Out-Null
function Get-MediaSha256([string]$File) {
  $stream = [System.IO.File]::OpenRead($File)
  try {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
      return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '')
    } finally {
      $sha.Dispose()
    }
  } finally {
    $stream.Dispose()
  }
}
function Get-VerifiedFile($Uri, $File, $Digest) {
  if ((Test-Path -LiteralPath $File) -and (Get-MediaSha256 $File) -eq $Digest) { return }
  $part = "$File.$([guid]::NewGuid()).partial"
  try {
    Invoke-WebRequest -Uri $Uri -OutFile $part -UseBasicParsing
    if ((Get-MediaSha256 $part) -ne $Digest) { throw "SHA-256 mismatch for $Uri" }
    Move-Item -LiteralPath $part -Destination $File -Force
  } finally {
    if (Test-Path -LiteralPath $part) { Remove-Item -LiteralPath $part }
  }
}
$ffBuild = 'ffmpeg-n9.0.2-39-g7adfbe40dc-win64-lgpl-shared-9.0'
$archive = Join-Path $Cache "$ffBuild.zip"
Get-VerifiedFile "https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/autobuild-2026-10-31-12-59/$ffBuild.zip" $archive 'E907B01FA4783913151237E37DF2A10FA97D99A1598A021BF59D4AE62FFED4C0'
Expand-Archive -LiteralPath $archive -DestinationPath $Cache -Force
$ffsource = Join-Path $Cache $ffBuild
foreach ($name in 'ffmpeg.exe','ffprobe.exe') {
  Copy-Item -LiteralPath (Join-Path $ffsource "bin/$name") -Destination (Join-Path $ff 'bin')
}
Get-ChildItem -LiteralPath (Join-Path $ffsource 'bin') -Filter '*.dll' -File | Copy-Item -Destination (Join-Path $ff 'bin')
Copy-Item -LiteralPath (Join-Path $ffsource 'LICENSE.txt') -Destination $ff
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'ffmpeg-sources.txt') -Destination $ff
$packagedTool = Join-Path $ff 'bin/ffmpeg.exe'
& $packagedTool -v error -f lavfi -i 'color=s=160x96:d=0.1' -c:v libopenh264 -f null -
if ($LASTEXITCODE) { throw 'Bundled H.264 encoder is unavailable' }
$source = Join-Path $Cache 'whisper.cpp'
$commit = 'd1be6fde11ac6e0407606b4e42fe72d34add8037'
if (!(Test-Path -LiteralPath $source)) {
  git clone --depth 1 --branch v1.9.5 https://github.com/ggml-org/whisper.cpp.git $source
  if ($LASTEXITCODE) { throw 'whisper.cpp source download failed' }
}
if ((git -C $source rev-parse HEAD) -ne $commit -or (git -C $source status --porcelain)) { throw 'whisper.cpp checkout mismatch' }
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$version = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationVersion
if (!$version) { throw 'Visual Studio C++ x64 build tools are required' }
$vsRoot = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
$redistVersion = (Get-Content -Raw (Join-Path $vsRoot 'VC/Auxiliary/Build/Microsoft.VCRedistVersion.default.txt')).Trim()
$crt = @(Get-Item (Join-Path $vsRoot "VC/Redist/MSVC/$redistVersion/x64/Microsoft.VC*.CRT"))
if ($crt.Count -ne 1) { throw 'Missing x64 redistributable CRT' }
$appCrt = Join-Path $Output 'app-crt'
New-Item -ItemType Directory -Force $appCrt | Out-Null
foreach ($name in 'vcruntime140.dll','vcruntime140_1.dll','msvcp140.dll') {
  $dll = Join-Path $crt[0].FullName $name
  $signature = Get-AuthenticodeSignature -LiteralPath $dll
  if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation(,|$)') { throw "Invalid Microsoft redistributable: $name" }
  Copy-Item -LiteralPath $dll -Destination $whisper
  if ($name -ne 'msvcp140.dll') { Copy-Item -LiteralPath $dll -Destination $appCrt }
}
$major = ([version]$version).Major
$generator = (cmake --help | Select-String -Pattern "Visual Studio $major [0-9]{4}" | Select-Object -First 1).Matches.Value
if (!$generator) { throw "CMake has no generator for Visual Studio $major" }
$build = Join-Path $Cache "build-vs$major"
cmake -S $source -B $build -G $generator -A x64 -DBUILD_SHARED_LIBS=OFF -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF
if ($LASTEXITCODE) { throw 'whisper.cpp configuration failed' }
cmake --build $build --config Release --target whisper-cli --parallel 4
if ($LASTEXITCODE) { throw 'whisper.cpp build failed' }
Copy-Item -LiteralPath (Join-Path $build 'bin/Release/whisper-cli.exe') -Destination $whisper
Copy-Item -LiteralPath (Join-Path $source 'LICENSE') -Destination $whisper
Get-VerifiedFile 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin' (Join-Path $whisper 'ggml-base.bin') '60ED5BC3DD14EEA856493D334349B405782DDCAF0028D4B5DF4088345FBA2EFE'
