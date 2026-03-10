@echo off
title EzImpo Dev Mode (v3 - Force Rebuild)
color 0A

pushd "%~dp0"
set "ELECTRON_RUN_AS_NODE="
echo Checking for required dependencies...
echo.

IF NOT EXIST "node_modules" (
    echo [ERROR] 'node_modules' folder not found.
    echo Dependencies are not installed.
    echo.
    echo Please run 'install_dependencies.bat' first.
    echo.
    pause
    exit /b
)

echo Dependencies found.
echo.

:: --- ALWAYS BUILD ENGINE to ensure C# changes are applied ---
echo [INFO] Building Native Engine (C#)...
call build_engine.bat

IF %ERRORLEVEL% NEQ 0 (
    echo.
    echo [CRITICAL] Failed to build the native engine.
    echo Please check the output from 'build_engine.bat' for errors.
    echo.
    pause
    exit /b 1
)

echo.
echo [SUCCESS] Native engine built successfully.
echo.

echo Starting EzImpo Development Environment...
echo (Vite + Electron will start automatically)
echo.

npm run electron:dev

IF %ERRORLEVEL% NEQ 0 (
    echo.
    echo [ERROR] The development server failed to start.
    echo Please check for errors in the messages above.
    pause
    exit /b 1
)

echo.
echo Development session ended.
echo.
pause

popd