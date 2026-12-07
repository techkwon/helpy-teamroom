# 헬피 팀룸 설치 (Windows PowerShell)
# 사용: powershell -ExecutionPolicy Bypass -File install.ps1
#       powershell -ExecutionPolicy Bypass -File install.ps1 -ConfigDir "<HelpyCode 사용자 폴더>\opencode\config\opencode"
param([string]$ConfigDir = "")
$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Src = Join-Path $Here "files"
if (-not (Test-Path (Join-Path $Src "plugins\agent-status.ts"))) {
  Write-Host "❌ files\plugins\agent-status.ts 가 없어요. zip을 통째로 푼 폴더에서 실행해 주세요."; exit 1
}

function Pick-Dest {
  if ($ConfigDir) { return $ConfigDir }
  # 헬피 안에서 실행하면 HelpyCode가 넣어 준 XDG_CONFIG_HOME 이 있다
  if ($env:XDG_CONFIG_HOME -and ($env:XDG_CONFIG_HOME -match "(?i)helpycode")) { return (Join-Path $env:XDG_CONFIG_HOME "opencode") }
  $cands = @()
  if ($env:APPDATA)      { $cands += (Join-Path $env:APPDATA "HelpyCode") }
  if ($env:LOCALAPPDATA) { $cands += (Join-Path $env:LOCALAPPDATA "HelpyCode") }
  foreach ($c in $cands) { if (Test-Path $c) { return (Join-Path $c "opencode\config\opencode") } }
  return ""
}

$Dest = Pick-Dest
if (-not $Dest) {
  Write-Host "❌ HelpyCode 설정 폴더를 못 찾았어요. HelpyCode를 한 번 켠 뒤 다시 하거나 -ConfigDir 로 직접 지정해 주세요."; exit 1
}

$Stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$Bk = Join-Path (Split-Path -Parent $Dest) "teamroom-backups\$Stamp"   # 설정 폴더 바깥
foreach ($d in @("plugins", "commands", "command", "skills")) { New-Item -ItemType Directory -Force -Path (Join-Path $Dest $d) | Out-Null }

function Backup($rel) {
  $p = Join-Path $Dest $rel
  if (Test-Path $p) {
    $to = Join-Path $Bk $rel
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $to) | Out-Null
    Copy-Item -Recurse -Force $p $to
  }
}

Backup "plugins\agent-status.ts"
Backup "plugins\avatars"
Get-ChildItem (Join-Path $Src "commands") -Filter *.md | ForEach-Object { Backup ("commands\" + $_.Name); Backup ("command\" + $_.Name) }
Get-ChildItem (Join-Path $Src "skills") -Directory | ForEach-Object { Backup ("skills\" + $_.Name) }

Copy-Item -Force (Join-Path $Src "plugins\agent-status.ts") (Join-Path $Dest "plugins\agent-status.ts")
$av = Join-Path $Dest "plugins\avatars"
if (Test-Path $av) { Remove-Item -Recurse -Force $av }
Copy-Item -Recurse -Force (Join-Path $Src "plugins\avatars") $av
Get-ChildItem (Join-Path $Src "commands") -Filter *.md | ForEach-Object {
  Copy-Item -Force $_.FullName (Join-Path $Dest "commands")
  Copy-Item -Force $_.FullName (Join-Path $Dest "command")
}
Get-ChildItem (Join-Path $Src "skills") -Directory | ForEach-Object {
  $to = Join-Path $Dest ("skills\" + $_.Name)
  if (Test-Path $to) { Remove-Item -Recurse -Force $to }
  Copy-Item -Recurse -Force $_.FullName $to
}

Write-Host "✅ 헬피 팀룸 설치 완료"
Write-Host "   설치 위치: $Dest"
if (Test-Path $Bk) { Write-Host "   예전 파일 백업: $Bk" }
Write-Host ""
Write-Host "다음 단계:"
Write-Host "  1) HelpyCode를 완전히 종료(작업 표시줄 트레이 아이콘까지 종료)한 뒤 다시 켜세요."
Write-Host "  2) 헬피 입력창에 /room  → 내장 브라우저(지구본)에 http://127.0.0.1:7788/room 이 열려요."
