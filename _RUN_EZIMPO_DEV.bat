@echo off
title EzImpo Dev Launcher (Stable v2)
pushd "%~dp0"

echo [1/4] Cleaning up old processes...
:: Kill any process using port 5173 safely
for /f "tokens=5" %%a in ('netstat -ano ^| findstr :5173') do (
    if NOT "%%a" == "" taskkill /F /PID %%a /T >nul 2>&1
)
taskkill /F /IM node.exe /T >nul 2>&1
taskkill /F /IM electron.exe /T >nul 2>&1

echo.
echo [2/4] Starting Vite Server (Frontend)...
:: Start Vite in a separate window so the user can see its output if needed
start "EzImpo-Vite-Server" cmd /c "npm run dev"

echo.
echo [3/4] Waiting for Vite Server to be ready...
echo (This may take 10-20 seconds on first run)
echo.

:: Use npx wait-on to wait for the port to be ready
call npx wait-on http://127.0.0.1:5173 --timeout 60000

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] Vite server failed to start within 60 seconds.
    echo Please check the other window for errors.
    pause
    exit /b 1
)

echo.
echo [4/4] Starting Electron Application...
set ELECTRON_RUN_AS_NODE=
start "EzImpo-Electron" .\node_modules\electron\dist\electron.exe . --dev

echo.
echo ==========================================
echo   EzImpo Development Mode is Running!
echo ==========================================
echo.
echo * Tip: If you see a black screen, wait a few seconds.
echo * Tip: Press F12 in the app to open DevTools.
echo.

pause
popd
