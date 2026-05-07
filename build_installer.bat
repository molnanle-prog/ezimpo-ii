
@echo off
setlocal enabledelayedexpansion
title EzImpo Installer Builder (Stable)
color 0F

cd /d "%~dp0"

echo.
echo ========================================================
echo   EzImpo Automatic Installer Builder (Stable)
echo ========================================================
echo.
echo [INFO] Press any key to start the build process...
echo (If this window closes immediately, there is a system path error.)
pause

:: ----------------------------------------------------------
:: 1. Environment Setup
:: ----------------------------------------------------------
echo.
echo [Step 1] Setting up environment...
set NODE_OPTIONS=--max-old-space-size=8192
echo Memory Limit set to 8GB.

:: Process Cleanup
taskkill /F /IM "EzImpo Studio.exe" >nul 2>&1
taskkill /F /IM "EzImpoEngine.exe" >nul 2>&1

:: Clean Cache
if exist "dist" rmdir /s /q "dist"
if exist "node_modules\.vite" rmdir /s /q "node_modules\.vite"

:: ----------------------------------------------------------
:: 2. Build Native Engine
:: ----------------------------------------------------------
echo.
echo [Step 2] Building Native Engine...
if not exist "build_engine.bat" goto ERR_NO_SCRIPT
call build_engine.bat
if %errorlevel% neq 0 goto ERR_ENGINE

:: ----------------------------------------------------------
:: 2.5 Build LicenseGuard (PyArmor)
:: ----------------------------------------------------------
echo.
echo [Step 2.5] Building LicenseGuard (PyArmor)...
echo --------------------------------------------------------
if not exist "LicenseGuard.py" (
    echo [WARNING] LicenseGuard.py not found. Skipping.
) else (
    call "C:\Users\CEO\AppData\Local\Packages\PythonSoftwareFoundation.Python.3.13_qbz5n2kfra8p0\LocalCache\local-packages\Python313\Scripts\pyinstaller.exe" --onedir --noupx --noconsole --name="LicenseGuard" LicenseGuard.py
    if !errorlevel! neq 0 (
        echo [ERROR] PyInstaller build failed. Try 'pip install pyinstaller'
        goto ERR_PYARMOR
    )
    echo LicenseGuard built successfully with PyInstaller.
)

:: ----------------------------------------------------------
:: 3. Build UI (Vite) via NPM
:: ----------------------------------------------------------
echo.
echo [Step 3] Building UI (Vite)...
echo --------------------------------------------------------
echo This uses 'npm run build' with 8GB memory allocation.
echo.

:: [FIX] Check for Vite binary and install dependencies if missing
if not exist "node_modules\.bin\vite.cmd" (
    echo [WARNING] 'vite' command not found in node_modules.
    echo [AUTO-FIX] Running 'npm install' to restore dependencies...
    echo This may take a few minutes...
    call npm install
    if !errorlevel! neq 0 (
        echo [ERROR] Automatic dependency installation failed.
        goto ERR_DEPS
    )
)

call npm run build
if %errorlevel% neq 0 goto ERR_VITE

:: ----------------------------------------------------------
:: 4. Obfuscate Main Process
:: ----------------------------------------------------------
echo.
echo [Step 4] Obfuscating Main Process...
echo --------------------------------------------------------
echo Processing 'electron/main.js'...
echo.

call npm run obfuscate
if %errorlevel% neq 0 goto ERR_OBFUSCATE

:: ----------------------------------------------------------
:: 5. Package Installer
:: ----------------------------------------------------------
echo.
echo [Step 5] Packaging Installer (Electron Builder)...
echo --------------------------------------------------------

call npx electron-builder --win --x64
if %errorlevel% neq 0 goto ERR_BUILDER

:: ----------------------------------------------------------
:: Success
:: ----------------------------------------------------------
color 0A
echo.
echo ========================================================
echo   [SUCCESS] Installer created successfully!
echo ========================================================
echo.
if exist "dist_installer" start "" "dist_installer"
pause
exit /b 0

:: ----------------------------------------------------------
:: Error Handlers
:: ----------------------------------------------------------
:ERR_NO_SCRIPT
color 0C
echo.
echo [ERROR] 'build_engine.bat' not found.
pause
exit /b 1

:ERR_ENGINE
color 0C
echo.
echo [ERROR] Native Engine build failed.
pause
exit /b 1

:ERR_DEPS
color 0C
echo.
echo [ERROR] Dependency installation failed.
echo Please check your internet connection or run 'npm install' manually.
echo.
pause
exit /b 1

:ERR_VITE
color 0C
echo.
echo [ERROR] UI Build (Vite) failed.
echo.
echo Possible reasons:
echo 1. Memory limit exceeded.
echo 2. Syntax error in React components.
echo 3. Check imports (e.g. 'fs' in frontend).
echo.
pause
exit /b 1

:ERR_OBFUSCATE
color 0C
echo.
echo [ERROR] Obfuscation failed!
echo Check electron/main.js for syntax errors.
echo.
pause
exit /b 1

:ERR_BUILDER
color 0C
echo.
echo [ERROR] Packaging failed.
pause
exit /b 1

:ERR_PYARMOR
color 0C
echo.
echo [ERROR] LicenseGuard PyArmor build failed.
echo Please ensure Python and PyArmor are installed (pip install pyarmor).
pause
exit /b 1
