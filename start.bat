@echo off
title Website teardown
cd /d "%~dp0"
if not exist "%~dp0package.json" (
  echo This was opened from inside the zip. Close this window,
  echo open the extracted website-teardown folder, and double-click start.bat there.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get it from https://nodejs.org and run this again.
  pause
  exit /b 1
)
if not exist "node_modules\playwright" goto install
if not exist "node_modules\three" goto install
goto run
:install
echo Installing. The first time can take a few minutes...
call npm install
if not exist "node_modules\three" (
  echo The install failed. Send the message above to Claude.
  pause
  exit /b 1
)
:run
echo Opening http://localhost:4321 - keep this window open while you use it.
start "" /min cmd /c "timeout /t 3 >nul & start http://localhost:4321"
node server.js
pause
