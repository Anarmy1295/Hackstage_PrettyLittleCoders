#!/usr/bin/env bash
# [Owner: Claudia] One 9:16 frame at a given direction, to compare with the player (2:00 checkpoint).
# Usage: scripts/v360_still.sh <seconds> <yaw> <pitch> [tile 0|1|2] [concert_id]
source "$(dirname "$0")/common.sh"
T="${1:-10}"; YAW="${2:-90}"; PITCH="${3:-0}"; TILE="${4:-0}"; ID="${5:-$DEFAULT_ID}"
ff -ss "$T" -i "media/$ID/cams_full.mp4" -frames:v 1 -update 1 \
  -vf "crop=iw:ih/3:0:$TILE*ih/3,v360=input=e:output=flat:yaw=$YAW:pitch=$PITCH:h_fov=68:v_fov=100:w=1080:h=1920" \
  "media/out/still_yaw${YAW}_pitch${PITCH}.png"
echo "media/out/still_yaw${YAW}_pitch${PITCH}.png"
