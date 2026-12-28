Unicode true
!include "MUI2.nsh"
Name "FX Trading Journal Hybrid 7.0.8"
OutFile "../stage/FX-Journal-Desktop-Setup-7.0.8.exe"
InstallDir "$LOCALAPPDATA\Programs\FX Trading Journal Desktop"
RequestExecutionLevel user
SetCompressor /SOLID zlib
ShowInstDetails show
VIProductVersion "7.0.8.0"
VIAddVersionKey "ProductName" "FX Trading Journal"
VIAddVersionKey "FileDescription" "FX Trading Journal Hybrid 7.0.8 Upgrade"
VIAddVersionKey "FileVersion" "7.0.8"
VIAddVersionKey "ProductVersion" "7.0.8"
VIAddVersionKey "LegalCopyright" "FX Trading Journal"
!define MUI_ICON "../stage/windows/FXJournal.ico"
!define MUI_UNICON "../stage/windows/FXJournal.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\FXJournal.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open FX Journal Hybrid 7.0.8 (Professional Trading OS)"
!define MUI_FINISHPAGE_TEXT "Hybrid 7.0.8 has been installed. Your existing journal data was preserved. The old journal launchers now open this version. Close any old journal browser windows and open the updated application below."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Var MainGuard
Var PairGuard

Function .onInit
  StrCpy $MainGuard 0
  StrCpy $PairGuard 0
FunctionEnd

Function ReleaseGuards
  StrCmp $MainGuard 0 noMain
  System::Call 'kernel32::CloseHandle(p $MainGuard)'
  StrCpy $MainGuard 0
  noMain:
  StrCmp $PairGuard 0 noPair
  System::Call 'kernel32::CloseHandle(p $PairGuard)'
  StrCpy $PairGuard 0
  noPair:
FunctionEnd

Function .onInstFailed
  Call ReleaseGuards
FunctionEnd

!macro RepointExisting folder name
  ${If} ${FileExists} "${folder}\${name}.lnk"
    ClearErrors
    CreateShortcut "${folder}\${name}.lnk" "$INSTDIR\FXJournal.exe" "" "$INSTDIR\versions\7.0.8\FXJournal.ico"
    IfErrors shortcutFailed
  ${EndIf}
