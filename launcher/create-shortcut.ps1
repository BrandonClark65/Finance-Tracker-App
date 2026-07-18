# Creates (or refreshes) the "Finance Tracker" shortcut on the Desktop.
# Run once: powershell -ExecutionPolicy Bypass -File launcher\create-shortcut.ps1
$launcherDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$desktop = [Environment]::GetFolderPath('Desktop')
$ws = New-Object -ComObject WScript.Shell
$lnk = $ws.CreateShortcut((Join-Path $desktop 'Finance Tracker.lnk'))
$lnk.TargetPath = 'wscript.exe'
$lnk.Arguments = '"' + (Join-Path $launcherDir 'launcher.vbs') + '"'
$lnk.WorkingDirectory = $launcherDir
$lnk.IconLocation = (Join-Path $launcherDir 'finance-tracker.ico') + ',0'
$lnk.Description = 'Finance Mission Control - Conscious Spending Plan'
$lnk.Save()
Write-Host "Shortcut created: $(Join-Path $desktop 'Finance Tracker.lnk')"
