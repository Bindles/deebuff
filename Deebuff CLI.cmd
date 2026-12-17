@echo off
powershell.exe -NoProfile -File "%~dp0app\deck\start.ps1" -Cli
if errorlevel 1 pause
