#Requires -RunAsAdministrator
<#
  喜氣羊羊經貿牧場 IIS 一鍵設定
  用法（以系統管理員身分開 PowerShell，切到 deploy 資料夾）：
    .\setup-iis.ps1                       # 建立網站，Port 8080
    .\setup-iis.ps1 -Port 80              # 改用 Port 80
    .\setup-iis.ps1 -SiteName YearEnd -Port 8080
  做的事：建立應用程式集區（不使用 Managed Code、永不閒置回收、單一處理序）、
          建立網站、開放 App_Data 寫入權限、開防火牆。
#>
param(
    [string]$SiteName = "YearEndRanch",
    [int]$Port = 8080,
    [string]$PhysicalPath = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
)

$ErrorActionPreference = "Stop"
Import-Module WebAdministration

# 1. 檢查 ASP.NET Core Hosting Bundle
$ancm = Join-Path $env:ProgramFiles "IIS\Asp.Net Core Module\V2\aspnetcorev2.dll"
if (-not (Test-Path $ancm)) {
    Write-Warning "找不到 ASP.NET Core Module V2。請先安裝「ASP.NET Core 10.0 Runtime - Windows Hosting Bundle」，裝完後執行 iisreset，再重跑這個腳本。"
    exit 1
}
$runtimes = & dotnet --list-runtimes 2>$null
if (-not ($runtimes -match "Microsoft.AspNetCore.App 10\.")) {
    Write-Warning "沒有偵測到 Microsoft.AspNetCore.App 10.x 執行階段，請安裝 .NET 10 Hosting Bundle。"
    exit 1
}

# 2. 應用程式集區
$pool = $SiteName
if (-not (Test-Path "IIS:\AppPools\$pool")) { New-WebAppPool -Name $pool | Out-Null }
$poolPath = "IIS:\AppPools\$pool"
Set-ItemProperty $poolPath -Name managedRuntimeVersion -Value ""
Set-ItemProperty $poolPath -Name startMode -Value "AlwaysRunning"
Set-ItemProperty $poolPath -Name processModel.idleTimeout -Value ([TimeSpan]::Zero)
Set-ItemProperty $poolPath -Name processModel.maxProcesses -Value 1          # 遊戲狀態在記憶體，只能有一個處理序
Set-ItemProperty $poolPath -Name recycling.periodicRestart.time -Value ([TimeSpan]::Zero)
Set-ItemProperty $poolPath -Name recycling.disallowOverlappingRotation -Value $true

# 3. App_Data 寫入權限
$data = Join-Path $PhysicalPath "App_Data"
New-Item -ItemType Directory -Force -Path $data | Out-Null
& icacls $data /grant "IIS AppPool\$($pool):(OI)(CI)M" | Out-Null

# 4. 網站
if (-not (Test-Path "IIS:\Sites\$SiteName")) {
    New-Website -Name $SiteName -PhysicalPath $PhysicalPath -Port $Port -ApplicationPool $pool | Out-Null
} else {
    Set-ItemProperty "IIS:\Sites\$SiteName" -Name physicalPath -Value $PhysicalPath
    Set-ItemProperty "IIS:\Sites\$SiteName" -Name applicationPool -Value $pool
}

# 5. 防火牆
$rule = "YearEndGame HTTP $Port"
if (-not (Get-NetFirewallRule -DisplayName $rule -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -DisplayName $rule -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow | Out-Null
}

# 6. WebSocket 功能提醒
try {
    $ws = Get-WindowsFeature Web-WebSockets -ErrorAction Stop
    if (-not $ws.Installed) { Write-Warning "IIS 的 WebSocket 通訊協定尚未安裝，建議執行：Install-WindowsFeature Web-WebSockets（沒裝也能跑，但會改用較吃資源的 Long Polling）" }
} catch {
    Write-Host "（無法自動檢查 WebSocket 功能，請到「開啟或關閉 Windows 功能」確認已勾選 IIS > WebSocket 通訊協定）"
}

Restart-WebAppPool -Name $pool
Start-Website -Name $SiteName -ErrorAction SilentlyContinue

$ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" } | Select-Object -First 1).IPAddress
Write-Host ""
Write-Host "完成！" -ForegroundColor Green
Write-Host "  玩家頁：  http://$($ip):$Port/play"
Write-Host "  大螢幕：  http://$($ip):$Port/host"
Write-Host "  後台：    http://$($ip):$Port/admin   （PIN 在 appsettings.json 的 Game:AdminPin）"
