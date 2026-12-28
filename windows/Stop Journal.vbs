Option Explicit
Dim fs, sh, folder
Set fs = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
folder = sh.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\FXJournalWeb"
If fs.FolderExists(folder) Then
  fs.CreateTextFile(folder & "\stop", True).Close
End If
