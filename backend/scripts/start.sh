#!/usr/bin/env bash
# [Owner: Claudia] Starts the Aftermovie renderer and connects the phone or emulator to it.
# Usage: bash backend/scripts/start.sh   (stop with Ctrl+C; run again after reconnecting the phone)
cd "$(dirname "$0")/.."
if [ ! -d .venv ]; then
  python -m venv .venv && .venv/Scripts/python.exe -m pip install -r requirements.txt || exit 1
fi
source "scripts/common.sh"
[ -f "media/$DEFAULT_ID/cams_full.mp4" ] || echo "No concert media yet: run scripts/make_test_media.sh first"

ADB="$(command -v adb || echo "$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe")"
"$ADB" reverse tcp:8000 tcp:8000 || echo "No phone or emulator connected: connect it and run this again"
exec "$PYTHON" -m uvicorn app.main:app --port 8000
