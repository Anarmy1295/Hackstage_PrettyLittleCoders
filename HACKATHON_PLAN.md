# SONA: hackathon execution plan

Who does what, in which files, against which contracts. Product specs, the legal checklist, the demo script and the risk table are in `PLAN_INITIAL.md`.

**Team:** Alex (XR & Live), Claudia (Data, Backend & Media), Ana (UI & Android integration).
**Clock:** 0:00 is the hackathon start. Phase 1 ends at 6:00 with the elimination demo. Phase 2 runs 8–10 h after it.

---

## 1. Where we start

The repo holds a starter for the whole flow, so Phase 1 is mostly about making it work on the phone with real footage.

| Part | State | Checked so far |
| --- | --- | --- |
| Splash with swipe-up | Written | On the emulator |
| Native screens (Home, Profile, Rental, Settings, Aftermovie) | Written, first version | Every screen opened on an API 37 emulator; **not on a phone yet** |
| JSON data layer and the six seed files | Written | Codes, sign-in, HYPE and rental logic run on a desktop JVM |
| 360° player (drag, gyroscope, Cardboard, teleport, mixer, HYPE) | Written | Emulator: gyroscope events, teleport and HYPE saving work in the WebView. Desktop Chrome: 20 camera switches, worst drift 35 ms |
| Immersive WebXR on a headset | Code path written | **Not tested** |
| Aftermovie renderer | Written | 2 moments → 16 s clip in about 3 s, with synthetic footage |
| Full Gradle build and APK | Works | Debug APK built and installed |
| Demucs stem separation | Script written | **Never run** (the other steps of the script were) |
| Concert media | Computer-generated 360° concert, 2 min, 3 cameras | `make_demo_concert.py`; real footage can replace it with the same file names |

---

## 2. Architecture

```
Android app (Kotlin, com.sona.app)                                  Laptop
┌──────────────────────────────────────────────────────────┐        ┌─────────────────────────┐
│ SplashActivity   WebView → assets/splash.html            │        │ backend/ (FastAPI)      │
│      │ swipe up                                          │        │  POST /aftermovies      │
│ MainActivity     Compose                                 │  USB   │  FFmpeg v360 → 9:16 mp4 │
│  ☰ Home · Profile · VR Headset Rental · Settings ·       ├───────►│  no database, no state  │
│    Aftermovie                                            │ adb    │                         │
│      │ tap a concert                     ▲ Create        │ reverse│ backend/scripts/        │
│ LiveConcertActivity                      │ Aftermovie    │ :8000  │  Demucs + FFmpeg prepare│
│  WebView → assets/webxr/ (three.js, Web Audio)           │        │  media once, offline    │
│      │ window.SonaNative                                 │        └─────────────────────────┘
│ SonaRepository → JsonStore → filesDir/data/*.json        │
└──────────────────────────────────────────────────────────┘
```

Decisions that shape everything else:

1. **Native app, two WebViews.** Only the splash and the 360° player are web pages. Everything else is Compose.
2. **JSON files, no SQLite.** `assets/data/*.json` are read-only seeds. The first launch copies them to the app's private storage, and the app reads and writes those copies.
3. **All three cameras are one video file,** stacked vertically. Switching camera moves the texture, so it cannot lose sync.
4. **Audio is the master clock.** The video follows the audio engine, and HYPE timestamps use the same clock.
5. **The app works offline.** Video and audio ship inside the APK. Only Aftermovie rendering needs the laptop, over USB.
6. **No immersive WebXR inside the app.** Android WebView does not support it. In the app, VR means Cardboard mode with the gyroscope. The same player page gets an "Enter VR" button in the Meta Quest Browser.

Gyroscope on Android needs no permission prompt. The manifest declares the sensors as optional, and the page is served over `https://appassets.androidplatform.net` because Chromium only sends motion events to secure pages.

---

## 3. File tree and ownership

Each person edits only their own files. To change someone else's, ask them first.

