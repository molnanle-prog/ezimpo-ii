@echo off
title EzImpo Dependency Installer (Robust v8)

:: --- ADDED: Change directory to the script's location to prevent path issues. ---
pushd "%~dp0"

color 0F
echo =================================================================
echo.
echo   Installing all required packages for EzImpo development...
echo.
echo   (This may take a few minutes. All output will be saved to
echo    'npm_install_log.txt' in this directory)
echo.
echo =================================================================
echo.

:: --- MODIFIED: Use 'call' and redirect output to a log file. ---
call npm install > npm_install_log.txt 2>&1

if %errorlevel% neq 0 (
    color 0C
    echo.
    echo [ERROR] Installation failed. A log file has been created.
    echo.
    echo Please review 'npm_install_log.txt' for the specific error.
    echo The log file will be opened automatically for you.
    echo.
    start "" notepad.exe "npm_install_log.txt"
) else (
    color 0A
    echo.
    echo =================================================================
    echo.
    echo   All packages installed successfully!
    echo.
    echo   You can now run 'build_engine.bat' and then 'start_dev.bat'.
    echo.
    echo =================================================================
    
    :: --- ADDED: Clean up the log file on success. ---
    if exist "npm_install_log.txt" (
      del "npm_install_log.txt"
    )
)

echo.
echo Script finished. Press any key to close this window.

:: --- MODIFIED: 'pause' is already here and should now work correctly. ---
pause

:: --- ADDED: Restore original directory. ---
popd
