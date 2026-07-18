' Finance Tracker — silent launcher.
' Runs launcher.cmd with no console window, so double-clicking the desktop
' shortcut feels like opening a normal app.
Dim fso, shell, scriptDir
Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
shell.Run """" & scriptDir & "\launcher.cmd""", 0, False