```text
CLAUDE.md                                   [all]      context for every Claude Code session
HACKATHON_PLAN.md   PLAN_INITIAL.md         [all]      plan / product specs
README.md                                   [all]      how to run everything
reference/                                  nobody     originals: splash files and first plan (do not edit)

android/                                    [Ana]      Gradle project: open THIS folder in Android Studio
├─ build.gradle.kts  settings.gradle.kts  gradle/      [Ana]
└─ app/
   ├─ build.gradle.kts                                 [Ana]
   └─ src/
      ├─ debug/                                        [Ana]      HTTP to localhost, debug builds only
      └─ main/
         ├─ AndroidManifest.xml  res/                  [Ana]
         ├─ java/com/sona/app/
         │  ├─ SplashActivity.kt  MainActivity.kt      [Ana]
         │  ├─ ui/theme/                               [Ana]      colours, fonts, Material theme
         │  ├─ ui/components/                          [Ana]      buttons, cards, fields, card animations
         │  ├─ ui/nav/SonaApp.kt                       [Ana]      top bar, burger menu, navigation
         │  ├─ ui/home/  ui/profile/                   [Ana]
         │  ├─ ui/rental/  ui/settings/                [Ana]
         │  ├─ ui/aftermovie/AftermovieScreen.kt       [Claudia]
         │  ├─ data/Models.kt                          [Claudia]  Kotlin mirror of the JSON schemas
         │  ├─ data/JsonStore.kt                       [Claudia]  read/write helper, one per file
         │  ├─ data/SonaRepository.kt                  [Claudia]  the only door to the data
         │  ├─ data/Passwords.kt  RentalPricing.kt     [Claudia]
         │  ├─ data/AftermovieClient.kt                [Claudia]
         │  └─ live/LiveConcertActivity.kt             [Alex]     WebView that hosts the player
         │     live/SonaNativeBridge.kt                [Alex]     window.SonaNative
         └─ assets/
            ├─ splash.html                             [Ana]
            ├─ fonts/                                  [Ana]
            ├─ data/*.json                             [Claudia]  the six seed files
            ├─ media/<concert_id>/                     [Claudia]  not in Git: copy it by USB
            └─ webxr/
               ├─ index.html  css/player.css           [Alex]     player page and HUD
               ├─ css/tokens.css                       [Ana]      web copy of the design tokens
               ├─ js/main.js  player.js  controls.js   [Alex]
               ├─ js/hype.js  bridge.js  demo-signal.js [Alex]
               ├─ js/audio-engine.js                   [Claudia]  master clock, mixer, spatial sound
               └─ vendor/                              [Alex]     three.js r170, do not edit

backend/                                    [Claudia]
├─ app/main.py                              API and job queue
├─ app/render.py                            FFmpeg v360 renderer
├─ scripts/prepare_media.sh                 footage + master audio → all media files
├─ scripts/make_demo_concert.py             computer-generated 360° concert (scene: demo_concert/)
├─ scripts/make_test_media.sh               plain test pattern with the same layout
├─ scripts/v360_still.sh  envelope.py       yaw/pitch check; peaks for automatic HYPE
├─ fonts/                                   fonts for the watermark
└─ media/<concert_id>/  demo/  out/         not in Git
```

**Git:** one branch per person, merge to `main` at every checkpoint. GitHub rejects files over 100 MB, so concert media stays out of Git.

---

## 4. JSON schemas (frozen)

Each file is a JSON **array**. `data/Models.kt` is the exact Kotlin mirror: change both together, after all three agree. Dates are ISO 8601 with offset, money is RON, and ids carry a prefix (`usr_`, `cnc_`, `tkt_`, `hyp_`, `ebx_`, `rnt_`).

### `users.json`

```json
{
  "id": "usr_demo",
  "username": "demo",
  "email": "andrei.ionescu@example.com",
  "firstName": "Andrei", "lastName": "Ionescu", "phone": "+40700000001",
  "address": { "street": "Strada Exemplului nr. 10, ap. 4", "city": "București", "county": "Sector 1", "postalCode": "010001" },
  "passwordSalt": "<base64>", "passwordHash": "<base64, PBKDF2-HMAC-SHA256, 120000 rounds>",
  "signedIn": true,
  "settings": {
    "language": "ro", "viewingMode": "auto", "quality": "auto", "defaultCamera": "golden",
    "fovDeg": 75, "gyroSensitivity": 1.0, "reduceMotion": false,
    "defaultMix": 0.3, "spatialAudio": true,
    "autoHype": true, "hypeSensitivity": "medium", "haptics": true, "aftermovieClipSec": 8,
    "notifyConcertStart": true, "marketingConsent": false
  }
}
```

