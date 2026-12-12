# SONA (Sound & Immersive Arena)

Hackathon project: a native Android app where a ticket holder watches a concert in 360°, switches between three cameras, mixes stage and crowd sound, saves HYPE moments and gets a 9:16 Aftermovie. Users can rent a VR headset through easybox lockers.

- `HACKATHON_PLAN.md`: ownership, exact JSON schemas (section 4), contracts (section 5), tasks (sections 6–7). Read it before any non-trivial change.
- `PLAN_INITIAL.md`: product specs, algorithms (6), demo script (7.6), legal checklist (10), settings (11), risks (12).
- `README.md`: how to run the app, the player alone and the backend.

## Architecture

```
SplashActivity (WebView: assets/splash.html) --swipe up--> MainActivity (Compose: Home, Profile, Rental, Settings, Aftermovie)
MainActivity --tap concert--> LiveConcertActivity (WebView: assets/webxr, three.js + Web Audio) --SonaNative bridge--> SonaRepository
SonaRepository -> JsonStore -> filesDir/data/*.json      AftermovieClient --adb reverse :8000--> backend/ (FastAPI + FFmpeg v360)
```

- Android project root is `android/`. Package `com.sona.app`, Kotlin 2.2.21, AGP 8.13.2, Gradle 9.1 (runs on the JDK 25 that Android Studio bundles), Compose, minSdk 26, compileSdk 35.
- Screens are native Compose. Only the splash and the 360° player are WebViews. Do not add a web frontend or a JS build step: the player is plain ES modules with a vendored three.js r170.
- **No SQLite, no Room.** Data is six JSON arrays. `assets/data/` holds read-only seeds; the first launch copies them to `filesDir/data/`, and the app reads and writes the copies. After editing a seed, use Settings → Reset demo data (or `adb shell pm clear com.sona.app`), or the app keeps the old data.
- Read and write data only through `SonaRepository`. Never open the JSON files from a screen.
- The backend is stateless: it renders clips and stores no user data.
- Audio is the master clock (`AudioEngine.now()`); the video follows it. All cameras are tiles of one stacked video, so never seek or reload the video on a camera switch.
- Android WebView has no immersive WebXR. In the app use gyroscope, Cardboard or drag; "Enter VR" appears only in headset browsers.
- Missing media is not an error: the player shows a synthetic "DEMO SIGNAL".

## Ownership

Ask the user who they are if it is unclear. Stay inside that person's files; if a task needs someone else's file, say so before editing it. Most Kotlin and JS files start with an `[Owner: …]` comment.

| Owner | Files |
| --- | --- |
| **Alex** | `live/`, `assets/webxr/` except the two files below |
| **Claudia** | `data/`, `ui/aftermovie/`, `assets/data/`, `assets/media/`, `assets/webxr/js/audio-engine.js`, `backend/` |
| **Ana** | Gradle files, manifest, `res/`, `SplashActivity.kt`, `MainActivity.kt`, the rest of `ui/`, `assets/splash.html`, `assets/fonts/`, `assets/webxr/css/tokens.css` |

Frozen, change only when the user confirms all three agreed: JSON schemas, `window.SonaNative`, `window.AndroidBridge`, the REST API, ids, port 8000, yaw/pitch signs. `reference/` holds the originals: never edit it.

## Design tokens

Defined in `ui/theme/Color.kt` and `ui/theme/Theme.kt`, mirrored in `assets/webxr/css/tokens.css` and `res/values/colors.xml`. Change all of them together. Never write hex colours or font names in a screen or component.

| Token | Hex | Use |
| --- | --- | --- |
| Bg | `#0F172A` | Background, text on cyan |
| Cyan | `#21FAFF` | Main buttons, active state, focus |
| Mint | `#9EEFE5` | Secondary accent, borders, "stage" side of the mixer |
| Pink | `#DF74B5` | HYPE, LIVE badge, "crowd" side of the mixer |
| White | `#FAFBFD` | Primary text |
| Error | `#FF6B6B` | Validation errors and destructive outlines only |

