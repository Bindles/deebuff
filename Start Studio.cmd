@echo off
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:47831/state').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 (
  set "DEEBUFF_SEPARATE_PROJECTS=1"
  start "Deebuff Reports" /min node app/server.mjs
  timeout /t 1 /nobreak >nul
)
node -e "fetch('http://127.0.0.1:47829/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 (
  start "Deebuff Studio" /min node app/studio/server.mjs
  timeout /t 1 /nobreak >nul
)
start "" "http://127.0.0.1:47829/"