| Field | Values |
| --- | --- |
| `signedIn` | `true` for at most one user |
| `language` | `ro`, `en` |
| `viewingMode` | `auto`, `gyro`, `cardboard`, `drag` |
| `quality` | `auto`, `full`, `lite` |
| `fovDeg` / `gyroSensitivity` | 60–90 / 0.5–1.5 |
| `hypeSensitivity` | `low`, `medium`, `high` |
| `aftermovieClipSec` | 6, 8, 10 |

Demo accounts: `demo` / `SonaDemo2026` (signed in by default) and `maria.p` / `SonaMaria2026`.

### `concerts.json`

```json
{
  "id": "cnc_neon_nights_main",
  "title": "NEON NIGHTS — MAIN STAGE", "artist": "Luna Electrică", "genre": "Electronic",
  "venue": "Arena Națională", "city": "București",
  "startsAt": "2026-12-12T21:00:00+02:00",
  "status": "live",
  "cardVisual": "pulse-rings", "accent": "cyan",
  "cameras": [
    { "id": "stage",  "label": "ON STAGE",      "tileIndex": 0, "stageYawDeg": 0, "stagePitchDeg": 0,   "defaultMix": 0.15 },
    { "id": "golden", "label": "GOLDEN CIRCLE", "tileIndex": 1, "stageYawDeg": 0, "stagePitchDeg": 8,   "defaultMix": 0.4 },
    { "id": "crane",  "label": "CRANE",         "tileIndex": 2, "stageYawDeg": 0, "stagePitchDeg": -25, "defaultMix": 0.6 }
  ],
  "media": {
    "durationSec": 120,
    "videoFull": "cnc_neon_nights_main/cams_full.mp4", "videoLite": "cnc_neon_nights_main/cams_lite.mp4",
    "stageAudio": "cnc_neon_nights_main/stage.m4a",    "crowdAudio": "cnc_neon_nights_main/crowd.m4a",
    "peaks": "cnc_neon_nights_main/peaks.json"
  }
}
```

- `status`: `upcoming`, `live`, `ended`. Ended concerts open the Aftermovie instead of the player.
- `cardVisual`: `pulse-rings`, `equalizer`, `particles`, `laser-sweep`. `accent`: `cyan`, `mint`, `pink`.
- `stageYawDeg` / `stagePitchDeg`: where the stage is in that camera's picture. **Set them once real footage is in**, because the spatial sound uses them.
- `media` paths are relative to `assets/media/` and `backend/media/`. All four demo concerts share one media set.

### `tickets.json`

```json
{
  "id": "tkt_0001", "code": "SONA-ECHO-7K2M", "concertId": "cnc_carpathian_echo",
  "userId": "usr_demo", "seat": "Tribuna A", "priceRon": 149.0,
  "reusable": false, "redeemedAt": "2026-11-28T18:12:00+02:00"
}
```

`userId: null` means not redeemed. "My Concerts" shows the concerts whose tickets belong to the signed-in user.

| Code to type | Result in the demo |
| --- | --- |
| `SONA-DEMO-2026` | Unlocks the live concert, for any user |
| `SONA-SIMF-3H8Q` | Unlocks Simfonia Digitală, once |
| `SONA-NEON-5R6W` | Error: already used by another account |

### `hype_moments.json`

```json
{
  "id": "hyp_seed_2", "concertId": "cnc_marea_de_sunet", "userId": "usr_demo",
  "t": 61.2, "yaw": 35.5, "pitch": 10.0, "fov": 75.0, "cameraId": "stage",
  "source": "auto", "score": 0.93, "mix": 0.3,
  "createdAt": "2026-08-15T22:10:00+03:00"
}
```

`source`: `manual` or `auto`. `score` is 0–1 and `null` for manual moments. `mix` is the mixer position when the moment was saved.

### `easybox_lockers.json`

