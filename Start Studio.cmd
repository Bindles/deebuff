@echo off
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:47829/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 (
  start "Deebuff Studio" /min node app/studio/server.mjs
  timeout /t 1 /nobreak >nul
)
start "" "http://127.0.0.1:47829/"
