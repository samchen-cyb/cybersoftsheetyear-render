@echo off
chcp 65001 >nul
REM 不透過 IIS、直接啟動（Windows 10/11、筆電備案或彩排用）。需要安裝 .NET 10 ASP.NET Core Runtime。
REM 預設埠 5000（appsettings.json 的 Urls）。關掉這個視窗服務就會停止。
cd /d "%~dp0.."
set ASPNETCORE_ENVIRONMENT=Production
echo 喜氣羊羊經貿牧場啟動中：http://本機IP:5000/host
dotnet YearEndRanch.dll
pause
