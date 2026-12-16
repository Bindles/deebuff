@echo off
cd /d "%~dp0"
node -e "fetch('http://127.0.0.1:47831/state').then(r=>r.json()).then(s=>process.exit(Array.isArray(s.items)?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 (
  start "Deebuff" /min node app/server.mjs
  timeout /t 1 /nobreak >nul
)
node -e "fetch('http://127.0.0.1:47830/pulse').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
if errorlevel 1 (
  start "Deebuff Projects" /min node app/projects.mjs
  timeout /t 1 /nobreak >nul
)
start "" "http://127.0.0.1:47830/"
