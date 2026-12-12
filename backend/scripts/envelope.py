# [Owner: Claudia]
"""WAV -> peaks.json: the loud moments that trigger automatic HYPE.

Usage: python scripts/envelope.py master.wav peaks.json
Output: [{"t": 20.1, "level": 0.97}, ...], level = loudness relative to the loudest moment.
"""
import json
import sys
import wave

import numpy as np

WINDOW_S = 0.1     # loudness resolution
SMOOTH_S = 1.0     # a peak is a loud second, not one drum hit
MIN_LEVEL = 0.75   # below the "high" sensitivity threshold in hype.js, so the player decides
MIN_GAP_S = 10


def peaks(path: str) -> list[dict]:
    with wave.open(path) as wav:
        if wav.getsampwidth() != 2:
            raise SystemExit("Expected 16-bit WAV")
        rate, channels = wav.getframerate(), wav.getnchannels()
        samples = np.frombuffer(wav.readframes(wav.getnframes()), dtype=np.int16).astype(np.float32)
    mono = samples.reshape(-1, channels).mean(axis=1)
    window = int(rate * WINDOW_S)
    frames = mono[: len(mono) // window * window].reshape(-1, window)
    rms = np.sqrt((frames**2).mean(axis=1))
    width = round(SMOOTH_S / WINDOW_S)
    level = np.convolve(rms, np.ones(width) / width, mode="same")
    level /= level.max() or 1

    found: list[dict] = []
    for i in np.argsort(-level, kind="stable"):  # loudest first
        t = float(i * WINDOW_S)
        if level[i] < MIN_LEVEL:
            break
        if all(abs(t - p["t"]) >= MIN_GAP_S for p in found):
            found.append({"t": round(t, 1), "level": round(float(level[i]), 3)})
    return sorted(found, key=lambda p: p["t"])


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    result = peaks(sys.argv[1])
    with open(sys.argv[2], "w", encoding="utf-8") as file:
        json.dump(result, file, indent=2)
    print(f"{len(result)} peaks: {[p['t'] for p in result]}")
