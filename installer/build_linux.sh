#!/usr/bin/env bash
# Builds the Linux AppImage by hand (the release workflow runs the same steps).
# Needs: Python 3.12, Node.js 22, and internet access to download appimagetool.
# Run from the repository root:  bash installer/build_linux.sh 1.0.0
set -euo pipefail
VERSION="${1:-1.0.0}"
cd "$(dirname "$0")/.."

echo "1/4 Building the page"
(cd frontend && npm ci && npm run generate)

echo "2/4 Installing the backend and PyInstaller"
[ -d .venv-build ] || python3.12 -m venv .venv-build
.venv-build/bin/python -m pip install --upgrade pip
.venv-build/bin/python -m pip install -r requirements.txt pyinstaller

echo "3/4 Bundling Python and the game"
.venv-build/bin/pyinstaller --noconfirm --clean --distpath build/dist --workpath build/work installer/trial_of_twenty.spec

echo "4/4 Making the AppImage"
APPDIR=build/TrialOfTwenty.AppDir
rm -rf "$APPDIR"
mkdir -p "$APPDIR/usr/lib/trial-of-twenty" "$APPDIR/usr/share/icons/hicolor/512x512/apps" "$APPDIR/usr/share/applications"
cp -r build/dist/TrialOfTwenty/. "$APPDIR/usr/lib/trial-of-twenty/"
install -m 755 installer/AppRun "$APPDIR/AppRun"
cp installer/trial-of-twenty.desktop "$APPDIR/trial-of-twenty.desktop"
cp installer/trial-of-twenty.desktop "$APPDIR/usr/share/applications/"
cp installer/icon.png "$APPDIR/trial-of-twenty.png"
cp installer/icon.png "$APPDIR/usr/share/icons/hicolor/512x512/apps/trial-of-twenty.png"

TOOL=build/appimagetool-x86_64.AppImage
if [ ! -x "$TOOL" ]; then
  curl -fsSL -o "$TOOL" https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage
  chmod +x "$TOOL"
fi
mkdir -p build/installer
ARCH=x86_64 APPIMAGE_EXTRACT_AND_RUN=1 "$TOOL" "$APPDIR" "build/installer/TrialOfTwenty-$VERSION-x86_64.AppImage"
echo "Done: build/installer/TrialOfTwenty-$VERSION-x86_64.AppImage"