```json
{
  "id": "ebx_buc_002", "name": "easybox Demo Arena Națională", "address": "Bd. Basarabia, zona stadion",
  "city": "București", "lat": 44.4371, "lng": 26.1526, "openHours": "24/7", "available": true, "freeSlots": 9
}
```

The lockers are invented, with approximate coordinates. They are not real Sameday data.

### `rentals.json`

```json
{
  "id": "rnt_seed_1", "userId": "usr_demo", "concertId": "cnc_marea_de_sunet", "lockerId": "ebx_cta_001",
  "status": "deposit_released",
  "contact": { "firstName": "Andrei", "lastName": "Ionescu", "email": "andrei.ionescu@example.com", "phone": "+40700000001" },
  "hygieneKit": true, "tryBeforeYouBuy": false,
  "price": { "netRon": 151.24, "vatRon": 31.76, "grossRon": 183.0, "vatRate": 0.21, "depositRon": 800.0 },
  "pickupCode": "204816", "pickupFrom": "2026-08-14T10:00:00+03:00", "returnBy": "2026-08-17T20:00:00+03:00",
  "consents": [ { "doc": "terms", "version": "2026-08-01", "accepted": true, "at": "2026-08-12T17:30:00+03:00" } ],
  "createdAt": "2026-08-12T17:30:00+03:00"
}
```

- `status`: `paid` → `ready_for_pickup` → `picked_up` → `returned` → `deposit_released` or `deposit_withheld`; also `withdrawn`.
- `consents[].doc`: `terms`, `rental_policy`, `privacy_notice`, `age_18`, `marketing`. Only `marketing` is optional.
- `depositRon` is a card hold. It is never part of `grossRon`.

---

## 5. Other contracts (frozen)

### Conventions

- **Time `t`:** seconds on the audio master clock, 0 = first frame.
- **Yaw:** degrees in [-180, 180), 0 = centre of the 360° frame, positive = right. **Pitch:** [-90, 90], positive = up. FFmpeg `v360` and the player were checked to use the same signs.
- **Camera ids:** `stage`, `golden`, `crane` = tiles 0, 1, 2 from the top of the video.
- **Mix:** 0 = clean stage feed, 1 = full crowd.

### `window.SonaNative` (player → Android)

| Method | Does |
| --- | --- |
| `getSession(): string` | JSON `{concert, settings}` |
| `saveHype(json): string` | Takes `{t, yaw, pitch, fov, cameraId, source, score?, mix}`; returns the new id, or `""` if rejected |
| `vibrate(ms)` | Haptic tick |
| `openAftermovie()` | Opens the native Aftermovie screen |
| `close()` | Back to Home |

Android → player: `window.SONA.pause()` and `window.SONA.resume()`. Only `bridge.js` may touch `SonaNative`. Outside the app it falls back to the JSON seeds, so the player also runs in a plain browser.

### Splash bridge `window.AndroidBridge`

`onSplashAnimationDone()` when the animation ends, `onSplashFinished()` after the swipe.

### Aftermovie API (`http://localhost:8000`)

| Request | Response |
| --- | --- |
| `POST /api/v1/aftermovies` with `{mediaId, title, clipSec, mix, moments: [{t, yaw, pitch, cameraId}]}` | `202` and a job |
| `GET /api/v1/aftermovies/{jobId}` (poll every second) | `{jobId, status, progress, url, fallback, error}` |
| `GET /api/v1/health` | `{ok, ffmpeg, fallbackClip}` |

Moments from the same camera closer together than one clip are merged, and at most 6 are used, spread over the show.

`status`: `queued`, `rendering`, `done`, `failed`. If a render fails or takes over 20 s, the API serves `media/demo/aftermovie_demo.mp4` with `fallback: true`, provided that file exists.

### Media files per concert

| File | Content | Goes to |
| --- | --- | --- |
| `cams_full.mp4` | 1920×2880, three 1920×960 tiles | backend |
| `cams_lite.mp4` | 1280×1920, three 1280×640 tiles | backend and app |
| `stage.m4a`, `crowd.m4a` | Demucs stems, same length | backend and app |
| `peaks.json` | `[{t, level}]` | backend and app |

---

## 6. Phase 1: 0:00 to 6:00 (elimination checkpoint)

