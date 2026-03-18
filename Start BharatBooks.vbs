' BharatBooks Silent Launcher
' Starts server + frontend with NO visible windows

Dim shell, fso, dir
Set shell = CreateObject("WScript.Shell")
Set fso   = CreateObject("Scripting.FileSystemObject")

dir = fso.GetParentFolderName(WScript.ScriptFullName)

' Kill anything already on ports 5000 / 5173
shell.Run "cmd /c for /f ""tokens=5"" %a in ('netstat -aon 2>nul ^| findstr "":5000 ""') do taskkill /F /PID %a", 0, True
shell.Run "cmd /c for /f ""tokens=5"" %a in ('netstat -aon 2>nul ^| findstr "":5173 ""') do taskkill /F /PID %a", 0, True

WScript.Sleep 1000

' Start backend server (hidden)
shell.Run "cmd /c cd /d """ & dir & "\server"" && node --no-deprecation index.js", 0, False

WScript.Sleep 3000

' Start Vite frontend (hidden)
shell.Run "cmd /c cd /d """ & dir & """ && npm run client", 0, False

' Wait for Vite to be ready (max 30 seconds)
Dim ready, i
ready = False
For i = 1 To 15
    WScript.Sleep 2000
    Dim http
    Set http = CreateObject("MSXML2.XMLHTTP")
    On Error Resume Next
    http.Open "GET", "http://localhost:5173", False
    http.Send
    If Err.Number = 0 And http.Status = 200 Then
        ready = True
        Exit For
    End If
    On Error GoTo 0
Next

' Open browser
shell.Run "http://localhost:5173"

If Not ready Then
    MsgBox "BharatBooks started!" & vbCrLf & vbCrLf & _
           "URL: http://localhost:5173" & vbCrLf & _
           "Login: admin / admin123" & vbCrLf & vbCrLf & _
           "(If browser shows error, wait 5 seconds and refresh)", _
           64, "BharatBooks"
End If
