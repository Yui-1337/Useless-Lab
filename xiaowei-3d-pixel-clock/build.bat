@echo off
setlocal
echo ========================================================
echo   Building Xiaowei 3D Pixel Alarm Clock (Zero-Dep)
echo ========================================================
set "REPO_ROOT=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ErrorActionPreference='Stop'; $root=$env:REPO_ROOT.TrimEnd('\'); $csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'; if(-not (Test-Path $csc)){$csc=Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'}; $dist=Join-Path $root 'dist'; New-Item -ItemType Directory -Force -Path $dist|Out-Null; $ico=Join-Path $root 'assets\icon.ico'; if(-not (Test-Path $ico)){$ig=Join-Path $dist 'IconGen.exe'; & $csc /nologo /optimize+ /out:$ig /r:System.Drawing.dll (Join-Path $root 'src\IconGen.cs'); & $ig $ico; Remove-Item -Force $ig -ErrorAction SilentlyContinue}; $outName=[char]0x5C0F+[char]0x552F+[char]0x50CF+[char]0x7D20+[char]0x95F9+[char]0x949F+'.exe'; $outExe=Join-Path $dist $outName; & $csc /nologo /target:winexe /optimize+ /win32icon:$ico /out:$outExe /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll (Join-Path $root 'src\PixelAlarmClock.cs'); if($LASTEXITCODE -ne 0){exit $LASTEXITCODE}; Write-Host ('[SUCCESS] Built -> ' + $outExe) -ForegroundColor Green"
if errorlevel 1 (
    echo [ERROR] Build failed.
    if not "%~1"=="--no-pause" pause
    exit /b 1
)
if not "%~1"=="--no-pause" pause