- **Orbitron**: brand and tech labels (SONA, LIVE, HYPE, timers), uppercase, 0.14em spacing. It has no `ă ș ț`, so never use it for Romanian text.
- **Bebas Neue**: titles and concert names, 28–40 sp. **Montserrat**: everything else, never below 13 sp.
- Cards have a 20 dp radius, buttons are pills, touch targets are at least 48 dp, motion is 320–450 ms. Respect `reduceMotion`.
- Build screens from `ui/components/Components.kt` (`SonaLogo`, `PrimaryButton`, `SecondaryButton`, `SonaCard`, `SonaTextField`, `SwitchRow`, `CheckboxRow`, `Pill`).

## JSON schemas (summary)

`data/Models.kt` is the exact mirror. Full examples and allowed values: `HACKATHON_PLAN.md` section 4.

| File | Fields |
| --- | --- |
| `users.json` | id, username, email, firstName, lastName, phone, address{street, city, county, postalCode}, passwordSalt, passwordHash, signedIn, settings{language, viewingMode, quality, defaultCamera, fovDeg, gyroSensitivity, reduceMotion, defaultMix, spatialAudio, autoHype, hypeSensitivity, haptics, aftermovieClipSec, notifyConcertStart, marketingConsent} |
| `concerts.json` | id, title, artist, genre, venue, city, startsAt, status, cardVisual, accent, cameras[{id, label, tileIndex, stageYawDeg, stagePitchDeg, defaultMix}], media{durationSec, videoFull, videoLite, stageAudio, crowdAudio, peaks} |
| `tickets.json` | id, code, concertId, userId, seat, priceRon, reusable, redeemedAt |
| `hype_moments.json` | id, concertId, userId, t, yaw, pitch, fov, cameraId, source, score, mix, createdAt |
| `easybox_lockers.json` | id, name, address, city, lat, lng, openHours, available, freeSlots |
| `rentals.json` | id, userId, concertId, lockerId, status, contact{firstName, lastName, email, phone}, hygieneKit, tryBeforeYouBuy, price{netRon, vatRon, grossRon, vatRate, depositRon}, pickupCode, pickupFrom, returnBy, consents[{doc, version, accepted, at}], createdAt |

Conventions: `t` = seconds on the audio clock. Yaw [-180, 180), positive = right. Pitch [-90, 90], positive = up (same signs as FFmpeg `v360`). Cameras `stage`, `golden`, `crane` = tiles 0, 1, 2 from the top. Mix 0 = stage, 1 = crowd.

## Rules

- A new persisted field needs a default value in `Models.kt`; otherwise existing installs fall back to the seed and lose their data.
- Passwords are stored only as salt + hash. `signIn`, `createAccount` and `changePassword` are slow: call them off the main thread.
- The deposit is a card hold and never part of the price. The payment button keeps the text "Comandă cu obligație de plată". Marketing consent is separate, optional and unticked.
- Artists, people and lockers in the seeds are invented. Keep it that way.
- Never commit concert media (`*.mp4`, `*.m4a`): `.gitignore` excludes it, share it by USB.
- FFmpeg filters use paths relative to `backend/`; absolute Windows paths break the filter syntax.

## Commands

```bash
cd android && ./gradlew assembleDebug                  # needs the Android SDK (Android Studio installs it)
adb reverse tcp:8000 tcp:8000                          # phone -> backend, after every reconnect
cd backend && uvicorn app.main:app --port 8000         # Aftermovie renderer
npx http-server android/app/src/main/assets -p 4173 -c-1   # player alone: http://localhost:4173/webxr/index.html?debug
```

There are no automated tests yet. Check player changes in a browser with `?debug` (keys 1/2/3 = cameras, H = HYPE), and check UI changes on the phone.
