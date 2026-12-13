# [Owner: Claudia]
"""Builds the 360° demo from real concert footage: people, stage and artist all around the viewer.

Usage, from the repository root (about 35 minutes; only with permission for the footage):
    backend/.venv/Scripts/python backend/scripts/make_real_concert.py "show.mp4"
    ... --stills 5,30       only write test frames into backend/work/

The festival was not filmed in 360°. This script takes shots filmed from three positions, locks each
one in place (image registration), and surrounds it with other real shots of the same evening:
    golden  fixed wide camera in the crowd + fans from behind + crowd and Ferris wheel at the back
    crane   raised camera over the crowd + crowd on all sides and below
    stage   behind the artist on the runway + fixed runway camera that shows the stage at the back
Sound, crowd and peaks come from make_demo_concert.py, so the files fit the same player.
"""
import argparse
import json
import multiprocessing as mp
import shutil
import subprocess
import warnings
from pathlib import Path

import cv2
import numpy as np

import make_demo_concert as demo

W, H, FPS, SECONDS = 1920, 960, 30, 120
SW, SH = 854, 480  # source picture
BANNER = (330, 378, 526, 440)  # x0, y0, x1, y1 of the ticket banner in the source
LOGO = (770, 4, 840, 62)
MUSIC_START = 31 * 60 + 46
CACHE = demo.WORK / "real"


def at(text: str) -> float:
    return demo.seconds_of(text)


# ---------------------------------------------------------------- reading and cleaning shots


class Footage:
    def __init__(self, path: str):
        self.capture = cv2.VideoCapture(path)

    def read(self, start: float, end: float) -> list[np.ndarray]:
        self.capture.set(cv2.CAP_PROP_POS_MSEC, start * 1000)
        frames = []
        for _ in range(int((end - start) * FPS)):
            ok, frame = self.capture.read()
            if not ok:
                break
            frames.append(cv2.resize(frame, (SW, SH)) if frame.shape[:2] != (SH, SW) else frame)
        return frames


def soft_box(box: tuple[int, int, int, int], feather: int) -> np.ndarray:
    mask = np.zeros((SH, SW), np.float32)
    x0, y0, x1, y1 = box
    mask[y0:y1, x0:x1] = 1
    return cv2.GaussianBlur(cv2.dilate(mask, np.ones((feather, feather))), (0, 0), feather / 2.5)[..., None]


BANNER_SOFT, LOGO_SOFT = soft_box(BANNER, 9), soft_box(LOGO, 7)


def clean(frame: np.ndarray, banner: str) -> np.ndarray:
    """Replaces the overlay graphics with the picture around them, so they do not float in the 360° world."""
    out = frame.astype(np.float32)
    x0, y0, x1, y1 = LOGO
    ramp = np.linspace(0, 1, x1 - x0, dtype=np.float32)[None, :, None]
    patch = out.copy()
    left, right = cv2.blur(out[y0:y1, x0 - 6:x0 - 2], (1, 9)).mean(1, keepdims=True), cv2.blur(out[y0:y1, x1 + 2:x1 + 6], (1, 9)).mean(1, keepdims=True)
    patch[y0 - 4:y1 + 8, x0 - 8:x1 + 8] = cv2.resize(left * (1 - ramp) + right * ramp, (x1 - x0 + 16, y1 - y0 + 12))
    out += (patch - out) * LOGO_SOFT
    x0, y0, x1, y1 = BANNER
    patch = out.copy()
    if banner == "crowd":  # people look alike: copy the neighbours
        patch[y0 - 10:y1 + 10, x0 - 10:x1 + 10] = out[y0 - 10:y1 + 10, x0 - 226:x1 - 206]
    else:  # a smooth floor: blend from above to below
        ramp = np.linspace(0, 1, y1 - y0 + 20, dtype=np.float32)[:, None, None]
        top, bottom = (cv2.GaussianBlur(out[y:y + 4].mean(0, keepdims=True), (61, 1), 14) for y in (y0 - 14, y1 + 10))
        patch[y0 - 10:y1 + 10] = top * (1 - ramp) + bottom * ramp
    out += (patch - out) * BANNER_SOFT
    return np.clip(out, 0, 255).astype(np.uint8)


# ---------------------------------------------------------------- registration

SIFT = cv2.SIFT_create(3000, contrastThreshold=0.015)
CLAHE = cv2.createCLAHE(3, (8, 8))


def features(frame: np.ndarray, rows: tuple[int, int] = (0, SH)):
    mask = np.zeros((SH, SW), np.uint8)
    mask[rows[0]:rows[1]] = 255
    mask[BANNER[1] - 8:BANNER[3] + 8, BANNER[0] - 8:BANNER[2] + 8] = 0
    mask[: LOGO[3] + 8, LOGO[0] - 8:] = 0
    points, descriptors = SIFT.detectAndCompute(CLAHE.apply(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)), mask)
    return points, descriptors


