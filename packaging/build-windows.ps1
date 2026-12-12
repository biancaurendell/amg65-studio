param(
    [Parameter(Mandatory=$true)][string]$OutputDir,
    [string]$Executable,
    [string]$MakeNsis = 'C:\Program Files (x86)\NSIS\makensis.exe'
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $Executable) {
    Push-Location $root
    try {
        cargo build --release --locked --target x86_64-pc-windows-msvc
        if ($LASTEXITCODE) { throw "Cargo build failed: $LASTEXITCODE" }
        $target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $root 'target' }
        $Executable = Join-Path $target 'x86_64-pc-windows-msvc\release\amg65-studio.exe'
    } finally {
        Pop-Location
    }
}
$Executable = (Resolve-Path -LiteralPath $Executable).Path
$MakeNsis = (Resolve-Path -LiteralPath $MakeNsis).Path
$null = New-Item -ItemType Directory -Path $OutputDir -Force
$out = (Resolve-Path -LiteralPath $OutputDir).Path
$files = @(
    'AMG65-Studio-Windows-x64-Setup.exe',
    'AMG65-Studio-Windows-x64-Portable.zip',
    'SHA256SUMS.txt'
)
foreach ($name in $files) {
    if (Test-Path -LiteralPath (Join-Path $out $name)) { throw "Refusing to overwrite $name" }
}
$stage = Join-Path $out ('payload-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $stage
Copy-Item -LiteralPath $Executable -Destination (Join-Path $stage 'amg65-studio.exe')
$payload = [ordered]@{
    'LICENSE' = 'LICENSE.txt'
    'THIRD_PARTY_NOTICES.md' = 'THIRD_PARTY_NOTICES.md'
    'THIRD_PARTY_LICENSES.txt' = 'THIRD_PARTY_LICENSES.txt'
    'README.md' = 'README.md'
    'ui\fonts\OFL-Manrope.txt' = 'OFL-Manrope.txt'
    'ui\fonts\OFL-NotoSansSC.txt' = 'OFL-NotoSansSC.txt'
    'ui\fonts\SOURCES.txt' = 'FONT-SOURCES.txt'
}
foreach ($key in $payload.Keys) {
    Copy-Item -LiteralPath (Join-Path $root $key) -Destination (Join-Path $stage $payload[$key])
}
# Promo screenshots are for the public repository page, not the apps or offline package.
$bundleReadme = Join-Path $stage 'README.md'
$plain = Get-Content -LiteralPath $bundleReadme -Encoding UTF8 | Where-Object { $_ -notmatch '^!\[.*\]\(docs/[^)]+\)$' }
$plain | Set-Content -LiteralPath $bundleReadme -Encoding UTF8
Copy-Item -LiteralPath (Join-Path (Split-Path -Parent $MakeNsis) 'COPYING') -Destination (Join-Path $stage 'NSIS-COPYING.txt')
$setup = Join-Path $out $files[0]
$zip = Join-Path $out $files[1]
$manifest = Join-Path $out $files[2]

& $MakeNsis /V3 "/DPAYLOAD=$stage" "/DOUTPUT=$setup" (Join-Path $PSScriptRoot 'windows.nsi')
if ($LASTEXITCODE) { throw "NSIS build failed: $LASTEXITCODE" }
Compress-Archive -Path (Join-Path $stage '*') -DestinationPath $zip -CompressionLevel Optimal
@($setup, $zip) | ForEach-Object {
    (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash.ToLowerInvariant() + '  ' + [IO.Path]::GetFileName($_)
} | Set-Content -LiteralPath $manifest -Encoding Ascii
Get-Item -LiteralPath $setup,$zip,$manifest | Select-Object Name,Length,FullName

