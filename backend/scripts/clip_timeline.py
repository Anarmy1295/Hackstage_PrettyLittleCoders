# [Owner: Claudia]
"""Listens to a performance clip and works out what the light show and the crowd should do."""
import numpy as np

RATE = 44100
STEP = 441  # 10 ms


def _smooth(x: np.ndarray, seconds: float) -> np.ndarray:
    size = max(1, int(seconds * 100))
    padded = np.pad(x, (size // 2, size - 1 - size // 2), mode="edge")
    return np.convolve(padded, np.ones(size) / size, mode="valid")


def _find_beats(onset: np.ndarray) -> np.ndarray:
    """Beat times in seconds: one main tempo, then the best chain of onsets (Ellis, 2007)."""
    centred = onset - onset.mean()
    size = 2 * len(centred)
    spectrum = np.fft.rfft(centred, size)
    echo = np.fft.irfft(np.abs(spectrum) ** 2, size)[: len(centred)]
    lags = np.arange(33, 86)  # 70 to 180 BPM
    period = int(lags[np.argmax(echo[lags] * np.exp(-0.5 * (np.log2(lags / 46) / 0.6) ** 2))])

    gaps = np.arange(period // 2, period * 2)
    penalty = -100 * np.log(gaps / period) ** 2
    score, back = onset.copy(), np.full(len(onset), -1)
    for i in range(gaps[-1], len(onset)):
        options = score[i - gaps] + penalty
        best = int(np.argmax(options))
        score[i] += options[best]
        back[i] = i - gaps[best]
    i = len(score) - period + int(np.argmax(score[-period:]))
    beats = []
    while i >= 0:
        beats.append(i)
        i = back[i]
    return np.array(beats[::-1]) / 100


def analyse(samples: np.ndarray, fps: int) -> dict:
    """samples: (n, 2) floats. Returns one value per video frame, plus the biggest moments."""
    mono = samples.mean(axis=1)
    count = len(mono) // STEP
    blocks = mono[: count * STEP].reshape(count, STEP)
    loud = np.sqrt((blocks**2).mean(axis=1) + 1e-10)

    window = np.hanning(2048)
    padded = np.pad(mono, (1024, 2048))
    frames = np.stack([padded[i * STEP : i * STEP + 2048] * window for i in range(count)])
    bands = np.log1p(50 * np.abs(np.fft.rfft(frames, axis=1))[:, 1:200])  # up to 4.3 kHz
    flux = np.maximum(0, np.diff(bands, axis=0, prepend=bands[:1])).mean(axis=1)
    onset = np.maximum(0, flux - _smooth(flux, 0.5))
    onset /= onset.std() + 1e-9
    beats = _find_beats(onset)

    level = 20 * np.log10(_smooth(loud, 1.5))
    low, high = np.percentile(level, [8, 85])
    # A steady loud clip keeps a steady show: at least 9 dB separate quiet from full power
    energy = np.clip(1 - (high - level) / max(high - low, 9), 0, 1) * 0.75 + 0.25

    # Biggest moments: much louder after than before. At least 20 s apart, never at the edges
    total = np.concatenate([[0], np.cumsum(loud)])
    at = np.arange(800, count - 800)
    rise = (total[at + 300] - total[at]) / 300 - 0.8 * (total[at] - total[at - 300]) / 300
    drops: list[float] = []
    for index in np.argsort(rise)[::-1]:
        time = beats[np.argmin(np.abs(beats - at[index] / 100))] if len(beats) else at[index] / 100
        if all(abs(time - other) >= 20 for other in drops):
            drops.append(round(float(time), 2))
        if len(drops) == 3:
            break

    times = np.arange(int(count / 100 * fps)) / fps
    # "song" counts half a second per beat, so everything made for 120 BPM follows the clip
    gap = float(np.median(np.diff(beats)))
    song = np.interp(times, beats, np.arange(len(beats)) * 0.5)
    song += np.minimum(times - beats[0], 0) / gap * 0.5 + np.maximum(times - beats[-1], 0) / gap * 0.5
    song -= np.floor(song[0])
    return {
        "bpm": round(60 / gap, 1),
        "drops": sorted(drops),
        "energy": np.round(np.interp(times, np.arange(count) / 100, energy), 3).tolist(),
        "song": np.round(song, 4).tolist(),
    }
