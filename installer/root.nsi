Unicode true
Name "FX Trading Journal"
OutFile "../stage/windows/FXJournal-root.exe"
Icon "../stage/windows/FXJournal.ico"
RequestExecutionLevel user
SilentInstall silent
AutoCloseWindow true
VIProductVersion "7.0.8.0"
VIAddVersionKey "ProductName" "FX Trading Journal"
VIAddVersionKey "FileDescription" "FX Trading Journal stable desktop launcher"
VIAddVersionKey "FileVersion" "7.0.8"
VIAddVersionKey "LegalCopyright" "FX Trading Journal"
Section
  SetOutPath "$EXEDIR\versions\7.0.8"
  IfFileExists "$EXEDIR\versions\7.0.8\FXJournal.exe" 0 missing
  ClearErrors
  Exec '"$EXEDIR\versions\7.0.8\FXJournal.exe"'
  IfErrors missing done
  missing:
    MessageBox MB_OK|MB_ICONEXCLAMATION "Hybrid 7.0.8 is not installed correctly. Run the 7.0.8 installer again."
  done:
SectionEnd
