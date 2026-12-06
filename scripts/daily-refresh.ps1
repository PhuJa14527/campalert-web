# รีเฟรชข้อมูล CAMPHUB วันละครั้ง แล้ว push ขึ้น GitHub เพื่อให้ Vercel deploy
# ใช้กับ Windows Task Scheduler (ตั้งเวลาด้วย scripts/setup-daily-task.ps1)
#
# ทำไมต้องมี: ข้อมูลบนเว็บเป็นไฟล์ data/camps.json ที่ถูกฝังตอน build
# ถ้าไม่ build ใหม่ หน้าเว็บก็ยังเป็นข้อมูลรอบเดิม
#
# ทำไมต้องรันในเครื่อง ไม่ใช่ GitHub Actions:
# CAMPHUB ใช้ Cloudflare แล้วตอบ 403 "Just a moment..." กับ IP ของดาต้าเซ็นเตอร์
# ทดสอบจาก GitHub Actions แล้วได้ 403 ทุก user agent และจาก Vercel function ก็ได้ 403
# มีแต่เน็ตบ้าน (IP ของผู้ใช้จริง) ที่เข้าได้ จึงต้องดึงจากเครื่องนี้

$ErrorActionPreference = "Continue"
$ProjectDir = Split-Path -Parent $PSScriptRoot
Set-Location $ProjectDir

$LogFile = Join-Path $ProjectDir "logs\refresh.log"
New-Item -ItemType Directory -Force -Path (Join-Path $ProjectDir "logs") | Out-Null

function Write-RefreshLog($message) {
  "[$(Get-Date -Format 'yyyy-MM-dd HH:mm')] $message" |
    Out-File -Append -Encoding utf8 $LogFile
}

Write-RefreshLog "เริ่มดึงข้อมูล CAMPHUB"
# ให้ cmd เป็นคนต่อท้าย log เพื่อไม่ให้ PowerShell แปลง encoding ของ output เป็น UTF-16
cmd /c "node scripts\fetch-camphub.mjs >> logs\refresh.log 2>&1"
$fetchCode = $LASTEXITCODE

if ($fetchCode -eq 2) {
  # exit 2 = ตัวกันข้อมูลแย่ทับของดีทำงาน ไฟล์เดิมยังอยู่ครบ ไม่ต้องทำอะไรต่อ
  Write-RefreshLog "รอบนี้ได้ค่ายน้อยผิดปกติ ตัวกันข้อมูลเสียทำงาน จึงข้ามรอบนี้"
  exit 0
}
if ($fetchCode -ne 0) {
  Write-RefreshLog "ดึงข้อมูลไม่สำเร็จ (exit $fetchCode) หยุดแค่นี้ ไม่ push"
  exit 1
}

# commit เฉพาะไฟล์ข้อมูล ไม่แตะไฟล์อื่นที่อาจแก้ค้างไว้
git add data/camps.json *> $null
git diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
  Write-RefreshLog "ข้อมูลเท่าเดิม ไม่มีอะไรต้อง push"
  exit 0
}

$today = Get-Date -Format "yyyy-MM-dd"
$commitOut = git -c user.name="CampAlert" -c user.email="campalert@local" commit -m "รีเฟรชข้อมูล CAMPHUB $today" 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-RefreshLog "commit ไม่สำเร็จ หยุดแค่นี้"
  Write-RefreshLog ($commitOut | Out-String)
  exit 1
}

# ถ้าระหว่างนั้นมี commit ใหม่บน GitHub ให้ rebase ต่อท้ายก่อน push
$pullOut = git pull --rebase origin master 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-RefreshLog "pull --rebase ไม่สำเร็จ (อาจมีไฟล์แก้อื่นค้างอยู่) ต้องแก้ด้วยมือ"
  Write-RefreshLog ($pullOut | Out-String)
  exit 1
}

# master บน GitHub มีกฎว่าต้องแก้ผ่าน pull request เท่านั้น push ตรงจะโดนปฏิเสธ
# จึง push ขึ้น branch data-refresh แล้วให้ gh เปิด PR และ merge ให้เอง
# ใช้ --merge (ไม่ใช่ squash) เพื่อให้ commit ในเครื่องอยู่ในประวัติของ master ด้วย รอบหน้า pull จะไม่ชนกัน
$branch = "data-refresh"
$pushOut = git push --force origin "HEAD:refs/heads/$branch" 2>&1
if ($LASTEXITCODE -ne 0) {
  Write-RefreshLog "push ขึ้น branch $branch ไม่สำเร็จ"
  Write-RefreshLog ($pushOut | Out-String)
  exit 1
}

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
  Write-RefreshLog "ไม่พบ gh (GitHub CLI) จึงเปิด PR ให้ไม่ได้ ข้อมูลอยู่ที่ branch $branch"
  exit 1
}

# ถ้ามี PR ของ branch นี้เปิดค้างอยู่แล้ว (เช่นรอบก่อน merge ไม่ผ่าน) ใช้อันเดิม
$prNumber = gh pr list --head $branch --base master --state open --json number --jq ".[0].number" 2>$null
if (-not $prNumber) {
  $createOut = gh pr create --base master --head $branch `
    --title "รีเฟรชข้อมูล CAMPHUB $today" `
    --body "อัปเดต data/camps.json อัตโนมัติจาก scripts/daily-refresh.ps1" 2>&1
  if ($LASTEXITCODE -ne 0) {
    Write-RefreshLog "เปิด PR ไม่สำเร็จ"
    Write-RefreshLog ($createOut | Out-String)
    exit 1
  }
  $prNumber = gh pr list --head $branch --base master --state open --json number --jq ".[0].number" 2>$null
}

$mergeOut = gh pr merge $prNumber --merge 2>&1
$mergeCode = $LASTEXITCODE
if ($mergeCode -eq 0) {
  Write-RefreshLog "merge PR #$prNumber แล้ว Vercel จะ build และ deploy ให้เอง"
  git pull --ff-only origin master *> $null
} else {
  Write-RefreshLog "merge PR #$prNumber ไม่สำเร็จ (exit $mergeCode) PR ยังเปิดรอไว้"
  Write-RefreshLog ($mergeOut | Out-String)
}
Write-RefreshLog "จบรอบ (merge exit $mergeCode)"
exit $mergeCode
