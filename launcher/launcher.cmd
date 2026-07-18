@echo off
rem Finance Tracker launcher — idempotent: if the server is already running,
rem just open the browser; otherwise build (first run only) and start it.
cd /d "%~dp0.."

curl -s -o nul --max-time 2 http://localhost:5177/api/health
if %errorlevel%==0 goto open

if not exist node_modules call npm install
if not exist dist call npm run build

start "Finance Tracker Server" /min cmd /c "node --import tsx server/index.ts"

set tries=0
:wait
set /a tries+=1
if %tries% gtr 60 goto open
timeout /t 1 /nobreak >nul
curl -s -o nul --max-time 2 http://localhost:5177/api/health
if not %errorlevel%==0 goto wait

:open
start "" http://localhost:5177
