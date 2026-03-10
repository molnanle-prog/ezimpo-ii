
@echo off
title EzImpo Native Engine Builder
color 0E

:: Move to script directory
cd /d "%~dp0"

echo ==========================================
echo   EzImpo Engine Builder
echo ==========================================
echo.

:: 1. Check .NET SDK
echo [1/4] Checking .NET SDK...
where dotnet >nul 2>nul
if %errorlevel% neq 0 goto ERR_DOTNET

dotnet --version
echo SDK found.
echo.

:: 2. Check Project File
echo [2/4] Checking Project File...
if not exist "native-engine\EzImpoEngine.csproj" goto ERR_PROJECT

:: 3. Prepare Output Directory
echo [3/4] Preparing Output Directory...
if not exist "electron\bin" mkdir "electron\bin"
if exist "electron\bin\EzImpoEngine.exe" del /F /Q "electron\bin\EzImpoEngine.exe"

:: 4. Build
echo [4/4] Building C# Engine...
dotnet publish "native-engine\EzImpoEngine.csproj" -c Release -r win-x64 -o "electron\bin" /p:SelfContained=true

if %errorlevel% neq 0 goto ERR_BUILD
if not exist "electron\bin\EzImpoEngine.exe" goto ERR_MISSING

echo.
echo ==========================================
echo   [SUCCESS] Engine Built Successfully!
echo ==========================================
echo.
echo Press any key to close...
pause
exit /b 0

:ERR_DOTNET
color 0C
echo.
echo [ERROR] 'dotnet' command not found.
echo Please install .NET 8 SDK and restart your computer.
echo https://dotnet.microsoft.com/download/dotnet/8.0
echo.
pause
exit /b 1

:ERR_PROJECT
color 0C
echo.
echo [ERROR] 'native-engine\EzImpoEngine.csproj' not found.
echo Please make sure you renamed 'EzImpoEngine.txt' to 'EzImpoEngine.csproj'.
echo.
pause
exit /b 1

:ERR_BUILD
color 0C
echo.
echo [ERROR] Build command failed.
echo Check the error messages above.
echo.
pause
exit /b 1

:ERR_MISSING
color 0C
echo.
echo [ERROR] Build finished but 'EzImpoEngine.exe' is missing.
echo Antivirus might have deleted it.
echo.
pause
exit /b 1
