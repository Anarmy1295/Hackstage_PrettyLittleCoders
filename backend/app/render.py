# [Owner: Claudia]
"""Aftermovie renderer: HYPE moments + stacked 360° video -> one 9:16 clip.

FFmpeg runs with backend/ as its working directory, so every path in a filter is relative.
That avoids escaping "C:" inside filter strings on Windows.
"""
import math
import os
import re
import shutil
import subprocess
from collections.abc import Callable
from pathlib import Path

import imageio_ffmpeg

BACKEND = Path(__file__).resolve().parent.parent
MEDIA = BACKEND / "media"
WORK = BACKEND / "work"
FFMPEG = os.environ.get("FFMPEG") or shutil.which("ffmpeg") or imageio_ffmpeg.get_ffmpeg_exe()

TILES = {"stage": 0, "golden": 1, "crane": 2}
# tan(h/2) / tan(v/2) = 1080/1920, so the 9:16 frame is not stretched
H_FOV, V_FOV = 68, 100
MAX_CLIPS = 6  # keeps the clip under a minute and the wait short


class RenderError(RuntimeError):
    pass


def ffmpeg(*args: str) -> str:
    """Runs FFmpeg and returns its log. Raises RenderError with the last lines on failure."""
    command = [FFMPEG, "-hide_banner", "-nostdin", "-y", *args]
    try:
        result = subprocess.run(command, cwd=BACKEND, capture_output=True, text=True, encoding="utf-8", errors="replace")
    except FileNotFoundError as error:
        raise RenderError("FFmpeg is not installed (or set the FFMPEG environment variable)") from error
    if result.returncode != 0:
        raise RenderError("FFmpeg failed: " + " | ".join(result.stderr.strip().splitlines()[-3:]))
    return result.stderr


def duration_of(path: Path) -> float:
    log = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path)], capture_output=True, text=True, errors="replace").stderr
    match = re.search(r"Duration: (\d+):(\d+):([\d.]+)", log)
    if not match:
        raise RenderError(f"Cannot read the duration of {path.name}")
    hours, minutes, seconds = match.groups()
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


def segment_filter(tile: int, yaw: float, pitch: float, mix: float, title_file: str) -> str:
    """Crops one camera, looks at {yaw, pitch}, adds the watermark and mixes the stems.

    v360 uses the same signs as the player: yaw + = right, pitch + = up (checked 2026-12-12).
    """
    stage, crowd = math.cos(mix * math.pi / 2), math.sin(mix * math.pi / 2)
    return (
        f"[0:v]crop=iw:ih/3:0:{tile}*ih/3,"
        f"v360=input=e:output=flat:yaw={yaw:.2f}:pitch={pitch:.2f}:h_fov={H_FOV}:v_fov={V_FOV}:w=1080:h=1920,"
        "drawtext=fontfile=fonts/Orbitron-Bold.ttf:text=SONA:fontsize=56:fontcolor=0xFAFBFD@0.85:x=w-tw-48:y=h-th-72,"
        f"drawtext=fontfile=fonts/BebasNeue-Regular.ttf:expansion=none:textfile={title_file}:fontsize=44:fontcolor=0x21FAFF@0.9:x=48:y=h-th-72,"
        "setsar=1,format=yuv420p[v];"
        f"[1:a]volume={stage:.3f}[s];[2:a]volume={crowd:.3f}[c];"
        "[s][c]amix=inputs=2:normalize=0:duration=longest,alimiter=limit=0.95[a]"
    )


def pick_moments(moments: list[dict], clip_sec: int) -> list[dict]:
    """Fans press HYPE a lot: skip near-duplicates, then keep at most MAX_CLIPS across the show."""
    chosen: list[dict] = []
    last: dict[str, float] = {}
    for moment in sorted(moments, key=lambda m: m["t"]):
        camera = moment["cameraId"]
        if camera in last and moment["t"] - last[camera] < clip_sec:
            continue  # the same camera would show the same seconds again
        last[camera] = moment["t"]
        chosen.append(moment)
    if len(chosen) <= MAX_CLIPS:
        return chosen
    return [chosen[round(i * (len(chosen) - 1) / (MAX_CLIPS - 1))] for i in range(MAX_CLIPS)]


def render(
    job_id: str,
    media_id: str,
    title: str,
    moments: list[dict],
    clip_sec: int,
    mix: float,
    on_progress: Callable[[float], None],
) -> Path:
    """Returns the finished file in media/out/."""
    source = MEDIA / media_id
    video, stage, crowd = (source / name for name in ("cams_full.mp4", "stage.m4a", "crowd.m4a"))
    for path in (video, stage, crowd):
        if not path.exists():
            raise RenderError(f"Missing media file: {media_id}/{path.name}")

    work = WORK / job_id
    work.mkdir(parents=True)
    try:
        (work / "title.txt").write_text(title, encoding="utf-8")
        latest_start = max(0.0, duration_of(video) - clip_sec)
        moments = pick_moments(moments, clip_sec)

        for i, moment in enumerate(moments):
            # The HYPE press is in the middle of its clip
            start = f"{min(max(0.0, moment['t'] - clip_sec / 2), latest_start):.2f}"
            graph = segment_filter(TILES[moment["cameraId"]], moment["yaw"], moment["pitch"], mix, f"work/{job_id}/title.txt")
            inputs = [arg for path in (video, stage, crowd) for arg in ("-ss", start, "-t", str(clip_sec), "-i", str(path))]
            ffmpeg(
                *inputs, "-filter_complex", graph, "-map", "[v]", "-map", "[a]",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-r", "30",
                "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-ac", "2", "-t", str(clip_sec),
                str(work / f"seg_{i}.mp4"),
            )
            on_progress((i + 1) / (len(moments) + 1))

        (work / "list.txt").write_text("".join(f"file seg_{i}.mp4\n" for i in range(len(moments))), encoding="utf-8")
        output = MEDIA / "out" / f"aft_{job_id}.mp4"
        output.parent.mkdir(parents=True, exist_ok=True)
        ffmpeg("-f", "concat", "-safe", "0", "-i", str(work / "list.txt"), "-c", "copy", "-movflags", "+faststart", str(output))
        return output
    finally:
        shutil.rmtree(work, ignore_errors=True)
