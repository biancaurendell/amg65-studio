Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma
Name "AMG65 Studio"
VIProductVersion "1.0.2.0"
VIAddVersionKey /LANG=1033 "ProductName" "AMG65 Studio"
VIAddVersionKey /LANG=1033 "FileDescription" "AMG65 Studio Windows Setup"
VIAddVersionKey /LANG=1033 "FileVersion" "1.0.2"
VIAddVersionKey /LANG=1033 "ProductVersion" "1.0.2"
VIAddVersionKey /LANG=1033 "LegalCopyright" "AMG65 Studio contributors"
BrandingText "AMG65 Studio"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\AMG65 Studio"
InstallDirRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "InstallLocation"
Icon "..\assets\icon.ico"
UninstallIcon "..\assets\icon.ico"

!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"

Var ExtractOnly

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

Function .onInit
  SetShellVarContext current
  SetRegView 64
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP|MB_OK "AMG65 Studio requires 64-bit Windows." /SD IDOK
    SetErrorLevel 2
    Abort
  ${EndIf}
  StrCpy $ExtractOnly 0
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/EXTRACTONLY" $1
  ${IfNot} ${Errors}
    IfSilent extract_silent
    SetErrorLevel 2
    Abort
    extract_silent:
    StrCpy $1 "$TEMP\AMG65-Studio-Installer-QA-"
    StrLen $2 "$1"
    StrCpy $0 "$INSTDIR" $2
    StrCmp $0 $1 extract_ok
    SetErrorLevel 2
    Abort
    extract_ok:
    StrCpy $ExtractOnly 1
  ${EndIf}
FunctionEnd

Section "AMG65 Studio"
  SetOutPath "$INSTDIR"
  File "${PAYLOAD}\amg65-studio.exe"
  File "${PAYLOAD}\LICENSE.txt"
  File "${PAYLOAD}\THIRD_PARTY_NOTICES.md"
  File "${PAYLOAD}\THIRD_PARTY_LICENSES.txt"
  File "${PAYLOAD}\NSIS-COPYING.txt"
  File "${PAYLOAD}\README.md"
  File "${PAYLOAD}\OFL-Manrope.txt"
  File "${PAYLOAD}\OFL-NotoSansSC.txt"
  File "${PAYLOAD}\FONT-SOURCES.txt"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  ${If} $ExtractOnly != 1
    CreateDirectory "$SMPROGRAMS\AMG65 Studio"
    CreateShortcut "$SMPROGRAMS\AMG65 Studio\AMG65 Studio.lnk" "$INSTDIR\amg65-studio.exe"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "DisplayName" "AMG65 Studio"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "DisplayVersion" "1.0.2"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "DisplayIcon" "$INSTDIR\amg65-studio.exe"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "InstallLocation" "$INSTDIR"
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "NoModify" 1
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "NoRepair" 1
  ${EndIf}
SectionEnd

Function un.onInit
  SetShellVarContext current
  SetRegView 64
FunctionEnd

Section "Uninstall"
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio" "InstallLocation"
  ${If} $0 == $INSTDIR
    Delete "$SMPROGRAMS\AMG65 Studio\AMG65 Studio.lnk"
    RMDir "$SMPROGRAMS\AMG65 Studio"
    DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\AMG65Studio"
  ${EndIf}
  Delete "$INSTDIR\amg65-studio.exe"
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\THIRD_PARTY_NOTICES.md"
  Delete "$INSTDIR\THIRD_PARTY_LICENSES.txt"
  Delete "$INSTDIR\NSIS-COPYING.txt"
  Delete "$INSTDIR\README.md"
  Delete "$INSTDIR\OFL-Manrope.txt"
  Delete "$INSTDIR\OFL-NotoSansSC.txt"
  Delete "$INSTDIR\FONT-SOURCES.txt"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd

