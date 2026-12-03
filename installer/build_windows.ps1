# Builds the Windows installer by hand (the release workflow runs the same steps).
# Needs: Python 3.12 (python.org), Node.js 22, Inno Setup 6 (iscc on PATH or in its default folder).
# Run from the repository root:  powershell -ExecutionPolicy Bypass -File installer\build_windows.ps1 -Version 1.0.0
param([string]$Version = "1.0.0")
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)

Write-Host "1/4 Building the page"
Push-Location frontend
npm ci
npm run generate
Pop-Location

Write-Host "2/4 Installing the backend and PyInstaller"
if (-not (Test-Path .venv-build)) { python -m venv .venv-build }
.\.venv-build\Scripts\python.exe -m pip install --upgrade pip
.\.venv-build\Scripts\python.exe -m pip install -r requirements.txt pyinstaller

Write-Host "3/4 Bundling Python and the game"
.\.venv-build\Scripts\pyinstaller.exe --noconfirm --clean --distpath build\dist --workpath build\work installer\trial_of_twenty.spec

Write-Host "4/4 Making the installer"
$iscc = (Get-Command iscc -ErrorAction SilentlyContinue).Source
if (-not $iscc) { $iscc = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" }
& $iscc "/DAppVersion=$Version" installer\windows.iss
Write-Host "Done: build\installer\TrialOfTwenty-Setup-$Version.exe"