**Goal:** one path that never crashes. Splash → swipe → Home → redeem a code → Rent & Join in under 20 s → Live (look around, teleport, mix, HYPE) → a 9:16 Aftermovie.

### Alex

| Time | Task | Done when |
| --- | --- | --- |
| 0:00–0:45 | **Prove the gyroscope on the demo phone,** in phone Chrome, without waiting for the APK (steps in `README.md`, "Player only") | Turning the phone turns the view; ◎ recentres; all four modes work |
| 0:45–1:30 | Same test inside the APK's WebView (needs Ana's first build). If no gyroscope events arrive, read `TYPE_GAME_ROTATION_VECTOR` in `LiveConcertActivity` and send it to `controls.js` | The mode shows Gyroscope in the app |
| 1:30–2:30 | Load real `cams_lite.mp4`; set `stageYawDeg` / `stagePitchDeg` with Claudia | 3 real cameras at ≥ 50 fps on the phone |
| 2:30–3:30 | Teleport polish: radial blur, whoosh sound; Cardboard HUD | 20 switches with no audio glitch and drift < 40 ms (`?debug`) |
| 3:30–4:15 | HYPE in the app: button, automatic peaks, haptics | 2 manual + 1 automatic moment appear in the Aftermovie list |
| 4:15–5:00 | Stability: rotate, background, reopen 5 times | No crash, no memory growth in `chrome://inspect` |

### Claudia

| Time | Task | Done when |
| --- | --- | --- |
| 0:00–0:30 | **Install FFmpeg, run `make_test_media.sh`, start the backend,** and give Alex and Ana the test media | `/api/v1/health` returns `"ffmpeg": true`; the player shows the test video instead of DEMO SIGNAL |
| 0:30–2:00 | Real footage: choose the 120 s with the biggest drop and run `prepare_media.sh` (Demucs on a CPU is slow, so start it early) | Five media files per section 5; three tiles in sync |
| 2:00–2:45 | Sign check with Alex: `v360_still.sh 10 90 0` against the player at yaw +90 | Both show the same direction |
| 2:45–3:30 | Audio: balance stage and crowd, try it with headphones | The mix slider has no clicks; the stage moves when you turn |
| 3:30–4:30 | Aftermovie from the phone over `adb reverse` | 2 moments → clip playing in the app in < 15 s |
| 4:30–5:00 | Safety: save a good clip as `media/demo/aftermovie_demo.mp4`; copy `backend/` to a second laptop | Forcing an error shows the demo clip |

### Ana

| Time | Task | Done when |
| --- | --- | --- |
| 0:00–0:45 | **First build:** open `android/` in Android Studio, sync, run on the demo phone, send the APK to Alex | Splash → swipe → Home on the phone |
| 0:45–1:30 | Walk every screen on the phone and fix what only a device shows (insets, keyboard, small screens) | Every burger item opens; Back closes the menu first |
| 1:30–2:30 | Home polish: card animations, code sheet, card entrance, launcher icon | `SONA-DEMO-2026` animates the live card in |
| 2:30–3:45 | Rent & Join speed: nearest locker first, visible stopwatch, compact path for returning users | Rental → Live in < 20 s, measured three times |
| 3:45–4:30 | Profile and Settings polish; each viewing setting reaches the player | Changing the default camera changes the next Live session |
| 4:30–5:00 | Transitions, empty and error states, debug APK on both phones | Cold start → Live works 3 times in a row |

### Checkpoints

| Time | Together | If it fails |
| --- | --- | --- |
| 0:20 | Read sections 4 and 5 aloud and freeze them | |
| 1:30 | APK on the demo phone: splash → Home → Live with gyroscope | Native sensor fallback (Alex) |
| 2:45 | Real footage on the phone; signs match | Use the test media, keep the demo signal |
| 4:30 | Whole path on the phone, timed | 6 s clips, then the demo clip |
| 5:00 | **Feature freeze.** Merge, tag `demo-v1`, install on both phones | Go back to the last good commit |
| 5:15, 5:45 | Two timed rehearsals (script: `PLAN_INITIAL.md` section 7.6) | Fix only what the judges can see |

