Unicode true
Name "FX Trading Journal Hybrid 7.0.8"
OutFile "../stage/windows/FXJournal.exe"
Icon "../stage/windows/FXJournal.ico"
RequestExecutionLevel user
SilentInstall silent
AutoCloseWindow true
VIProductVersion "7.0.8.0"
VIAddVersionKey "ProductName" "FX Trading Journal"
VIAddVersionKey "FileDescription" "FX Trading Journal Hybrid 7.0.8"
VIAddVersionKey "FileVersion" "7.0.8"
VIAddVersionKey "ProductVersion" "7.0.8"
VIAddVersionKey "LegalCopyright" "FX Trading Journal"
Section
  SetOutPath "$EXEDIR"
  IfFileExists "$EXEDIR\python\pythonw.exe" 0 missing
  IfFileExists "$EXEDIR\app\backend\website.py" 0 missing
  ClearErrors
  Exec '"$EXEDIR\python\pythonw.exe" -B -X utf8 "$EXEDIR\app\backend\website.py"'
  IfErrors missing done
  missing:
    MessageBox MB_OK|MB_ICONEXCLAMATION "FX Trading Journal 7.0.8 could not start. Reinstall the complete desktop app."
  done:
SectionEnd
