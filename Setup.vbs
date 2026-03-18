Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")

folder = fso.GetParentFolderName(WScript.ScriptFullName)
installScript = folder & "\install.bat"

If Not fso.FileExists(installScript) Then
    MsgBox "install.bat not found. Please make sure all BharatBooks files are present.", 16, "BharatBooks Setup"
    WScript.Quit
End If

' Run the installer visibly so the user can see progress
shell.Run "cmd /c """ & installScript & """", 1, True

MsgBox "BharatBooks setup is complete!" & vbCrLf & vbCrLf & _
       "Use the 'BharatBooks' shortcut on your Desktop to launch." & vbCrLf & vbCrLf & _
       "Login: admin / admin123", 64, "BharatBooks Setup"
