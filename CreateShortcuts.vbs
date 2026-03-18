' Creates desktop shortcuts for BharatBooks

Dim shell, fso, dir, desktop
Set shell   = CreateObject("WScript.Shell")
Set fso     = CreateObject("Scripting.FileSystemObject")

dir     = fso.GetParentFolderName(WScript.ScriptFullName)
desktop = shell.SpecialFolders("Desktop")

' ── Start shortcut ──────────────────────────────────────────
Dim startLink
Set startLink = shell.CreateShortcut(desktop & "\BharatBooks - Start.lnk")
startLink.TargetPath      = dir & "\Start BharatBooks.vbs"
startLink.WorkingDirectory = dir
startLink.Description     = "Start BharatBooks Accounting Software"
startLink.IconLocation    = "C:\Windows\System32\shell32.dll,21"
startLink.Save

' ── Stop shortcut ───────────────────────────────────────────
Dim stopLink
Set stopLink = shell.CreateShortcut(desktop & "\BharatBooks - Stop.lnk")
stopLink.TargetPath       = dir & "\Stop BharatBooks.vbs"
stopLink.WorkingDirectory = dir
stopLink.Description      = "Stop BharatBooks Accounting Software"
stopLink.IconLocation     = "C:\Windows\System32\shell32.dll,131"
stopLink.Save

MsgBox "Desktop shortcuts created!" & vbCrLf & vbCrLf & _
       "  BharatBooks - Start  (double-click to launch)" & vbCrLf & _
       "  BharatBooks - Stop   (double-click to shut down)", _
       64, "BharatBooks Shortcuts"