def align(a, b, similarity: bool) -> tuple[np.ndarray | None, int]:
    """3x3 transform from picture a to picture b."""
    if a[1] is None or b[1] is None or len(a[0]) < 8 or len(b[0]) < 8:
        return None, 0
    pairs = [p for p in cv2.BFMatcher().knnMatch(a[1], b[1], k=2) if len(p) == 2]
    good = [m for m, n in pairs if m.distance < 0.75 * n.distance]
    if len(good) < 8:
        return None, 0
    source = np.float32([a[0][m.queryIdx].pt for m in good])
    target = np.float32([b[0][m.trainIdx].pt for m in good])
    if similarity:
        matrix, inliers = cv2.estimateAffinePartial2D(source, target, ransacReprojThreshold=2.5)
        matrix = None if matrix is None else np.vstack([matrix, [0, 0, 1]])
    else:
        matrix, inliers = cv2.findHomography(source, target, cv2.RANSAC, 3)
    return matrix, 0 if inliers is None else int(inliers.sum())


CORNERS = np.float32([[[0, 0]], [[SW, 0]], [[SW, SH]], [[0, SH]]])


def smooth_path(matrices: list[np.ndarray], sigma: float) -> list[np.ndarray]:
    """Removes the jitter of single measurements by smoothing where the four corners go."""
    path = np.stack([cv2.perspectiveTransform(CORNERS, m).reshape(8) for m in matrices])
    padded = np.pad(path, ((15, 15), (0, 0)), mode="edge")
    middle = np.stack([np.median(padded[i:i + 31:3], axis=0) for i in range(len(path))])
    path = np.where(np.abs(path - middle) > 12, middle, path)
    if len(path) > 3:
        path = cv2.GaussianBlur(np.pad(path, ((30, 30), (0, 0)), mode="edge"), (1, 2 * int(sigma * 3) + 1), 0.01, sigmaY=sigma)[30:-30]
    return [cv2.getPerspectiveTransform(CORNERS, p.reshape(4, 1, 2).astype(np.float32)) for p in path]


def track(frames: list[np.ndarray], reference, mode: str) -> list[np.ndarray]:
    """mode: static (fixed camera), zoom (tripod: homography to the reference), walk (moving camera)."""
    if mode == "static":
        return [np.eye(3)] * len(frames)
    step, known = 3, {}
    indices = sorted({*range(0, len(frames), step), len(frames) - 1})
    if mode == "zoom":
        for i in indices:
            matrix, inliers = align(features(frames[i]), reference, False)
            if matrix is not None and inliers >= 18:
                known[i] = matrix
        if not known:
            raise SystemExit("A shot does not match its reference")
    else:  # follow the horizon from picture to picture, then anchor the best picture on the reference
        far = [features(frames[i], (60, 290)) for i in indices]
        chain = [np.eye(3)]
        for before, now in zip(far, far[1:]):
            matrix, inliers = align(now, before, True)
            chain.append(chain[-1] @ (matrix if matrix is not None and inliers >= 8 else np.eye(3)))
        scores = [align(f, reference, True) for f in far]
        best = int(np.argmax([s[1] for s in scores]))
        anchor = scores[best][0] @ np.linalg.inv(chain[best])
        known = {i: anchor @ c for i, c in zip(indices, chain)}
    keys = sorted(known)
    corners = np.stack([cv2.perspectiveTransform(CORNERS, known[k]).reshape(8) for k in keys])
    full = np.stack([np.interp(np.arange(len(frames)), keys, corners[:, c]) for c in range(8)], axis=1)
    return smooth_path([cv2.getPerspectiveTransform(CORNERS, p.reshape(4, 1, 2).astype(np.float32)) for p in full], 4 if mode == "zoom" else 6)


# ---------------------------------------------------------------- layers of the sphere


