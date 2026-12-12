#!/usr/bin/env bash
# [Owner: Claudia] Starts the Aftermovie renderer and keeps the phone or emulator connected to it.
# Usage: double-click "Start Aftermovie.bat", or: bash backend/scripts/start.sh   (Ctrl+C stops it)
cd "$(dirname "$0")/.."
if [ ! -d .venv ]; then
  python -m venv .venv && .venv/Scripts/python.exe -m pip install -r requirements.txt || exit 1
fi
source "scripts/common.sh"
[ -f "media/$DEFAULT_ID/cams_full.mp4" ] || echo "No concert media yet: run scripts/make_demo_concert.py first"

ADB="$(command -v adb || echo "$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe")"

# The USB link is lost whenever the phone or emulator restarts, so renew it all the time
keep_connected() {
  local before="" now serial
  while true; do
    now=$("$ADB" devices 2>/dev/null | tr -d '\r' | awk '$2 == "device" { print $1 }' || true)
    for serial in $now; do "$ADB" -s "$serial" reverse tcp:8000 tcp:8000 >/dev/null 2>&1 || true; done
    if [ "$now" != "$before" ]; then
      [ -n "$now" ] && echo ">> Connected:" $now || echo ">> Waiting for a phone or emulator..."
      before="$now"
    fi
    sleep 4
  done
}

if curl -sf -m 2 http://localhost:8000/api/v1/health >/dev/null; then
  echo "The renderer is already running. This window keeps the phone connected."
  keep_connected
fi
keep_connected &
trap 'kill %1 2>/dev/null' EXIT
echo "Keep this window open while you use the app."
"$PYTHON" -m uvicorn app.main:app --port 8000 --no-access-log