!macroend
!include "LogicLib.nsh"
Section
  SetShellVarContext current
  DetailPrint "Checking for another running journal..."
  acquireMain:
    System::Call 'kernel32::CreateMutexW(p 0,i 0,w "Local\FXJournalWeb402") p.r0 ?e'
    Pop $3
    StrCmp $0 0 guardFailed
    StrCmp $3 183 runningMain ownMain
  runningMain:
    System::Call 'kernel32::CloseHandle(p r0)'
    MessageBox MB_OKCANCEL|MB_ICONINFORMATION "An older journal service is running. Save your work and close its window, then click OK. Setup will stop only the FX Journal service, not MetaTrader." IDOK requestStop
    Abort
  requestStop:
    CreateDirectory "$LOCALAPPDATA\FXJournalWeb"
    ClearErrors
    FileOpen $1 "$LOCALAPPDATA\FXJournalWeb\stop" w
    IfErrors guardFailed
    FileClose $1
    StrCpy $2 0
  waitMain:
    Sleep 500
    System::Call 'kernel32::CreateMutexW(p 0,i 0,w "Local\FXJournalWeb402") p.r0 ?e'
    Pop $3
    StrCmp $0 0 guardFailed
    StrCmp $3 183 stillRunning ownMain
  stillRunning:
    System::Call 'kernel32::CloseHandle(p r0)'
    IntOp $2 $2 + 1
    IntCmp $2 120 guardFailed waitMain guardFailed
  guardFailed:
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "The previous journal has not stopped. Restart Windows; then run this setup before opening the journal. Retry when ready." IDRETRY acquireMain
    Abort
  ownMain:
    StrCpy $MainGuard $0
  acquirePair:
    System::Call 'kernel32::CreateMutexW(p 0,i 0,w "Local\FXJournalPaired402") p.r0 ?e'
    Pop $3
    StrCmp $0 0 pairedActive
    StrCmp $3 183 pairedRunning ownPair
  pairedRunning:
    System::Call 'kernel32::CloseHandle(p r0)'
  pairedActive:
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "Close FX Journal Paired and its Desktop Link window before continuing." IDRETRY acquirePair
    Call ReleaseGuards
    Abort
  ownPair:
    StrCpy $PairGuard $0
    DetailPrint "Installing the new version without replacing your journal database..."
    SetOutPath "$INSTDIR\versions\7.0.8"
    SetOverwrite on
    ClearErrors
    File /r "../stage/windows/*"
    IfErrors installFailed
    IfFileExists "$INSTDIR\versions\7.0.8\python\pythonw.exe" 0 installFailed
    IfFileExists "$INSTDIR\versions\7.0.8\upgrade-manifest.json" 0 installFailed
    DetailPrint "Verifying every installed file, backing up SQLite and updating legacy launchers..."
    ClearErrors
    ExecWait '"$INSTDIR\versions\7.0.8\python\pythonw.exe" -B -X utf8 "$INSTDIR\versions\7.0.8\app\backend\upgrade_check.py" "$INSTDIR"' $0
    IfErrors installFailed
    StrCmp $0 0 verified installFailed
  verified:
    IfFileExists "$INSTDIR\FXJournal.exe" 0 installFailed
    CreateDirectory "$SMPROGRAMS\FX Trading Journal Desktop"
    ClearErrors
    CreateShortcut "$DESKTOP\FX Trading Journal.lnk" "$INSTDIR\FXJournal.exe" "" "$INSTDIR\versions\7.0.8\FXJournal.ico"
    IfErrors shortcutFailed
    ClearErrors
    CreateShortcut "$DESKTOP\FX Journal Hybrid 7.0.8.lnk" "$INSTDIR\FXJournal.exe" "" "$INSTDIR\versions\7.0.8\FXJournal.ico"
    IfErrors shortcutFailed
    ClearErrors
    CreateShortcut "$SMPROGRAMS\FX Trading Journal Desktop\FX Trading Journal.lnk" "$INSTDIR\FXJournal.exe" "" "$INSTDIR\versions\7.0.8\FXJournal.ico"
    IfErrors shortcutFailed
    ClearErrors
    CreateShortcut "$SMPROGRAMS\FX Trading Journal Desktop\FX Journal Hybrid 7.0.8.lnk" "$INSTDIR\FXJournal.exe" "" "$INSTDIR\versions\7.0.8\FXJournal.ico"
    IfErrors shortcutFailed
    ClearErrors
    CreateShortcut "$SMPROGRAMS\FX Trading Journal Desktop\Stop Journal.lnk" "$SYSDIR\wscript.exe" '"$INSTDIR\versions\7.0.8\Stop Journal.vbs"'
    IfErrors shortcutFailed
    !insertmacro RepointExisting "$DESKTOP" "FX Trading Journal Desktop"
    !insertmacro RepointExisting "$DESKTOP" "SAAHO"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "SAAHO"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 5.5.1"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 5.8.1"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.0.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.1.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.2.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.3.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.4.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.5.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.6.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.7.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 6.7.1"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 7.0.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 7.0.1"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 7.0.2"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 7.0.3"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 7.0.4"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 7.0.5"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 7.0.6"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 7.0.7"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 5.9.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 5.8.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 5.7.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 5.5.0"
    !insertmacro RepointExisting "$DESKTOP" "FX Journal Hybrid 5.4.1"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 5.5.1"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 5.8.1"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.0.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.1.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.2.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.3.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.4.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.5.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.6.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.7.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 6.7.1"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 7.0.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 7.0.1"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 7.0.2"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 7.0.3"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 7.0.4"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 7.0.5"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 7.0.6"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 7.0.7"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 5.9.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 5.8.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 5.7.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 5.5.0"
    !insertmacro RepointExisting "$SMPROGRAMS\FX Trading Journal Desktop" "FX Journal Hybrid 5.4.1"
    WriteUninstaller "$INSTDIR\Uninstall.exe"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FXJournalDesktopLite" "DisplayName" "FX Trading Journal Desktop"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FXJournalDesktopLite" "DisplayVersion" "7.0.8"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FXJournalDesktopLite" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FXJournalDesktopLite" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FXJournalDesktopLite" "NoModify" 1
    WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FXJournalDesktopLite" "NoRepair" 1
    Call ReleaseGuards
    Goto done
  shortcutFailed:
    MessageBox MB_OK|MB_ICONEXCLAMATION "The journal files are verified, but a shortcut could not be updated. Close the journal, then run setup again. Your journal data is preserved."
    Call ReleaseGuards
    Abort
  installFailed:
    MessageBox MB_OK|MB_ICONEXCLAMATION "Hybrid 7.0.8 could not be installed or verified. Your database was not overwritten. Restart Windows and retry, or check the upgrade log under LocalAppData\FXJournalWeb."
    Call ReleaseGuards
    Abort
  done:
SectionEnd
Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\FX Trading Journal.lnk"
  Delete "$DESKTOP\FX Journal Hybrid 7.0.8.lnk"
  RMDir /r "$SMPROGRAMS\FX Trading Journal Desktop"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\FXJournalDesktopLite"
  ; User database, backups and settings are outside this app directory.
  RMDir /r "$INSTDIR"
SectionEnd