def directions(yaw: float, pitch: float) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Every pixel of the 360° picture, seen from a camera that looks at (yaw, pitch)."""
    lon = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi - np.radians(yaw)
    lat = np.pi / 2 - (np.arange(H) + 0.5) / H * np.pi
    lon, lat = np.meshgrid(lon.astype(np.float32), lat.astype(np.float32))
    x, y, z = np.cos(lat) * np.sin(lon), np.sin(lat), np.cos(lat) * np.cos(lon)
    c, s = np.cos(np.radians(pitch)), np.sin(np.radians(pitch))
    return x, y * c - z * s, y * s + z * c


def ease(x: np.ndarray) -> np.ndarray:
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


class Canvas:
    """Where a shot sits on the sphere. The canvas is wider than the shot, so panning reveals more."""

    def __init__(self, focal, yaw, horizon_row, pitch=None, crop=(0, 0, SW, SH), feather=(40, 40, 40, 40), flip=False, fisheye=False, margin=(0, 0)):
        self.margin, self.size = margin, (SW + 2 * margin[0], SH + 2 * margin[1])
        tilt = pitch if pitch is not None else np.degrees(np.arctan((horizon_row - SH / 2) / focal))
        x, y, z = directions(yaw, tilt)
        if fisheye:  # equal angles per pixel
            angle = np.arctan2(np.hypot(x, y), z)
            k = focal * angle / np.maximum(np.hypot(x, y), 1e-6)
            u, v, front = x * k, -y * k, z > -0.2
        else:
            safe = np.maximum(z, 1e-3)
            u, v, front = focal * x / safe, -focal * y / safe, z > 0.05
        u, v = (-u if flip else u) + SW / 2, v + SH / 2
        x0, y0, x1, y1 = crop
        l, t, r, b = (max(f, 0.01) for f in feather)
        alpha = ease((u - x0) / l) * ease((x1 - u) / r) * ease((v - y0) / t) * ease((y1 - v) / b) * front
        rows, columns = np.where(alpha.max(1) > 0)[0], np.where(alpha.max(0) > 0)[0]
        self.y0, self.y1, self.x0, self.x1 = rows[0], rows[-1] + 1, columns[0], columns[-1] + 1
        box = np.s_[self.y0:self.y1, self.x0:self.x1]
        self.u, self.v = (u[box] + margin[0]).astype(np.float32), (v[box] + margin[1]).astype(np.float32)
        self.alpha = alpha[box].astype(np.float32)[..., None]

    def draw(self, picture: np.ndarray, on: np.ndarray, gain, lift: float = 0.0, opacity: float = 1.0) -> None:
        warped = cv2.remap(picture, self.u, self.v + np.float32(lift), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        area = on[self.y0:self.y1, self.x0:self.x1]
        area += (warped.astype(np.float32) * np.float32(gain) - area) * (self.alpha * opacity)


class Reel:
    """Shots played one after the other without end, with short dissolves, all locked to one place."""

    def __init__(self, footage: Footage, shots, mode="static", reference=None, banner="crowd", margin=(0, 0), fade=10, sky=None, patch=None, mirror=None):
        self.margin, self.fade, self.size = margin, fade, (SW + 2 * margin[0], SH + 2 * margin[1])
        ref = features(footage.read(at(reference), at(reference) + 0.1)[0], (60, 290) if mode == "walk" else (0, SH)) if reference else None
        edge = np.ones((SH, SW), np.float32)
        if max(margin):
            ramp = lambda n, f: ease(np.minimum(np.arange(n) + 0.5, n - np.arange(n) - 0.5) / f)
            edge = np.float32(ramp(SH, 30)[:, None] * ramp(SW, 60)[None])
        self.shots, samples, weights = [], [], []
        shift = np.float64([[1, 0, margin[0]], [0, 1, margin[1]], [0, 0, 1]])
        target = None
        for shot in shots:
            a, b = (at(x) for x in shot.split("-"))
            raw = footage.read(a, b)
            matrices = [shift @ m for m in track(raw, ref, mode)]
            stored, gain = [], np.ones(3, np.float32)
            if sky:  # same evening light in every shot: compare a patch of sky
                x0, y0, x1, y1 = sky
                tone = np.median(np.stack([f[y0:y1, x0:x1].reshape(-1, 3).mean(0) for f in raw[::5]]), axis=0)
                target = tone if target is None else target
                gain = np.clip(target / tone, 0.6, 1.5).astype(np.float32)
            for i, (frame, m) in enumerate(zip(raw, matrices)):
                frame = clean(frame, banner)
                if patch:
                    frame = patch(frame)
                stored.append(cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 94])[1])
                if max(margin) and i % max(12, len(raw) * len(shots) // 18) == 0:
                    samples.append(np.clip(cv2.warpPerspective(frame, m, self.size) * gain, 0, 255).astype(np.uint8))
                    weights.append(cv2.warpPerspective(np.ones((SH, SW), np.float32), m, self.size) > 0.99)
            self.shots.append((stored, matrices, gain))
        self.edge, self.plate = edge, None
        if max(margin):
            plate = np.zeros((*self.size[::-1], 3), np.float32)
            empty = ~np.stack(weights).any(0)
            for y in range(0, self.size[1], 40):  # in strips: the whole stack would need gigabytes
                strip = np.stack([x[y:y + 40] for x in samples]).astype(np.float32)
                strip[~np.stack([x[y:y + 40] for x in weights])] = np.nan
                with warnings.catch_warnings():
                    warnings.simplefilter("ignore")
                    plate[y:y + 40] = np.nan_to_num(np.nanmedian(strip, axis=0))
            self.plate = plate
            if mirror:  # the stage is symmetrical: its missing left end is the right end
                columns = np.clip(2 * (mirror + margin[0]) - np.arange(self.size[0]), 0, self.size[0] - 1)
                use = empty & ~empty[:, columns] & (np.arange(self.size[0]) < margin[0] + 40)[None]
                self.plate[use], empty = self.plate[:, columns][use], empty & ~use
            # What no shot ever showed: stretch the closest picture outwards
            _, labels = cv2.distanceTransformWithLabels(empty.astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
            lookup = np.zeros((labels.max() + 1, 3), np.float32)
            lookup[labels[~empty]] = self.plate[~empty]
            self.plate = np.where(empty[..., None], cv2.GaussianBlur(lookup[labels], (0, 0), 6), self.plate)

    def _picture(self, shot: int, index: int) -> np.ndarray:
        stored, matrices, gain = self.shots[shot]
        index = min(index, len(stored) - 1)
        frame = cv2.imdecode(stored[index], cv2.IMREAD_COLOR).astype(np.float32) * gain
        if self.plate is None:
            return frame
        warped = cv2.warpPerspective(frame, matrices[index], self.size)
        alpha = cv2.warpPerspective(self.edge, matrices[index], self.size)[..., None]
        return self.plate + (warped - self.plate) * alpha

    def schedule(self, order_calm: list[int], order_loud: list[int], calm, beats: np.ndarray) -> None:
        """Chooses which shot plays when. Changes happen on a beat and at the drops."""
        self.plan, t, n = [], 0.0, {True: 0, False: 0}
        while t < SECONDS:
            quiet, limit = calm(t)
            order = order_calm if quiet else order_loud
            shot = order[n[quiet] % len(order)]
            n[quiet] += 1
            end = min(t + (len(self.shots[shot][0]) - self.fade) / FPS, limit)
            on_beat = beats[(beats > t + 0.8) & (beats <= end + 0.01)]
            if len(on_beat) and end < limit:
                end = float(on_beat[-1])
            self.plan.append((round(t * FPS), round(end * FPS), shot))
            t = max(end, t + 0.3)

    def frame(self, i: int) -> np.ndarray:
        if not hasattr(self, "plan"):  # simple loop
            lengths = [len(s[0]) - self.fade for s in self.shots]
            position = i % sum(lengths)
            shot = 0
            while position >= lengths[shot]:
                position -= lengths[shot]
                shot += 1
            before, start = (shot - 1) % len(lengths), i - position
            old = lengths[before] + position
        else:
            k = next(k for k, p in enumerate(self.plan) if p[0] <= i < p[1] or k == len(self.plan) - 1)
            start, _, shot = self.plan[k]
            position = i - start
            previous = self.plan[k - 1] if k else None
            before, old = (previous[2], previous[1] - previous[0] + position) if previous else (shot, position)
        picture = self._picture(shot, position)
        if position < self.fade and start > 0:
            mix = (position + 1) / (self.fade + 1)
            picture = picture * mix + self._picture(before, old) * (1 - mix)
        return picture


def evening(front: list, back: list) -> np.ndarray:
    """Sky and dark ground, painted first. Each list: (height in degrees, colour) from the real pictures."""
    yaw = (np.arange(W) + 0.5) / W * 2 * np.pi - np.pi
    pitch = 90 - (np.arange(H) + 0.5) / H * 180
    column = lambda knots: np.stack([np.interp(pitch, [k[0] for k in knots], [k[1][c] for k in knots]) for c in range(3)], axis=1)
    side = ease((1 - np.cos(yaw)) / 2)[None, :, None]
    sky = column(front)[:, None] * (1 - side) + column(back)[:, None] * side
    ground = np.float32([40, 33, 34])
    sky = sky + (ground - sky) * ease((1 - pitch) / 3)[:, None, None]
    return cv2.GaussianBlur(sky.astype(np.float32), (0, 0), 3)


class SkyMatch:
    """Tints the painted sky so it meets the real sky at the edge of every shot, in every frame."""

    SMALL = (W // 8, H // 8)

    def __init__(self, canvases: list[Canvas], reach: float):
        cover = np.zeros((H, W), np.float32)
        for c in canvases:
            area = cover[c.y0:c.y1, c.x0:c.x1]
            area += (1 - area) * c.alpha[..., 0]
        rows = (90 - (np.arange(H) + 0.5) / H * 180)[:, None]
        self.cover, self.above = cover[..., None], ease((rows - 0.5) / 4)[..., None].astype(np.float32)
        small = cv2.resize(cover, self.SMALL, interpolation=cv2.INTER_AREA)
        height = cv2.resize(np.repeat(rows, W, 1).astype(np.float32), self.SMALL)
        self.ring = ((small > 0.45) & (small < 0.97) & (height > 3)).astype(np.float32)
        w = self.SMALL[0]
        wide = np.concatenate([self.ring] * 3, axis=1)
        distance = cv2.distanceTransform((wide < 0.5).astype(np.uint8), cv2.DIST_L2, 5)[:, w:2 * w] * 360 / w
        self.weight = cv2.resize(ease(1 - distance / reach).astype(np.float32), (W, H))[..., None]

    def apply(self, out: np.ndarray, sky: np.ndarray) -> None:
        w = self.SMALL[0]
        a = np.maximum(cv2.resize(self.cover, self.SMALL, interpolation=cv2.INTER_AREA), 0.3)[..., None]
        real = cv2.resize(out, self.SMALL, interpolation=cv2.INTER_AREA)
        difference = (real - cv2.resize(sky, self.SMALL, interpolation=cv2.INTER_AREA)) / a
        trust = self.ring * ease((real.mean(2) - 140) / 40)  # sky only, not the dark stage
        wide = lambda x: np.concatenate([x] * 3, axis=1).astype(np.float32)
        total, share = 0, 1e-4
        for sigma, strength in ((3, 1.0), (9, 0.05), (25, 0.002)):  # close neighbours count most
            total = total + strength * cv2.GaussianBlur(wide(difference * trust[..., None]), (0, 0), sigma)[:, w:2 * w]
            share = share + strength * cv2.GaussianBlur(wide(trust), (0, 0), sigma)[:, w:2 * w]
        tint = cv2.resize(cv2.GaussianBlur((total / share[..., None]).astype(np.float32), (0, 0), 1.5), (W, H), interpolation=cv2.INTER_CUBIC)
        out += tint * self.weight * self.above * (1 - self.cover)


ZENITH = (90, (178, 136, 104))
BACK_SKY = [(0, (150, 178, 226)), (8, (176, 176, 214)), (18, (186, 160, 176)), (45, (186, 148, 128)), ZENITH]


# ---------------------------------------------------------------- the three places


class Place:
    def __init__(self, video: str, timeline: dict):
        self.footage, self.timeline = Footage(video), timeline
        song = np.array(timeline["song"])
        self.beats = np.interp(np.arange(0, song[-1], 0.5), song, np.arange(len(song)) / timeline["fps"])
        self.build()

    def calm(self, t: float) -> tuple[bool, float]:
        """Quiet until the first drop and in the break. Second value: when that changes."""
        energy, drops = self.timeline["energy"], self.timeline["drops"]
        last = drops[-1]
        quiet = [i / 30 for i in range(int((last - 15) * 30), int(last * 30)) if energy[i] < 0.7]
        for start, end in ((0, drops[0]), (quiet[0] if quiet else last, last)):
            if start <= t < end - 0.05:
                return True, end
            if t < start:
                return False, start
        return False, SECONDS

    def layers(self, i: int, bounce: float, glow: float) -> np.ndarray:
        raise NotImplementedError

    def render(self, i: int) -> np.ndarray:
        t = i / FPS
        song = self.timeline["song"][min(i, len(self.timeline["song"]) - 1)] / 0.5 % 1
        energy = self.timeline["energy"][min(i, len(self.timeline["energy"]) - 1)]
        bounce = abs(np.sin(np.pi * song)) * energy
        glow = 0.86 + 0.1 * energy + 0.1 * energy * np.exp(-4 * song)  # stage light on the crowd
        picture = self.layers(i, bounce, glow)
        since = min([t - d for d in self.timeline["drops"] if t >= d] or [9])
        index = cv2.multiply(picture, float(1.04 + 0.35 * np.exp(-6 * since)) * 8)
        index = np.minimum(np.maximum(index, 0), len(FILM) - 1).astype(np.int16)
        return cv2.transform(FILM[index], COLOUR).clip(0, 255).astype(np.uint8)


def film_curve() -> np.ndarray:
    """Film look: soft highlights and a little contrast. Table with 8 steps per brightness level."""
    x = np.arange(0, 1.4 * 255 * 8) / 8 / 255
    x = np.where(x > 0.85, 0.85 + 0.15 * np.tanh((x - 0.85) / 0.25), x)
    return ((x + 0.03 * np.sin((np.clip(x, 0, 1) - 0.5) * np.pi * 2)) * 255).astype(np.float32)


FILM = film_curve()
COLOUR = np.float32(np.eye(3) * 1.12 - 0.04)  # 12 % more colour


def ring(focal, pitch, count, crop, feather, start=0.0):
    return [Canvas(focal, start + k * 360 / count, 0, pitch=pitch, crop=crop, feather=feather, flip=bool(k % 2)) for k in range(count)]


class Horizon:
    """The festival beside and behind the viewer: crowd up to the skyline, Ferris wheel at the back."""

    def __init__(self, f: Footage, bottom: int, feather: int):
        self.wheel = Reel(f, ["36:55.9-36:58.6"], mode="zoom", reference="36:57", margin=(20, 10))
        self.side = Reel(f, ["36:44.9-36:47.8"], mode="zoom", reference="36:46", margin=(40, 20))
        place = lambda yaw, flip: Canvas(520, yaw + (-23 if flip else 23), 150, crop=(6, 104, 404, bottom), feather=(60, 46, 60, feather), flip=flip, margin=(40, 20))
        self.parts = [place(yaw, flip) for yaw, flip in ((-46, True), (-74, False), (-102, True), (-130, False), (46, False), (74, True), (100, False))]
        self.parts[:0] = [place(yaw, flip) for yaw, flip in ((-60, False), (-88, True), (-116, False), (-148, True), (60, True), (88, False))]  # fills the seams
        self.tower = Canvas(520, 127, 150, crop=(6, 20, 848, bottom), feather=(150, 60, 120, feather), margin=(40, 20))
        self.wheel_at = Canvas(520, 178, 172, crop=(4, 12, 792, bottom), feather=(150, 90, 110, feather), margin=(20, 10))

    def draw(self, i: int, out: np.ndarray, glow: float) -> None:
        side = self.side.frame(i)
        for c in self.parts:
            c.draw(side, out, np.array([1.3, 1.15, 1.12]) * glow)
        self.tower.draw(side, out, np.array([1.12, 1.02, 1.0]) * glow)
        self.wheel_at.draw(self.wheel.frame(i), out, 1.1 * glow)


class Golden(Place):
    def build(self) -> None:
        f = self.footage
        # The fixed camera cannot see behind the banner, but the raised camera can
        raised = clean(f.read(at("51:11"), at("51:11.1"))[0], "crowd")
        fixed = f.read(at("54:00"), at("54:00.1"))[0]
        matrix, _ = align(features(raised), features(fixed), False)
        helper = cv2.warpPerspective(raised, matrix, (SW, SH), borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
        ring_mask = cv2.dilate(BANNER_SOFT, np.ones((25, 25)))[..., None] * (1 - BANNER_SOFT) > 0.5

        def behind_banner(frame: np.ndarray) -> np.ndarray:
            x = frame.astype(np.float32)
            gain = np.clip((x * ring_mask).sum((0, 1)) / np.maximum((helper * ring_mask).sum((0, 1)), 1), 0.5, 2)
            return np.clip(x + (helper * gain - x) * np.clip(BANNER_SOFT * 1.3, 0, 1), 0, 255).astype(np.uint8)

        self.front = Reel(f, ["58:07.6-58:15.0", "58:15.0-58:22.4", "53:57.6-54:03.6", "54:26.2-54:29.3", "55:33.1-55:36.1", "50:37.95-50:39.3",
                              "54:42.1-54:43.9", "52:50.1-52:51.7", "54:06.0-54:07.9", "56:36.7-56:38.1"], sky=(60, 30, 700, 110), patch=behind_banner)
        self.front.schedule([0, 1], [2, 3, 6, 4, 8, 5, 2, 7, 3, 9, 4, 6], self.calm, self.beats)
        self.front_at = Canvas(318, 0, 440, crop=(0, 0, SW, 476), feather=(70, 60, 70, 14))
        self.fans = Reel(f, ["46:42.7-46:46.7"], mode="zoom", reference="46:44.5", margin=(20, 10))
        self.fans_at = [Canvas(400, yaw, 262, crop=(5, 286, 849, 478), feather=(90, 12, 90, 50), flip=flip, margin=(20, 10)) for yaw, flip in ((0, False), (-80, True), (80, True))]
        self.horizon = Horizon(f, 400, 90)
        self.sky = evening([(0, (214, 196, 184)), (25, (222, 200, 178)), (50, (216, 186, 156)), (70, (205, 168, 136)), ZENITH], BACK_SKY)
        self.hands = Reel(f, ["51:39.9-51:43.5"], mode="zoom", reference="51:41.5", margin=(20, 10))
        self.hands_at = [Canvas(470, yaw, 0, pitch=-27, crop=(5, 5, 849, 475), feather=(120, 110, 120, 90), flip=flip, margin=(20, 10)) for yaw, flip in ((180, False), (115, True), (-115, True))]
        self.ground = Reel(f, ["51:00.6-51:02.7"], mode="zoom", reference="51:01.5", margin=(20, 10))
        self.ground_at = ring(420, -50, 5, (5, 5, 849, 475), (150, 70, 150, 60))
        self.match = SkyMatch([self.horizon.tower, self.horizon.wheel_at, self.front_at], 50)

    def layers(self, i, bounce, glow):
        out = self.sky.copy()
        ground, hands, fans = self.ground.frame(i), self.hands.frame(i), self.fans.frame(i)
        for c in self.ground_at:
            c.draw(pad(ground, c), out, 0.42 * glow)
        self.horizon.draw(i, out, glow)
        for n, c in enumerate(self.hands_at):
            c.draw(hands, out, np.array([0.66, 0.62, 0.64]) * glow, 5 * bounce * (1 if n % 2 else 0.6))
        self.front_at.draw(self.front.frame(i), out, 1.0)
        for n, c in enumerate(self.fans_at):
            c.draw(fans, out, np.array([0.82, 0.8, 0.8]) * glow, 4 * bounce * (1 if n % 2 else 0.6))
        self.match.apply(out, self.sky)
        return out


def pad(picture: np.ndarray, canvas: Canvas) -> np.ndarray:
    """Takes the shot out of the wider reel canvas for layers that were placed without a margin."""
    dy, dx = (picture.shape[0] - SH) // 2, (picture.shape[1] - SW) // 2
    return picture[dy:dy + SH, dx:dx + SW] if canvas.margin == (0, 0) and (dx or dy) else picture


class Crane(Place):
    def build(self) -> None:
        f = self.footage
        self.front = Reel(f, ["51:08.2-51:14.8", "52:06.1-52:11.5", "54:18.95-54:22.2", "55:08.95-55:11.9", "51:57.4-52:00.2", "52:11.9-52:13.5", "53:20.0-53:22.4"],
                          mode="zoom", reference="51:11", margin=(170, 110), mirror=395)
        self.front.schedule([0], [1, 2, 3, 0, 4, 5, 6], self.calm, self.beats)
        self.front_at = Canvas(560, 0, 262, crop=(-100, -100, SW + 30, 476), feather=(90, 60, 90, 110), margin=(170, 110))
        self.crowd = Reel(f, ["54:13.75-54:18.6"], mode="zoom", reference="54:16", margin=(20, 10))
        self.crowd_at = ring(390, -33, 5, (5, 5, 849, 475), (150, 90, 150, 150), 36)
        self.below = Reel(f, ["51:00.6-51:02.7"], mode="zoom", reference="51:01.5", margin=(20, 10))
        self.below_at = ring(330, -62, 5, (5, 5, 849, 475), (150, 90, 150, 20))
        self.horizon = Horizon(f, 474, 170)
        self.sky = evening([(0, (206, 190, 184)), (20, (216, 192, 170)), (45, (206, 172, 140)), ZENITH], BACK_SKY)
        self.match = SkyMatch([self.horizon.tower, self.horizon.wheel_at, self.front_at], 45)

    def layers(self, i, bounce, glow):
        out = self.sky.copy()
        below, crowd = self.below.frame(i), self.crowd.frame(i)
        crowd = 255 * (crowd / 255) ** 1.9  # takes the haze out: dark gaps between the arms
        for c in self.below_at:
            c.draw(pad(below, c), out, 0.5 * glow)
        for c in self.crowd_at:
            c.draw(pad(crowd, c), out, np.array([0.78, 0.76, 0.82]) * glow, 4 * bounce)
        self.horizon.draw(i, out, glow)
        self.front_at.draw(self.front.frame(i), out, 1.0)
        self.match.apply(out, self.sky)
        return out


class Stage(Place):
    def build(self) -> None:
        f = self.footage
        self.front = Reel(f, ["38:43.0-38:52.3", "38:29.4-38:35.6", "37:21.2-37:26.4"], mode="walk", reference="38:48", banner="floor", margin=(260, 130), fade=8)
        self.front.schedule([2, 0], [0, 1], self.calm, self.beats)
        self.front_at = Canvas(455, 0, 248, crop=(-190, -60, SW + 190, 474), feather=(80, 110, 80, 24), margin=(260, 130))
        self.back = Reel(f, ["56:35.35-56:36.4", "46:58.7-46:59.95", "47:46.95-47:48.4", "44:27.1-44:30.9"], banner="floor", fade=6, sky=(300, 2, 420, 26))
        self.back_at = Canvas(330, 180, 412, crop=(0, 0, SW, SH), feather=(60, 70, 60, 14), fisheye=True)
        self.side = Reel(f, ["37:39.1-37:45.9"], mode="walk", reference="37:40", margin=(120, 60), banner="floor")
        self.side_at = [Canvas(470, yaw + (-25 if flip else 25), 222, crop=(-60, 176, 400, 440), feather=(80, 44, 80, 110), flip=flip, margin=(120, 60))
                        for yaw, flip in ((-66, False), (-86, True), (-112, False), (66, True), (86, False), (112, True))]
        self.sky = evening([(0, (246, 240, 238)), (15, (250, 238, 230)), (35, (238, 214, 190)), ZENITH], [(0, (200, 188, 186)), (25, (212, 190, 172)), (55, (196, 164, 138)), ZENITH])
        self.hands = Reel(f, ["54:13.75-54:18.6"], mode="zoom", reference="54:16", margin=(20, 10))
        self.hands_at = [Canvas(560, yaw, 0, pitch=-24, crop=(5, 5, 849, 475), feather=(160, 130, 160, 120), flip=flip, margin=(20, 10)) for yaw, flip in ((-90, False), (90, True))]
        self.match = SkyMatch([self.back_at, self.front_at], 45)

    def layers(self, i, bounce, glow):
        out = self.sky.copy()
        hands = self.hands.frame(i)
        for c in self.hands_at:
            c.draw(hands, out, np.array([0.62, 0.58, 0.6]) * glow, 4 * bounce)
        side = self.side.frame(i)
        for c in self.side_at:
            c.draw(side, out, glow)
        self.back_at.draw(self.back.frame(i), out, 1.05)
        self.front_at.draw(self.front.frame(i), out, 0.93)
        self.match.apply(out, self.sky)
        self.floor(out)
        return out

    @staticmethod
    def floor(out: np.ndarray) -> None:
        """The stage floor under the viewer: continues the lowest real colours down to the nadir."""
        start, first = FLOOR_ROWS, FLOOR_ROWS.min() - 20
        colour = np.stack([out[np.clip(start - d, 0, H - 1), np.arange(W)] for d in range(4, 24, 4)]).mean(0)
        wide = np.concatenate([colour] * 3)[:, None]
        colour = cv2.GaussianBlur(wide.astype(np.float32), (1, 241), 0.01, sigmaY=40)[W:2 * W, 0]
        rows = np.arange(first, H, dtype=np.float32)[:, None]
        depth = np.clip((rows - start[None]) / (H - start[None]), 0, 1)[..., None].astype(np.float32)
        plain = np.float32([74, 60, 66]) * np.float32(np.clip(out[500:560, 900:1020].mean() / 110, 0.6, 1.3))  # follows the light on the runway
        target = plain + (np.minimum(colour, 150)[None] - plain) * np.exp(-depth * 9)
        target *= 1 - 0.4 * depth
        out[first:] += (target - out[first:]) * ease((rows - start[None] + 18) / 36)[..., None].astype(np.float32)


def floor_start() -> np.ndarray:
    """First row of the painted stage floor, by direction: just inside the lowest real pixels."""
    yaw = (np.arange(W) + 0.5) / W * 360 - 180
    front = np.degrees(np.arctan(np.tan(np.radians(-22)) * np.cos(np.radians(yaw))))
    pitch = np.where(np.abs(yaw) < 46, front, np.interp(np.abs(yaw), [46, 60, 108, 122, 180], [-15.5, -40, -40, -10.2, -10.2]))
    return ((90 - pitch) / 180 * H).astype(int)


FLOOR_ROWS = floor_start()
PLACES = {"stage": Stage, "golden": Golden, "crane": Crane}  # tile order


def worker(name: str, video: str, timeline: dict, frames: list[int], raw: str | None) -> None:
    cv2.setNumThreads(6)
    place = PLACES[name](video, timeline)
    print(f"  {name}: ready", flush=True)
    if raw is None:
        for i in frames:
            cv2.imwrite(str(demo.WORK / f"real_{i / FPS:g}_{name}.png"), place.render(i))
        return
    for start in range(0, len(frames), PIECE):  # finished pieces are kept, so a stopped render can go on
        piece = piece_file(name, start)
        if piece.exists():
            continue
        part = piece.with_suffix(".part")
        encoder = subprocess.Popen([demo.FFMPEG, "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "12", "-pix_fmt", "yuv420p", "-f", "mp4", str(part)], stdin=subprocess.PIPE)
        for i in frames[start:start + PIECE]:
            encoder.stdin.write(place.render(i).tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise SystemExit(f"FFmpeg failed for {name}")
        part.replace(piece)
        print(f"  {name}: {(start + PIECE) // FPS} s done", flush=True)


PIECE = 10 * FPS


def piece_file(name: str, start: int) -> Path:
    return CACHE / f"{name}_{start // PIECE:02d}.mp4"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("video", type=Path)
    parser.add_argument("--stills", help="comma-separated times: only draw these frames")
    parser.add_argument("--only", choices=PLACES, help="with --stills: one place")
    parser.add_argument("--jobs", type=int, default=2, help="places drawn at the same time (about 1 GB of memory each)")
    args = parser.parse_args()
    CACHE.mkdir(parents=True, exist_ok=True)
    marker = CACHE / "timeline.json"
    if not marker.exists():
        sound, timeline = demo.prepare_clip(args.video, MUSIC_START)
        np.save(CACHE / "sound.npy", sound.astype(np.float32))
        marker.write_text(json.dumps(timeline), encoding="utf-8")
        shutil.rmtree(demo.CLIP, ignore_errors=True)
    timeline = json.loads(marker.read_text(encoding="utf-8"))

    if args.stills:
        frames = [int(float(t) * FPS) for t in args.stills.split(",")]
        for name in [args.only] if args.only else PLACES:
            worker(name, str(args.video), timeline, frames, None)
        return

    pieces = {name: [piece_file(name, start) for start in range(0, SECONDS * FPS, PIECE)] for name in PLACES}
    waiting = [name for name, files in pieces.items() if not all(file.exists() for file in files)]
    running: list[mp.Process] = []
    while waiting or running:
        while waiting and len(running) < args.jobs:
            name = waiting.pop(0)
            running.append(mp.Process(target=worker, args=(name, str(args.video), timeline, list(range(SECONDS * FPS)), "video")))
            running[-1].start()
        running[0].join(2)
        if any(job.exitcode for job in running):
            for job in running:
                job.terminate()
            raise SystemExit("A place failed, see above")
        running = [job for job in running if job.exitcode is None]
    x264 = ["-c:v", "libx264", "-preset", "medium", "-g", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an"]
    inputs = []
    for name, files in pieces.items():
        playlist = CACHE / f"{name}.txt"
        playlist.write_text("".join(f"file '{file.name}'\n" for file in files), encoding="utf-8")
        inputs += ["-f", "concat", "-safe", "0", "-i", str(playlist)]
    subprocess.run([demo.FFMPEG, "-v", "error", "-y", *inputs, "-filter_complex", "[0][1][2]vstack=3,split[a][b];[b]scale=1280:1920:flags=lanczos[c]",
                    "-map", "[a]", *x264, "-crf", "22", "-maxrate", "10M", "-bufsize", "20M", str(demo.OUT / "cams_full.new.mp4"),
                    "-map", "[c]", *x264, "-crf", "20", "-maxrate", "8M", "-bufsize", "16M", str(demo.OUT / "cams_lite.new.mp4")], check=True)
    for name in ("cams_full", "cams_lite"):
        (demo.OUT / f"{name}.new.mp4").replace(demo.OUT / f"{name}.mp4")
    demo.make_audio((np.load(CACHE / "sound.npy"), timeline))
    demo.install()


if __name__ == "__main__":
    main()
