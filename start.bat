@echo off
title BharatBooks - Starting...
color 0A
cls

echo.
echo  ============================================================
echo    BharatBooks - Complete Indian Accounting Software
echo    GST + Income Tax + TDS + Bank Statement Analysis
echo  ============================================================
echo.

:: ── Step 1: Kill any old processes on ports 5000 and 5173 ─────────────────
echo  [1/4] Clearing old processes...
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":5000 "') do (
  taskkill /F /PID %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":5173 "') do (
  taskkill /F /PID %%a >nul 2>&1
)
timeout /t 1 /nobreak >nul

:: ── Step 2: Start backend API server ──────────────────────────────────────
echo  [2/4] Starting backend server on port 5000...
start "BharatBooks-Server" /MIN cmd /c "cd /d "%~dp0server" && node --no-deprecation index.js"
timeout /t 3 /nobreak >nul

:: ── Step 3: Start Vite frontend (background window) ───────────────────────
echo  [3/4] Starting frontend (Vite) on port 5173...
start "BharatBooks-Client" /MIN cmd /c "cd /d "%~dp0" && npm run client"

:: ── Step 4: Wait until Vite is ready before opening browser ───────────────
echo  [4/4] Waiting for frontend to be ready...
:waitloop
timeout /t 2 /nobreak >nul
curl -s --max-time 2 http://localhost:5173 >nul 2>&1
if errorlevel 1 goto waitloop

echo.
echo  ============================================================
echo    BharatBooks is READY!
echo    URL: http://localhost:5173
echo    Login: admin / admin123
echo  ============================================================
echo.

:: Open in default browser
start "" "http://localhost:5173"

echo  Both server windows are minimized in the taskbar.
echo  Close this window to STOP BharatBooks.
echo.
pause

:: ── Cleanup on exit ────────────────────────────────────────────────────────
echo.
echo  Stopping BharatBooks...
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":5000 "') do (
  taskkill /F /PID %%a >nul 2>&1
)
for /f "tokens=5" %%a in ('netstat -aon 2^>nul ^| findstr ":5173 "') do (
  taskkill /F /PID %%a >nul 2>&1
)
echo  Stopped. Goodbye!
timeout /t 2 /nobreak >nul
