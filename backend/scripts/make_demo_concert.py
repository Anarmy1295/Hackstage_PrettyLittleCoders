# [Owner: Claudia]
"""Makes the computer-generated 360° demo concert: video for three cameras, stage and crowd sound.

Usage, from the repository root (needs Chrome or Edge and a graphics card, about 10 minutes):
    backend/.venv/Scripts/python backend/scripts/make_demo_concert.py
    ... --stills 5,21,74     only draw test frames into backend/work/
    ... --audio-only         only make the sound
    ... --clip show.mp4 --start 1:30   play a real performance on the screens of the arena
    ... --restore            put the generated concert back after --clip

Without --clip everything is original: no real footage, people or music. With --clip, use only
footage you have permission for; its sound becomes the stage track and drives lights and crowd. Chrome renders demo_concert/ with
WebGL and streams the result here; FFmpeg writes the same files as prepare_media.sh.
"""
import argparse
import functools
import http.server
import json
import os
import shutil
import subprocess
import tempfile
import threading
import urllib.parse
import wave
from pathlib import Path

import imageio_ffmpeg
import numpy as np

from clip_timeline import analyse

REPO = Path(__file__).resolve().parents[2]
BACKEND = REPO / "backend"
WORK = BACKEND / "work"
CONCERT = "cnc_neon_nights_main"
OUT = BACKEND / "media" / CONCERT
BACKUP = BACKEND / "media" / "generated_backup"
CLIP = WORK / "clip"
FILES = ("cams_full.mp4", "cams_lite.mp4", "stage.m4a", "crowd.m4a", "peaks.json")
APP_OUT = REPO / "android/app/src/main/assets/media" / CONCERT
FFMPEG = os.environ.get("FFMPEG") or shutil.which("ffmpeg") or imageio_ffmpeg.get_ffmpeg_exe()

# The browser's hardware encoder dulls the colours: bring saturation and deep blacks back
GRADE = "eq=saturation=1.28:contrast=1.1:brightness=-0.02"

RATE = 44100
SECONDS = 120
BEAT = 0.5  # 120 BPM, like scene.js
BAR = 4 * BEAT
DROPS = (20, 52, 88)

# ---------------------------------------------------------------- sound

N = RATE * SECONDS
rng = np.random.default_rng(2026)


def midi(note: float) -> float:
    return 440 * 2 ** ((note - 69) / 12)


def band(signal: np.ndarray, low: float, high: float) -> np.ndarray:
    """Smooth band-pass, done in the frequency domain."""
    spectrum = np.fft.rfft(signal)
    f = np.fft.rfftfreq(len(signal), 1 / RATE)
    gain = 1 / (1 + (f / high) ** 6) * (1 - 1 / (1 + (f / max(low, 1)) ** 6))
    return np.fft.irfft(spectrum * gain, len(signal))


def add(track: np.ndarray, sound: np.ndarray, at: float, gain: float = 1.0) -> None:
    """Mixes a sound in. What runs past the end wraps to the start, so the loop has no click."""
    index = (int(at * RATE) + np.arange(len(sound))) % N
    track[index] += sound * gain


def envelope(points: list[tuple[float, float]]) -> np.ndarray:
    times, values = zip(*points)
    return np.interp(np.arange(N) / RATE, times, values)


def in_drop(t: float) -> bool:
    return 20 <= t < 36 or 52 <= t < 68 or 88 <= t < 112


CHORDS = [(57, 60, 64), (53, 57, 60), (48, 55, 64), (55, 59, 62)]  # Am F C G, one bar each
HOOK = [(0, 76), (0.75, 74), (1.5, 72), (2, 69), (2.75, 72), (3.5, 74)]  # beats, note
HOOK_END = [(0, 76), (0.75, 79), (1.5, 76), (2, 74), (3, 71)]


