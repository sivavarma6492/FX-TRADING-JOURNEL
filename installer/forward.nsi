Unicode true
Name "FX Trading Journal"
OutFile "../stage/windows/FXJournal-forward.exe"
Icon "../stage/windows/FXJournal.ico"
RequestExecutionLevel user
SilentInstall silent
AutoCloseWindow true
VIProductVersion "7.0.8.0"
VIAddVersionKey "ProductName" "FX Trading Journal"
VIAddVersionKey "FileDescription" "FX Trading Journal legacy icon redirect"
VIAddVersionKey "FileVersion" "7.0.8"
VIAddVersionKey "LegalCopyright" "FX Trading Journal"
Section
  GetFullPathName $0 "$EXEDIR\..\.."
  IfFileExists "$0\FXJournal.exe" 0 missing
  SetOutPath "$0"
  ClearErrors
  Exec '"$0\FXJournal.exe"'
  IfErrors missing done
  missing:
    MessageBox MB_OK|MB_ICONEXCLAMATION "The updated journal launcher was not found. Run the latest installer again."
  done:
SectionEnd
