#!/usr/bin/env bash
# [Owner: Claudia] Synthetic media with the real file layout, to test sync and rendering today.
# Usage: scripts/make_test_media.sh [concert_id]
source "$(dirname "$0")/common.sh"
ID="${1:-$DEFAULT_ID}"; OUT="media/$ID"; WORK="work/$ID"; LEN=120
mkdir -p "$OUT" "$WORK"

stack() { # tile size, output
  ff -f lavfi -i "testsrc2=size=$1:rate=30" -t $LEN -filter_complex \
    "split=3[a][b][c];[b]hue=h=120[b2];[c]hue=h=240[c2];[a][b2][c2]vstack=inputs=3[v]" \
    -map "[v]" -c:v libx264 -preset veryfast -crf 24 -g 30 -pix_fmt yuv420p -movflags +faststart "$2"
}
stack 1920x960 "$OUT/cams_full.mp4"
stack 1280x640 "$OUT/cams_lite.mp4"
# Stage: a beep every second, so A/V drift is audible. Crowd: noise that swells at 0:20, 0:52 and 1:28.
ff -f lavfi -i "aevalsrc='0.4*sin(2*PI*440*t)*lt(mod(t,1),0.1)':s=44100" -t $LEN -ac 2 "$WORK/stage.wav"
ff -f lavfi -i "anoisesrc=color=pink:r=44100:a=0.5" -t $LEN -ac 2 \
  -af "volume='0.2+0.8*(between(t,20,23)+between(t,52,55)+between(t,88,91))':eval=frame" "$WORK/crowd.wav"
ff -i "$WORK/stage.wav" -i "$WORK/crowd.wav" -filter_complex "amix=inputs=2:normalize=0" "$WORK/master.wav"
ff -i "$WORK/stage.wav" -c:a aac -b:a 160k "$OUT/stage.m4a"
ff -i "$WORK/crowd.wav" -c:a aac -b:a 160k "$OUT/crowd.m4a"
"$PYTHON" scripts/envelope.py "$WORK/master.wav" "$OUT/peaks.json"
publish "$ID"
