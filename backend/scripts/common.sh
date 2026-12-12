# [Owner: Claudia] Sourced by the other scripts. On Windows run them from Git Bash.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
[ ! -x .venv/Scripts/python.exe ] || PYTHON="${PYTHON:-.venv/Scripts/python.exe}"
PYTHON="${PYTHON:-python}"
# FFmpeg from the PATH, or the copy that requirements.txt installs
FFMPEG="${FFMPEG:-$(command -v ffmpeg || "$PYTHON" -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())' | tr -d '\r')}"
APP_MEDIA="../android/app/src/main/assets/media"
DEFAULT_ID="cnc_neon_nights_main"

ff() { "$FFMPEG" -hide_banner -loglevel error -stats -nostdin -y "$@"; }

# The backend renders from cams_full; the APK gets the lite video, the stems and the peaks.
publish() {
  local id="$1"
  mkdir -p "$APP_MEDIA/$id"
  cp "media/$id"/{cams_lite.mp4,stage.m4a,crowd.m4a,peaks.json} "$APP_MEDIA/$id/"
  echo "Done. Backend: media/$id/  App: $APP_MEDIA/$id/  (rebuild the APK to include it)"
}
