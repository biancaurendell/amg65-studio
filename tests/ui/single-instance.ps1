# Windows PowerShell 5.1+. Run from the project root on an interactive desktop with Explorer.
# .\tests\ui\single-instance.ps1 -Exe .\target\release\amg65-studio.exe
# Tests the native app, not a browser / --headless server. The demo window appears briefly.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][string]$Exe,
    [ValidateRange(2,24)][int]$Burst = 6
)
$ErrorActionPreference = 'Stop'
$Exe = (Get-Item -LiteralPath $Exe).FullName
if ([IO.Path]::GetExtension($Exe) -ne '.exe') { throw 'Supply the built Windows executable.' }
if (-not ('StudioInstanceTest' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class StudioInstanceTest {
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] public static extern bool PostMessageW(IntPtr window, uint msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr window, out uint owner);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr h, StringBuilder b, int n);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] private static extern int GetClassName(IntPtr h, StringBuilder b, int n);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumCallback visitor, IntPtr arg);
    [DllImport("user32.dll")] private static extern IntPtr SendMessageW(IntPtr h, uint msg, IntPtr wParam, IntPtr lParam);
    [DllImport("user32.dll")] private static extern uint GetMenuItemID(IntPtr menu, int index);
    private delegate bool EnumCallback(IntPtr h, IntPtr arg);
    public static IntPtr Find(int pid, bool menu) {
        IntPtr result=IntPtr.Zero;
        EnumWindows((h, arg) => {
            if (!OwnedBy(h, pid) || !IsWindowVisible(h)) return true;
            var text=new StringBuilder(256);
            if (menu) {
                GetClassName(h, text, 256);
                if(text.ToString()!="#32768") return true;
            } else {
                GetWindowText(h, text, 256);
                if(!text.ToString().StartsWith("AMG65 Studio")) return true;
            }
            result=h;
            return false;
        }, IntPtr.Zero);
        return result;
    }
    public static bool HasExitCommand(IntPtr popup) {
        var menu=SendMessageW(popup, 0x01E1, IntPtr.Zero, IntPtr.Zero); // MN_GETHMENU
        return menu!=IntPtr.Zero && GetMenuItemID(menu, 2)==2;
    }
    public static bool OwnedBy(IntPtr window, int pid) {
        uint owner;
        return GetWindowThreadProcessId(window, out owner) != 0 && owner == pid;
    }
}
'@
}
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$folder = 'AMG65-instance-' + [guid]::NewGuid().ToString('N')
$profileDir = Join-Path $tempRoot $folder
$children = New-Object 'System.Collections.Generic.List[System.Diagnostics.Process]'
function Start-Sample([string]$program = $Exe) {
    # Child-only environment. Do not change a running Studio, the user's profile or parent env.
    $info = New-Object Diagnostics.ProcessStartInfo
    $info.FileName = $program
    $info.Arguments = '--demo'
    $info.WorkingDirectory = [IO.Path]::GetDirectoryName($program)
    $info.UseShellExecute = $false
    $info.CreateNoWindow = $true
    foreach ($key in 'HALCYON_HOME','AMG65_HOME','AMG65_STUDIO_HOME') {
        $info.EnvironmentVariables[$key] = $profileDir
    }
    $info.EnvironmentVariables['WEBVIEW2_USER_DATA_FOLDER'] = Join-Path $profileDir 'webview'
    $child = [Diagnostics.Process]::Start($info)
    $children.Add($child)
    return $child
}
function Wait-Until([string]$label, [scriptblock]$condition, [int]$timeout = 15) {
    $watch = [Diagnostics.Stopwatch]::StartNew()
    do {
        if (& $condition) { return }
        Start-Sleep -Milliseconds 80
    } while ($watch.Elapsed.TotalSeconds -lt $timeout)
    throw "Timed out: $label"
}
function Assert-Window {
    if ($primary.HasExited -or -not [StudioInstanceTest]::OwnedBy($hwnd, $primary.Id)) {
        throw 'Original Studio process or window was replaced.'
    }
}
function Wait-Restored {
    Wait-Until 'show and restore the original window' {
        Assert-Window
        [StudioInstanceTest]::IsWindowVisible($hwnd) -and -not [StudioInstanceTest]::IsIconic($hwnd)
    }
}
function Send-WindowMessage([int]$message, [int]$command = 0) {
    Assert-Window
    if (-not [StudioInstanceTest]::PostMessageW($hwnd,$message,[IntPtr]$command,[IntPtr]::Zero)) {
        throw "Unable to post test window message $message"
    }
}
function Check-Server {
    Assert-Window
    $ports = @(Get-NetTCPConnection -State Listen -LocalAddress '127.0.0.1' -OwningProcess $primary.Id |
        Select-Object -ExpandProperty LocalPort)
    if ($ports.Count -ne 1) { throw "Expected one instance server; got $($ports.Count)." }
    $list = Invoke-RestMethod -Uri "http://127.0.0.1:$($ports[0])/api/devices" -Headers @{'X-Halcyon'='1'} -TimeoutSec 5
    if ($list.demo -ne $true -or $list.devices.id -notcontains 'zz-instance-test') {
        throw 'Expected the isolated demo profile, not a real device or an existing server.'
    }
    return $ports[0]
}
function Check-Followers([array]$batch) {
    Wait-Until 'all secondary launches exit' { @($batch | Where-Object { -not $_.HasExited }).Count -eq 0 }
    foreach ($child in $batch) {
        if ($child.ExitCode -ne 0) { throw "Secondary launch $($child.Id) failed: $($child.ExitCode)" }
    }
    Wait-Restored
    if (@($children | Where-Object { -not $_.HasExited }).Count -ne 1) {
        throw 'Multiple native owners survived.'
    }
}
function Stop-Sample([Diagnostics.Process]$child) {
    # Only process objects created above, never a PID lookup or a name-based stop.
    if (-not $child.HasExited) {
        $child.Kill()
        if (-not $child.WaitForExit(8000)) { throw "Test process $($child.Id) did not exit" }
    }
}
try {
    $devices = Join-Path $profileDir 'devices'
    [void][IO.Directory]::CreateDirectory($devices)
    $fixture = Get-Content -LiteralPath (Join-Path $PSScriptRoot '..\..\devices\leobog-amg65.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $fixture.id = 'zz-instance-test'
    [IO.File]::WriteAllText((Join-Path $devices 'zz-instance-test.json'), ($fixture | ConvertTo-Json -Depth 64), [Text.UTF8Encoding]::new($false))

    $cold = @(1..$Burst | ForEach-Object { Start-Sample })
    Wait-Until 'cold start: one surviving graphical owner' {
        $alive = @($cold | Where-Object { -not $_.HasExited })
        if (-not $alive.Count) { throw 'No Studio owner survived the cold launch.' }
        if ($alive.Count -ne 1) { return $false }
        [StudioInstanceTest]::Find($alive[0].Id, $false) -ne [IntPtr]::Zero
    } 30
    $primary = $cold | Where-Object { -not $_.HasExited }
    $hwnd = [StudioInstanceTest]::Find($primary.Id, $false)
    Check-Followers @($cold | Where-Object { $_.Id -ne $primary.Id })
    $port = Check-Server
    "PASS $Burst cold starts: one demo owner (PID $($primary.Id), port $port)"

    Check-Followers @(1..$Burst | ForEach-Object { Start-Sample })
    "PASS $Burst warm launches: no second owner"

    $aliasDir = [IO.Directory]::CreateDirectory((Join-Path $profileDir 'portable'))
    $aliasExe = Join-Path $aliasDir.FullName 'alternate-studio.exe'
    Copy-Item -LiteralPath $Exe -Destination $aliasExe
    Check-Followers @(Start-Sample $aliasExe)
    'PASS second executable path shares the same owner'

    Send-WindowMessage 0x0112 0xF020 # WM_SYSCOMMAND / SC_MINIMIZE
    Wait-Until 'minimize' { [StudioInstanceTest]::IsIconic($hwnd) }
    Check-Followers @(Start-Sample)
    'PASS relaunch after minimize restores original window'

    Send-WindowMessage 0x0010 # WM_CLOSE requests close-to-tray, not process exit
    Wait-Until 'close to tray (Explorer required)' {
        Assert-Window
        -not [StudioInstanceTest]::IsWindowVisible($hwnd)
    }
    Check-Followers @(1..$Burst | ForEach-Object { Start-Sample })
    if ((Check-Server) -ne $port) { throw 'Original server was replaced during activation.' }
    "PASS $Burst launches from tray: original window and server restored"

    Stop-Sample $primary # abrupt exit exercises OS cleanup without synthesizing global input
    $primary = Start-Sample
    Wait-Until 'restart after owner loss' {
        if ($primary.HasExited) { throw 'Restart failed.' }
        [StudioInstanceTest]::Find($primary.Id, $false) -ne [IntPtr]::Zero
    } 30
    $hwnd = [StudioInstanceTest]::Find($primary.Id, $false)
    Wait-Restored
    $port = Check-Server
    Check-Followers @(Start-Sample)
    "PASS fresh owner after crash (PID $($primary.Id), port $port)"

    # Same scoped menu interaction as tests/windows/tray-smoke.ps1: no global input.
    Assert-Window
    [void][StudioInstanceTest]::PostMessageW($hwnd,0x8065,[IntPtr]((310 -shl 16) -bor 440),[IntPtr]((65 -shl 16) -bor 0x7B))
    Wait-Until 'demo tray menu' { [StudioInstanceTest]::Find($primary.Id, $true) -ne [IntPtr]::Zero }
    Start-Sleep -Milliseconds 250
    $menu = [StudioInstanceTest]::Find($primary.Id,$true)
    if ($menu -eq [IntPtr]::Zero -or -not [StudioInstanceTest]::HasExitCommand($menu)) { throw 'Unexpected demo tray menu.' }
    foreach ($msg in 0x01E5,0x01ED,0x01EF) {
        Assert-Window
        if (-not [StudioInstanceTest]::OwnedBy($menu, $primary.Id)) { throw 'Lost demo menu.' }
        [void][StudioInstanceTest]::PostMessageW($menu,$msg,[IntPtr]2,[IntPtr]::Zero)
        if ($msg -eq 0x01E5) { Start-Sleep -Milliseconds 100 }
    }
    Wait-Until 'tray Exit ends primary' { $primary.HasExited }
    if ($primary.ExitCode -ne 0) { throw "Tray exit failed: $($primary.ExitCode)" }
    $primary = Start-Sample
    Wait-Until 'restart after tray Exit' {
        if ($primary.HasExited) { throw 'Restart failed.' }
        [StudioInstanceTest]::Find($primary.Id, $false) -ne [IntPtr]::Zero
    } 30
    $hwnd = [StudioInstanceTest]::Find($primary.Id, $false)
    Wait-Restored
    $port = Check-Server
    "PASS fresh owner after tray Exit (PID $($primary.Id), port $port)"
} finally {
    foreach ($child in $children) {
        try { Stop-Sample $child } finally { $child.Dispose() }
    }
    # The WebView2 runtime can take a moment to release its cache.
    $expected = [IO.Path]::GetFullPath((Join-Path $tempRoot $folder))
    if ((Test-Path -LiteralPath $profileDir) -and
        (Resolve-Path -LiteralPath $profileDir).Path -eq $expected -and
        (Split-Path -Leaf $profileDir) -match '^AMG65-instance-[0-9a-f]{32}$') {
        for ($i=0; $i -lt 12; $i++) {
            try { Remove-Item -LiteralPath $profileDir -Recurse -Force; break }
            catch { Start-Sleep -Milliseconds 250 }
        }
        if (Test-Path -LiteralPath $profileDir) { Write-Warning "Demo profile still in use: $profileDir" }
    }
}