Before going on stage: Settings → Reset demo data, phone charging at full brightness, Do Not Disturb, `adb reverse tcp:8000 tcp:8000`, backend running without `--reload`.

### Phase 1 mocks

| Area | Mock | Phase 2 |
| --- | --- | --- |
| Live stream | Pre-recorded 120 s loop with a LIVE badge | Longer media, quality switching |
| Payment | Always succeeds, no card asked | Payment adapter in test mode |
| easybox | Invented lockers in JSON, headset ready at once | Adapter for Sameday's plugin if we get access |
| Automatic HYPE | Pre-analysed audio peaks | Motion + live loudness |
| Legal texts | Checkboxes only | Full documents |

---

## 7. Phase 2: 6:00 to 16:00

Ten hours. With only eight, drop **(stretch)** and freeze at 13:00. Start with 30 minutes together: list the judges' comments, then reorder.

### Alex

| Time | Task | Done when |
| --- | --- | --- |
| 6:30–8:30 | Automatic HYPE v2: motion + `audio.level()` (formula in `PLAN_INITIAL.md` section 6) | Fires on a jump at the drop, not in a quiet verse |
| 8:30–10:00 | Gaze path: record where the user looks 4 s before and after each moment. Needs a schema change, so agree on it first | About 80 smooth samples per moment |
| 10:00–12:00 | Quest Browser: enter VR, thumbstick = camera, trigger = HYPE, small in-VR HUD **(stretch without a headset)** | A full session on the headset |
| 12:00–13:30 | End-of-concert prompt, quality drop when frames are lost, laptop mode | Every Viewing setting has a visible effect |
| 13:30–15:00 | Performance: 10 minutes on the phone | ≥ 50 fps, no overheating, no memory growth |

### Claudia

| Time | Task | Done when |
| --- | --- | --- |
| 6:30–9:00 | Aftermovie v2: follow the gaze path with `sendcmd` (`v360` yaw and pitch accept runtime commands), intro and outro cards, crossfades, `loudnorm` | 3 moments with cards in < 30 s |
| 9:00–10:30 | Render each moment as soon as it is saved, so only the join is left | Aftermovie ready in < 5 s |
| 10:30–12:30 | Rental data: status timeline, withdrawal, versioned consents, legal texts as assets | Order → withdraw works and survives a restart |
| 12:30–13:30 | GDPR: export my data, delete account, withdraw marketing consent | The exported JSON opens; a deleted user cannot sign in |
| 13:30–15:00 | Second laptop runs an identical backend; unit tests for `SonaRepository` | Switching laptops takes < 1 minute |

### Ana

| Time | Task | Done when |
| --- | --- | --- |
| 6:30–9:30 | Full rental: billing address, company invoice (CUI), period, review step, legal checklist in `PLAN_INITIAL.md` section 10 | Every checklist item is ticked |
| 9:30–10:30 | "My rentals" in Profile: timeline, locker code, withdrawal button | The flow works from the phone |
| 10:30–12:00 | Share sheet (`FileProvider`) and save to gallery (`MediaStore`) for the Aftermovie, agreed with Claudia | Shared to a real app |
| 12:00–13:30 | Romanian and English texts, remaining Settings, accessibility labels | Switching language changes every screen |
| 13:30–15:00 | Signed release APK; the release build needs its own rule to reach the laptop over HTTP; concert reminders **(stretch)** | Clean install runs the whole flow |

### Checkpoints

| Time | Together |
| --- | --- |
| 8:30 | Automatic HYPE at the drop; Aftermovie with cards |
| 10:30 | Gaze-following clip; full rental as a first-time user |
| 12:30 | Withdrawal, sharing, Quest session |
| 15:00 | **Final freeze:** release APK on both phones, two clean rehearsals |
| 16:00 | Submit: APK, repo link, 60 s screen recording |

---

## 8. Open questions

1. **Footage:** do we have three synchronised 360° angles, or three clips to put over one master audio?
2. **Crowd sound:** is there an audience microphone? A soundboard mix has no crowd, so we would add a CC0 crowd recording.
3. **Headset:** is there a Meta Quest for the demo?
4. **Design screenshot:** it is not in the repo. Add it to `reference/` and Ana compares the tokens.
