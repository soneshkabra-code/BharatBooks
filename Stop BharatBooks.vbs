' BharatBooks Silent Stopper

Dim shell
Set shell = CreateObject("WScript.Shell")

shell.Run "cmd /c for /f ""tokens=5"" %a in ('netstat -aon 2>nul ^| findstr "":5000 ""') do taskkill /F /PID %a", 0, True
shell.Run "cmd /c for /f ""tokens=5"" %a in ('netstat -aon 2>nul ^| findstr "":5173 ""') do taskkill /F /PID %a", 0, True

MsgBox "BharatBooks has been stopped.", 64, "BharatBooks"
