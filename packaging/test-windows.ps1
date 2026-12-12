param(
    [Parameter(Mandatory=$true)][string]$Setup,
    [Parameter(Mandatory=$true)][string]$PortableZip
)
$ErrorActionPreference = 'Stop'
$Setup = (Resolve-Path -LiteralPath $Setup).Path
$PortableZip = (Resolve-Path -LiteralPath $PortableZip).Path
$qa = Join-Path $env:TEMP ('AMG65-Studio-Installer-QA-' + [Guid]::NewGuid().ToString('N'))
$portable = Join-Path $qa 'portable-check'
$install = Join-Path $qa 'installed'
$registry = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio'
$startLink = Join-Path ([Environment]::GetFolderPath('Programs')) 'AMG65 Studio\AMG65 Studio.lnk'
$oldReg = (Get-ItemProperty -LiteralPath $registry -ErrorAction SilentlyContinue | Select-Object InstallLocation,DisplayVersion | ConvertTo-Json -Compress)
$oldLink = if(Test-Path -LiteralPath $startLink){(Get-FileHash -LiteralPath $startLink).Hash}else{'absent'}

$null = New-Item -ItemType Directory -Path $qa
$installed = Start-Process -FilePath $Setup -ArgumentList "/S /EXTRACTONLY /D=$install" -WindowStyle Hidden -Wait -PassThru
if ($installed.ExitCode) { throw "Installer smoke extraction failed: $($installed.ExitCode)" }
Expand-Archive -LiteralPath $PortableZip -DestinationPath $portable
$iso = Join-Path $install 'amg65-studio.exe'
$zipExe = Join-Path $portable 'amg65-studio.exe'
if ((Get-FileHash -LiteralPath $iso).Hash -ne (Get-FileHash -LiteralPath $zipExe).Hash) {
    throw 'Installed and portable binaries are not identical'
}
foreach ($file in @('LICENSE.txt','THIRD_PARTY_LICENSES.txt','THIRD_PARTY_NOTICES.md','OFL-NotoSansSC.txt','OFL-Manrope.txt','NSIS-COPYING.txt','FONT-SOURCES.txt','README.md')) {
    if ((Get-FileHash -LiteralPath (Join-Path $install $file)).Hash -ne (Get-FileHash -LiteralPath (Join-Path $portable $file)).Hash) {
        throw "Payload mismatch: $file"
    }
}
$env:HALCYON_HOME = Join-Path $qa 'demo-profile'
$env:HALCYON_NO_OPEN = '1'
$log = Join-Path $qa 'app.log'
$errLog = Join-Path $qa 'app.err'
$app = Start-Process -FilePath $iso -ArgumentList '--demo --headless --port 0' -WindowStyle Hidden -RedirectStandardOutput $log -RedirectStandardError $errLog -PassThru
try {
    $passed = $false
    for ($i = 0; $i -lt 60; $i++) {
        Start-Sleep -Milliseconds 150
        $app.Refresh()
        if ($app.HasExited) { throw 'Demo process exited unexpectedly' }
        $s = ((Get-Content -LiteralPath $log,$errLog -Raw -ErrorAction SilentlyContinue) -join " ")
        $m = [regex]::Match($s,'http://127[.]0[.]0[.]1:([1-9][0-9]+)')
        if ($m.Success) {
            $addr = "http://127.0.0.1:$($m.Groups[1].Value)"
            $d = Invoke-RestMethod "$addr/api/devices" -Headers @{'X-Halcyon'='1'} -TimeoutSec 4
            if ($d.demo -eq $true) {$passed = $true;break}
        }
    }
    if(-not $passed) {throw 'Local demo server did not respond'}
} finally {
    if (-not $app.HasExited) {Stop-Process -InputObject $app}
}

$keep = Join-Path $install 'user-file.txt'
'preserve user files' | Set-Content -LiteralPath $keep
$remove = Start-Process -FilePath (Join-Path $install 'Uninstall.exe') -ArgumentList '/S' -WindowStyle Hidden -Wait -PassThru
for ($i = 0; $i -lt 40 -and (Test-Path -LiteralPath $iso); $i++) {Start-Sleep -Milliseconds 100}
if ($remove.ExitCode -or (Test-Path -LiteralPath $iso) -or -not (Test-Path -LiteralPath $keep)) {
    throw 'Uninstaller smoke test did not remove program while preserving the unrelated file'
}
$newReg = (Get-ItemProperty -LiteralPath $registry -ErrorAction SilentlyContinue | Select-Object InstallLocation,DisplayVersion | ConvertTo-Json -Compress)
$newLink = if(Test-Path -LiteralPath $startLink){(Get-FileHash -LiteralPath $startLink).Hash}else{'absent'}
if($oldReg -ne $newReg -or $oldLink -ne $newLink){throw 'Smoke mode altered user install registration'}
Write-Output 'PASS: identical installer/portable payloads; installed app demo; uninstall preserves unrelated files; no permanent registration.'

