# On a test machine only: makes an ordinary user, who installs BIRT Studio without any question or password.
$ErrorActionPreference = 'Stop'
$setup = "C:\Users\Public\birt-setup.exe"
Copy-Item (Get-Item results/*-setup.exe) $setup
$word = "A1!" + [guid]::NewGuid()
$secret = ConvertTo-SecureString $word -AsPlainText -Force
New-LocalUser -Name plain -Password $secret | Out-Null
Add-LocalGroupMember -Group (Get-LocalGroup -SID 'S-1-5-32-545') -Member plain
if (Get-LocalGroupMember -SID 'S-1-5-32-544' | Where-Object Name -like '*\plain') { throw 'This user is an administrator' }
$who = New-Object System.Management.Automation.PSCredential("$env:COMPUTERNAME\plain", $secret)
$own = 'C:\Users\plain'
# Start-Process hands over the folders of the administrator: these are the ones a real session has
@"
@echo off
set USERPROFILE=$own
set LOCALAPPDATA=$own\AppData\Local
set APPDATA=$own\AppData\Roaming
set TEMP=$own\AppData\Local\Temp
set TMP=$own\AppData\Local\Temp
whoami /groups | findstr S-1-5-32-544 && exit /b 77
start "" /wait $setup /S
exit /b %errorlevel%
"@ | Set-Content -Encoding ascii C:\Users\Public\install.cmd
$run = Start-Process cmd.exe -ArgumentList '/c', 'C:\Users\Public\install.cmd' -Credential $who -LoadUserProfile -WorkingDirectory 'C:\Users\Public' -PassThru
if (-not $run.WaitForExit(240000)) { throw 'The installer waits for something' }
Write-Host "The installer ended with $($run.ExitCode)"
$folder = "$own\AppData\Local\BIRT Studio"
if (-not (Test-Path $folder)) { Get-ChildItem "$own\AppData\Local" -Force | Out-String | Write-Host; throw 'Not installed' }
Get-ChildItem $folder | Select-Object Name, Length | Format-Table
if (-not (Test-Path "$folder\app\runtime\java\bin\java.exe")) { throw 'Not installed' }
Write-Host "ok  installed by a user without administrator rights, in $folder"
