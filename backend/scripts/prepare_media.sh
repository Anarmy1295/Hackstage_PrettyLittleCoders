#!/usr/bin/env bash
# [Owner: Claudia] Three 360° angles + master audio -> everything the player and renderer need.
# Usage: scripts/prepare_media.sh stage.mp4 golden.mp4 crane.mp4 master.wav [concert_id]
#   SKIP_DEMUCS=1 STAGE=stage.wav CROWD=crowd.wav   use ready-made stems
#   SECONDS_LONG=120                                length of the demo segment
[ $# -ge 4 ] || { sed -n '3,5p' "$0"; exit 1; }
to_abs() { (cd "$(dirname "$1")" && echo "$(pwd)/$(basename "$1")"); }
CAM_STAGE=$(to_abs "$1"); CAM_GOLDEN=$(to_abs "$2"); CAM_CRANE=$(to_abs "$3"); MASTER=$(to_abs "$4")
[ -z "${STAGE:-}" ] || STAGE=$(to_abs "$STAGE")
[ -z "${CROWD:-}" ] || CROWD=$(to_abs "$CROWD")
source "$(dirname "$0")/common.sh"
ID="${5:-$DEFAULT_ID}"; LEN="${SECONDS_LONG:-120}"
OUT="media/$ID"; WORK="work/$ID"; mkdir -p "$OUT" "$WORK"

# One video, three tiles: switching camera in the player cannot lose sync.
stack() { # tile width, tile height, crf, output
  ff -t "$LEN" -i "$CAM_STAGE" -t "$LEN" -i "$CAM_GOLDEN" -t "$LEN" -i "$CAM_CRANE" -filter_complex \
    "[0:v]scale=$1:$2,setsar=1,fps=30[a];[1:v]scale=$1:$2,setsar=1,fps=30[b];[2:v]scale=$1:$2,setsar=1,fps=30[c];[a][b][c]vstack=inputs=3:shortest=1[v]" \
    -map "[v]" -an -c:v libx264 -preset veryfast -crf "$3" -g 30 -pix_fmt yuv420p -movflags +faststart "$4"
}
echo "1/4 Stacking the cameras (full, then lite)"
stack 1920 960 22 "$OUT/cams_full.mp4"
stack 1280 640 24 "$OUT/cams_lite.mp4"

echo "2/4 Separating stage and crowd"
ff -t "$LEN" -i "$MASTER" -vn -ac 2 -ar 44100 "$WORK/master.wav"
if [ "${SKIP_DEMUCS:-0}" = 1 ]; then
  ff -i "$STAGE" -t "$LEN" -ac 2 -ar 44100 "$WORK/stage.wav"
  ff -i "$CROWD" -t "$LEN" -ac 2 -ar 44100 "$WORK/crowd.wav"
else
  "$PYTHON" -m demucs -n htdemucs -d cpu -o "$WORK/stems" "$WORK/master.wav"
  S="$WORK/stems/htdemucs/master"
  ff -i "$S/vocals.wav" -i "$S/drums.wav" -i "$S/bass.wav" -i "$S/other.wav" \
    -filter_complex "amix=inputs=4:normalize=0" "$WORK/stage.wav"
  # Crowd = master minus the band. Nearly silent for a soundboard recording: then layer a CC0 crowd bed.
  ff -i "$WORK/master.wav" -i "$WORK/stage.wav" -filter_complex "[1]volume=-1[n];[0][n]amix=inputs=2:normalize=0" "$WORK/crowd.wav"
fi

echo "3/4 Encoding the stems"
ff -i "$WORK/stage.wav" -c:a aac -b:a 160k "$OUT/stage.m4a"
ff -i "$WORK/crowd.wav" -c:a aac -b:a 160k "$OUT/crowd.m4a"

echo "4/4 Finding the peaks for automatic HYPE"
"$PYTHON" scripts/envelope.py "$WORK/master.wav" "$OUT/peaks.json"
publish "$ID"
