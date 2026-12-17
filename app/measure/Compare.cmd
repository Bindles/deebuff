@echo off
powershell.exe -NoProfile -STA -File "%~dp0Compare.ps1" -Window
if errorlevel 1 pause
