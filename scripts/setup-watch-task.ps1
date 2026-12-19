# ตั้งให้ Windows เช็กทุก 5 นาทีว่าแอดมินกดรีเฟรชจากเว็บไหม (scripts/refresh-watch.mjs)
# รันด้วย: powershell -ExecutionPolicy Bypass -File scripts\setup-watch-task.ps1
# ยกเลิก: Unregister-ScheduledTask -TaskName "CampAlert admin refresh watch" -Confirm:$false
#
# คอมต้องเปิดอยู่ (ไม่หลับ) ถึงจะรับคำขอได้ ถ้ากดตอนคอมปิด จะเริ่มรีเฟรชเมื่อเปิดเครื่องครั้งถัดไป

param([int]$EveryMinutes = 5)

$ErrorActionPreference = "Stop"
$taskName = "CampAlert admin refresh watch"
$projectDir = Split-Path -Parent $PSScriptRoot
$watchScript = Join-Path $PSScriptRoot "refresh-watch.ps1"
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw "ไม่พบ node" }

$action = New-ScheduledTaskAction `
  -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$watchScript`"" `
  -WorkingDirectory $projectDir

$repeat = New-ScheduledTaskTrigger `
  -Once `
  -At (Get-Date) `
  -RepetitionInterval (New-TimeSpan -Minutes $EveryMinutes) `
  -RepetitionDuration (New-TimeSpan -Days 3650)
$logon = New-ScheduledTaskTrigger -AtLogOn
$logon.Delay = "PT1M"

$settings = New-ScheduledTaskSettingsSet `
  -StartWhenAvailable `
  -DontStopIfGoingOnBatteries `
  -AllowStartIfOnBatteries `
  -MultipleInstances IgnoreNew `
  -ExecutionTimeLimit (New-TimeSpan -Hours 1)

Register-ScheduledTask `
  -TaskName $taskName `
  -Action $action `
  -Trigger @($repeat, $logon) `
  -Settings $settings `
  -Description "เช็กทุก $EveryMinutes นาทีว่าแอดมินกดรีเฟรชจากเว็บไหม ถ้ามีจะดึง CAMPHUB แล้ว deploy" `
  -Force | Out-Null

Write-Host ("ตั้งแล้ว: " + $taskName + " เช็กทุก " + $EveryMinutes + " นาที")
Write-Host ("ลองรันทันที: Start-ScheduledTask -TaskName '" + $taskName + "'")
Write-Host ("ดู log: logs\refresh-watch.log")
