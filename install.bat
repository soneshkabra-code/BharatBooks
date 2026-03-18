@echo off
title BharatBooks - Setup
color 0A
cls

echo.
echo  ============================================================
echo    BharatBooks - Setup Wizard
echo    This will install all dependencies and create a Desktop
echo    shortcut so you can launch BharatBooks with one click.
echo  ============================================================
echo.

:: ── Step 1: Check Node.js ────────────────────────────────────────────────
echo  [1/5] Checking Node.js...
node --version >nul 2>&1
if errorlevel 1 (
    echo  Node.js not found. Installing via winget...
    winget install -e --id OpenJS.NodeJS.LTS --silent --accept-source-agreements --accept-package-agreements
    if errorlevel 1 (
        echo.
        echo  ERROR: Automatic install failed.
        echo  Please download Node.js manually from: https://nodejs.org
        echo  Then run this setup again.
        echo.
        pause
        exit /b 1
    )
    echo  Node.js installed successfully!
    echo  Please CLOSE this window and run Setup.vbs again.
    pause
    exit /b 0
)

for /f "tokens=*" %%v in ('node --version 2^>nul') do set NODE_VER=%%v
echo  Node.js %NODE_VER% found. OK

:: ── Step 2: Install root dependencies ───────────────────────────────────
echo  [2/5] Installing root dependencies...
cd /d "%~dp0"
call npm install --silent
if errorlevel 1 (
    echo  ERROR: npm install failed at root. Check your internet connection.
    pause
    exit /b 1
)

:: ── Step 3: Install server dependencies ─────────────────────────────────
echo  [3/5] Installing server dependencies...
cd /d "%~dp0server"
call npm install --silent
if errorlevel 1 (
    echo  ERROR: npm install failed in server/.
    pause
    exit /b 1
)

:: ── Step 4: Install and build frontend ──────────────────────────────────
echo  [4/5] Installing and building frontend...
cd /d "%~dp0client"
call npm install --silent
call npm run build
if errorlevel 1 (
    echo  ERROR: Frontend build failed.
    pause
    exit /b 1
)

:: ── Step 5: Create Desktop shortcut ─────────────────────────────────────
echo  [5/5] Creating Desktop shortcut...
cd /d "%~dp0"

set "SHORTCUT=%userprofile%\Desktop\BharatBooks.lnk"
set "TARGET=%~dp0start.bat"
set "WORKDIR=%~dp0"
set "DESC=BharatBooks - Indian Accounting Software"

powershell -NoProfile -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$s = $ws.CreateShortcut('%SHORTCUT%');" ^
  "$s.TargetPath = '%TARGET%';" ^
  "$s.WorkingDirectory = '%WORKDIR%';" ^
  "$s.Description = '%DESC%';" ^
  "$s.Save()"

echo.
echo  ============================================================
echo    Setup Complete!
echo.
echo    A shortcut 'BharatBooks' has been added to your Desktop.
echo    Double-click it to launch the software anytime.
echo.
echo    Login: admin / admin123
echo  ============================================================
echo.
pause
