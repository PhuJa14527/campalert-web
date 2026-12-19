# ตัวที่ Task Scheduler เรียกทุก 5 นาที: เช็กว่าแอดมินกดรีเฟรชจากเว็บไหม (scripts/refresh-watch.mjs)
# ตั้งเวลาด้วย scripts/setup-watch-task.ps1
$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir
New-Item -ItemType Directory -Force -Path (Join-Path $ProjectDir "logs") | Out-Null
# ให้ cmd เป็นคนต่อท้าย log เพื่อไม่ให้ PowerShell แปลง encoding เป็น UTF-16 (แบบเดียวกับ daily-refresh.ps1)
cmd /c "node --env-file-if-exists=.env.local scripts\refresh-watch.mjs >> logs\refresh-watch.log 2>&1"
exit $LASTEXITCODE