def supersaw(freq: float, seconds: float, voices: int = 7, spread: float = 0.012) -> np.ndarray:
    """Two channels of detuned saws, without harmonics above 12 kHz."""
    t = np.arange(int(seconds * RATE)) / RATE
    out = np.zeros((len(t), 2))
    for v in range(voices):
        f = freq * (1 + spread * (v / (voices - 1) - 0.5))
        phase = rng.random()
        wave_ = sum(np.sin(2 * np.pi * k * (f * t + phase)) / k for k in range(1, max(2, min(24, int(12000 / f)))))
        pan = v / (voices - 1)
        out[:, 0] += wave_ * np.sqrt(1 - pan)
        out[:, 1] += wave_ * np.sqrt(pan)
    return out / voices


def make_stage() -> np.ndarray:
    drums = np.zeros((N, 2))
    music = np.zeros((N, 2))
    stereo = lambda x: np.repeat(x[:, None], 2, axis=1)

    t = np.arange(int(0.45 * RATE)) / RATE
    kick = stereo(np.sin(2 * np.pi * (48 * t + 9 * (1 - np.exp(-t * 38)))) * np.exp(-t * 7.5) + 0.3 * rng.normal(size=len(t)) * np.exp(-t * 400))
    t = np.arange(int(0.3 * RATE)) / RATE
    clap = stereo(band(rng.normal(size=len(t)), 900, 7000) * (np.exp(-t * 20) + 0.6 * np.exp(-np.abs(t - 0.012) * 300)))
    t = np.arange(int(0.12 * RATE)) / RATE
    hat = stereo(band(rng.normal(size=len(t)), 7000, 15000) * np.exp(-t * 45))
    open_hat = stereo(band(rng.normal(size=len(t)), 6000, 14000) * np.exp(-t * 16))

    duck = np.ones(N)  # everything dips on the kick, the typical club pumping
    dip = 1 - 0.75 * np.exp(-np.arange(int(BEAT * RATE)) / RATE * 9)
    for beat in range(int(SECONDS / BEAT)):
        at = beat * BEAT
        drop, groove = in_drop(at), 12 <= at < 18 or 36 <= at < 50 or 4 <= at < 12
        if drop or groove:
            add(drums, kick, at, 0.95 if drop else 0.7)
            start = int(at * RATE)
            duck[start:start + len(dip)] = dip[: N - start]
        if (drop or 36 <= at < 50) and beat % 2:
            add(drums, clap, at, 0.42)
        if drop or 12 <= at < 20 or 44 <= at < 52:
            add(drums, open_hat, at + BEAT / 2, 0.22)
            for q in (0.25, 0.75):
                add(drums, hat, at + q * BEAT, 0.16)

    for drop_at in DROPS:  # snare roll and riser into the drop, impact on it
        for i in range(16):
            add(drums, clap, drop_at - 2 + i * 0.125, 0.12 + 0.018 * i)
        length = 4 * RATE
        sweep = np.linspace(0, 1, length)
        noise = rng.normal(size=length)
        riser = band(noise, 400, 2500) * (1 - sweep) * sweep + band(noise, 2500, 12000) * sweep**2
        tone = np.sin(2 * np.pi * np.cumsum(220 * 2 ** (sweep * 2)) / RATE) * sweep**2 * 0.15
        add(music, stereo(riser * 0.3 + tone), drop_at - 4)
        t = np.arange(int(2.5 * RATE)) / RATE
        boom = np.sin(2 * np.pi * (38 * t + 4 * (1 - np.exp(-t * 8)))) * np.exp(-t * 1.6) + 0.5 * band(rng.normal(size=len(t)), 200, 9000) * np.exp(-t * 2.2)
        add(drums, stereo(boom), drop_at, 0.5)

    pads = [sum(supersaw(midi(n), BAR) for n in chord) for chord in CHORDS]
    stabs = [sum(supersaw(midi(n + 12), 0.34) for n in chord) * np.exp(-np.arange(int(0.34 * RATE)) / RATE * 6)[:, None] for chord in CHORDS]
    fade = np.minimum(1, np.minimum(np.arange(int(BAR * RATE)), np.arange(int(BAR * RATE))[::-1]) / (0.06 * RATE))[:, None]
    soft = [np.stack([band(p[:, c], 80, 1600) for c in (0, 1)], axis=1) * fade for p in pads]
    for bar in range(int(SECONDS / BAR)):
        at, chord = bar * BAR, CHORDS[bar % 4]
        drop = in_drop(at)
        add(music, soft[bar % 4], at, 0.15 if drop else 0.24)
        if drop:
            for hit in (0, 0.75, 1.5, 2.5, 3.25):
                add(music, stabs[bar % 4], at + hit * BEAT, 0.26)
        if drop or 36 <= at < 52 or 12 <= at < 20:
            for eighth in range(8):
                length = int(0.24 * RATE)
                t = np.arange(length) / RATE
                f = midi(chord[0] - 24 if chord[0] > 50 else chord[0] - 12)
                bass = (np.sin(2 * np.pi * f * t) + 0.45 * np.sin(4 * np.pi * f * t) + 0.2 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 5) * np.minimum(1, (length - np.arange(length)) / 400)
                add(music, stereo(np.tanh(1.6 * bass)), at + eighth * BEAT / 2, 0.34)
        if not drop:  # plucked arpeggio
            for step in range(16):
                length = int(0.4 * RATE)
                t = np.arange(length) / RATE
                f = midi(chord[step % 3] + 12 * (1 + (step // 3) % 2))
                pluck = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(6 * np.pi * f * t)) * np.exp(-t * 11)
                side = 0.5 + 0.35 * np.sin(step)
                add(music, np.stack([pluck * (1 - side), pluck * side], axis=1), at + step * BEAT / 4, 0.2)
        if drop or 68 <= at < 84:
            notes = HOOK_END if bar % 4 == 3 else HOOK
            for i, (beat, note) in enumerate(notes):
                end = notes[i + 1][0] if i + 1 < len(notes) else 4
                length = (end - beat) * BEAT
                lead = supersaw(midi(note), length, voices=5, spread=0.008)
                shape = np.minimum(1, np.minimum(np.arange(len(lead)) / 200, np.arange(len(lead))[::-1] / 900))
                add(music, lead * shape[:, None], at + beat * BEAT, 0.3 if drop else 0.16)

    music *= duck[:, None]
    echo = music.copy()
    for delay, gain in ((0.375, 0.22), (0.75, 0.1)):  # arena echo
        music += np.roll(echo[:, ::-1], int(delay * RATE), axis=0) * gain
    mix = drums + music * 0.8
    level = envelope([(0, 0.55), (12, 0.7), (19.9, 0.8), (20, 1), (36, 1), (36.5, 0.75), (51.9, 0.8), (52, 1), (68, 1), (69, 0.6), (80, 0.7), (87.9, 0.85), (88, 1), (112, 1), (113, 0.6), (120, 0.55)])
    return np.tanh(mix * level[:, None] * 0.9) * 0.85


def make_crowd(timeline: dict | None = None) -> np.ndarray:
    out = np.zeros((N, 2))
    excitement = envelope([
        (0, 0.4), (10, 0.3), (16, 0.45), (19.5, 0.8), (20.3, 1), (25, 0.65), (36, 0.5), (38, 0.65), (44, 0.35), (51, 0.8), (52.3, 1), (57, 0.65),
        (68, 0.7), (71, 0.5), (80, 0.4), (87, 0.85), (88.3, 1), (94, 0.7), (111, 0.75), (114, 0.9), (120, 0.4),
    ])
    if timeline:  # follow the clip, and cheer at its biggest moments
        frames = np.arange(len(timeline["energy"])) / timeline["fps"]
        excitement = 0.25 + 0.35 * np.interp(np.arange(N) / RATE, frames, timeline["energy"])
        for drop in timeline["drops"]:
            excitement = np.maximum(excitement, envelope([(drop - 1, 0), (drop + 0.4, 1), (drop + 2, 0.95), (drop + 6, 0)]))
    for c in (0, 1):
        noise = rng.normal(size=N)
        # Formants of thousands of "ooo" and "aaa"
        roar = band(noise, 250, 700) + 0.75 * band(noise, 800, 1500) + 0.3 * band(noise, 2200, 3600)
        flutter = np.interp(np.arange(N) / RATE, np.arange(0, SECONDS + 1, 0.15), 0.8 + 0.4 * rng.random(len(np.arange(0, SECONDS + 1, 0.15))))
        out[:, c] = roar * excitement**1.5 * flutter * 0.32

    def voice(freq: float, seconds: float, glide: float, vowel: float) -> np.ndarray:
        t = np.arange(int(seconds * RATE)) / RATE
        f = freq * (1 + glide * np.sin(np.pi * t / seconds) + 0.012 * np.sin(2 * np.pi * 5.5 * t + rng.random() * 6))
        phase = 2 * np.pi * np.cumsum(f) / RATE
        tone = sum(np.sin(k * phase) / (1 + ((k * freq - vowel) / 350) ** 2) for k in range(1, 14))
        return tone * np.sin(np.pi * t / seconds) ** 0.7

    for _ in range(420):  # single shouts and whistles
        at = rng.random() * SECONDS
        power = excitement[int(at * RATE)]
        if rng.random() > power:
            continue
        pan = rng.random()
        if rng.random() < 0.12:
            t = np.arange(int(0.5 * RATE)) / RATE
            sound = np.sin(2 * np.pi * np.cumsum(2100 + 700 * np.sin(np.pi * t / 0.5)) / RATE) * np.sin(np.pi * t / 0.5) * 0.5
        else:
            sound = voice(rng.uniform(180, 480), rng.uniform(0.5, 1.6), rng.uniform(0.05, 0.35), rng.uniform(650, 1100)) * 0.22
        add(out, np.stack([sound * (1 - pan), sound * pan], axis=1), at, 0.16 * power)

    for start, end in () if timeline else ((4, 12), (36, 44), (68, 84), (112, 119)):  # clapping on 2 and 4
        for beat in range(int(start / BEAT), int(end / BEAT)):
            if beat % 2 == 0:
                continue
            for _ in range(45):
                length = int(0.05 * RATE)
                clap = band(rng.normal(size=length), 700, 4500) * np.exp(-np.arange(length) / RATE * 90)
                pan = rng.random()
                add(out, np.stack([clap * (1 - pan), clap * pan], axis=1), beat * BEAT + abs(rng.normal(0, 0.025)), 0.1)

    for bar in () if timeline else range(34, 42):  # everybody sings the hook in the quiet part
        notes = HOOK_END if bar % 4 == 3 else HOOK
        for i, (beat, note) in enumerate(notes):
            length = ((notes[i + 1][0] if i + 1 < len(notes) else 4) - beat) * BEAT
            for _ in range(10):
                octave = rng.choice([-12, -24])
                sound = voice(midi(note + octave) * rng.uniform(0.985, 1.015), length + 0.12, 0, rng.uniform(500, 800))
                pan = rng.random()
                add(out, np.stack([sound * (1 - pan), sound * pan], axis=1), bar * BAR + beat * BEAT + abs(rng.normal(0, 0.03)), 0.035)

    wet = out.copy()
    for delay, gain in ((0.031, 0.4), (0.067, 0.35), (0.113, 0.28), (0.19, 0.2)):  # hall
        wet += np.roll(out[:, ::-1], int(delay * RATE), axis=0) * gain
    return np.tanh(wet / np.percentile(np.abs(wet), 99.7) * 0.8) * 0.8


def write_wav(path: Path, samples: np.ndarray) -> None:
    with wave.open(str(path), "wb") as file:
        file.setnchannels(2)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes())


def seconds_of(text: str) -> float:
    """'95', '1:35' or '0:01:35'."""
    total = 0.0
    for part in text.split(":"):
        total = total * 60 + float(part)
    return total


def prepare_clip(source: Path, start: float) -> tuple[np.ndarray, dict]:
    """Cuts 120 s (a shorter clip repeats) into sound, video frames and a timeline for the show."""
    print(f"Cutting {source.name}", flush=True)
    shutil.rmtree(CLIP, ignore_errors=True)
    CLIP.mkdir(parents=True)
    cut = WORK / "clip_cut.mkv"
    subprocess.run([FFMPEG, "-v", "error", "-y", "-ss", str(start), "-i", str(source), "-map", "0:v:0", "-map", "0:a:0", "-t", str(SECONDS),
                    "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30", "-c:v", "libx264", "-preset", "veryfast",
                    "-crf", "16", "-c:a", "pcm_s16le", "-ar", str(RATE), "-ac", "2", str(cut)], check=True)
    loop = [FFMPEG, "-v", "error", "-y", "-stream_loop", "-1", "-i", str(cut)]
    raw = subprocess.run([*loop, "-map", "0:a", "-t", str(SECONDS), "-f", "s16le", "-"], check=True, stdout=subprocess.PIPE).stdout
    subprocess.run([*loop, "-map", "0:v", "-frames:v", str(SECONDS * 30), "-q:v", "3", str(CLIP / "%05d.jpg")], check=True)
    cut.unlink()
    frames = len(list(CLIP.glob("*.jpg")))
    sound = np.frombuffer(raw, "<i2").reshape(-1, 2) / 32768
    if frames < 30 or not len(sound) or np.abs(sound).max() < 0.001:
        raise SystemExit("The clip needs both picture and sound after the start time")
    sound = np.pad(sound, ((0, max(0, N - len(sound))), (0, 0)))[:N]
    sound = sound / np.abs(sound).max() * 0.9
    fade = int(0.05 * RATE)  # no click where the concert loops
    sound[:fade] *= np.linspace(0, 1, fade)[:, None]
    sound[-fade:] *= np.linspace(1, 0, fade)[:, None]
    timeline = {"fps": 30, "frames": frames, "aspect": 16 / 9, **analyse(sound, 30)}
    (CLIP / "timeline.json").write_text(json.dumps(timeline), encoding="utf-8")
    print(f"  {timeline['bpm']} BPM, biggest moments at {timeline['drops']} s", flush=True)
    return sound, timeline


def make_audio(clip: tuple[np.ndarray, dict] | None = None) -> None:
    tracks = (("stage", lambda: clip[0]), ("crowd", lambda: make_crowd(clip[1]))) if clip else (("stage", make_stage), ("crowd", make_crowd))
    for name, make in tracks:
        print(f"Composing {name}", flush=True)
        path = WORK / f"{name}.wav"
        write_wav(path, make())
        subprocess.run([FFMPEG, "-v", "error", "-y", "-i", str(path), "-c:a", "aac", "-b:a", "160k", str(OUT / f"{name}.m4a")], check=True)
        path.unlink()
    peaks = [{"t": drop + 0.5, "level": 1.0} for drop in (clip[1]["drops"] if clip else DROPS)]
    (OUT / "peaks.json").write_text(json.dumps(peaks, indent=2) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- picture


def find_browser() -> str:
    roots = [os.environ.get(k, "") for k in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA")]
    for relative in ("Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"):
        for root in roots:
            if root and (Path(root) / relative).exists():
                return str(Path(root) / relative)
    found = shutil.which("google-chrome") or shutil.which("chromium")
    if not found:
        raise SystemExit("Install Google Chrome first")
    return found


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".webp": "image/webp"}
    encoder: subprocess.Popen | None = None
    finished = threading.Event()
    error: str | None = None

    def do_GET(self) -> None:
        if self.path.startswith("/render?"):
            page = b"""<!DOCTYPE html><script type="importmap">{"imports":{"three":"/android/app/src/main/assets/webxr/vendor/three.module.min.js"}}</script>
                <script type="module" src="/backend/scripts/demo_concert/render.js"></script>"""
            self.send_response(200)
            self.send_header("Content-Type", "text/html")
            self.end_headers()
            self.wfile.write(page)
        else:
            super().do_GET()

    def do_POST(self) -> None:
        body = self.rfile.read(int(self.headers["Content-Length"]))
        path = urllib.parse.urlparse(self.path)
        status = 204
        if path.path == "/video":
            try:
                Handler.encoder.stdin.write(body)
            except OSError:
                status, Handler.error = 500, "FFmpeg stopped"
                Handler.finished.set()
        elif path.path == "/still":
            name = f"still_{urllib.parse.parse_qs(path.query)['t'][0]}.png"
            (WORK / name).write_bytes(body)
        elif path.path == "/log":
            text = body.decode(errors="replace")
            print("  " + text, flush=True)
            if text.startswith("ERROR"):
                Handler.error = text
                Handler.finished.set()
        elif path.path == "/done":
            Handler.finished.set()
        self.send_response(status)
        self.end_headers()

    def log_message(self, *args) -> None:
        pass


def render(query: str) -> None:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=str(REPO)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        browser = subprocess.Popen([
            find_browser(), "--headless=new", f"--user-data-dir={profile}", "--no-first-run", "--use-angle=d3d11" if os.name == "nt" else "--use-gl=angle",
            "--force_high_performance_gpu", "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
            f"http://localhost:{server.server_port}/render?{query}",
        ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            while not Handler.finished.wait(1):
                if browser.poll() is not None:
                    raise SystemExit("The browser closed before the render finished")
        finally:
            browser.terminate()
            browser.wait()
            server.shutdown()
    if Handler.error:
        raise SystemExit(Handler.error)


def make_video(seconds: int, query: str = "") -> None:
    x264 = ["-c:v", "libx264", "-preset", "medium", "-g", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an"]
    full, lite = OUT / "cams_full.new.mp4", OUT / "cams_lite.new.mp4"
    Handler.encoder = subprocess.Popen([
        FFMPEG, "-v", "error", "-y", "-f", "h264", "-framerate", "30", "-i", "pipe:0",
        "-filter_complex", f"[0:v]{GRADE},split[a][b];[b]scale=1280:1920:flags=lanczos[c]",
        "-map", "[a]", *x264, "-crf", "22", "-maxrate", "9M", "-bufsize", "18M", str(full),
        "-map", "[c]", *x264, "-crf", "20", "-maxrate", "8M", "-bufsize", "16M", str(lite),
    ], stdin=subprocess.PIPE)
    try:
        render(f"seconds={seconds}{query}")
    finally:
        Handler.encoder.stdin.close()
        code = Handler.encoder.wait()
    if code:
        raise SystemExit("FFmpeg failed")
    full.replace(OUT / "cams_full.mp4")
    lite.replace(OUT / "cams_lite.mp4")


def install() -> None:
    for name in FILES[1:]:  # the app ships without the full-size video
        shutil.copy2(OUT / name, APP_OUT / name)
    print(f"Done: {OUT} and {APP_OUT}. Rebuild the app to include it.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--stills", help="comma-separated times: only draw these frames")
    parser.add_argument("--audio-only", action="store_true")
    parser.add_argument("--seconds", type=int, default=SECONDS, help="shorter video for a quick test")
    parser.add_argument("--clip", type=Path, help="performance video for the LED screens (only with permission)")
    parser.add_argument("--start", type=seconds_of, default=0.0, help="where to start in the clip, e.g. 1:30")
    parser.add_argument("--out", type=Path, help="write here and leave the app alone (for tests)")
    parser.add_argument("--restore", action="store_true", help="put the generated concert back in the app")
    args = parser.parse_args()
    global OUT
    if args.out:
        OUT = args.out.resolve()
    if args.clip and not args.clip.is_file():
        raise SystemExit(f"File not found: {args.clip}")
    for folder in (WORK, OUT, APP_OUT):
        folder.mkdir(parents=True, exist_ok=True)

    if args.restore:
        if not (BACKUP / "peaks.json").exists():
            raise SystemExit("There is no backup: the generated concert was never replaced")
        for name in FILES:
            shutil.copy2(BACKUP / name, OUT / name)
        install()
        return
    clip = prepare_clip(args.clip, args.start) if args.clip else None
    query = "&clip=1" if clip else ""
    if args.stills:
        render(f"stills={args.stills}{query}")
        print(f"Frames are in {WORK}")
        return
    if clip and not args.out and not (BACKUP / "peaks.json").exists() and all((OUT / name).exists() for name in FILES):
        BACKUP.mkdir(parents=True, exist_ok=True)
        for name in FILES:  # peaks.json is last, so it marks a complete backup
            shutil.copy2(OUT / name, BACKUP / name)
    if not args.audio_only:  # the picture first: it can fail, and then the old sound still matches
        print("Rendering the video", flush=True)
        make_video(args.seconds, query)
    make_audio(clip)
    shutil.rmtree(CLIP, ignore_errors=True)
    if args.out:
        print(f"Done: {OUT}. The app was not changed.")
    else:
        install()


if __name__ == "__main__":
    main()
