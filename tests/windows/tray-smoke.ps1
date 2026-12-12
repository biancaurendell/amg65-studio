# Only exercises the isolated demo window launched below. It does not send mouse or
# keyboard input to the desktop, inspect other tray icons, or access a real device.
param([Parameter(Mandatory=$true)][string]$Exe)
$ErrorActionPreference="Stop"
[Console]::OutputEncoding=[Text.Encoding]::UTF8
Add-Type -TypeDefinition @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class TrayQA {
 [StructLayout(LayoutKind.Sequential)] public struct Rect { public int left,top,right,bottom; }
 [StructLayout(LayoutKind.Sequential)] public struct IconId { public int size; public IntPtr hwnd; public uint uid; public Guid guid; }
 [DllImport("shell32.dll")] static extern int Shell_NotifyIconGetRect(ref IconId icon, out Rect r);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
 [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint pid);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder s, int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern uint RegisterWindowMessage(string s);
 [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr wp, IntPtr lp);
 [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint msg, IntPtr wp, IntPtr lp);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetMenuString(IntPtr menu,uint id,StringBuilder text,int len,uint flags);
 delegate bool EnumProc(IntPtr h, IntPtr lp);
 [DllImport("user32.dll")] static extern bool EnumThreadWindows(uint thread, EnumProc callback, IntPtr lp);
 public static int IconRect(IntPtr hwnd, out Rect r) {
   var icon=new IconId {size=Marshal.SizeOf(typeof(IconId)), hwnd=hwnd, uid=65};
   return Shell_NotifyIconGetRect(ref icon,out r);
 }
 public static bool Click(IntPtr hwnd, int code) {
   return PostMessage(hwnd,0x8065,(IntPtr)((310<<16)|440),(IntPtr)((65<<16)|code));
 }
 public static IntPtr Menu(IntPtr main) {
   uint pid;
   uint thread=GetWindowThreadProcessId(main,out pid);
   IntPtr result=IntPtr.Zero;
   if(thread==0) return result;
   EnumThreadWindows(thread,(hwnd,lp)=>{
      var cls=new StringBuilder(256);
      GetClassName(hwnd,cls,256);
      if (cls.ToString()=="#32768" && IsWindowVisible(hwnd)){result=hwnd;return false;}
      return true;
   },IntPtr.Zero);
   return result;
 }
 public static string MenuName(IntPtr menu,int id) {
   var m=SendMessage(menu,0x01E1,IntPtr.Zero,IntPtr.Zero);
   var b=new StringBuilder(100);
   if (m!=IntPtr.Zero) GetMenuString(m,(uint)id,b,100,0);
   return b.ToString();
 }

}
"@
function Assert-Eventually([scriptblock]$cond,[string]$name,[int]$max=60) {
    for ($n=0;$n -lt $max;$n++) {
        if (& $cond) {Write-Host "PASS $name";return}
        Start-Sleep -Milliseconds 100
    }
    throw "FAILED $name"
}
$old = $env:HALCYON_HOME
$noOpen = $env:HALCYON_NO_OPEN
$env:HALCYON_HOME=Join-Path $env:TEMP ('AMG65-Tray-Demo-'+[Guid]::NewGuid().ToString('N'))
$env:HALCYON_NO_OPEN='1'
$proc=Start-Process -FilePath $Exe -ArgumentList '--demo' -WindowStyle Normal -PassThru
try {
    Assert-Eventually {$proc.Refresh();$proc.MainWindowHandle -ne 0} 'own demo window ready' 140
    $hw=$proc.MainWindowHandle
    $bounds=New-Object TrayQA+Rect
    Assert-Eventually {([TrayQA]::IconRect($hw,[ref]$bounds)) -ge 0} 'native notification icon registered' 120
    Write-Host "Icon rect $($bounds.left),$($bounds.top),$($bounds.right),$($bounds.bottom)"
    Start-Sleep -Milliseconds 1500
    $null=[TrayQA]::PostMessage($hw,0x10,[IntPtr]::Zero,[IntPtr]::Zero)
    Assert-Eventually {([TrayQA]::IsWindow($hw)) -and ![TrayQA]::IsWindowVisible($hw) -and !$proc.HasExited} 'WM_CLOSE keeps process resident'
    Assert-Eventually {([TrayQA]::IconRect($hw,[ref]$bounds)) -ge 0} 'tray remains while window hidden'
    $null=[TrayQA]::PostMessage($hw,[TrayQA]::RegisterWindowMessage('TaskbarCreated'),[IntPtr]::Zero,[IntPtr]::Zero)
    Start-Sleep -Milliseconds 300
    Assert-Eventually {([TrayQA]::IconRect($hw,[ref]$bounds)) -ge 0} 'taskbar recreation callback retains icon'
    $null=[TrayQA]::Click($hw,0x400)
    Assert-Eventually {[TrayQA]::IsWindowVisible($hw)} 'left click restores same window'
    $null=[TrayQA]::PostMessage($hw,0x10,[IntPtr]::Zero,[IntPtr]::Zero)
    Assert-Eventually {![TrayQA]::IsWindowVisible($hw)} 'second hide'
    $null=[TrayQA]::Click($hw,0x401)
    Assert-Eventually {[TrayQA]::IsWindowVisible($hw)} 'keyboard activation restores window'
    foreach($item in @('Open','Exit')) {
      $null=[TrayQA]::PostMessage($hw,0x10,[IntPtr]::Zero,[IntPtr]::Zero)
      Assert-Eventually {![TrayQA]::IsWindowVisible($hw)} 'hide before right click'
      $null=[TrayQA]::Click($hw,0x7B)
      Assert-Eventually {([TrayQA]::Menu($hw)) -ne [IntPtr]::Zero} 'native tray context menu'
      Start-Sleep -Milliseconds 260
      $menu=[TrayQA]::Menu($hw)
      $a=[TrayQA]::MenuName($menu,1);$b=[TrayQA]::MenuName($menu,2)
      Write-Host "Entries: $a | $b"
      if($a -notmatch 'AMG65 Studio' -or $b -notin @('退出','Exit')){throw 'unexpected tray command label'}
      $index=if($item -eq 'Open'){0}else{2}
      # The popup loop owns its messages. Target only the verified #32768
      # belonging to this test process (MN_SELECTITEM, MN_BUTTONDOWN, MN_BUTTONUP);
      # never reposition the user's pointer or send global keystrokes.
      if(!$menu -or $menu -ne [TrayQA]::Menu($hw)) {throw 'Demo context menu closed'}
      $null=[TrayQA]::PostMessage($menu,0x01E5,[IntPtr]$index,[IntPtr]::Zero)
      Start-Sleep -Milliseconds 100
      $null=[TrayQA]::PostMessage($menu,0x01ED,[IntPtr]$index,[IntPtr]::Zero)
      $null=[TrayQA]::PostMessage($menu,0x01EF,[IntPtr]$index,[IntPtr]::Zero)
      if($item -eq 'Open') {
         Assert-Eventually {[TrayQA]::IsWindowVisible($hw)} 'context menu Open restores window'
      } else {
         Assert-Eventually {$proc.HasExited} 'context menu Exit ends process' 80
         Assert-Eventually {([TrayQA]::IconRect($hw,[ref]$bounds)) -lt 0} 'notification icon removed'
      }
    }
} finally {
    if (!$proc.HasExited) {
        # A failed smoke test can leave its own hidden process behind. Never
        # enumerate or stop other instances of Studio.
        Stop-Process -InputObject $proc
    }
    $env:HALCYON_HOME=$old
    $env:HALCYON_NO_OPEN=$noOpen
}
